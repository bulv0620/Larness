import type { ServiceOpsDeploymentDto, ServiceOpsServiceDto } from "@larness/shared";
import { ToastHost, TooltipProvider } from "@larness/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { ManagementPage } from "@/features/management/ManagementPage";
import { ApiError } from "@/lib/api";
import { useNormalizedAppRoute } from "@/navigation/useAppNavigation";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  controlFormalService,
  listFormalDeployments,
  listFormalServices,
  readFormalLogs,
} from "./api";

const now = Date.UTC(2026, 11, 20, 10, 0, 0);
const targetId = "tgt_11111111-1111-4111-8111-111111111111";

const runningService: ServiceOpsServiceDto = {
  targetId,
  projectId: "prj_one",
  projectName: "示例项目",
  name: "api",
  pm2Name: "larness:prj_one:api",
  namespace: "larness",
  namespaceMismatch: false,
  source: "deployment",
  version: "1.2.0",
  artifactHash: "a".repeat(64),
  desiredState: "running",
  observedState: "running",
  pid: 1234,
  lastHealthAt: now - 30_000,
  reasonCode: "HEALTH_UNVERIFIED",
  updatedAt: now - 1_000,
};

const stoppedService: ServiceOpsServiceDto = {
  ...runningService,
  targetId: "tgt_22222222-2222-4222-8222-222222222222",
  name: "worker",
  pm2Name: "larness:prj_one:worker",
  observedState: "stopped",
  desiredState: "stopped",
  pid: null,
  lastHealthAt: null,
  reasonCode: null,
};

const failedService: ServiceOpsServiceDto = {
  ...runningService,
  targetId: "tgt_33333333-3333-4333-8333-333333333333",
  name: "legacy",
  pm2Name: "legacy:prj_one:old",
  namespace: "default",
  namespaceMismatch: true,
  source: "pm2-cli",
  version: null,
  observedState: "failed",
  pid: null,
  reasonCode: "PM2_MISSING",
};

const deployment: ServiceOpsDeploymentDto = {
  id: "dep_11111111-1111-4111-8111-111111111111",
  targetId,
  planId: "plan_11111111-1111-4111-8111-111111111111",
  authorizationId: "dauth_11111111-1111-4111-8111-111111111111",
  artifactId: "art_11111111-1111-4111-8111-111111111111",
  previousArtifactId: null,
  previousVersion: "1.1.0",
  version: "1.2.0",
  status: "SUCCEEDED",
  planHash: "b".repeat(64),
  artifactHash: "a".repeat(64),
  reasonCode: null,
  startedAt: now - 120_000,
  endedAt: now - 100_000,
  createdAt: now - 120_000,
};

vi.mock("./api", () => ({
  serviceOpsServicesKey: ["service-ops", "services"],
  serviceOpsDeploymentsKey: (id: string) => ["service-ops", "deployments", id],
  serviceOpsLogsKey: (id: string) => ["service-ops", "logs", id],
  listFormalServices: vi.fn(),
  listFormalDeployments: vi.fn(),
  readFormalLogs: vi.fn(),
  controlFormalService: vi.fn(),
}));

function Harness() {
  const route = useNormalizedAppRoute();
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      {route.view !== "workspace" ? (
        <ManagementPage route={route} />
      ) : (
        <div data-testid="workspace-stub" />
      )}
      <output data-testid="test-url">{`${location.pathname}${location.search}`}</output>
      <button type="button" onClick={() => navigate(-1)}>
        test-back
      </button>
    </>
  );
}

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function renderOps(initialEntry: string, width = 1440) {
  const client = makeClient();
  const original = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function patchedRect() {
    if (this.getAttribute("data-testid") === "manage-main") {
      return {
        width,
        height: 800,
        top: 0,
        left: 0,
        right: width,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    }
    return original.call(this);
  };
  try {
    const result = render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ToastHost>
            <MemoryRouter initialEntries={[initialEntry]}>
              <Harness />
            </MemoryRouter>
          </ToastHost>
        </TooltipProvider>
      </QueryClientProvider>,
    );
    return { ...result, client };
  } finally {
    HTMLElement.prototype.getBoundingClientRect = original;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  useComposerStore.setState({ draft: "" });
  useNavigationStore.setState({ projectId: null, sessionId: "", draftSession: null });
  vi.mocked(listFormalServices).mockResolvedValue({
    items: [runningService, stoppedService, failedService],
    unassociated: [{ pm2Name: "other-app", reason: "NAMESPACE_UNMANAGED" }],
    pm2Home: "/runtime/larness/pm2",
  });
  vi.mocked(listFormalDeployments).mockResolvedValue([deployment]);
  vi.mocked(readFormalLogs).mockResolvedValue({ text: "ready", cursor: 5, truncated: false });
  vi.mocked(controlFormalService).mockResolvedValue({
    ...runningService,
    observedState: "stopped",
    desiredState: "stopped",
    pid: null,
  });
});

