import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFileDraftStore } from "@/features/files/drafts";
import { useTransferStore } from "@/features/transfers/store";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { DEFAULT_RESOURCE_LAYOUT, useResourceLayoutStore } from "@/stores/resourceLayoutStore";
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
    openFiles,
  }: {
    onOpenTransfers?: () => void;
    onOpenFile?: (path: string) => void;
    openFiles?: ReactNode;
  }) => (
    <div data-testid="fake-file-tree">
      {openFiles}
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
  FileWindow: ({
    tab,
    mobile,
    onBack,
    onClose,
  }: {
    tab: { title: string };
    mobile?: boolean;
    onBack?: () => void;
    onClose?: () => void;
  }) => (
    <div data-testid="fake-file-window">
      {tab.title}
      {mobile ? (
        <>
          <button type="button" onClick={() => onBack?.()}>
            返回文件
          </button>
          <button type="button" onClick={() => onClose?.()}>
            关闭文件
          </button>
        </>
      ) : null}
    </div>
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

function renderPanel(
  layout: "split" | "narrow" | "mobile" = "split",
  treeVisible = true,
  onFileHeaderSlot?: (element: HTMLDivElement | null) => void,
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <section data-testid="resource-panel-files">
        <ResourceFilesPanel
          layout={layout}
          treeVisible={treeVisible}
          visible
          onFileHeaderSlot={onFileHeaderSlot}
        />
      </section>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  queryClient.clear();
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
  useResourceLayoutStore.setState({ ...DEFAULT_RESOURCE_LAYOUT });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE, initialized: true });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
  useFileDraftStore.setState({ drafts: {}, saving: {}, monitoring: {}, closeRequest: null });
  useTransferStore.setState({ transfers: [] });
  openFiles();
});

