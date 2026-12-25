import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  DEFAULT_RESOURCE_WORKSPACE_STATE,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
import { ResourcePreviewPanel } from "./ResourcePreviewPanel";
import { ResourceServicesPanel } from "./ResourceServicesPanel";

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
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
vi.mock("@/features/processes/api", async (original) => ({
  ...(await original<typeof import("@/features/processes/api")>()),
  listProcesses: vi.fn(),
  readProcess: vi.fn(),
  readProcessOutput: vi.fn(),
  stopProcess: vi.fn(),
}));
vi.mock("@/features/windows/BrowserView", () => ({
  BrowserView: ({
    tab,
    visible,
    tabsMenu,
    onBackList,
  }: {
    tab: { title: string };
    visible?: boolean;
    tabsMenu?: ReactNode;
    onBackList?: () => void;
  }) => (
    <div data-testid="fake-browser-view" data-visible={String(visible ?? true)}>
      {tab.title}
      {tabsMenu}
      {onBackList ? (
        <button type="button" aria-label="返回预览列表" onClick={onBackList}>
          预览
        </button>
      ) : null}
    </div>
  ),
}));

const { listProcesses, readProcess, readProcessOutput } = await import("@/features/processes/api");

const p1 = "prc_00000000-0000-4000-8000-000000000001";
const p2 = "prc_00000000-0000-4000-8000-000000000002";
function processRow(overrides: Record<string, unknown> = {}) {
  return {
    id: p1,
    projectId: "prj_a",
    sessionId: "ses_a",
    name: "web",
    status: "RUNNING" as const,
    executable: "pnpm",
    cwd: "/tmp/project",
    pid: 4321,
    exitCode: null,
    reasonCode: null,
    startedAt: 1,
    endedAt: null,
    port: 5173,
    healthPath: "/",
    previewEligible: true,
    outputCursor: 1,
    truncated: false,
    ...overrides,
  };
}

function renderPreview(active = true, layout: "split" | "mobile" = "split") {
  return render(
    <QueryClientProvider client={queryClient}>
      <section data-testid="resource-panel-preview">
        <ResourcePreviewPanel layout={layout} active={active} visible={active} />
      </section>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  queryClient.clear();
  vi.mocked(listProcesses).mockReset();
  vi.mocked(readProcess).mockReset();
  vi.mocked(readProcessOutput).mockReset();
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE, initialized: true });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
});

