import type { ProcessDto } from "@larness/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useWindowStore } from "@/stores/windowStore";
import { ServiceWindow } from "./ServiceWindow";

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({
    data: {
      projects: [{ id: "prj_1", name: "alpha" }],
      sessions: [{ id: "ses_1", title: "资源会话", projectId: "prj_1" }],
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

const { listProcesses, readProcess, readProcessOutput, stopProcess } = await import(
  "@/features/processes/api"
);

const processId = "prc_00000000-0000-4000-8000-000000000001";
const process: ProcessDto = {
  id: processId,
  projectId: "prj_1",
  sessionId: "ses_1",
  name: "web",
  status: "RUNNING",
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
};
const tab = {
  id: "tab-services",
  kind: "services" as const,
  resourceId: "services:empty",
  title: "服务",
  projectId: "prj_1",
  sourceSessionId: null,
  originType: "project" as const,
};

function renderWindow(
  overrides: Partial<typeof tab> = {},
  props: { layout?: "split" | "compact" | "narrow" | "mobile" } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <ServiceWindow tab={{ ...tab, ...overrides }} layout={props.layout} />
    </QueryClientProvider>,
  );
  return {
    ...view,
    rerenderTab(next: Partial<typeof tab>) {
      view.rerender(
        <QueryClientProvider client={client}>
          <ServiceWindow tab={{ ...tab, ...next }} layout={props.layout} />
        </QueryClientProvider>,
      );
    },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  useWindowStore.setState({ windows: [], focusedId: null, zCounter: 10 });
  vi.mocked(listProcesses).mockResolvedValue([process]);
  vi.mocked(readProcess).mockResolvedValue(process);
  vi.mocked(readProcessOutput).mockResolvedValue({
    chunks: [{ cursor: 1, data: "ready\n", channel: "stdout", timestamp: 1 }],
    nextCursor: 1,
    oldestCursor: 1,
    truncated: false,
    resyncRequired: false,
  });
  vi.mocked(stopProcess).mockResolvedValue({} as never);
});

it("lists real background processes with port, PID and logs", async () => {
  const { container } = renderWindow();
  expect(await screen.findByText("web")).toBeTruthy();
  expect(screen.getByText("127.0.0.1:5173")).toBeTruthy();
  expect(screen.getByText(/PID 4321/)).toBeTruthy();
  expect(screen.getByText("可预览")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /web/ }));
  expect(await screen.findByText("127.0.0.1:5173")).toBeTruthy();
  await waitFor(() => expect(container.querySelector("[role=log]")?.textContent).toBe("ready\n"));
});

it("opens a process preview tab only after the user clicks preview", async () => {
  renderWindow();
  fireEvent.click(await screen.findByRole("button", { name: /web/ }));
  fireEvent.click(await screen.findByRole("button", { name: "预览" }));
  const opened = useWindowStore.getState().windows[0]?.tabs[0];
  expect(opened).toMatchObject({
    kind: "browser",
    resourceId: `browser:${processId}:/`,
    browser: { serviceId: processId, path: "/", targetKind: "process" },
    projectId: "prj_1",
  });
});

it("confirms before stopping the process group", async () => {
  renderWindow();
  fireEvent.click(await screen.findByRole("button", { name: /web/ }));
  fireEvent.click(await screen.findByRole("button", { name: "停止" }));
  const dialog = await screen.findByRole("alertdialog");
  expect(within(dialog).getByText("停止开发服务？")).toBeTruthy();
  expect(dialog).toHaveTextContent("web");
  expect(dialog).toHaveTextContent("pnpm");
  expect(dialog).toHaveTextContent("127.0.0.1:5173");
  fireEvent.click(within(dialog).getByRole("button", { name: "确认停止" }));
  await waitFor(() => expect(stopProcess).toHaveBeenCalledWith(processId));
});