describe("ResourceFilesPanel", () => {
  it("moves the desktop file tabs and their action slot to the top of the editor pane", () => {
    const slot = vi.fn();
    renderPanel("split", true, slot);
    const panel = screen.getByTestId("resource-panel-files");
    expect(within(panel).getByTestId("fake-file-tree")).toBeVisible();
    expect(within(panel).getByTestId("fake-file-window")).toHaveTextContent("b.txt");
    const tabs = within(panel).getByTestId("fake-window-tabs");
    expect(tabs).toBeVisible();
    expect(tabs).toHaveTextContent("a.txt");
    expect(tabs).toHaveTextContent("b.txt");
    const head = panel.querySelector<HTMLElement>(".res321-file-editor-head");
    expect(head).not.toBeNull();
    expect(head?.contains(tabs)).toBe(true);
    expect(head?.querySelector(".res321-head-file-actions")).toBeInTheDocument();
    const body = panel.querySelector<HTMLElement>(".res321-file-editor-body");
    expect(body).not.toBeNull();
    if (!head || !body) throw new Error("missing editor chrome");
    expect(head.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(slot).toHaveBeenCalledWith(expect.any(HTMLDivElement));
    expect(within(panel).queryByTestId("open-files-strip")).toBeNull();
    expect(panel.querySelector("[data-file-tree-scroll]")).toBeInTheDocument();
  });

  it("resizes the desktop file tree with the splitter and keeps mobile full width", () => {
    const view = renderPanel("split");
    const separator = screen.getByRole("separator", { name: "调整文件树宽度" });
    const initial = Number(separator.getAttribute("aria-valuenow"));
    expect(initial).toBeGreaterThan(0);
    fireEvent.keyDown(separator, { key: "ArrowRight" });
    const resized = initial + 16;
    expect(useResourceLayoutStore.getState().fileTreeWidth).toBe(resized);
    const pane = view.container.querySelector<HTMLElement>(".res321-tree-pane");
    expect(pane).toHaveStyle({ width: `${resized}px` });
    fireEvent.doubleClick(separator);
    expect(useResourceLayoutStore.getState().fileTreeWidth).toBe(initial);
    view.unmount();

    renderPanel("mobile");
    expect(screen.queryByRole("separator", { name: "调整文件树宽度" })).toBeNull();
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
    expect(screen.getByText("从文件树打开文件").closest("[data-empty-state]")).not.toBeNull();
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
    const strip = screen.getByTestId("open-files-strip");
    expect(strip).toHaveTextContent("已打开");
    expect(within(strip).getByRole("button", { name: "切换到 a.txt" })).toBeVisible();
    expect(within(strip).getByRole("button", { name: "切换到 b.txt" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "树中打开 a.txt" }));
    expect(useResourceWorkspaceStore.getState().fileView).toBe("editor");
    expect(screen.getByTestId("fake-file-window")).toBeVisible();
    expect(screen.getByTestId("fake-file-tree")).not.toBeVisible();
    expect(screen.getByTestId("open-files-strip")).toBeVisible();
    expect(screen.queryByTestId("fake-window-tabs")).toBeNull();

    fireEvent.click(within(strip).getByRole("button", { name: "切换到 b.txt" }));
    expect(screen.getByTestId("fake-file-window")).toHaveTextContent("b.txt");

    fireEvent.click(screen.getByRole("button", { name: "返回文件" }));
    expect(useResourceWorkspaceStore.getState().fileView).toBe("tree");
    expect(screen.getByTestId("fake-file-tree")).toBeVisible();
    expect(screen.getByTestId("open-files-strip")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "树中打开传输" }));
    expect(useResourceWorkspaceStore.getState().transfersOpen).toBe(true);
    expect(screen.getByTestId("fake-transfers")).toBeVisible();
    expect(screen.getByTestId("fake-file-tree")).not.toBeVisible();
    expect(screen.queryByTestId("open-files-strip")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "返回文件" }));
    expect(useResourceWorkspaceStore.getState().transfersOpen).toBe(false);
    expect(screen.getByTestId("fake-file-tree")).toBeVisible();
    expect(screen.getByTestId("open-files-strip")).toBeVisible();
  });

  it("keeps mobile opened files, dirty marker, scroll position and selection after returning to the list", () => {
    const panel = renderPanel("mobile");
    const scroller = panel.container.querySelector<HTMLElement>("[data-file-tree-scroll]");
    if (!scroller) throw new Error("missing tree scroll container");
    scroller.scrollTop = 137;
    useFileDraftStore.setState({
      drafts: { "/prj_a/b.txt": { text: "local change", baseVersion: "v1" } },
    });

    fireEvent.click(screen.getByRole("button", { name: "树中打开 a.txt" }));
    expect(screen.getByTestId("fake-file-tree")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "返回文件" }));

    expect(screen.getByTestId("fake-file-tree")).toBeVisible();
    expect(screen.getByTestId("fake-file-tree")).toBeInTheDocument();
    expect(scroller.scrollTop).toBe(137);
    const strip = screen.getByTestId("open-files-strip");
    expect(within(strip).getByRole("button", { name: "切换到 b.txt，未保存" })).toBeVisible();
  });

  it("routes mobile dirty tab closes through the unsaved request and closes clean tabs", () => {
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      initialized: true,
      fileView: "editor",
    });
    renderPanel("mobile");
    const win = useWindowStore.getState().windows[0];
    const bTab = win?.tabs.find((tab) => tab.title === "b.txt");
    if (!win || !bTab) throw new Error("missing file window");
    expect(screen.getByTestId("fake-file-window")).toHaveTextContent("b.txt");

    // Clean active tab closes immediately; the remaining file takes over.
    fireEvent.click(screen.getByRole("button", { name: "关闭文件" }));
    expect(useWindowStore.getState().windows[0]?.tabs.map((tab) => tab.title)).toEqual(["a.txt"]);
    expect(screen.getByTestId("fake-file-window")).toHaveTextContent("a.txt");

    const current = useWindowStore.getState().windows[0];
    const aTab = current?.tabs[0];
    if (!current || !aTab) throw new Error("missing remaining file");
    useFileDraftStore.setState({
      drafts: { [aTab.resourceId]: { text: "local change", baseVersion: "v1" } },
    });
    fireEvent.click(screen.getByRole("button", { name: "关闭文件" }));
    expect(useFileDraftStore.getState().closeRequest).toEqual({
      windowId: current.id,
      tabId: aTab.id,
    });
    expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
  });

  it("moves the mobile transfer clear action to the subhead and keeps opened files across transfers", () => {
    const transfer = {
      id: "tr_done",
      direction: "download" as const,
      scope: { projectId: "prj_a" },
      path: "a.txt",
      name: "a.txt",
      size: 4,
      loaded: 4,
      status: "done" as const,
      error: null,
      currentVersion: null,
      startedAt: 0,
      finishedAt: 1,
    };
    useTransferStore.setState({
      transfers: [
        transfer,
        {
          ...transfer,
          id: "tr_running",
          name: "b.txt",
          path: "b.txt",
          status: "running",
          loaded: 2,
        },
      ],
    });
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      initialized: true,
      transfersOpen: true,
    });
    renderPanel("mobile");
    const transfers = screen.getByTestId("fake-transfers").closest(".res321-transfers-pane");
    if (!transfers) throw new Error("missing transfers pane");
    expect(within(transfers as HTMLElement).getByText("传输")).toBeVisible();
    fireEvent.click(within(transfers as HTMLElement).getByRole("button", { name: "清除已完成" }));
    expect(useTransferStore.getState().transfers.map((item) => item.id)).toEqual(["tr_running"]);

    fireEvent.click(within(transfers as HTMLElement).getByRole("button", { name: "返回文件" }));
    expect(screen.getByTestId("fake-file-tree")).toBeVisible();
    expect(within(screen.getByTestId("open-files-strip")).getAllByRole("button")).toHaveLength(2);
  });
});