describe("ResourcePreviewPanel", () => {
  it("lists previewable processes and opens a preview tab only on click", async () => {
    vi.mocked(listProcesses).mockResolvedValue([
      processRow(),
      processRow({
        id: p2,
        name: "worker",
        status: "STOPPED",
        previewEligible: false,
        port: null,
      }),
    ]);
    renderPreview();
    expect(await screen.findByText("web")).toBeVisible();
    expect(screen.getByText("worker")).toBeVisible();
    expect(screen.getByText("不可预览")).toBeVisible();
    expect(screen.queryByText(/预览只允许访问/)).toBeNull();
    expect(useWindowStore.getState().windows).toHaveLength(0);
    const previewButton = screen.getByRole("button", { name: /预览 web/ });
    expect(previewButton).toBeEnabled();
    expect(previewButton.querySelector(".res321-preview-row-chevron")).not.toBeNull();
    expect(screen.getByRole("button", { name: /预览 worker/ })).toBeDisabled();
    expect(
      screen
        .getByRole("button", { name: /预览 worker/ })
        .querySelector(".res321-preview-row-chevron"),
    ).toBeNull();

    fireEvent.click(previewButton);
    const tab = useWindowStore.getState().windows[0]?.tabs[0];
    expect(tab).toMatchObject({
      kind: "browser",
      resourceId: `browser:${p1}:/`,
      browser: { serviceId: p1, path: "/", targetKind: "process" },
      projectId: "prj_a",
    });
    expect(useResourceWorkspaceStore.getState().previewView).toBe("browser");
    expect(await screen.findByTestId("fake-browser-view")).toBeVisible();
    expect(screen.getByTestId("fake-browser-view")).toHaveTextContent("预览 web");
    expect(screen.queryByTestId("fake-browser-tabs")).toBeNull();
    expect(document.querySelector(".res321-preview-browser-head")).toBeNull();
  });

  it("refuses to open a process that is not preview eligible", async () => {
    vi.mocked(listProcesses).mockResolvedValue([processRow({ previewEligible: false })]);
    renderPreview();
    const button = await screen.findByRole("button", { name: /预览 web/ });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(useWindowStore.getState().windows).toHaveLength(0);
    expect(useResourceWorkspaceStore.getState().previewView).toBe("list");
  });

  it("keeps compact mobile chrome tab switching and closing available", async () => {
    const user = userEvent.setup();
    vi.mocked(listProcesses).mockResolvedValue([
      processRow(),
      processRow({ id: p2, name: "worker" }),
    ]);
    renderPreview(true, "mobile");
    await user.click(await screen.findByRole("button", { name: /预览 web/ }));
    await screen.findByTestId("fake-browser-view");
    act(() => {
      useWindowStore.getState().open({
        kind: "browser",
        resourceId: `browser:${p2}:/`,
        title: "预览 worker",
        projectId: "prj_a",
        source: "project",
        browser: { serviceId: p2, path: "/", targetKind: "process" },
      });
    });
    await waitFor(() =>
      expect(screen.getByTestId("fake-browser-view")).toHaveTextContent("预览 worker"),
    );
    const menuButton = screen.getByRole("button", { name: /预览标签/ });
    await user.click(menuButton);
    expect(screen.getByRole("menu")).toHaveTextContent("预览标签");
    await user.click(screen.getByRole("menuitem", { name: /预览 web/ }));
    await waitFor(() =>
      expect(screen.getByTestId("fake-browser-view")).toHaveTextContent("预览 web"),
    );
    await user.click(screen.getByRole("button", { name: /预览标签/ }));
    await user.click(screen.getByRole("menuitem", { name: "关闭当前预览" }));
    expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
    expect(useWindowStore.getState().windows[0]?.tabs[0]?.title).toBe("预览 worker");
    expect(useResourceWorkspaceStore.getState().previewView).toBe("browser");
    await user.click(screen.getByRole("button", { name: /预览标签/ }));
    await user.click(screen.getByRole("menuitem", { name: "关闭当前预览" }));
    expect(useWindowStore.getState().windows).toHaveLength(0);
    expect(useResourceWorkspaceStore.getState().previewView).toBe("list");
    expect(screen.getByRole("button", { name: /预览 web/ })).toBeVisible();
  });

  it("keeps the opened browser view mounted hidden when returning to the list", async () => {
    vi.mocked(listProcesses).mockResolvedValue([processRow()]);
    renderPreview();
    fireEvent.click(await screen.findByRole("button", { name: /预览 web/ }));
    expect(screen.getByTestId("fake-browser-view")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "返回预览列表" }));
    expect(useResourceWorkspaceStore.getState().previewView).toBe("list");
    expect(screen.getByTestId("fake-browser-view")).toBeInTheDocument();
    expect(screen.getByTestId("fake-browser-view")).not.toBeVisible();
    expect(screen.getByRole("button", { name: /预览 web/ })).toBeVisible();
  });

  it("shows load failure with retry and does not invent an address input", async () => {
    vi.mocked(listProcesses)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([processRow()]);
    renderPreview();
    expect(await screen.findByRole("alert")).toHaveTextContent("服务读取失败");
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByText("web")).toBeVisible();
  });

  it("keeps an opened browser view mounted hidden when the workspace becomes inactive", async () => {
    vi.mocked(listProcesses).mockResolvedValue([processRow()]);
    const view = renderPreview();
    fireEvent.click(await screen.findByRole("button", { name: /预览 web/ }));
    expect(screen.getByTestId("fake-browser-view")).toHaveAttribute("data-visible", "true");
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <section data-testid="resource-panel-preview">
          <ResourcePreviewPanel layout="split" active={false} visible={false} />
        </section>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("fake-browser-view")).toBeInTheDocument();
    expect(screen.getByTestId("fake-browser-view")).toHaveAttribute("data-visible", "false");
    expect(useWindowStore.getState().windows).toHaveLength(1);
  });

  it("does not query while inactive", () => {
    void renderPreview(false);
    expect(listProcesses).not.toHaveBeenCalled();
  });
});

