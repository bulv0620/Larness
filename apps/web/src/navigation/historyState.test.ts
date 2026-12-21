import { describe, expect, it } from "vitest";
import {
  createDirectMeta,
  createWorkspaceEntryMeta,
  isOverlayState,
  pushNavMeta,
  readNavMeta,
  replaceNavMeta,
  withNavMeta,
  withOverlayMarker,
  workspaceReturnDelta,
} from "./historyState";

describe("navigation history state", () => {
  it("validates only safe internal metadata", () => {
    expect(readNavMeta(null)).toBeNull();
    expect(readNavMeta("bad")).toBeNull();
    expect(readNavMeta({ __larnessNav: { origin: "evil", depth: -3 } })).toEqual({
      origin: null,
      depth: 0,
    });
    expect(
      readNavMeta({
        __larnessNav: {
          origin: "workspace",
          depth: 2,
          parent: { to: "/?view=settings", label: "设置" },
          apiKey: "sk-should-not-render",
        },
      }),
    ).toEqual({
      origin: "workspace",
      depth: 2,
      parent: { to: "/?view=settings", label: "设置" },
    });
    expect(
      readNavMeta({
        __larnessNav: {
          origin: "workspace",
          depth: 1,
          parent: { to: "https://evil.example", label: "外部" },
        },
      }),
    ).toEqual({ origin: "workspace", depth: 1 });
    expect(
      readNavMeta({
        __larnessNav: {
          origin: "workspace",
          depth: 1,
          parent: { to: "/", label: "x".repeat(33) },
        },
      }),
    ).toEqual({ origin: "workspace", depth: 1 });
  });

  it("builds push/replace metadata without elevating origin", () => {
    const direct = pushNavMeta(null, { to: "/?view=settings", label: "设置" });
    expect(direct).toEqual({
      origin: null,
      depth: 1,
      parent: { to: "/?view=settings", label: "设置" },
    });
    expect(readNavMeta(withNavMeta(undefined, direct))).toEqual(direct);
    const entry = pushNavMeta(createWorkspaceEntryMeta(), {
      to: "/?view=settings",
      label: "设置",
    });
    expect(entry).toMatchObject({ origin: "workspace", depth: 1 });
    expect(replaceNavMeta(entry)).toEqual(entry);
    expect(replaceNavMeta(null)).toEqual(createDirectMeta());
  });

  it("preserves unrelated safe state when writing metadata", () => {
    const state = withNavMeta({ __larnessOverlay: true, custom: 1 }, createWorkspaceEntryMeta());
    expect(state).toMatchObject({
      __larnessOverlay: true,
      custom: 1,
      __larnessNav: createWorkspaceEntryMeta(),
    });
  });

  it("computes workspace return delta only for in-app workspace origins", () => {
    expect(workspaceReturnDelta(null)).toBeNull();
    expect(workspaceReturnDelta(createDirectMeta())).toBeNull();
    expect(workspaceReturnDelta({ origin: "workspace", depth: 0 })).toBe(1);
    expect(workspaceReturnDelta({ origin: "workspace", depth: 2 })).toBe(3);
  });

  it("marks overlay guard entries", () => {
    const marked = withOverlayMarker({ __larnessNav: createWorkspaceEntryMeta() });
    expect(isOverlayState(marked)).toBe(true);
    expect(isOverlayState(null)).toBe(false);
    expect(withOverlayMarker(null)).toEqual({ __larnessOverlay: true });
  });
});