it("shows a list read error without presenting it as an empty list and retries", async () => {
  vi.mocked(listFormalServices).mockRejectedValueOnce(
    new ApiError(500, "INTERNAL", "raw service error"),
  );
  renderOps("/?view=ops");
  expect(await screen.findByText("服务加载失败，请重试。")).toBeVisible();
  expect(screen.queryByText("暂无正式服务")).toBeNull();
  expect(screen.queryByText(/raw service error/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(await screen.findByRole("button", { name: /api/ })).toBeVisible();
});

it("shows the empty state with unassociated services and the safe PM2 command", async () => {
  vi.mocked(listFormalServices).mockResolvedValue({
    items: [],
    unassociated: [{ pm2Name: "other-app", reason: "NAMESPACE_UNMANAGED" }],
    pm2Home: "/runtime/larness/pm2",
  });
  renderOps("/?view=ops");
  expect(await screen.findByText("暂无正式服务")).toBeVisible();
  expect(screen.getByText("未关联项目的 PM2 服务")).toBeVisible();
  expect(screen.getByText("other-app")).toBeVisible();
  expect(screen.getByText("命名空间不受 Larness 管理")).toBeVisible();
  fireEvent.click(screen.getByText("本机 PM2 查询命令"));
  expect(screen.getByText("PM2_HOME='/runtime/larness/pm2' pm2 list")).toBeVisible();
});

it("keeps the PM2 command inside the list column and hides it on the logs page", async () => {
  const split = renderOps(`/?view=ops&app=${targetId}`, 1440);
  await screen.findByRole("heading", { name: "api" });
  const column = screen.getByTestId("ops-list-column");
  expect(column).toContainElement(screen.getByTestId("pm2-command"));
  expect(column.parentElement).toHaveClass("grid-cols-[minmax(300px,350px)_minmax(0,1fr)]");
  expect(screen.getByTestId("ops-detail")).not.toBe(column);
  split.unmount();

  renderOps(`/?view=ops&app=${targetId}&mode=logs`, 1440);
  expect(await screen.findByRole("heading", { name: "日志" })).toBeVisible();
  expect(screen.queryByTestId("pm2-command")).toBeNull();
});

it("renders the split list/detail with real fields, deployments and log preview", async () => {
  const view = renderOps(`/?view=ops&app=${targetId}`, 900);
  expect(await screen.findByRole("heading", { name: "api" })).toBeVisible();
  expect(screen.getByTestId("ops-workspace")).toHaveAttribute("data-layout", "split");
  expect(screen.getByRole("button", { name: /api/ })).toBeInTheDocument();
  const detail = within(screen.getByTestId("ops-detail"));
  expect(detail.getAllByText("示例项目").length).toBeGreaterThan(0);
  expect(detail.getByText("larness:prj_one:api")).toBeVisible();
  expect(detail.getByText("1.2.0")).toBeVisible();
  expect(detail.getByText("部署")).toBeVisible();
  expect(detail.getByText("1234")).toBeVisible();
  expect(await detail.findByText("ready")).toBeVisible();
  expect(screen.getByRole("button", { name: "查看全部" })).toBeVisible();
  expect(screen.getByText("部署历史")).toBeVisible();
  expect(await screen.findByText("成功")).toBeVisible();
  expect(detail.getAllByText("1.2.0").length).toBeGreaterThanOrEqual(2);
  expect(screen.getByText("上一版本 1.1.0")).toBeVisible();
  for (const fake of ["端口", "已运行", "重启次数", "内存", "CPU", "启动命令"]) {
    expect(screen.queryByText(fake)).toBeNull();
  }
  view.unmount();

  renderOps(`/?view=ops&app=${targetId}`, 899);
  expect(await screen.findByRole("heading", { name: "api" })).toBeVisible();
  expect(screen.getByTestId("ops-workspace")).toHaveAttribute("data-layout", "stacked");
  expect(screen.queryByRole("button", { name: /api/ })).toBeNull();
  expect(screen.getByRole("heading", { name: "应用详情" })).toBeVisible();
});

it("shows not found instead of another service when the selected app is missing", async () => {
  renderOps("/?view=ops&app=tgt_missing", 1440);
  expect(await screen.findByText("找不到该服务")).toBeVisible();
  expect(screen.queryByRole("heading", { name: "api" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "返回服务列表" }));
  await waitFor(() => expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=ops$/));
});

it("makes a stopped service start immediately with the strict control body", async () => {
  renderOps(`/?view=ops&app=${stoppedService.targetId}`, 1440);
  expect(await screen.findByRole("heading", { name: "worker" })).toBeVisible();
  expect(screen.getByRole("button", { name: "停止应用" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "启动应用" }));
  await waitFor(() =>
    expect(controlFormalService).toHaveBeenCalledWith(
      stoppedService.targetId,
      expect.objectContaining({
        action: "start",
        expectedPm2Name: stoppedService.pm2Name,
        confirmed: true,
        requestKey: expect.any(String),
      }),
    ),
  );
  expect(controlFormalService).toHaveBeenCalledTimes(1);
  expect(await screen.findByText("已启动「worker」")).toBeVisible();
});

it("requires confirmation to stop or restart and keeps failures stable", async () => {
  renderOps(`/?view=ops&app=${targetId}`, 1440);
  await screen.findByRole("heading", { name: "api" });
  fireEvent.click(screen.getByRole("button", { name: "停止应用" }));
  const dialog = await screen.findByRole("alertdialog", { name: "停止服务？" });
  expect(dialog).toHaveTextContent("api");
  expect(dialog).toHaveTextContent("示例项目");
  expect(dialog).toHaveTextContent("larness:prj_one:api");
  fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
  expect(controlFormalService).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "停止应用" }));
  const stop = await screen.findByRole("alertdialog", { name: "停止服务？" });
  fireEvent.click(within(stop).getByRole("button", { name: "确认停止" }));
  await waitFor(() =>
    expect(controlFormalService).toHaveBeenCalledWith(
      targetId,
      expect.objectContaining({
        action: "stop",
        expectedPm2Name: "larness:prj_one:api",
        confirmed: true,
        requestKey: expect.any(String),
      }),
    ),
  );
  expect(screen.queryByRole("alertdialog")).toBeNull();

  vi.mocked(controlFormalService).mockRejectedValueOnce(
    new ApiError(409, "RESOURCE_LOCKED", "raw lock details"),
  );
  fireEvent.click(screen.getByRole("button", { name: "重启应用" }));
  const restart = await screen.findByRole("alertdialog", { name: "重启服务？" });
  fireEvent.click(within(restart).getByRole("button", { name: "确认重启" }));
  expect(await screen.findByText("操作失败，请刷新状态和日志后再试。")).toBeVisible();
  expect(screen.queryByText("raw lock details")).toBeNull();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("disables controls while busy or unavailable and closes pending confirmation when the service disappears", async () => {
  const starting = { ...runningService, observedState: "starting" as const };
  vi.mocked(listFormalServices).mockResolvedValueOnce({
    items: [starting],
    unassociated: [],
    pm2Home: "/runtime/larness/pm2",
  });
  const first = renderOps(`/?view=ops&app=${targetId}`, 1440);
  await screen.findByRole("heading", { name: "api" });
  expect(screen.getByRole("button", { name: "重启应用" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "停止应用" })).toBeDisabled();
  first.unmount();

  vi.mocked(listFormalServices).mockResolvedValue({
    items: [runningService],
    unassociated: [],
    pm2Home: "/runtime/larness/pm2",
  });
  const view = renderOps(`/?view=ops&app=${targetId}`, 1440);
  await screen.findByRole("heading", { name: "api" });
  fireEvent.click(screen.getByRole("button", { name: "停止应用" }));
  expect(await screen.findByRole("alertdialog", { name: "停止服务？" })).toBeVisible();
  vi.mocked(listFormalServices).mockResolvedValue({
    items: [],
    unassociated: [],
    pm2Home: "/runtime/larness/pm2",
  });
  await act(async () => {
    await view.client.invalidateQueries({ queryKey: ["service-ops", "services"] });
  });
  expect(await screen.findByText("找不到该服务")).toBeVisible();
  expect(screen.queryByRole("alertdialog", { name: "停止服务？" })).toBeNull();
  expect(controlFormalService).not.toHaveBeenCalled();
});