describe("ResourceServicesPanel", () => {
  it("shows the no-project state without querying processes", () => {
    useNavigationStore.setState({ projectId: null });
    render(
      <QueryClientProvider client={queryClient}>
        <ResourceServicesPanel layout="split" active />
      </QueryClientProvider>,
    );
    expect(screen.getByText("选择一个项目后查看服务")).toBeVisible();
    expect(screen.getByText("选择一个项目后查看服务").closest("[data-empty-state]")).not.toBeNull();
    expect(listProcesses).not.toHaveBeenCalled();
  });

  it("shows a stable error without leaking the response and retries", async () => {
    const { ApiError } = await import("@/lib/api");
    vi.mocked(listProcesses)
      .mockRejectedValueOnce(new ApiError(500, "INTERNAL", "boom at /tmp/secret"))
      .mockResolvedValueOnce([processRow()]);
    render(
      <QueryClientProvider client={queryClient}>
        <ResourceServicesPanel layout="split" active />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("服务读取失败");
    expect(screen.queryByText(/boom at/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "刷新服务" }));
    expect(await screen.findByText("web")).toBeVisible();
  });

  it("renders the real process service panel for the active workspace", async () => {
    vi.mocked(listProcesses).mockResolvedValue([processRow()]);
    vi.mocked(readProcess).mockResolvedValue(processRow() as never);
    vi.mocked(readProcessOutput).mockResolvedValue({
      chunks: [{ cursor: 1, data: "ready\n", channel: "stdout", timestamp: 1 }],
      nextCursor: 1,
      oldestCursor: 1,
      truncated: false,
      resyncRequired: false,
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ResourceServicesPanel layout="split" active />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("web")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /web/ }));
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("ready"));
  });

  it("forwards the mobile layout to the development services list", async () => {
    vi.mocked(listProcesses).mockResolvedValue([processRow()]);
    render(
      <QueryClientProvider client={queryClient}>
        <ResourceServicesPanel layout="mobile" active />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("临时开发服务")).toBeVisible();
    expect(await screen.findByText(/1 个/)).toHaveTextContent("项目 alpha");
  });
  it("resets process detail when switching projects", async () => {
    const processB = processRow({
      id: p2,
      projectId: "prj_b",
      sessionId: "ses_b",
      name: "api",
      port: 8080,
      pid: 9876,
      cwd: "/tmp/project-b",
    });
    vi.mocked(listProcesses).mockImplementation(async (projectId) =>
      projectId === "prj_b" ? [processB] : [processRow()],
    );
    vi.mocked(readProcess).mockImplementation(async (id) => (id === p2 ? processB : processRow()));
    vi.mocked(readProcessOutput).mockResolvedValue({
      chunks: [{ cursor: 1, data: "ready\n", channel: "stdout", timestamp: 1 }],
      nextCursor: 1,
      oldestCursor: 1,
      truncated: false,
      resyncRequired: false,
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ResourceServicesPanel layout="split" active />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /web/ }));
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("ready"));
    act(() => useNavigationStore.setState({ projectId: "prj_b", sessionId: "ses_b" }));
    expect(await screen.findByRole("button", { name: /api/ })).toBeVisible();
    expect(screen.queryByText("web")).toBeNull();
    expect(screen.queryByRole("log")).toBeNull();
  });
});
