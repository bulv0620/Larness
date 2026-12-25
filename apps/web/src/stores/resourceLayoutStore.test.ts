import { beforeEach, describe, expect, it } from "vitest";
import {
  clampConversationWidth,
  clampTreePaneWidth,
  DEFAULT_RESOURCE_LAYOUT,
  initialResourceLayout,
  normalizeResourceLayout,
  RESOURCE_LAYOUT_STORAGE_KEY,
  resourceLayoutMode,
  TREE_PANE_COMPACT_DEFAULT_WIDTH,
  TREE_PANE_DEFAULT_WIDTH,
  treePaneWidthBounds,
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
  it("uses the 440px default, preserves valid manual widths and clamps bounds", () => {
    expect(clampConversationWidth(1366, null)).toBe(440);
    expect(clampConversationWidth(1148, null)).toBe(440);
    expect(clampConversationWidth(988, null)).toBe(440);
    expect(clampConversationWidth(1148, 100)).toBe(340);
    expect(clampConversationWidth(1148, 9999)).toBe(Math.floor(1148 * 0.58));
    expect(clampConversationWidth(1148, 520)).toBe(520);
    expect(clampConversationWidth(1366, 520)).toBe(520);
    expect(clampConversationWidth(760, null)).toBe(440);
    expect(clampConversationWidth(600, null)).toBe(348);
  });
});

describe("clampTreePaneWidth", () => {
  it("uses the 236/214 defaults, preserves valid widths and leaves room for the right pane", () => {
    expect(TREE_PANE_DEFAULT_WIDTH).toBe(236);
    expect(TREE_PANE_COMPACT_DEFAULT_WIDTH).toBe(214);
    expect(treePaneWidthBounds(727)).toEqual({ min: 160, max: 486 });
    expect(clampTreePaneWidth(727, null)).toBe(236);
    expect(clampTreePaneWidth(727, null, 214)).toBe(214);
    expect(clampTreePaneWidth(727, 320)).toBe(320);
    expect(clampTreePaneWidth(727, 9999)).toBe(486);
    expect(clampTreePaneWidth(727, 20)).toBe(160);
    expect(clampTreePaneWidth(300, 9999)).toBe(150);
    expect(clampTreePaneWidth(0, null)).toBe(236);
  });
});

