import type { GatewaySnapshot, SessionSummary } from "@larness/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";
import { ProjectSidebar } from "./ProjectSidebar";

const mocks = vi.hoisted(() => ({
  snapshot: {} as GatewaySnapshot,
  serverHost: null as null | { hostname: string; platform: string; arch: string },
  reorderProjects: vi.fn(async () => undefined),
  getJobsSummary: vi.fn(async () => ({
    total: 0,
    enabled: 0,
    running: 0,
    failedLast24h: 0,
  })),
}));

vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({ data: mocks.snapshot }),
}));

vi.mock("@/lib/useServerHost", () => ({
  useServerHost: () => mocks.serverHost,
}));

vi.mock("@/lib/workspaceApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/workspaceApi")>();
  return { ...actual, reorderProjects: mocks.reorderProjects };
});

vi.mock("@/features/auth/useAuth", () => ({
  useLogout: () => vi.fn(),
}));

vi.mock("@/features/jobs/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/jobs/api")>();
  return { ...actual, getJobsSummary: mocks.getJobsSummary };
});

vi.mock("@/features/projects/ProjectDialog", () => ({ ProjectDialog: () => null }));
vi.mock("@/features/projects/RenameProjectDialog", () => ({ RenameProjectDialog: () => null }));
vi.mock("@/features/chat/RenameSessionDialog", () => ({ RenameSessionDialog: () => null }));

function sidebarSnapshot(): GatewaySnapshot {
  return {
    projects: [
      {
        id: "prj_default",
        kind: "default",
        name: "默认工作区",
        rootPath: "/tmp/default",
        branch: null,
        git: false,
        accent: "#0A84FF",
        runningTerminals: 0,
      },
      {
        id: "prj_alpha",
        name: "Alpha",
        rootPath: "/tmp/alpha",
        branch: "main",
        git: true,
        accent: "#FF9F0A",
        runningTerminals: 0,
      },
      {
        id: "prj_beta",
        name: "Beta",
        rootPath: "/tmp/beta",
        branch: null,
        git: false,
        accent: "#30D158",
        runningTerminals: 1,
      },
    ],
    sessions: [],
    models: [],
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
  };
}

function sidebarSessions(count: number): SessionSummary[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `ses_${index + 1}`,
    projectId: null,
    workspaceKind: "default",
    title: `侧栏会话 ${index + 1}`,
    status: "idle",
    updatedAt: 1_000 + index,
  }));
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="sidebar-url">{`${location.pathname}${location.search}`}</output>;
}

function renderSidebar(options: { collapsed?: boolean } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ProjectSidebar collapsed={options.collapsed} />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ProjectSidebar server host identity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.snapshot = sidebarSnapshot();
    mocks.serverHost = null;
    useNavigationStore.setState({
      projectId: null,
      sessionId: "",
      draftSession: null,
      expandedProjects: {},
    });
  });

  it("shows the prettified server hostname and platform instead of the fixed operator label", () => {
    mocks.serverHost = { hostname: "bulvs-MacBook-Pro.local", platform: "macos", arch: "arm64" };
    renderSidebar();

    const name = screen.getByTestId("server-host-name");
    expect(name).toHaveTextContent("bulvs MacBook Pro");
    expect(name).toHaveAttribute("title", "bulvs-MacBook-Pro.local");
    expect(screen.getByTestId("server-host-platform")).toHaveTextContent("macOS · arm64");
    expect(screen.getByTestId("server-host-avatar")).toHaveTextContent("B");
    expect(screen.queryByText("bulv")).toBeNull();
    expect(screen.queryByText("本机操作者")).toBeNull();
    expect(screen.queryByTestId("server-host-online")).toBeNull();
  });

  it("falls back to a neutral label without a platform line when the host is unavailable", () => {
    renderSidebar();

    expect(screen.getByTestId("server-host-name")).toHaveTextContent("Larness 主机");
    expect(screen.getByTestId("server-host-avatar")).toHaveTextContent("L");
    expect(screen.queryByTestId("server-host-platform")).toBeNull();
    expect(screen.getByRole("button", { name: "默认工作区" })).toBeVisible();
  });

  it("keeps a long hostname on one line and exposes the raw value in the title", () => {
    const raw = `${"a".repeat(60)}.local`;
    mocks.serverHost = { hostname: raw, platform: "linux", arch: "x64" };
    renderSidebar();

    const name = screen.getByTestId("server-host-name");
    expect(name).toHaveAttribute("title", raw);
    expect(name.textContent?.endsWith("…")).toBe(true);
    expect(name).toHaveClass("truncate");
  });
});

