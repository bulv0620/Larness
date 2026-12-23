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
import { ResourceFilesPanel } from "./ResourceFilesPanel";

vi.mock("@/lib/queries", async (original) => ({
  ...(await original<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: {
      projects: [{ id: "prj_a", name: "alpha", git: true }],
      sessions: [{ id: "ses_a", title: "资源会话", projectId: "prj_a", workspaceKind: "project" }],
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
vi.mock("@/components/sections/FileTreePanel", () => ({
  FileTreePanel: ({
    onOpenTransfers,
    onOpenFile,
  }: {
    onOpenTransfers?: () => void;
    onOpenFile?: (path: string) => void;
  }) => (
    <div data-testid="fake-file-tree">
      <button type="button" onClick={() => onOpenFile?.("a.txt")}>
        树中打开 a.txt
      </button>
      <button type="button" onClick={() => onOpenTransfers?.()}>
        树中打开传输
      </button>
    </div>
  ),
}));
vi.mock("@/components/windows/WindowTabs", () => ({
  WindowTabs: ({ window }: { window: { tabs: Array<{ id: string; title: string }> } }) => (
    <div data-testid="fake-window-tabs">
      {window.tabs.map((tab) => (
        <span key={tab.id}>{tab.title}</span>
      ))}
    </div>
  ),
}));
vi.mock("@/features/windows/FileWindow", () => ({
  FileWindow: ({ tab }: { tab: { title: string } }) => (
    <div data-testid="fake-file-window">{tab.title}</div>
  ),
}));
vi.mock("@/features/transfers/TransferWindow", async (original) => ({
  ...(await original<typeof import("@/features/transfers/TransferWindow")>()),
  TransferWindow: () => <div data-testid="fake-transfers">transfers</div>,
}));

function openFiles() {
  const store = useWindowStore.getState();
  store.open({
    kind: "files",
    resourceId: "/prj_a/a.txt",
    title: "a.txt",
    projectId: "prj_a",
    source: "project",
    file: { scope: { projectId: "prj_a" }, path: "a.txt" },
  });
  store.open({
    kind: "files",
    resourceId: "/prj_a/b.txt",
    title: "b.txt",
    projectId: "prj_a",
    source: "project",
    file: { scope: { projectId: "prj_a" }, path: "b.txt" },
  });
}

function renderPanel(layout: "split" | "narrow" | "mobile" = "split", treeVisible = true) {
  return render(
    <QueryClientProvider client={queryClient}>
      <section data-testid="resource-panel-files">
        <ResourceFilesPanel layout={layout} treeVisible={treeVisible} visible />
      </section>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  queryClient.clear();
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE, initialized: true });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
  openFiles();
});

describe("ResourceFilesPanel", () => {
  it("shows the tree and active editor side by side without a second tab row on desktop", () => {
    renderPanel("split");
    const panel = screen.getByTestId("resource-panel-files");
    expect(within(panel).getByTestId("fake-file-tree")).toBeVisible();
    expect(within(panel).getByTestId("fake-file-window")).toHaveTextContent("b.txt");
    expect(within(panel).queryByTestId("fake-window-tabs")).toBeNull();
    expect(panel.querySelector(".res321-file-tabs-row")).toBeNull();
    expect(panel.querySelector("[data-file-tree-scroll]")).toBeInTheDocument();
  });

  it("keeps the tree mounted but hidden when treeVisible is false on desktop", () => {
    renderPanel("split", false);
    expect(screen.getByTestId("fake-file-tree")).toBeInTheDocument();
    expect(screen.getByTestId("fake-file-tree")).not.toBeVisible();
    expect(screen.getByTestId("fake-file-window")).toBeVisible();
  });

  it("shows the tree empty state without an open file", () => {
    useWindowStore.setState({ windows: [], focusedId: null });
    renderPanel("split");
    expect(screen.getByTestId("fake-file-tree")).toBeVisible();
    expect(screen.getByText("从文件树打开文件")).toBeVisible();
  });

  it("switches mobile between file list, editor and transfers subviews", () => {
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      initialized: true,
      fileView: "tree",
    });
    renderPanel("mobile");
    expect(screen.getByTestId("fake-file-tree")).toBeVisible();
    expect(screen.getByTestId("fake-file-window")).not.toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "树中打开 a.txt" }));
    expect(useResourceWorkspaceStore.getState().fileView).toBe("editor");
    expect(screen.getByTestId("fake-file-window")).toBeVisible();
    expect(screen.getByTestId("fake-file-tree")).not.toBeVisible();
    expect(screen.getByTestId("fake-window-tabs")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "返回文件" }));
    expect(useResourceWorkspaceStore.getState().fileView).toBe("tree");
    expect(screen.getByTestId("fake-file-tree")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "树中打开传输" }));
    expect(useResourceWorkspaceStore.getState().transfersOpen).toBe(true);
    expect(screen.getByTestId("fake-transfers")).toBeVisible();
    expect(screen.getByTestId("fake-file-tree")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "返回文件" }));
    expect(useResourceWorkspaceStore.getState().transfersOpen).toBe(false);
    expect(screen.getByTestId("fake-file-tree")).toBeVisible();
  });
});