describe("normalizeResourceLayout", () => {
  it("rejects out-of-range, fractional and non-finite widths safely", () => {
    expect(normalizeResourceLayout({ conversationWidth: 199 })).toMatchObject({
      conversationWidth: null,
    });
    expect(normalizeResourceLayout({ conversationWidth: 200 })).toMatchObject({
      conversationWidth: 200,
    });
    expect(normalizeResourceLayout({ conversationWidth: 2000 })).toMatchObject({
      conversationWidth: 2000,
    });
    expect(normalizeResourceLayout({ conversationWidth: 2001 })).toMatchObject({
      conversationWidth: null,
    });
    expect(normalizeResourceLayout({ conversationWidth: 500.6 })).toMatchObject({
      conversationWidth: 501,
    });
    expect(normalizeResourceLayout({ conversationWidth: Number.NaN })).toMatchObject({
      conversationWidth: null,
    });
    expect(normalizeResourceLayout({ conversationWidth: Number.POSITIVE_INFINITY })).toMatchObject({
      conversationWidth: null,
    });
    expect(normalizeResourceLayout({ fileTreeWidth: 119 })).toMatchObject({ fileTreeWidth: null });
    expect(normalizeResourceLayout({ fileTreeWidth: 120 })).toMatchObject({ fileTreeWidth: 120 });
    expect(normalizeResourceLayout({ gitListWidth: 500.6 })).toMatchObject({ gitListWidth: 501 });
    expect(normalizeResourceLayout({ gitListWidth: 2001 })).toMatchObject({ gitListWidth: null });
    expect(normalizeResourceLayout({ gitListWidth: "wide" })).toMatchObject({ gitListWidth: null });
  });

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
      fileTreeWidth: null,
      gitListWidth: null,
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
      fileTreeWidth: null,
      gitListWidth: null,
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

  it("ignores the legacy sidebar width and survives corrupt legacy records", () => {
    localStorage.removeItem(RESOURCE_LAYOUT_STORAGE_KEY);
    localStorage.setItem(
      "larness.nav.v1",
      JSON.stringify({
        state: { resourceCollapsed: false, resourceWidth: 411, sidebarWidth: 320 },
        version: 1,
      }),
    );
    expect(initialResourceLayout()).toEqual(DEFAULT_RESOURCE_LAYOUT);
    localStorage.setItem("larness.nav.v1", "{not json");
    expect(initialResourceLayout()).toEqual(DEFAULT_RESOURCE_LAYOUT);
    localStorage.setItem("larness.nav.v1", JSON.stringify({ state: { resourceCollapsed: "yes" } }));
    expect(initialResourceLayout()).toEqual(DEFAULT_RESOURCE_LAYOUT);
  });

  it("restores valid new prefs on refresh and keeps corrupt prefs from reviving legacy", async () => {
    useResourceLayoutStore.setState({ ...DEFAULT_RESOURCE_LAYOUT });
    localStorage.setItem(
      RESOURCE_LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          workspaceCollapsed: true,
          workspaceExpanded: false,
          conversationWidth: 520,
          treeVisible: false,
        },
        version: 1,
      }),
    );
    await useResourceLayoutStore.persist.rehydrate();
    expect(useResourceLayoutStore.getState()).toMatchObject({
      workspaceCollapsed: true,
      workspaceExpanded: false,
      conversationWidth: 520,
      treeVisible: false,
    });

    useResourceLayoutStore.setState({ ...DEFAULT_RESOURCE_LAYOUT });
    const legacy = JSON.stringify({ state: { resourceCollapsed: true }, version: 1 });
    localStorage.setItem("larness.nav.v1", legacy);
    localStorage.setItem(RESOURCE_LAYOUT_STORAGE_KEY, "{not json");
    await useResourceLayoutStore.persist.rehydrate();
    expect(useResourceLayoutStore.getState()).toMatchObject(DEFAULT_RESOURCE_LAYOUT);
    expect(localStorage.getItem("larness.nav.v1")).toBe(legacy);
  });

  it("clamps out-of-range saved widths at split, compact and narrow panel widths", () => {
    expect(clampConversationWidth(1440, 9999)).toBe(Math.floor(1440 * 0.58));
    expect(clampConversationWidth(1440, 20)).toBe(340);
    expect(clampConversationWidth(760, 9999)).toBe(Math.floor(760 * 0.58));
    expect(clampConversationWidth(200, 9999)).toBeGreaterThanOrEqual(100);
    expect(clampConversationWidth(200, 9999)).toBeLessThanOrEqual(116);
    expect(clampConversationWidth(Number.NaN, null)).toBe(440);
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
      fileTreeWidth: null,
      gitListWidth: null,
    });
  });

  it("resets the conversation width with null", () => {
    const store = useResourceLayoutStore.getState();
    store.setConversationWidth(500);
    expect(useResourceLayoutStore.getState().conversationWidth).toBe(500);
    store.setConversationWidth(null);
    expect(useResourceLayoutStore.getState().conversationWidth).toBeNull();
  });

  it("stores independent file tree and Git list widths", () => {
    const store = useResourceLayoutStore.getState();
    store.setFileTreeWidth(312);
    store.setGitListWidth(280);
    expect(useResourceLayoutStore.getState()).toMatchObject({
      fileTreeWidth: 312,
      gitListWidth: 280,
    });
    const raw = localStorage.getItem(RESOURCE_LAYOUT_STORAGE_KEY);
    const parsed = JSON.parse(raw ?? "{}") as { state?: Record<string, unknown> };
    expect(parsed.state).toMatchObject({ fileTreeWidth: 312, gitListWidth: 280 });
    store.setFileTreeWidth(null);
    store.setGitListWidth(null);
    expect(useResourceLayoutStore.getState()).toMatchObject({
      fileTreeWidth: null,
      gitListWidth: null,
    });
  });

  it("writes new prefs after a legacy-only upgrade without changing the legacy key", () => {
    const legacy = JSON.stringify({
      state: { resourceCollapsed: true, resourceWidth: 411, sidebarWidth: 272 },
      version: 1,
    });
    localStorage.setItem("larness.nav.v1", legacy);
    localStorage.removeItem(RESOURCE_LAYOUT_STORAGE_KEY);
    useResourceLayoutStore.setState({ ...initialResourceLayout() }, false);
    expect(useResourceLayoutStore.getState().workspaceCollapsed).toBe(true);
    useResourceLayoutStore.getState().setConversationWidth(480);
    expect(localStorage.getItem("larness.nav.v1")).toBe(legacy);
    expect(useResourceLayoutStore.getState().conversationWidth).toBe(480);
  });
});