it("shows PM2_MISSING guidance and namespace mismatch warnings", async () => {
  renderOps(`/?view=ops&app=${failedService.targetId}`, 1440);
  expect(await screen.findByRole("heading", { name: "legacy" })).toBeVisible();
  const detail = within(screen.getByTestId("ops-detail"));
  expect(detail.getByText("PM2 中已无此服务")).toBeVisible();
  expect(detail.getByText("请在项目会话中重新部署。")).toBeVisible();
  expect(detail.getByText("命名空间不一致：default")).toBeVisible();
  expect(screen.getByRole("button", { name: "启动应用" })).toBeDisabled();
  expect(listFormalDeployments).not.toHaveBeenCalled();
});

it("shows deployment history loading/error/empty states with retry", async () => {
  vi.mocked(listFormalDeployments).mockRejectedValueOnce(new ApiError(500, "INTERNAL", "boom"));
  const first = renderOps(`/?view=ops&app=${targetId}`, 1440);
  expect(await screen.findByText("部署历史读取失败，请重试。")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(await screen.findByText("成功")).toBeVisible();
  first.unmount();

  vi.mocked(listFormalDeployments).mockResolvedValueOnce([]);
  renderOps(`/?view=ops&app=${targetId}`, 1440);
  expect(await screen.findByText("暂无部署记录")).toBeVisible();
});

it("shows log preview errors with retry, truncation notice and opens the logs page", async () => {
  vi.mocked(readFormalLogs)
    .mockRejectedValueOnce(new ApiError(500, "INTERNAL", "raw log error"))
    .mockResolvedValueOnce({ text: "line one\nline two", cursor: 20, truncated: true });
  renderOps(`/?view=ops&app=${targetId}`, 1440);
  await screen.findByRole("heading", { name: "api" });
  expect(await screen.findByText("日志读取失败，请刷新重试。")).toBeVisible();
  expect(screen.getByText("日志暂不可用")).toBeVisible();
  expect(screen.queryByText("raw log error")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(await screen.findByText(/line one/)).toBeVisible();
  expect(screen.getByText("仅显示最近日志。")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "查看全部" }));
  expect(screen.getByTestId("test-url")).toHaveTextContent(`/?view=ops&app=${targetId}&mode=logs`);
  expect(await screen.findByRole("heading", { name: "日志" })).toBeVisible();
});