it("keeps the detail with a stable error and refreshes real state when stopping fails", async () => {
  const { stopProcess } = await import("@/features/processes/api");
  const { ApiError } = await import("@/lib/api");
  vi.mocked(stopProcess).mockRejectedValueOnce(
    new ApiError(500, "INTERNAL", "database exploded at /tmp/secret"),
  );
  renderWindow();
  fireEvent.click(await screen.findByRole("button", { name: /web/ }));
  await screen.findByText("127.0.0.1:5173");
  const processCalls = vi.mocked(readProcess).mock.calls.length;
  const listCalls = vi.mocked(listProcesses).mock.calls.length;
  fireEvent.click(await screen.findByRole("button", { name: "停止" }));
  fireEvent.click(await screen.findByRole("button", { name: "确认停止" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("停止服务失败，请重试。");
  expect(screen.queryByText(/database exploded/)).toBeNull();
  expect(screen.getByText("127.0.0.1:5173")).toBeTruthy();
  await waitFor(() =>
    expect(vi.mocked(readProcess).mock.calls.length).toBeGreaterThan(processCalls),
  );
  await waitFor(() =>
    expect(vi.mocked(listProcesses).mock.calls.length).toBeGreaterThan(listCalls),
  );
});

it("does not poll while the services workspace is inactive", async () => {
  const { QueryClient: Client, QueryClientProvider: Provider } = await import(
    "@tanstack/react-query"
  );
  const client = new Client({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <Provider client={client}>
      <ServiceWindow tab={tab} active={false} />
    </Provider>,
  );
  expect(listProcesses).not.toHaveBeenCalled();
});

it("resets the selected detail and log state when the project changes", async () => {
  const processB = {
    ...process,
    id: "prc_00000000-0000-4000-8000-000000000002",
    projectId: "prj_2",
    name: "api",
    port: 8080,
    pid: 9876,
    cwd: "/tmp/project-b",
  };
  vi.mocked(listProcesses).mockImplementation(async (projectId) =>
    projectId === "prj_2" ? [processB] : [process],
  );
  vi.mocked(readProcess).mockImplementation(async (id) =>
    id === processB.id ? processB : process,
  );
  vi.mocked(readProcessOutput).mockImplementation(async (id) => ({
    chunks: [
      {
        cursor: 1,
        data: id === processB.id ? "api-ready\n" : "ready\n",
        channel: "stdout",
        timestamp: 1,
      },
    ],
    nextCursor: 1,
    oldestCursor: 1,
    truncated: false,
    resyncRequired: false,
  }));
  const view = renderWindow();
  fireEvent.click(await screen.findByRole("button", { name: /web/ }));
  await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("ready"));
  expect(readProcessOutput).toHaveBeenCalledWith(processId, 0, 200);

  vi.mocked(readProcess).mockClear();
  vi.mocked(readProcessOutput).mockClear();
  view.rerenderTab({ projectId: "prj_2" });
  expect(await screen.findByRole("button", { name: /api/ })).toBeTruthy();
  expect(screen.queryByText("web")).toBeNull();
  expect(screen.queryByRole("log")).toBeNull();
  expect(readProcess).not.toHaveBeenCalledWith(processId);
  expect(readProcessOutput).not.toHaveBeenCalledWith(
    processId,
    expect.anything(),
    expect.anything(),
  );
});

it("shows an empty state without any manual registration entry", async () => {
  vi.mocked(listProcesses).mockResolvedValue([]);
  renderWindow();
  expect(await screen.findByText("当前项目暂无后台服务")).toBeTruthy();
  const empty = screen.getByText("当前项目暂无后台服务").closest("[data-empty-state]");
  expect(empty).not.toBeNull();
  expect(empty?.className).toContain("flex-1");
  expect(empty?.className).toContain("min-h-0");
  expect(empty?.className).not.toContain("h-full");
  expect(screen.queryByRole("button", { name: /登记服务/ })).toBeNull();
});

it("separates mobile service identity, normal actions, danger stop and logs page", async () => {
  renderWindow({}, { layout: "mobile" });
  expect(await screen.findByText("临时开发服务")).toBeTruthy();
  expect(await screen.findByText(/1 个/)).toHaveTextContent("项目 alpha");
  const row = screen.getByRole("button", { name: /web/ });
  expect(row).toHaveTextContent("运行中 · pnpm");
  expect(screen.queryByText(/PID 4321/)).toBeNull();

  fireEvent.click(row);
  expect(await screen.findByText("服务详情")).toBeTruthy();
  expect(await screen.findByText("web")).toBeTruthy();
  expect(screen.getAllByText("127.0.0.1:5173").length).toBeGreaterThan(0);
  expect(screen.getByText("/tmp/project")).toBeTruthy();
  expect(screen.getByText("4321")).toBeTruthy();
  expect(screen.getByRole("button", { name: "打开预览" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "查看日志" })).toBeTruthy();
  expect(screen.getByRole("button", { name: /停止开发服务/ })).toHaveClass(
    "res321-service-danger-row",
  );
  expect(screen.queryByRole("log", { name: "服务输出" })).toBeNull();
  expect(readProcessOutput).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "查看日志" }));
  expect(await screen.findByText("实时日志")).toBeTruthy();
  const log = await screen.findByRole("log", { name: "服务输出" });
  await waitFor(() => expect(log).toHaveTextContent("ready"));
  expect(screen.queryByRole("button", { name: /停止开发服务/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "返回服务详情" }));
  expect(await screen.findByText("服务详情")).toBeTruthy();
});

it("binds mobile stop confirmation to the selected service and keeps cancel safe", async () => {
  renderWindow({}, { layout: "mobile" });
  fireEvent.click(await screen.findByRole("button", { name: /web/ }));
  fireEvent.click(await screen.findByRole("button", { name: /停止开发服务/ }));
  const dialog = await screen.findByRole("alertdialog");
  expect(within(dialog).getByText("停止开发服务？")).toBeTruthy();
  expect(dialog).toHaveTextContent("web");
  expect(dialog).toHaveTextContent("pnpm");
  expect(dialog).toHaveTextContent("127.0.0.1:5173");
  fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
  expect(stopProcess).not.toHaveBeenCalled();
  expect(await screen.findByText("服务详情")).toBeTruthy();
});

it("disables opening preview for a service that is not preview eligible", async () => {
  vi.mocked(listProcesses).mockResolvedValue([{ ...process, previewEligible: false }]);
  vi.mocked(readProcess).mockResolvedValue({ ...process, previewEligible: false });
  renderWindow({}, { layout: "mobile" });
  fireEvent.click(await screen.findByRole("button", { name: /web/ }));
  const preview = await screen.findByRole("button", { name: "打开预览" });
  expect(preview).toBeDisabled();
  fireEvent.click(preview);
  expect(useWindowStore.getState().windows).toHaveLength(0);
});
