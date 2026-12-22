import { beforeEach, describe, expect, it } from "vitest";
import {
  clampConversationWidth,
  DEFAULT_RESOURCE_LAYOUT,
  initialResourceLayout,
  normalizeResourceLayout,
  RESOURCE_LAYOUT_STORAGE_KEY,
  resourceLayoutMode,
  useResourceLayoutStore,
} from "./resourceLayoutStore";

beforeEach(() => {
  localStorage.clear();
  useResourceLayoutStore.setState({ ...DEFAULT_RESOURCE_LAYOUT });
});

describe("resourceLayoutMode", () => {
  it("uses the panel width thresholds", () => {
    expect(resourceLayoutMode(0)).toBe("narrow");
    expect(resourceLayoutMode(759)).toBe("narrow");
    expect(resourceLayoutMode(760)).toBe("compact");
    expect(resourceLayoutMode(959)).toBe("compact");
    expect(resourceLayoutMode(960)).toBe("split");
    expect(resourceLayoutMode(1440)).toBe("split");
  });
});

describe("clampConversationWidth", () => {
  it("uses the default fraction and clamps requested widths", () => {
    expect(clampConversationWidth(1148, null)).toBe(459);
    expect(clampConversationWidth(988, null)).toBe(395);
    expect(clampConversationWidth(1148, 100)).toBe(340);
    expect(clampConversationWidth(1148, 9999)).toBe(Math.floor(1148 * 0.58));
    expect(clampConversationWidth(1148, 520)).toBe(520);
    expect(clampConversationWidth(760, null)).toBe(340);
  });
});

describe("normalizeResourceLayout", () => {
  it("accepts persisted state envelopes and drops invalid fields", () => {
    expect(
      normalizeResourceLayout({
        state: {
          workspaceCollapsed: true,
          workspaceExpanded: true,
          conversationWidth: 500,
          treeVisible: false,
        },
        version: 1,
      }),
    ).toEqual({
      workspaceCollapsed: false,
      workspaceExpanded: true,
      conversationWidth: 500,
      treeVisible: false,
    });
    expect(
      normalizeResourceLayout({
        workspaceCollapsed: "yes",
        workspaceExpanded: 1,
        conversationWidth: "wide",
        treeVisible: null,
      }),
    ).toEqual(DEFAULT_RESOURCE_LAYOUT);
    expect(
      normalizeResourceLayout({
        workspaceCollapsed: false,
        workspaceExpanded: false,
        conversationWidth: -1,
        treeVisible: true,
      }),
    ).toEqual(DEFAULT_RESOURCE_LAYOUT);
    expect(normalizeResourceLayout(null)).toEqual(DEFAULT_RESOURCE_LAYOUT);
    expect(normalizeResourceLayout("broken")).toEqual(DEFAULT_RESOURCE_LAYOUT);
  });

  it("keeps collapsed and expanded mutually exclusive when normalizing", () => {
    expect(
      normalizeResourceLayout({
        workspaceCollapsed: true,
        workspaceExpanded: true,
        conversationWidth: null,
        treeVisible: true,
      }),
    ).toMatchObject({ workspaceCollapsed: false, workspaceExpanded: true });
  });
});

describe("initialResourceLayout and legacy compatibility", () => {
  it("reads the legacy collapsed flag only when the new key is missing", () => {
    localStorage.removeItem(RESOURCE_LAYOUT_STORAGE_KEY);
    localStorage.setItem(
      "larness.nav.v1",
      JSON.stringify({ state: { resourceCollapsed: true, resourceWidth: 380 }, version: 1 }),
    );
    expect(initialResourceLayout()).toEqual({
      ...DEFAULT_RESOURCE_LAYOUT,
      workspaceCollapsed: true,
    });
    localStorage.setItem(
      RESOURCE_LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          workspaceCollapsed: false,
          workspaceExpanded: true,
          conversationWidth: 500,
          treeVisible: false,
        },
        version: 1,
      }),
    );
    expect(initialResourceLayout()).toEqual({
      workspaceCollapsed: false,
      workspaceExpanded: true,
      conversationWidth: 500,
      treeVisible: false,
    });
  });

  it("falls back to defaults for corrupt new prefs instead of resurrecting legacy", () => {
    localStorage.removeItem(RESOURCE_LAYOUT_STORAGE_KEY);
    localStorage.setItem("larness.nav.v1", JSON.stringify({ state: { resourceCollapsed: true } }));
    localStorage.setItem(RESOURCE_LAYOUT_STORAGE_KEY, "{not json");
    expect(initialResourceLayout()).toEqual(DEFAULT_RESOURCE_LAYOUT);
    localStorage.setItem(
      RESOURCE_LAYOUT_STORAGE_KEY,
      JSON.stringify({ state: { workspaceCollapsed: "bad" }, version: 1 }),
    );
    expect(initialResourceLayout()).toEqual(DEFAULT_RESOURCE_LAYOUT);
  });
});

describe("useResourceLayoutStore actions", () => {
  it("keeps collapsed and expanded mutually exclusive", () => {
    const store = useResourceLayoutStore.getState();
    store.setWorkspaceExpanded(true);
    expect(useResourceLayoutStore.getState()).toMatchObject({
      workspaceExpanded: true,
      workspaceCollapsed: false,
    });
    store.toggleWorkspaceCollapsed();
    expect(useResourceLayoutStore.getState()).toMatchObject({
      workspaceCollapsed: true,
      workspaceExpanded: false,
    });
    store.setWorkspaceExpanded(true);
    expect(useResourceLayoutStore.getState()).toMatchObject({
      workspaceCollapsed: false,
      workspaceExpanded: true,
    });
    store.toggleWorkspaceExpanded();
    expect(useResourceLayoutStore.getState().workspaceExpanded).toBe(false);
  });

  it("stores layout prefs in the new key without overwriting legacy navigation prefs", () => {
    const legacy = JSON.stringify({
      state: { resourceCollapsed: false, resourceWidth: 340, sidebarWidth: 272 },
      version: 1,
    });
    localStorage.setItem("larness.nav.v1", legacy);
    const store = useResourceLayoutStore.getState();
    store.setConversationWidth(520);
    store.toggleTree();
    store.toggleWorkspaceCollapsed();
    expect(localStorage.getItem("larness.nav.v1")).toBe(legacy);
    const raw = localStorage.getItem(RESOURCE_LAYOUT_STORAGE_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw ?? "{}") as { state?: Record<string, unknown>; version?: number };
    expect(parsed.version).toBe(1);
    expect(parsed.state).toEqual({
      workspaceCollapsed: true,
      workspaceExpanded: false,
      conversationWidth: 520,
      treeVisible: false,
    });
  });

  it("resets the conversation width with null", () => {
    const store = useResourceLayoutStore.getState();
    store.setConversationWidth(500);
    expect(useResourceLayoutStore.getState().conversationWidth).toBe(500);
    store.setConversationWidth(null);
    expect(useResourceLayoutStore.getState().conversationWidth).toBeNull();
  });
});