it("opens project conversation from the service with safe draft behavior", async () => {
  renderOps(`/?view=ops&app=${targetId}`, 1440);
  await screen.findByRole("heading", { name: "api" });
  fireEvent.click(screen.getByRole("button", { name: "在项目会话中处理" }));
  expect(useNavigationStore.getState().projectId).toBe("prj_one");
  expect(useComposerStore.getState().draft).toContain("larness:prj_one:api");
  expect(screen.getByTestId("workspace-stub")).toBeVisible();
});

it("keeps an existing composer draft when opening the project conversation", async () => {
  useNavigationStore.setState({ projectId: "prj_one", sessionId: "ses_existing" });
  useComposerStore.setState({ draft: "已有草稿" });
  renderOps(`/?view=ops&app=${targetId}`, 1440);
  await screen.findByRole("heading", { name: "api" });
  fireEvent.click(screen.getByRole("button", { name: "在项目会话中处理" }));
  expect(useNavigationStore.getState().projectId).toBe("prj_one");
  expect(useComposerStore.getState().draft).toBe("已有草稿");
});

it("supports the full logs page with follow, pause, back-to-latest and return to detail", async () => {
  renderOps(`/?view=ops&app=${targetId}&mode=logs`, 1440);
  expect(await screen.findByRole("heading", { name: "日志" })).toBeVisible();
  expect(await screen.findByText("api")).toBeVisible();
  expect(await screen.findByText("ready")).toBeVisible();
  const follow = screen.getByRole("switch", { name: "跟随最新日志" });
  expect(follow).toHaveAttribute("aria-checked", "true");
  expect(screen.getByText("自动跟随最新日志")).toBeVisible();
  expect(screen.queryByRole("button", { name: "回到最新" })).toBeNull();
  fireEvent.click(follow);
  expect(follow).toHaveAttribute("aria-checked", "false");
  expect(screen.getByText("已暂停自动跟随")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "回到最新" }));
  expect(await screen.findByText("已回到最新日志")).toBeVisible();
  fireEvent.click(follow);
  expect(follow).toHaveAttribute("aria-checked", "true");
  expect(screen.getByText("自动跟随最新日志")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "详情" }));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent(`/?view=ops&app=${targetId}`),
  );
  expect(await screen.findByRole("heading", { name: "api" })).toBeVisible();
});

it("shows logs page errors with a stable retry that recovers", async () => {
  vi.mocked(readFormalLogs)
    .mockRejectedValueOnce(new ApiError(500, "INTERNAL", "raw log error"))
    .mockResolvedValueOnce({ text: "recovered log", cursor: 13, truncated: false });
  renderOps(`/?view=ops&app=${targetId}&mode=logs`, 390);
  expect(await screen.findByText("日志读取失败，请刷新重试。")).toBeVisible();
  expect(screen.queryByText("raw log error")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(await screen.findByText("recovered log")).toBeVisible();
});

it("shows the empty logs page with accessible back navigation", async () => {
  vi.mocked(readFormalLogs).mockResolvedValue({ text: "", cursor: 0, truncated: false });
  renderOps(`/?view=ops&app=${targetId}&mode=logs`, 390);
  expect(await screen.findByText("暂无日志")).toBeVisible();
  expect(screen.getByRole("button", { name: "详情" })).toBeVisible();
});
