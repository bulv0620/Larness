import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  DEFAULT_RESOURCE_WORKSPACE_STATE,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
import { ResourceGitPanel } from "./ResourceGitPanel";

vi.mock("@/lib/queries", async (original) => ({
  ...(await original<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: {
      projects: [{ id: "prj_a", name: "alpha", git: true }],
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
const activeCalls = vi.hoisted(() => ({ changes: [] as boolean[], history: [] as boolean[] }));
vi.mock("@/components/sections/GitChangesPanel", () => ({
  GitChangesPanel: ({ active }: { active: boolean }) => {
    activeCalls.changes.push(active);
    return <div data-testid="fake-git-changes">changes</div>;
  },
}));
vi.mock("@/components/sections/GitHistoryPanel", () => ({
  GitHistoryPanel: ({ active }: { active: boolean }) => {
    activeCalls.history.push(active);
    return <div data-testid="fake-git-history">history</div>;
  },
}));
vi.mock("@/features/windows/DiffView", () => ({
  DiffView: ({ tab }: { tab: { title: string } }) => (
    <div data-testid="fake-diff-view">{tab.title}</div>
  ),
}));
vi.mock("@/components/windows/WindowTabs", () => ({
  WindowTabs: ({ window }: { window: { tabs: Array<{ title: string }> } }) => (
    <div data-testid="fake-diff-tabs">{window.tabs.map((tab) => tab.title).join(",")}</div>
  ),
}));

function openDiff(path = "a.txt", commit?: string) {
  useWindowStore.getState().open({
    kind: "git-diff",
    resourceId: commit ? `diff:prj_a:${commit}:${path}` : `diff:prj_a:${path}`,
    title: commit ? `${path} @ ${commit.slice(0, 7)}` : path,
    projectId: "prj_a",
    source: "project",
    git: commit
      ? { kind: "commit", path, commit, base: null, origPath: null }
      : { kind: "worktree", path, staged: false },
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
  activeCalls.changes = [];
  activeCalls.history = [];
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE, initialized: true });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
});

describe("ResourceGitPanel", () => {
  it("keeps both segments mounted and polls only the active segment", () => {
    renderPanel();
    const panel = screen.getByTestId("resource-panel-git");
    const tabs = within(panel).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["更改", "历史"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("fake-git-changes")).toBeVisible();
    expect(screen.getByTestId("fake-git-history")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(true);
    expect(activeCalls.history.at(-1)).toBe(false);

    fireEvent.click(tabs[1] as HTMLElement);
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("fake-git-history")).toBeVisible();
    expect(screen.getByTestId("fake-git-changes")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(false);
    expect(activeCalls.history.at(-1)).toBe(true);
  });

  it("shows the diff pane beside the Git list on desktop and keeps tabs", () => {
    openDiff("a.txt");
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    expect(screen.getByTestId("fake-git-changes")).toBeVisible();
    expect(screen.getByTestId("fake-diff-tabs")).toHaveTextContent("a.txt");
    expect(screen.getByTestId("fake-diff-view")).toHaveTextContent("a.txt");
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
    expect(screen.getByTestId("fake-git-changes")).not.toBeVisible();
    expect(activeCalls.changes.at(-1)).toBe(false);

    fireEvent.click(within(panel).getByRole("button", { name: "返回更改" }));
    expect(useResourceWorkspaceStore.getState().gitView).toBe("list");
    expect(screen.getByTestId("fake-git-changes")).toBeVisible();
    expect(screen.queryByTestId("fake-diff-view")).toBeNull();
  });

  it("falls back to the list when diff view has no active tab", () => {
    useResourceWorkspaceStore.setState({ gitView: "diff" });
    renderPanel("split");
    expect(screen.getByTestId("fake-git-changes")).toBeVisible();
    expect(screen.queryByTestId("fake-diff-view")).toBeNull();
    expect(panelElement()).toHaveAttribute("data-diff-open", "false");
  });
});
