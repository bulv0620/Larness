import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveDraft } from "@/features/files/actions";
import { useFileDraftStore } from "@/features/files/drafts";
import { FileLifecycle } from "@/features/files/FileLifecycle";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { DEFAULT_RESOURCE_LAYOUT, useResourceLayoutStore } from "@/stores/resourceLayoutStore";
import {
  DEFAULT_RESOURCE_WORKSPACE_STATE,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
import { ResourceWorkspace } from "./ResourceWorkspace";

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

const presence = vi.hoisted(() => ({ repository: true }));
vi.mock("@/features/git/useGitPresence", () => ({
  useGitPresence: () => ({
    available: true,
    repository: presence.repository,
    confirmedAbsent: !presence.repository,
  }),
}));
vi.mock("@/features/files/actions", () => ({
  openFile: vi.fn(),
  saveDraft: vi.fn(),
}));
vi.mock("@/features/files/useFileWatch", () => ({
  useFileWatch: () => "文件监听已连接",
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
vi.mock("@/components/sections/FileTreePanel", () => ({
  FileTreePanel: () => <div data-testid="fake-file-tree">tree</div>,
}));
vi.mock("@/features/windows/TerminalWindow", () => ({
  TerminalWindow: () => <div data-testid="fake-terminal-window" />,
}));
vi.mock("@/features/transfers/TransferWindow", () => ({
  TransferStatusBar: () => null,
  TransferWindow: () => <div>transfers</div>,
}));

function renderWorkspace(layout: "split" | "compact" | "narrow" | "mobile", visible = true) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <QueryClientProvider client={queryClient}>
        <ResourceWorkspace layout={layout} visible={visible} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  queryClient.clear();
  localStorage.clear();
  presence.repository = true;
  useNavigationStore.setState({
    projectId: "prj_a",
    sessionId: "ses_a",
    sidebarCollapsed: false,
  });
  useResourceLayoutStore.setState({ ...DEFAULT_RESOURCE_LAYOUT });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
  useFileDraftStore.setState({ drafts: {}, saving: {}, monitoring: {}, closeRequest: null });
  vi.mocked(saveDraft).mockReset();
});

describe("ResourceWorkspace desktop shell", () => {
  it("renders primary resource tabs and keeps all panels mounted", () => {
    renderWorkspace("split");
    const region = screen.getByLabelText("项目资源");
    expect(region).toBeVisible();
    const tabs = within(region).getAllByRole("tab");
    expect(tabs.map((tab) => tab.getAttribute("aria-label") ?? tab.textContent)).toEqual([
      "文件",
      "Git",
      "终端",
      "预览",
      "服务",
    ]);
    expect(within(region).getByRole("tab", { name: "文件" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    for (const id of ["files", "git", "terminal", "preview", "services"]) {
      expect(region.querySelector(`[data-testid="resource-panel-${id}"]`)).toBeInTheDocument();
    }
    expect(region.querySelector('[data-testid="resource-panel-files"]')).toBeVisible();
    expect(region.querySelector('[data-testid="resource-panel-git"]')).not.toBeVisible();

    fireEvent.click(within(region).getByRole("tab", { name: "终端" }));
    expect(within(region).getByRole("tab", { name: "终端" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(region.querySelector('[data-testid="resource-panel-terminal"]')).toBeVisible();
    expect(region.querySelector('[data-testid="resource-panel-files"]')).not.toBeVisible();
  });

  it("moves across the primary resource tabs with the keyboard", () => {
    renderWorkspace("split");
    const filesTab = screen.getByRole("tab", { name: "文件" });
    filesTab.focus();
    fireEvent.keyDown(filesTab, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Git" })).toHaveAttribute("aria-selected", "true");
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("git");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Git" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "服务" })).toHaveAttribute("aria-selected", "true");
  });

  it("hides inactive panels from assistive technology and pointer interaction", () => {
    renderWorkspace("split");
    const filesPanel = screen.getByTestId("resource-panel-files");
    const gitPanel = screen.getByTestId("resource-panel-git");
    expect(filesPanel).not.toHaveAttribute("inert");
    expect(gitPanel).toHaveAttribute("hidden");
    expect(gitPanel).toHaveAttribute("inert");
    expect(gitPanel).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(screen.getByRole("tab", { name: "终端" }));
    expect(filesPanel).toHaveAttribute("hidden");
    expect(filesPanel).toHaveAttribute("inert");
    expect(filesPanel).toHaveAttribute("aria-hidden", "true");
  });

  it("hides Git for non-repositories and falls back to files", () => {
    presence.repository = false;
    useResourceWorkspaceStore.setState({ activeTab: "git", initialized: true });
    renderWorkspace("split");
    const region = screen.getByLabelText("项目资源");
    expect(within(region).queryByRole("tab", { name: "Git" })).toBeNull();
    expect(within(region).getByRole("tab", { name: "文件" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("files");
  });

  it("keeps the workspace mounted but inert when hidden", () => {
    renderWorkspace("split", false);
    const region = screen.getByLabelText("项目资源");
    expect(region).toHaveAttribute("hidden");
    expect(region).toHaveAttribute("inert");
    expect(region).toHaveAttribute("aria-hidden", "true");
    expect(region.querySelector('[data-testid="resource-panel-files"]')).toBeInTheDocument();
  });

  it("toggles file tree visibility and workspace full width from the workspace header", () => {
    renderWorkspace("split");
    const treeToggle = screen.getByRole("button", { name: "隐藏文件树" });
    fireEvent.click(treeToggle);
    expect(useResourceLayoutStore.getState().treeVisible).toBe(false);
    expect(screen.getByRole("button", { name: "显示文件树" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "工作空间全宽" }));
    expect(useResourceLayoutStore.getState().workspaceExpanded).toBe(true);
    expect(screen.getByRole("button", { name: "返回分栏" })).toBeInTheDocument();
  });

  it("shows a back-to-conversation action in narrow layout", () => {
    useResourceWorkspaceStore.setState({ narrowView: "workspace" });
    renderWorkspace("narrow");
    fireEvent.click(screen.getByRole("button", { name: "返回对话" }));
    expect(useResourceWorkspaceStore.getState().narrowView).toBe("conversation");
  });

  it("derives the initial tab from the legacy active window once", () => {
    useWindowStore.getState().open({
      kind: "terminal",
      resourceId: "term_1",
      title: "shell",
      projectId: "prj_a",
      source: "project",
    });
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      activeTab: "files",
      initialized: false,
    });
    renderWorkspace("split");
    expect(
      within(screen.getByLabelText("项目资源")).getByRole("tab", { name: "终端" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("terminal");
  });
  it("restores git view and preview browser view from persisted scoped windows", () => {
    useWindowStore.getState().open({
      kind: "git-diff",
      resourceId: "diff:prj_a:a.txt",
      title: "a.txt",
      projectId: "prj_a",
      source: "project",
      git: { kind: "worktree", path: "a.txt", staged: false },
    });
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      activeTab: "files",
      initialized: false,
    });
    const view = renderWorkspace("split");
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("git");
    expect(useResourceWorkspaceStore.getState().gitView).toBe("diff");
    expect(useResourceWorkspaceStore.getState().centeredWorkspaceOpen).toBe(true);
    view.unmount();
    useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
    useWindowStore.getState().open({
      kind: "browser",
      resourceId: "browser:svc_1:/",
      title: "预览 web",
      projectId: "prj_a",
      source: "project",
      browser: { serviceId: "svc_1", path: "/" },
    });
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      activeTab: "files",
      initialized: false,
    });
    renderWorkspace("split");
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("preview");
    expect(useResourceWorkspaceStore.getState().previewView).toBe("browser");
  });
  it("moves desktop preview window tabs into the workspace header and keeps them switchable", () => {
    useWindowStore.getState().open({
      kind: "browser",
      resourceId: "browser:svc_a:/",
      title: "预览 alpha",
      projectId: "prj_a",
      source: "project",
      browser: { serviceId: "svc_a", path: "/", targetKind: "process" },
    });
    useWindowStore.getState().open({
      kind: "browser",
      resourceId: "browser:svc_b:/",
      title: "预览 beta",
      projectId: "prj_a",
      source: "project",
      browser: { serviceId: "svc_b", path: "/", targetKind: "process" },
    });
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      activeTab: "preview",
      previewView: "browser",
      initialized: true,
    });
    renderWorkspace("split");
    const region = screen.getByLabelText("项目资源");
    const header = region.querySelector(".res321-head");
    expect(header).not.toBeNull();
    if (!header) throw new Error("missing workspace header");
    const tabs = within(header as HTMLElement).getByRole("tablist", { name: "窗口 Tab" });
    expect(within(tabs).getByRole("tab", { name: /预览 alpha/ })).toBeVisible();
    expect(within(tabs).getByRole("tab", { name: /预览 beta/ })).toBeVisible();
    expect(
      region.querySelector('[data-testid="resource-panel-preview"] .res321-window-tabs'),
    ).toBeNull();
    const beta = useWindowStore
      .getState()
      .windows.flatMap((win) => win.tabs)
      .find((item) => item.title === "预览 beta");
    fireEvent.click(within(tabs).getByRole("tab", { name: /预览 alpha/ }));
    expect(useWindowStore.getState().windows[0]?.activeTabId).not.toBe(beta?.id);
  });

  it("routes a dirty file tab close through confirmation and keeps it on failure", async () => {
    useWindowStore.getState().open({
      kind: "files",
      resourceId: "/prj_a/a.txt",
      title: "a.txt",
      projectId: "prj_a",
      source: "project",
      file: { scope: { projectId: "prj_a" }, path: "a.txt" },
    });
    const win = useWindowStore.getState().windows[0];
    const tab = win?.tabs[0];
    if (!win || !tab) throw new Error("missing file window");
    useFileDraftStore.setState({
      drafts: { [tab.resourceId]: { text: "changed", baseVersion: "v1" } },
    });
    vi.mocked(saveDraft).mockRejectedValue(new Error("VERSION_CONFLICT"));
    render(
      <MemoryRouter initialEntries={["/"]}>
        <QueryClientProvider client={queryClient}>
          <ResourceWorkspace layout="split" visible />
          <FileLifecycle />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "关闭 a.txt" }));
    expect(await screen.findByText("未保存的文件")).toBeVisible();
    expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
    expect(useFileDraftStore.getState().closeRequest).toEqual({
      windowId: win.id,
      tabId: tab.id,
    });

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    await waitFor(() => expect(useFileDraftStore.getState().closeRequest).toBeNull());
    expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
    expect(useFileDraftStore.getState().drafts[tab.resourceId]?.text).toBe("changed");

    fireEvent.click(screen.getByRole("button", { name: "关闭 a.txt" }));
    fireEvent.click(await screen.findByRole("button", { name: "保存并关闭" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("本地草稿已保留");
    expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
    expect(useFileDraftStore.getState().drafts[tab.resourceId]?.text).toBe("changed");

    fireEvent.click(screen.getByRole("button", { name: "放弃改动" }));
    await waitFor(() => expect(useWindowStore.getState().windows).toHaveLength(0));
    expect(useFileDraftStore.getState().drafts[tab.resourceId]).toBeUndefined();
  });

  it("places multi-file tabs and the file action slot at the top of the editor pane", () => {
    useWindowStore.getState().open({
      kind: "files",
      resourceId: "/prj_a/a.txt",
      title: "a.txt",
      projectId: "prj_a",
      source: "project",
      file: { scope: { projectId: "prj_a" }, path: "a.txt" },
    });
    useWindowStore.getState().open({
      kind: "files",
      resourceId: "/prj_a/b.txt",
      title: "b.txt",
      projectId: "prj_a",
      source: "project",
      file: { scope: { projectId: "prj_a" }, path: "b.txt" },
    });
    renderWorkspace("split");
    const region = screen.getByLabelText("项目资源");
    const header = region.querySelector(".res321-head");
    expect(header).not.toBeNull();
    expect(within(header as HTMLElement).queryByRole("tablist", { name: "窗口 Tab" })).toBeNull();
    expect(header?.querySelector(".res321-head-file-actions")).toBeNull();
    const editorPane = region.querySelector<HTMLElement>(".res321-editor-pane");
    expect(editorPane).not.toBeNull();
    if (!editorPane) throw new Error("missing editor pane");
    const head = editorPane.querySelector(".res321-file-editor-head");
    expect(head).not.toBeNull();
    const tabs = within(editorPane).getByRole("tablist", { name: "窗口 Tab" });
    expect(tabs).toBeVisible();
    expect(within(tabs).getByRole("tab", { name: /a\.txt/ })).toBeVisible();
    expect(within(tabs).getByRole("tab", { name: /b\.txt/ })).toBeVisible();
    expect(head?.querySelector(".res321-head-file-actions")).toBeInTheDocument();
    const body = editorPane.querySelector(".res321-file-editor-body");
    expect(body).not.toBeNull();
    if (!head || !body) throw new Error("missing editor head or body");
    expect(head.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("closes a clean active file directly from its tab without a close request", () => {
    useWindowStore.getState().open({
      kind: "files",
      resourceId: "/prj_a/a.txt",
      title: "a.txt",
      projectId: "prj_a",
      source: "project",
      file: { scope: { projectId: "prj_a" }, path: "a.txt" },
    });
    renderWorkspace("split");
    fireEvent.click(screen.getByRole("button", { name: "关闭 a.txt" }));
    expect(useWindowStore.getState().windows).toHaveLength(0);
    expect(useFileDraftStore.getState().closeRequest).toBeNull();
  });
});

describe("ResourceWorkspace mobile full-screen page", () => {
  it("renders the mobile bar, bottom tab bar and returns to conversation", () => {
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      initialized: true,
      mobileWorkspaceOpen: true,
    });
    renderWorkspace("mobile");
    const region = screen.getByLabelText("项目资源");
    expect(within(region).getByRole("button", { name: "返回对话" })).toBeVisible();
    expect(within(region).getByRole("heading", { level: 1, name: "文件" })).toBeVisible();
    expect(within(region).getByText("Larness · 资源会话")).toBeVisible();
    const nav = within(region).getByRole("navigation", { name: "工作空间资源" });
    expect(within(nav).getAllByRole("tab")).toHaveLength(5);
    expect(within(nav).getByRole("tab", { name: "文件" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(nav).getByRole("tab", { name: "服务" }));
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("services");
    fireEvent.click(within(region).getByRole("button", { name: "返回对话" }));
    expect(useResourceWorkspaceStore.getState().mobileWorkspaceOpen).toBe(false);
  });

  it("opens the open-views sheet with file and view names plus helper description", () => {
    useWindowStore.getState().open({
      kind: "files",
      resourceId: "/prj_a/a.txt",
      title: "a.txt",
      projectId: "prj_a",
      source: "project",
      file: { scope: { projectId: "prj_a" }, path: "a.txt" },
    });
    useWindowStore.getState().open({
      kind: "terminal",
      resourceId: "term_1",
      title: "zsh",
      projectId: "prj_a",
      source: "project",
    });
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      initialized: true,
      mobileWorkspaceOpen: true,
    });
    renderWorkspace("mobile");
    fireEvent.click(screen.getByRole("button", { name: "已打开的视图" }));
    const dialog = screen.getByRole("dialog", { name: "已打开的视图" });
    expect(dialog).toHaveTextContent("隐藏视图不会终止终端、服务或任务");
    const fileRow = within(dialog).getByRole("button", { name: /a\.txt/ });
    expect(fileRow).toHaveTextContent("文件");
    expect(within(dialog).getByRole("button", { name: "Git 工作区" })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "终端 · zsh" })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "预览 · 已登记服务" })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "临时开发服务" })).toBeVisible();

    fireEvent.click(fileRow);
    expect(useResourceWorkspaceStore.getState().fileView).toBe("editor");
    expect(screen.queryByRole("dialog", { name: "已打开的视图" })).toBeNull();
  });

  it("closes mobile tabs through the unsaved request while keeping dirty drafts", async () => {
    useWindowStore.getState().open({
      kind: "files",
      resourceId: "/prj_a/a.txt",
      title: "a.txt",
      projectId: "prj_a",
      source: "project",
      file: { scope: { projectId: "prj_a" }, path: "a.txt" },
    });
    const win = useWindowStore.getState().windows[0];
    const tab = win?.tabs[0];
    if (!win || !tab) throw new Error("missing mobile file tab");
    useFileDraftStore.setState({
      drafts: { [tab.resourceId]: { text: "changed", baseVersion: "v1" } },
    });
    vi.mocked(saveDraft).mockRejectedValue(new Error("VERSION_CONFLICT"));
    useResourceWorkspaceStore.setState({
      ...DEFAULT_RESOURCE_WORKSPACE_STATE,
      initialized: true,
      mobileWorkspaceOpen: true,
      fileView: "editor",
    });
    render(
      <MemoryRouter initialEntries={["/"]}>
        <QueryClientProvider client={queryClient}>
          <ResourceWorkspace layout="mobile" visible />
          <FileLifecycle />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "关闭文件" }));
    expect(await screen.findByText("未保存的文件")).toBeVisible();
    expect(useFileDraftStore.getState().closeRequest).toEqual({ windowId: win.id, tabId: tab.id });
    expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "保存并关闭" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("本地草稿已保留");
    expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
    expect(useFileDraftStore.getState().drafts[tab.resourceId]?.text).toBe("changed");

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(await screen.findByTestId("fake-file-window")).toHaveTextContent("a.txt");
    expect(screen.getByRole("button", { name: "返回文件" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "关闭文件" }));
    fireEvent.click(await screen.findByRole("button", { name: "放弃改动" }));
    expect(useWindowStore.getState().windows).toHaveLength(0);
  });
});