describe("ProjectSidebar project ordering", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.snapshot = sidebarSnapshot();
    useNavigationStore.setState({
      projectId: null,
      sessionId: "",
      draftSession: null,
      expandedProjects: {},
    });
  });

  it("only creates a default workspace session from the plus button, not the project row", () => {
    renderSidebar();
    const defaultProject = screen.getByRole("button", { name: "默认工作区" });

    fireEvent.click(defaultProject);

    expect(useNavigationStore.getState().sessionId).toBe("");
    expect(useNavigationStore.getState().draftSession).toBeNull();
    expect(defaultProject).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: "在 默认工作区 中新建会话" }));

    expect(useNavigationStore.getState().sessionId).toMatch(/^draft_/);
    expect(useNavigationStore.getState().draftSession?.projectId).toBeNull();
  });

  it("removes the project chevron while keeping click and keyboard expand/collapse", async () => {
    const view = renderSidebar();
    const alpha = screen.getByRole("button", { name: "Alpha" });
    expect(alpha.querySelector(".ws321-project-chev")).toBeNull();
    expect(view.container.querySelectorAll(".ws321-project-chev")).toHaveLength(0);
    expect(alpha).toHaveAttribute("aria-expanded", "true");

    const user = userEvent.setup();
    alpha.focus();
    await user.keyboard("{Enter}");
    expect(alpha).toHaveAttribute("aria-expanded", "false");
    await user.keyboard(" ");
    expect(alpha).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Enter}");
    expect(alpha).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(alpha);
    expect(alpha).toHaveAttribute("aria-expanded", "true");
  });

  it("expands a collapsed project when starting a session from its plus button", () => {
    renderSidebar();
    const alpha = screen.getByRole("button", { name: "Alpha" });
    fireEvent.click(alpha);
    expect(alpha).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: "在 Alpha 中新建会话" }));

    expect(useNavigationStore.getState().draftSession?.projectId).toBe("prj_alpha");
    expect(alpha).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /新会话/ })).toBeVisible();
  });

  it("expands the current project from the new session button", () => {
    renderSidebar();
    const defaultProject = screen.getByRole("button", { name: "默认工作区" });
    fireEvent.click(defaultProject);
    expect(defaultProject).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: "新建对话" }));

    expect(useNavigationStore.getState().sessionId).toMatch(/^draft_/);
    expect(defaultProject).toHaveAttribute("aria-expanded", "true");
  });

  it("shows git and running-terminal indicators instead of git text", async () => {
    const first = renderSidebar();
    const alpha = screen.getByRole("button", { name: "Alpha" });
    const beta = screen.getByRole("button", { name: "Beta" });
    const defaultProject = screen.getByRole("button", { name: "默认工作区" });

    expect(within(alpha).getByTestId("project-git-indicator")).toHaveAttribute(
      "title",
      "Git · main",
    );
    expect(within(alpha).queryByTestId("project-terminal-indicator")).toBeNull();
    expect(within(beta).getByTestId("project-terminal-indicator")).toHaveAttribute(
      "title",
      "1 个运行中的终端",
    );
    expect(within(beta).queryByTestId("project-git-indicator")).toBeNull();
    expect(within(defaultProject).queryByTestId("project-terminal-indicator")).toBeNull();
    expect(within(defaultProject).queryByTestId("project-git-indicator")).toBeNull();
    expect(screen.queryByText("no git")).toBeNull();

    first.unmount();
    mocks.snapshot = sidebarSnapshot();
    const withTerminal = mocks.snapshot.projects[1];
    if (withTerminal) withTerminal.runningTerminals = 1;
    renderSidebar();
    const alphaWithTerminal = screen.getAllByRole("button", { name: "Alpha" }).at(-1);
    if (!alphaWithTerminal) throw new Error("Expected Alpha project");
    expect(
      within(alphaWithTerminal)
        .getAllByTestId(/project-(terminal|git)-indicator/)
        .map((element) => element.dataset.testid),
    ).toEqual(["project-terminal-indicator", "project-git-indicator"]);
  });

  it("moves a project to the end by dragging the project itself", async () => {
    renderSidebar();
    const project = screen.getByRole("button", { name: "Alpha" });
    const beta = screen.getByRole("button", { name: "Beta" });
    const defaultProject = screen.getByRole("button", { name: "默认工作区" });

    fireEvent.pointerDown(project, { pointerId: 1, button: 0, clientY: 10 });
    fireEvent.pointerMove(project, { pointerId: 1, clientY: 120 });

    expect(project).toHaveAttribute("aria-expanded", "false");
    expect(beta).toHaveAttribute("aria-expanded", "false");
    expect(defaultProject).toHaveAttribute("aria-expanded", "false");

    fireEvent.pointerUp(project, { pointerId: 1, clientY: 120 });
    fireEvent.click(project);

    expect(project).toHaveAttribute("aria-expanded", "true");
    expect(beta).toHaveAttribute("aria-expanded", "true");
    expect(defaultProject).toHaveAttribute("aria-expanded", "true");
    await waitFor(() =>
      expect(mocks.reorderProjects).toHaveBeenCalledWith(["prj_beta", "prj_alpha"]),
    );
  });

  it("moves a project with the keyboard and ignores the boundary", async () => {
    renderSidebar();
    const project = screen.getByRole("button", { name: "Alpha" });

    fireEvent.keyDown(project, { key: "ArrowDown" });
    await waitFor(() =>
      expect(mocks.reorderProjects).toHaveBeenCalledWith(["prj_beta", "prj_alpha"]),
    );

    mocks.reorderProjects.mockClear();
    const beta = screen.getByRole("button", { name: "Beta" });
    fireEvent.keyDown(beta, { key: "ArrowDown" });
    expect(mocks.reorderProjects).not.toHaveBeenCalled();
  });

  it("still toggles a project on a normal click", () => {
    renderSidebar();
    const project = screen.getByRole("button", { name: "Alpha" });

    fireEvent.click(project);

    expect(project).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the default workspace fixed and disables drag while filtering", async () => {
    renderSidebar();
    const defaultProject = screen.getByRole("button", { name: "默认工作区" });
    fireEvent.pointerDown(defaultProject, { pointerId: 1, button: 0, clientY: 10 });
    fireEvent.pointerMove(defaultProject, { pointerId: 1, clientY: 120 });
    fireEvent.pointerUp(defaultProject, { pointerId: 1, clientY: 120 });
    expect(mocks.reorderProjects).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("搜索项目或会话"), { target: { value: "Al" } });
    const alpha = screen.getByRole("button", { name: "Alpha" });
    fireEvent.keyDown(alpha, { key: "ArrowDown" });
    expect(mocks.reorderProjects).not.toHaveBeenCalled();
  });

  it("shows the V3.2.1 primary navigation with real settings and admin entries", () => {
    renderSidebar();

    const nav = screen.getByRole("navigation", { name: "主导航" });
    const entries = within(nav).getAllByRole("button");
    expect(entries.map((entry) => entry.getAttribute("aria-label"))).toEqual([
      "待处理",
      "自动化",
      "运维",
    ]);
    expect(within(nav).getByText("自动化")).toBeVisible();
    expect(within(nav).getByText("运维")).toBeVisible();
    expect(within(nav).queryByRole("button", { name: "服务运维" })).toBeNull();
    expect(screen.getByRole("button", { name: "设置" })).toBeVisible();
    expect(screen.getByRole("button", { name: "新建对话" })).toBeVisible();
    expect(screen.getByTestId("logout-button")).toHaveAttribute("aria-label", "退出登录");
  });

  it("opens settings and the project memory settings page from the new entries", () => {
    useNavigationStore.setState({ projectId: "prj_alpha" });
    renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    expect(screen.getByTestId("sidebar-url")).toHaveTextContent("/?view=settings");

    fireEvent.contextMenu(screen.getByRole("button", { name: "Alpha" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "项目记忆…" }));
    expect(screen.getByTestId("sidebar-url")).toHaveTextContent(
      "/?view=settings&section=memory&scope=project&project=prj_alpha",
    );
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("navigates the automation and ops entries into management routes", () => {
    renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "自动化" }));
    expect(screen.getByTestId("sidebar-url")).toHaveTextContent("/?view=automation");
  });

  it("navigates the ops entry into the management route from the rail and sidebar", () => {
    const first = renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: "运维" }));
    expect(screen.getByTestId("sidebar-url")).toHaveTextContent("/?view=ops");
    first.unmount();

    useNavigationStore.setState({ sidebarCollapsed: true });
    renderSidebar({ collapsed: true });
    fireEvent.click(screen.getByRole("button", { name: "运维" }));
    expect(screen.getByTestId("sidebar-url")).toHaveTextContent("/?view=ops");
  });

  it("counts pending items for the current session in the pending entry", async () => {
    useTimelineStore.setState({
      sessionId: "ses_pending",
      items: [
        {
          id: "apv_1",
          kind: "approval",
          status: "pending",
          summary: "pnpm check",
          createdAt: 1,
        },
        {
          id: "q_1",
          kind: "question",
          status: "pending",
          questions: [{ index: 0, header: "选择", question: "继续吗？" }],
          createdAt: 2,
          expiresAt: Date.now() + 60_000,
        },
      ],
    });
    useNavigationStore.setState({ sessionId: "ses_pending" });
    try {
      renderSidebar();
      const pending = screen.getByRole("button", { name: "待处理，2 项" });
      expect(within(pending).getByText("2")).toBeVisible();
      fireEvent.click(pending);
      expect(useNavigationStore.getState().focusComposerNonce).toBeGreaterThan(0);
    } finally {
      useTimelineStore.setState({ sessionId: "", items: [] });
    }
  });

  it("collapses into a 64px icon rail with accessible names and restores the sidebar", () => {
    useNavigationStore.setState({ sidebarCollapsed: true });
    renderSidebar({ collapsed: true });
    const rail = screen.getByRole("complementary", { name: "项目与会话导航" });
    expect(rail).toHaveAttribute("data-collapsed", "true");
    expect(rail).toHaveStyle({ width: "64px" });
    expect(screen.getByRole("button", { name: "新建对话" })).toBeVisible();
    expect(screen.getByRole("button", { name: "待处理" })).toBeVisible();
    expect(screen.getByRole("button", { name: "自动化" })).toBeVisible();
    expect(screen.getByRole("button", { name: "运维" })).toBeVisible();
    expect(screen.getByRole("button", { name: "设置" })).toBeVisible();
    expect(screen.getByRole("button", { name: "展开导航" })).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "搜索项目或会话" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "展开导航" }));
    expect(useNavigationStore.getState().sidebarCollapsed).toBe(false);
  });

  it("renders a close control in the mobile drawer and closes through its callback", () => {
    const onCloseMobile = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ProjectSidebar mobile onCloseMobile={onCloseMobile} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "关闭导航" }));
    expect(onCloseMobile).toHaveBeenCalledTimes(1);
  });

  it("shows the jobs failure badge on the automation entry", async () => {
    mocks.getJobsSummary.mockResolvedValue({
      total: 2,
      enabled: 2,
      running: 0,
      failedLast24h: 2,
    });
    renderSidebar();

    const jobsEntry = await screen.findByRole("button", {
      name: "自动化，2 个失败任务",
    });
    expect(within(jobsEntry).getByText("2 项失败")).toBeInTheDocument();
  });

  it("reveals sessions one page at a time and collapses back to five", () => {
    mocks.snapshot.sessions = sidebarSessions(12);
    renderSidebar();
    const list = document.querySelector("[data-project-list]");
    if (!(list instanceof HTMLElement)) throw new Error("Expected project list");
    const rows = () => within(list).queryAllByRole("button", { name: /^侧栏会话 / });

    expect(rows()).toHaveLength(5);

    fireEvent.click(within(list).getByRole("button", { name: "展开更多" }));
    expect(rows()).toHaveLength(10);
    expect(within(list).queryByRole("button", { name: "收起" })).toBeNull();

    fireEvent.click(within(list).getByRole("button", { name: "展开更多" }));
    expect(rows()).toHaveLength(12);

    fireEvent.click(within(list).getByRole("button", { name: "收起" }));
    expect(rows()).toHaveLength(5);
    expect(within(list).getByRole("button", { name: "展开更多" })).toBeVisible();
  });

  it("resets the session page after collapsing and re-expanding a project", () => {
    mocks.snapshot.sessions = sidebarSessions(12);
    renderSidebar();
    const list = document.querySelector("[data-project-list]");
    if (!(list instanceof HTMLElement)) throw new Error("Expected project list");
    const rows = () => within(list).queryAllByRole("button", { name: /^侧栏会话 / });
    const project = screen.getByRole("button", { name: "默认工作区" });

    fireEvent.click(within(list).getByRole("button", { name: "展开更多" }));
    expect(rows()).toHaveLength(10);

    fireEvent.click(project);
    expect(rows()).toHaveLength(0);

    fireEvent.click(project);
    expect(rows()).toHaveLength(5);
    expect(within(list).getByRole("button", { name: "展开更多" })).toBeVisible();
  });
});
