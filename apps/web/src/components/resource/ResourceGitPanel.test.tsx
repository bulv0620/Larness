import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { DEFAULT_RESOURCE_LAYOUT, useResourceLayoutStore } from "@/stores/resourceLayoutStore";
import {
  DEFAULT_RESOURCE_WORKSPACE_STATE,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
import { ResourceGitPanel } from "./ResourceGitPanel";

const snapshot = vi.hoisted(() => ({
  projectId: "prj_a" as string | null,
}));
vi.mock("@/lib/queries", async (original) => ({
  ...(await original<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: {
      projects: [
        { id: "prj_a", name: "alpha", git: true, branch: "main" },
        { id: "prj_plain", name: "plain", git: false, branch: null },
      ],
      sessions: [{ id: "ses_a", title: "资源会话", projectId: "prj_a" }],
      host: {
        cpuPercent: 0,
        memoryUsedBytes: 0,
        memoryTotalBytes: 0,
        diskUsedBytes: 0,
        diskTotalBytes: 0,
        sampledAt: 0,
      },
      services: [],
      terminals: [],
      gitChanges: [],
    },
    status: "ready",
  }),
}));
const activeCalls = vi.hoisted(() => ({
  changes: [] as boolean[],
  history: [] as boolean[],
  modes: [] as string[],
}));
vi.mock("@/components/sections/GitChangesPanel", () => ({
  GitChangesPanel: ({
    active,
    mode,
    layout,
  }: {
    active: boolean;
    mode?: string;
    layout?: string;
  }) => {
    const view = mode ?? "all";
    activeCalls.changes.push(active);
    activeCalls.modes.push(`${view}:${layout ?? "split"}`);
    return (
      <div data-testid={`fake-git-${view}`} data-active={active}>
        {view} changes
      </div>
    );
  },
}));
vi.mock("@/components/sections/GitHistoryPanel", () => ({
  GitHistoryPanel: ({ active }: { active: boolean }) => {
    activeCalls.history.push(active);
    return <div data-testid="fake-git-history">history</div>;
  },
}));
vi.mock("@/features/windows/DiffView", () => ({
  DiffView: ({ tab, layout }: { tab: { title: string }; layout?: string }) => (
    <div data-testid="fake-diff-view" data-layout={layout}>
      {tab.title}
    </div>
  ),
}));
vi.mock("@/features/git/useGitStatus", () => ({
  useGitStatus: () => ({
    data: {
      branch: "main",
      head: "a".repeat(40),
      upstream: "origin/main",
      ahead: 0,
      behind: 0,
      staged: [{ path: "staged.txt", origPath: null, status: "modified" }],
      unstaged: [{ path: "a.txt", origPath: null, status: "modified" }],
      untracked: [],
      conflicts: [],
      snapshotVersion: "snap",
    },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/features/git/GitBranchToolbar", () => ({
  GitBranchToolbar: ({ layout }: { layout: string }) => (
    <div data-testid="fake-branch-toolbar" data-layout={layout}>
      <button type="button" aria-label="管理分支">
        main
      </button>
      <span>↓0 ↑0</span>
    </div>
  ),
}));

function openDiff(path = "a.txt", commit?: string, staged = false) {
  useWindowStore.getState().open({
    kind: "git-diff",
    resourceId: commit ? `diff:prj_a:${commit}:${path}` : `diff:prj_a:${path}`,
    title: commit ? `${path} @ ${commit.slice(0, 7)}` : path,
    projectId: "prj_a",
    source: "project",
    git: commit
      ? { kind: "commit", path, commit, base: null, origPath: null }
      : { kind: "worktree", path, staged },
  });
}

function panelElement(): HTMLElement {
  const el = document.querySelector<HTMLElement>(".res321-git-panel");
  if (!el) throw new Error("missing git panel");
  return el;
}

function renderPanel(layout: "split" | "compact" | "mobile" = "split") {
  return render(
    <QueryClientProvider client={queryClient}>
      <section data-testid="resource-panel-git">
        <ResourceGitPanel layout={layout} active visible />
      </section>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  queryClient.clear();
  snapshot.projectId = "prj_a";
  activeCalls.changes = [];
  activeCalls.history = [];
  activeCalls.modes = [];
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
  useResourceLayoutStore.setState({ ...DEFAULT_RESOURCE_LAYOUT });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE, initialized: true });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
});

