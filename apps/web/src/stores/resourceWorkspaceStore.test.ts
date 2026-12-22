import { beforeEach, describe, expect, it } from "vitest";
import type { ManagedWindow, WindowTab } from "@/lib/windowTypes";
import {
  deriveInitialResourceTab,
  resourceTabForWindowKind,
  useResourceWorkspaceStore,
  DEFAULT_RESOURCE_WORKSPACE_STATE,
} from "./resourceWorkspaceStore";

function tab(partial: Partial<WindowTab> & Pick<WindowTab, "id" | "kind">): WindowTab {
  return {
    resourceId: partial.id,
    title: partial.id,
    projectId: "prj_a",
    sourceSessionId: null,
    originType: "project",
    ...partial,
  };
}

function win(id: string, tabs: WindowTab[], minimized = false): ManagedWindow {
  return {
    id,
    tabs,
    activeTabId: tabs[0]?.id ?? null,
    filter: { mode: "all" },
    x: 0,
    y: 0,
    width: 800,
    height: 600,
    z: 10,
    minimized,
    maximized: false,
    pinned: false,
    restore: null,
  };
}

beforeEach(() => {
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE });
});

describe("resourceTabForWindowKind", () => {
  it("maps every window kind to a primary resource tab", () => {
    expect(resourceTabForWindowKind("files")).toBe("files");
    expect(resourceTabForWindowKind("transfers")).toBe("files");
    expect(resourceTabForWindowKind("git-diff")).toBe("git");
    expect(resourceTabForWindowKind("terminal")).toBe("terminal");
    expect(resourceTabForWindowKind("browser")).toBe("preview");
    expect(resourceTabForWindowKind("services")).toBe("services");
  });
});

describe("deriveInitialResourceTab", () => {
  it("uses the focused window kind when it belongs to the active scope", () => {
    const windows = [
      win("w-files", [tab({ id: "f", kind: "files" })], true),
      win("w-term", [tab({ id: "t", kind: "terminal", resourceId: "term_1" })]),
    ];
    expect(deriveInitialResourceTab(windows, "w-term", "project:prj_a")).toBe("terminal");
    expect(deriveInitialResourceTab(windows, "w-files", "project:prj_a")).toBe("files");
  });

  it("ignores windows from another scope and falls back to the first scoped kind", () => {
    const windows = [
      win("w-other", [tab({ id: "b", kind: "browser", projectId: "prj_b" })]),
      win("w-git", [
        tab({
          id: "d",
          kind: "git-diff",
          git: { kind: "worktree", path: "a.txt", staged: false },
        }),
      ]),
    ];
    expect(deriveInitialResourceTab(windows, "w-other", "project:prj_a")).toBe("git");
    expect(deriveInitialResourceTab(windows, null, "project:prj_a")).toBe("git");
  });

  it("returns files for empty or invalid windows", () => {
    expect(deriveInitialResourceTab([], null, "project:prj_a")).toBe("files");
    expect(
      deriveInitialResourceTab(
        [win("empty", []), win("bad", [tab({ id: "x", kind: "transfers" })])],
        "empty",
        "project:prj_a",
      ),
    ).toBe("files");
  });
});

describe("useResourceWorkspaceStore", () => {
  it("tracks active tab and responsive view state without persistence", () => {
    const store = useResourceWorkspaceStore.getState();
    store.setActiveTab("git");
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("git");
    store.revealTab("terminal");
    expect(useResourceWorkspaceStore.getState()).toMatchObject({
      activeTab: "terminal",
      narrowView: "workspace",
    });
    store.openMobileWorkspace("preview");
    expect(useResourceWorkspaceStore.getState()).toMatchObject({
      activeTab: "preview",
      mobileWorkspaceOpen: true,
    });
    store.closeMobileWorkspace();
    expect(useResourceWorkspaceStore.getState().mobileWorkspaceOpen).toBe(false);
    store.setNarrowView("conversation");
    expect(useResourceWorkspaceStore.getState().narrowView).toBe("conversation");
    store.openTransfers();
    expect(useResourceWorkspaceStore.getState()).toMatchObject({
      activeTab: "files",
      transfersOpen: true,
    });
    store.closeTransfers();
    expect(useResourceWorkspaceStore.getState().transfersOpen).toBe(false);
    store.setFileView("editor");
    store.setGitView("diff");
    store.setPreviewView("browser");
    expect(useResourceWorkspaceStore.getState()).toMatchObject({
      fileView: "editor",
      gitView: "diff",
      previewView: "browser",
    });
    expect(localStorage.length).toBe(0);
  });
});
