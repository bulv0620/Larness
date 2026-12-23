import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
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
  staged: [] as boolean[],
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
    if (view === "staged") activeCalls.staged.push(active);
    else activeCalls.changes.push(active);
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
  DiffView: ({
    tab,
    layout,
    tabs,
  }: {
    tab: { title: string };
    layout?: string;
    tabs?: React.ReactNode;
  }) => (
    <div data-testid="fake-diff-view" data-layout={layout}>
      {tab.title}
      {tabs}
    </div>
  ),
}));
vi.mock("@/components/windows/WindowTabs", () => ({
  WindowTabs: ({ window }: { window: { tabs: Array<{ title: string }> } }) => (
    <div data-testid="fake-diff-tabs">{window.tabs.map((tab) => tab.title).join(",")}</div>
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
      <span>2 个文件</span>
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
  activeCalls.staged = [];
  activeCalls.history = [];
  activeCalls.modes = [];
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE, initialized: true });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
});

describe("ResourceGitPanel", () => {
  it("keeps changes, staged and history segments mounted and polls only the active segment", () => {
    renderPanel();
    const panel = screen.getByTestId("resource-panel-git");
    const tabs = within(panel).getAllByRole("tab");
    expect(tabs.map((tab) => tab.getAttribute("aria-label"))).toEqual(["更改", "暂存区", "历史"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(within(tabs[0] as HTMLElement).getByText("1")).toBeVisible();
    expect(screen.getByTestId("fake-git-worktree")).toBeVisible();
    expect(screen.getByTestId("fake-git-staged")).not.toBeVisible();
    expect(screen.getByTestId("fake-git-history")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(true);
    expect(activeCalls.staged.at(-1)).toBe(false);
    expect(activeCalls.history.at(-1)).toBe(false);
    expect(activeCalls.modes).toContain("worktree:split");
    expect(activeCalls.modes).toContain("staged:split");

    fireEvent.click(tabs[1] as HTMLElement);
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("fake-git-staged")).toBeVisible();
    expect(screen.getByTestId("fake-git-worktree")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(false);
    expect(activeCalls.staged.at(-1)).toBe(true);

    fireEvent.click(tabs[2] as HTMLElement);
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("fake-git-history")).toBeVisible();
    expect(screen.getByTestId("fake-git-worktree")).not.toBeVisible();
    expect(screen.getByTestId("fake-git-staged")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(false);
    expect(activeCalls.staged.at(-1)).toBe(false);
    expect(activeCalls.history.at(-1)).toBe(true);
  });

  it("shows the branch and stats above the mobile segments and flat list", () => {
    renderPanel("mobile");
    const branch = screen.getByTestId("fake-branch-toolbar");
    expect(branch).toHaveAttribute("data-layout", "mobile");
    expect(branch).toHaveTextContent("2 个文件");
    const tablist = screen.getByRole("tablist", { name: "Git 视图" });
    expect(branch.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(activeCalls.modes).toContain("worktree:mobile");
    expect(activeCalls.modes).toContain("staged:mobile");
  });

  it("shows the diff pane beside the Git list on desktop and keeps tabs in the diff header", () => {
    openDiff("a.txt");
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    expect(screen.getByTestId("fake-git-worktree")).toBeVisible();
    expect(screen.getByTestId("fake-diff-tabs")).toHaveTextContent("a.txt");
    expect(screen.getByTestId("fake-diff-view")).toHaveTextContent("a.txt");
    expect(screen.getByTestId("fake-diff-view")).toHaveAttribute("data-layout", "desktop");
    // The desktop list stays visible beside the diff, so it keeps reading Git.
    expect(activeCalls.changes.at(-1)).toBe(true);
    expect(panelElement()).toHaveAttribute("data-diff-open", "true");
  });

  it("switches mobile from diff back to the previous Git segment", () => {
    openDiff("a.txt");
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("mobile");
    const panel = screen.getByTestId("resource-panel-git");
    expect(screen.getByTestId("fake-diff-view")).toBeVisible();
    expect(screen.getByTestId("fake-diff-view")).toHaveAttribute("data-layout", "mobile");
    expect(screen.getByLabelText("返回更改")).toBeVisible();
    expect(within(panel).getByText("文件差异")).toBeVisible();
    expect(screen.getByTestId("fake-git-worktree")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(false);
    expect(panelElement()).toHaveAttribute("data-diff-open", "true");

    fireEvent.click(within(panel).getByRole("button", { name: "返回更改" }));
    expect(useResourceWorkspaceStore.getState().gitView).toBe("list");
    expect(screen.getByTestId("fake-git-worktree")).toBeVisible();
    expect(screen.queryByTestId("fake-diff-view")).toBeNull();
  });

  it("uses the staged return label when returning from a staged diff", () => {
    useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
    renderPanel("mobile");
    const panel = screen.getByTestId("resource-panel-git");
    fireEvent.click(within(panel).getByRole("tab", { name: "暂存区" }));
    act(() => {
      openDiff("staged.txt", undefined, true);
      useResourceWorkspaceStore.setState({ gitView: "diff" });
    });
    expect(screen.getByLabelText("返回暂存区").tagName).toBe("BUTTON");
  });

  it("falls back to the list when diff view has no active tab", () => {
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    expect(screen.getByTestId("fake-git-worktree")).toBeVisible();
    expect(screen.queryByTestId("fake-diff-view")).toBeNull();
    expect(panelElement()).toHaveAttribute("data-diff-open", "false");
  });
});