describe("ResourceGitPanel", () => {
  it("keeps grouped changes and history mounted and polls only the active segment", () => {
    renderPanel();
    const panel = screen.getByTestId("resource-panel-git");
    const tabs = within(panel).getAllByRole("tab");
    expect(tabs.map((tab) => tab.getAttribute("aria-label"))).toEqual(["更改", "历史"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveTextContent(/^更改$/);
    expect(tabs[1]).toHaveTextContent(/^历史$/);
    expect(screen.getByTestId("fake-git-all")).toBeVisible();
    expect(screen.queryByTestId("fake-git-staged")).toBeNull();
    expect(screen.getByTestId("fake-git-history")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(true);
    expect(activeCalls.history.at(-1)).toBe(false);
    expect(activeCalls.modes).toContain("all:split");

    fireEvent.click(tabs[1] as HTMLElement);
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("fake-git-history")).toBeVisible();
    expect(screen.getByTestId("fake-git-all")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(false);
    expect(activeCalls.history.at(-1)).toBe(true);

    fireEvent.click(tabs[0] as HTMLElement);
    expect(screen.getByTestId("fake-git-all")).toBeVisible();
    expect(screen.getByTestId("fake-git-history")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(true);
    expect(activeCalls.history.at(-1)).toBe(false);
  });

  it("shows the branch and sync above the mobile two-segment list", () => {
    renderPanel("mobile");
    const branch = screen.getByTestId("fake-branch-toolbar");
    expect(branch).toHaveAttribute("data-layout", "mobile");
    expect(branch).toHaveTextContent("↓0 ↑0");
    const tablist = screen.getByRole("tablist", { name: "Git 视图" });
    expect(within(tablist).getAllByRole("tab")).toHaveLength(2);
    expect(branch.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(activeCalls.modes).toContain("all:mobile");
  });

  it("shows the diff pane beside the Git list on desktop without a diff tab strip", () => {
    openDiff("a.txt");
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    expect(screen.getByTestId("fake-git-all")).toBeVisible();
    expect(screen.getByTestId("fake-diff-view")).toHaveTextContent("a.txt");
    expect(screen.getByTestId("fake-diff-view")).toHaveAttribute("data-layout", "desktop");
    expect(screen.queryByRole("tablist", { name: "窗口 Tab" })).toBeNull();
    // The desktop list stays visible beside the diff, so it keeps reading Git.
    expect(activeCalls.changes.at(-1)).toBe(true);
    expect(panelElement()).toHaveAttribute("data-diff-open", "true");
    const separator = screen.getByRole("separator", { name: "调整 Git 列表宽度" });
    const initial = Number(separator.getAttribute("aria-valuenow"));
    expect(initial).toBeGreaterThan(0);
    fireEvent.keyDown(separator, { key: "ArrowRight" });
    const resized = initial + 16;
    expect(useResourceLayoutStore.getState().gitListWidth).toBe(resized);
    const listPane = panelElement().querySelector<HTMLElement>(".res321-git-list-pane");
    expect(listPane).toHaveStyle({ width: `${resized}px` });
    fireEvent.doubleClick(separator);
    expect(useResourceLayoutStore.getState().gitListWidth).toBe(initial);
  });

  it("closes the displayed diff when switching to the other Git segment", () => {
    openDiff("a.txt");
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    const panel = screen.getByTestId("resource-panel-git");
    expect(screen.getByTestId("fake-diff-view")).toBeVisible();
    expect(panelElement()).toHaveAttribute("data-diff-open", "true");

    fireEvent.click(within(panel).getByRole("tab", { name: "历史" }));
    expect(screen.getByTestId("fake-git-history")).toBeVisible();
    expect(screen.queryByTestId("fake-diff-view")).toBeNull();
    expect(panelElement()).toHaveAttribute("data-diff-open", "false");

    fireEvent.click(within(panel).getByRole("tab", { name: "更改" }));
    expect(screen.getByTestId("fake-git-all")).toBeVisible();
    expect(screen.queryByTestId("fake-diff-view")).toBeNull();
  });

  it("keeps the diff when the active Git segment is clicked again", () => {
    openDiff("a.txt");
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    const panel = screen.getByTestId("resource-panel-git");
    fireEvent.click(within(panel).getByRole("tab", { name: "更改" }));
    expect(screen.getByTestId("fake-diff-view")).toBeVisible();
    expect(panelElement()).toHaveAttribute("data-diff-open", "true");
  });

  it("opens one Git diff at a time by replacing the previous diff target", () => {
    openDiff("a.txt");
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    expect(screen.getByTestId("fake-diff-view")).toHaveTextContent("a.txt");
    act(() => openDiff("b.txt"));
    expect(screen.getAllByTestId("fake-diff-view")).toHaveLength(1);
    expect(screen.getByTestId("fake-diff-view")).toHaveTextContent("b.txt");
    expect(useWindowStore.getState().windows).toHaveLength(1);
    expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
    expect(useWindowStore.getState().windows[0]?.tabs[0]?.title).toBe("b.txt");
  });

  it("switches mobile from diff back to the previous Git segment", () => {
    openDiff("a.txt");
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("mobile");
    const panel = screen.getByTestId("resource-panel-git");
    expect(screen.queryByRole("separator", { name: "调整 Git 列表宽度" })).toBeNull();
    expect(screen.getByTestId("fake-diff-view")).toBeVisible();
    expect(screen.getByTestId("fake-diff-view")).toHaveAttribute("data-layout", "mobile");
    expect(screen.getByLabelText("返回更改")).toBeVisible();
    expect(within(panel).getByText("文件差异")).toBeVisible();
    expect(screen.getByTestId("fake-git-all")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(false);
    expect(panelElement()).toHaveAttribute("data-diff-open", "true");

    fireEvent.click(within(panel).getByRole("button", { name: "返回更改" }));
    expect(useResourceWorkspaceStore.getState().gitView).toBe("list");
    expect(screen.getByTestId("fake-git-all")).toBeVisible();
    expect(screen.queryByTestId("fake-diff-view")).toBeNull();
  });

  it("keeps the changes return label for a diff from the staged group", () => {
    useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
    renderPanel("mobile");
    const panel = screen.getByTestId("resource-panel-git");
    act(() => {
      openDiff("staged.txt", undefined, true);
      useResourceWorkspaceStore.setState({ gitView: "diff" });
    });
    expect(within(panel).getByRole("button", { name: "返回更改" }).tagName).toBe("BUTTON");
    expect(screen.queryByLabelText("返回暂存区")).toBeNull();
  });

  it("falls back to the list when diff view has no active tab", () => {
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    expect(screen.getByTestId("fake-git-all")).toBeVisible();
    expect(screen.queryByTestId("fake-diff-view")).toBeNull();
    expect(panelElement()).toHaveAttribute("data-diff-open", "false");
  });
});
