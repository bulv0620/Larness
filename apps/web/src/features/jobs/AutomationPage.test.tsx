import type { ScheduledJobDto, ScheduledJobRunDto } from "@larness/shared";
import { ToastHost, TooltipProvider } from "@larness/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { ManagementPage } from "@/features/management/ManagementPage";
import { ApiError } from "@/lib/api";
import { useNormalizedAppRoute } from "@/navigation/useAppNavigation";
import {
  cancelJobRun,
  createJob,
  deleteJob,
  getJob,
  getJobRun,
  jobKey,
  jobRunsKey,
  listJobRuns,
  listJobs,
  runJobNow,
  updateJob,
} from "./api";

const now = Date.UTC(2026, 11, 20, 10, 0, 0);

const baseJob: ScheduledJobDto = {
  id: "job_1",
  name: "每日检查",
  projectId: null,
  kind: "script",
  schedule: { type: "cron", expression: "0 9 * * *", timezone: "Asia/Shanghai" },
  enabled: true,
  timeoutSeconds: 600,
  overlapPolicy: "skip",
  missedPolicy: "skip",
  nextRunAt: now + 3_600_000,
  lastRunAt: now - 60_000,
  lastStatus: "succeeded",
  createdAt: now - 120_000,
  updatedAt: now - 60_000,
  archivedAt: null,
  script: { source: 'console.log("ok")' },
  agent: null,
};

const secondJob: ScheduledJobDto = {
  ...baseJob,
  id: "job_2",
  name: "文档链接巡检",
  enabled: false,
  schedule: { type: "interval", seconds: 300, timezone: "Asia/Shanghai" },
  lastStatus: null,
  lastRunAt: null,
  script: { source: 'console.log("second")' },
};

const agentJob: ScheduledJobDto = {
  ...baseJob,
  id: "job_agent",
  name: "Agent 巡检",
  kind: "agent",
  script: null,
  agent: {
    prompt: "检查项目状态",
    model: "deepseek-chat",
    credentialProfileId: "cred_1",
    thinking: null,
    approvalPolicy: "autonomous",
    sessionId: "ses_job_agent",
  },
};

function makeRun(overrides: Partial<ScheduledJobRunDto> = {}): ScheduledJobRunDto {
  return {
    id: "run_1",
    jobId: "job_1",
    trigger: "manual",
    status: "succeeded",
    scheduledFor: now - 60_000,
    startedAt: now - 60_000,
    endedAt: now - 59_000,
    durationMs: 1_000,
    sessionId: null,
    turnId: null,
    exitCode: 0,
    output: "ok",
    errorCode: null,
    errorMessage: null,
    createdAt: now - 60_000,
    ...overrides,
  };
}

const succeededRun = makeRun();

vi.mock("./api", () => ({
  jobsKey: ["jobs"],
  jobsSummaryKey: ["jobs", "summary"],
  jobKey: (id: string) => ["jobs", "detail", id],
  jobRunsKey: (id: string) => ["jobs", "runs", id],
  listJobs: vi.fn(),
  getJob: vi.fn(),
  listJobRuns: vi.fn(),
  getJobRun: vi.fn(),
  createJob: vi.fn(),
  updateJob: vi.fn(),
  deleteJob: vi.fn(),
  runJobNow: vi.fn(),
  cancelJobRun: vi.fn(),
}));

vi.mock("@/lib/workspaceApi", () => ({
  listProjects: vi.fn(async () => []),
  listModelCatalog: vi.fn(async () => ({ groups: [] })),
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
      <button type="button" onClick={() => navigate(1)}>
        test-forward
      </button>
    </>
  );
}

interface MobileFormBox {
  top: number;
  bottom: number;
}

function mockMobileFormFocusLayout(
  width: number,
  height: number,
  boxes: Record<string, MobileFormBox>,
  barHeight = 69,
) {
  const scroller = document.querySelector<HTMLElement>('[data-testid="automation-form-scroll"]');
  const actions = document.querySelector<HTMLElement>('[data-testid="automation-form-actions"]');
  if (scroller === null || actions === null) {
    throw new Error("management scroll/actions missing");
  }
  const barTop = height - barHeight;
  let scrollTop = 0;
  Object.defineProperty(scroller, "scrollTop", {
    configurable: true,
    get: () => scrollTop,
    set: (value: number) => {
      scrollTop = value;
    },
  });
  const makeRect = (top: number, bottom: number): DOMRect =>
    ({
      x: 0,
      y: top,
      top,
      left: 0,
      right: width,
      width,
      bottom,
      height: bottom - top,
      toJSON: () => ({}),
    }) as DOMRect;
  const keyOf = (element: HTMLElement): string => {
    if (element.getAttribute("role") === "alert") {
      return `error:${(element.textContent ?? "").trim()}`;
    }
    if (element instanceof HTMLInputElement && element.type === "checkbox") return "checkbox";
    return element.id;
  };
  const originalGetComputedStyle = window.getComputedStyle.bind(window);
  const styleSpy = vi
    .spyOn(window, "getComputedStyle")
    .mockImplementation((element: Element, pseudo?: string | null) => {
      const style = originalGetComputedStyle(element, pseudo ?? undefined);
      if (element !== actions) return style;
      return new Proxy(style, {
        get(target, property, receiver) {
          if (property === "position") return "fixed";
          const value = Reflect.get(target, property, receiver);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    });
  const originalRect = HTMLElement.prototype.getBoundingClientRect;
  const rectSpy = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function patchedMobileRect(this: HTMLElement) {
      if (this === scroller) return makeRect(0, height);
      if (this === actions) return makeRect(barTop, height);
      const box = boxes[keyOf(this)];
      if (box !== undefined) return makeRect(box.top - scrollTop, box.bottom - scrollTop);
      return originalRect.call(this);
    });
  return {
    scroller,
    barTop,
    restore() {
      rectSpy.mockRestore();
      styleSpy.mockRestore();
    },
  };
}

function expectErrorAboveActionBar(
  layout: { scroller: HTMLElement; barTop: number },
  active: HTMLElement,
  error: HTMLElement,
): void {
  expect(document.activeElement).toBe(active);
  const activeRect = active.getBoundingClientRect();
  const errorRect = error.getBoundingClientRect();
  expect(layout.scroller.scrollTop).toBeGreaterThan(0);
  expect(activeRect.top).toBeGreaterThanOrEqual(0);
  expect(activeRect.bottom).toBeLessThanOrEqual(layout.barTop);
  expect(errorRect.top).toBeGreaterThanOrEqual(0);
  expect(errorRect.bottom).toBeLessThanOrEqual(layout.barTop);
}

async function findByAlert(text: string): Promise<HTMLElement> {
  const node = await screen.findByText(text, { exact: true });
  const alert = node.closest<HTMLElement>('[role="alert"]');
  if (alert === null) throw new Error(`missing alert for ${text}`);
  return alert;
}

function renderAt(initialEntry: string, width = 1440) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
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
  vi.mocked(listJobs).mockResolvedValue({ items: [baseJob, secondJob] });
  vi.mocked(getJob).mockImplementation(async (id: string) => {
    if (id === "job_1") return baseJob;
    if (id === "job_2") return secondJob;
    if (id === "job_agent") return agentJob;
    throw new ApiError(404, "NOT_FOUND", "Job not found");
  });
  vi.mocked(listJobRuns).mockResolvedValue({ items: [succeededRun], nextCursor: null });
  vi.mocked(getJobRun).mockRejectedValue(new ApiError(404, "NOT_FOUND", "Job run not found"));
  vi.mocked(updateJob).mockResolvedValue({ ...baseJob, enabled: false });
  vi.mocked(deleteJob).mockResolvedValue(undefined);
  vi.mocked(runJobNow).mockResolvedValue(makeRun({ status: "queued", startedAt: null }));
  vi.mocked(cancelJobRun).mockResolvedValue(makeRun({ status: "cancelled" }));
  vi.mocked(createJob).mockResolvedValue(baseJob);
});

it("shows a list read error without presenting it as an empty list", async () => {
  vi.mocked(listJobs).mockRejectedValueOnce(new ApiError(500, "INTERNAL", "raw secret error"));
  renderAt("/?view=automation");
  expect(await screen.findByText("任务列表读取失败，请刷新重试。")).toBeVisible();
  expect(screen.queryByText("还没有自动化任务")).toBeNull();
  expect(screen.queryByText(/raw secret error/)).toBeNull();
});

it("shows the empty state with a create action and creates a script job", async () => {
  vi.mocked(listJobs).mockResolvedValue({ items: [] });
  renderAt("/?view=automation");
  expect(await screen.findByText("还没有自动化任务")).toBeVisible();
  expect(screen.getByText("还没有自动化任务").closest("[data-empty-state]")).not.toBeNull();
  expect(screen.queryByText(/按计划运行项目任务/)).toBeNull();
  expect(screen.getAllByRole("button", { name: "新建任务" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "新建任务" }));
  expect(await screen.findByRole("heading", { name: "新建任务" })).toBeVisible();
  expect(screen.getByText("脚本以本机账户权限运行，可访问项目外文件和网络。")).toBeVisible();
  fireEvent.change(screen.getByLabelText("任务名称"), { target: { value: "新的任务" } });
  fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
  await waitFor(() =>
    expect(createJob).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "新的任务",
        projectId: null,
        kind: "script",
        schedule: { type: "cron", expression: "0 9 * * *", timezone: expect.any(String) },
        enabled: true,
        timeoutSeconds: 600,
        missedPolicy: "skip",
        script: { source: 'console.log("hello")' },
      }),
    ),
  );
  await waitFor(() => expect(createJob).toHaveBeenCalled());
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&task=job_1"),
  );
});

it("shows one dismissible stable error for a failed save and keeps the form editable", async () => {
  vi.mocked(createJob).mockRejectedValueOnce(new Error("internal transport failure"));
  renderAt("/?view=automation&mode=create");
  const name = await screen.findByLabelText("任务名称");
  fireEvent.change(name, { target: { value: "待重试的任务" } });
  fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
  expect(await screen.findByText("保存任务失败，请重试。")).toBeVisible();
  expect(screen.queryByText("internal transport failure")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "关闭错误消息" }));
  expect(screen.queryByText("保存任务失败，请重试。")).toBeNull();
  expect(name).toHaveValue("待重试的任务");
  expect(screen.getByRole("button", { name: "创建任务" })).toBeEnabled();
  expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&mode=create");
});

it("maps server validation errors onto the schedule field without navigating", async () => {
  vi.mocked(createJob).mockRejectedValueOnce(
    new ApiError(400, "VALIDATION_ERROR", "Invalid request", {
      details: [{ path: "schedule.expression", message: "Invalid cron expression" }],
    }),
  );
  renderAt("/?view=automation&mode=create");
  fireEvent.change(await screen.findByLabelText("任务名称"), {
    target: { value: "坏的任务" },
  });
  fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
  expect(await screen.findByText("Cron 表达式无效，请检查后重试。")).toBeVisible();
  expect(screen.getByLabelText("Cron（分 时 日 月 周）")).toHaveAttribute("aria-invalid", "true");
  expect(screen.queryByText("Invalid cron expression")).toBeNull();
  expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&mode=create");
});

it("lists jobs, opens the detail, shows run history and runs manually", async () => {
  renderAt("/?view=automation");
  const row = await screen.findByRole("button", { name: /每日检查/ });
  expect(row).toHaveTextContent("0 9 * * * · 上次运行成功");
  expect(row).not.toHaveTextContent("Asia/Shanghai");
  fireEvent.click(row);
  expect(await screen.findByRole("heading", { name: "每日检查" })).toBeVisible();
  expect(screen.getByText("Cron 0 9 * * * · Asia/Shanghai")).toBeVisible();
  expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&task=job_1");
  fireEvent.click(await screen.findByRole("button", { name: /· 成功/ }));
  expect(await screen.findByText("ok")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "立即运行" }));
  await waitFor(() => expect(runJobNow).toHaveBeenCalledWith("job_1"));
});

it("shows failed warning summaries without hiding disabled state or invents metrics", async () => {
  const failedJob = { ...baseJob, lastStatus: "failed" as const, name: "夜间回归测试" };
  vi.mocked(listJobs).mockResolvedValue({ items: [failedJob, secondJob] });
  renderAt("/?view=automation");
  expect(await screen.findByText("上次运行失败")).toBeVisible();
  expect(screen.getByRole("button", { name: /文档链接巡检/ })).toHaveTextContent("已暂停");
});

it("disables a job from the detail view and shows a stable error on failure", async () => {
  renderAt("/?view=automation&task=job_1");
  await screen.findByRole("heading", { name: "每日检查" });
  fireEvent.click(screen.getByRole("button", { name: "暂停任务" }));
  await waitFor(() => expect(updateJob).toHaveBeenCalledWith("job_1", { enabled: false }));
  await waitFor(() => expect(screen.getByText("任务已暂停")).toBeVisible());
});

it("toggles a list job from its own switch without navigating or changing selection", async () => {
  renderAt("/?view=automation");
  const toggle = await screen.findByRole("switch", { name: "暂停 每日检查" });
  expect(await screen.findByRole("heading", { name: "每日检查" })).toBeVisible();
  fireEvent.click(toggle);
  await waitFor(() => expect(updateJob).toHaveBeenCalledWith("job_1", { enabled: false }));
  expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation");
  expect(screen.getByRole("heading", { name: "每日检查" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "文档链接巡检" })).toBeNull();
});

it("requires a risk confirmation for autonomous Agent jobs", async () => {
  const user = userEvent.setup();
  renderAt("/?view=automation&mode=create");
  fireEvent.change(await screen.findByLabelText("任务名称"), {
    target: { value: "Agent 任务" },
  });
  await user.click(screen.getByRole("button", { name: "类型" }));
  await user.click(screen.getByRole("menuitemradio", { name: "Agent" }));
  fireEvent.change(screen.getByLabelText("Agent 提示词"), {
    target: { value: "检查项目" },
  });
  await user.click(screen.getByRole("button", { name: "审批策略" }));
  await user.click(screen.getByRole("menuitemradio", { name: "完全自主" }));
  fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
  expect(await screen.findByText("请先确认完全自主风险")).toBeVisible();
  expect(createJob).not.toHaveBeenCalled();
});

it("deletes a job only after confirmation and returns to the list", async () => {
  renderAt("/?view=automation&task=job_1");
  await screen.findByRole("heading", { name: "每日检查" });
  fireEvent.click(screen.getByRole("button", { name: "删除任务" }));
  const dialog = await screen.findByRole("alertdialog", { name: "删除任务？" });
  expect(dialog).toHaveTextContent("每日检查");
  expect(dialog).toHaveTextContent("删除后不再触发，运行历史保留。运行中的任务会被取消。");
  fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
  expect(deleteJob).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "删除任务" }));
  const second = await screen.findByRole("alertdialog", { name: "删除任务？" });
  fireEvent.click(within(second).getByRole("button", { name: "确认删除" }));
  await waitFor(() => expect(deleteJob).toHaveBeenCalledWith("job_1"));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=automation$/),
  );
});

it("keeps the task and shows a stable dialog error when deletion fails", async () => {
  vi.mocked(deleteJob).mockRejectedValueOnce(new ApiError(409, "CONFLICT", "locked"));
  renderAt("/?view=automation&task=job_1");
  await screen.findByRole("heading", { name: "每日检查" });
  fireEvent.click(screen.getByRole("button", { name: "删除任务" }));
  const dialog = await screen.findByRole("alertdialog", { name: "删除任务？" });
  fireEvent.click(within(dialog).getByRole("button", { name: "确认删除" }));
  expect(await screen.findByText("状态已变化，请刷新后重试。")).toBeVisible();
  expect(screen.queryByText("locked")).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
  expect(await screen.findByRole("heading", { name: "每日检查" })).toBeVisible();
});

it("paginates run history with the server cursor and cancels active runs", async () => {
  const run2 = makeRun({ id: "run_2", status: "running" });
  vi.mocked(listJobRuns)
    .mockResolvedValueOnce({ items: [succeededRun], nextCursor: "run_1" })
    .mockResolvedValueOnce({ items: [run2], nextCursor: null });
  renderAt("/?view=automation&task=job_1");
  fireEvent.click(await screen.findByRole("button", { name: /· 成功/ }));
  await screen.findByText("ok");
  expect(screen.getByRole("button", { name: "加载更多" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "加载更多" }));
  await waitFor(() => expect(listJobRuns).toHaveBeenCalledWith("job_1", "run_1"));
  expect(await screen.findByText(/· 运行中/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "取消运行" }));
  await waitFor(() => expect(cancelJobRun).toHaveBeenCalledWith("run_2"));
});

it("selects a run with replace and re-runs failed runs as a new manual run", async () => {
  const failed = makeRun({
    id: "run_failed",
    status: "failed",
    exitCode: 1,
    output: "check failed",
    errorCode: "JOB_SCRIPT_FAILED",
    errorMessage: "脚本以退出码 1 结束",
  });
  vi.mocked(listJobRuns).mockResolvedValue({ items: [failed, succeededRun], nextCursor: null });
  renderAt("/?view=automation&task=job_1");
  fireEvent.click(await screen.findByRole("button", { name: /· 失败/ }));
  expect(await screen.findByText("check failed")).toBeVisible();
  expect(screen.getByText("脚本以退出码 1 结束")).toBeVisible();
  expect(screen.getByTestId("test-url")).toHaveTextContent(
    "/?view=automation&task=job_1&run=run_failed",
  );
  fireEvent.click(screen.getByRole("button", { name: "重新运行" }));
  await waitFor(() => expect(runJobNow).toHaveBeenCalledWith("job_1"));
});

it("shows missing run detail instead of falling back to another run", async () => {
  renderAt("/?view=automation&task=job_1&run=run_missing");
  expect(await screen.findByText("找不到该运行记录。")).toBeVisible();
  expect(screen.queryByText("ok")).toBeNull();
});

it("renders split layout at 900px and stacked detail navigation below 900px", async () => {
  const wide = renderAt("/?view=automation&task=job_1", 900);
  await screen.findByRole("heading", { name: "每日检查" });
  expect(screen.getByTestId("automation-workspace")).toHaveAttribute("data-layout", "split");
  expect(screen.getByRole("button", { name: /每日检查/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "编辑" })).toBeVisible();
  wide.unmount();

  renderAt("/?view=automation&task=job_1", 899);
  await screen.findByRole("heading", { name: "每日检查" });
  expect(screen.getByTestId("automation-workspace")).toHaveAttribute("data-layout", "stacked");
  expect(screen.queryByRole("button", { name: /每日检查/ })).toBeNull();
  expect(screen.getByRole("heading", { name: "任务详情" })).toBeVisible();
  expect(screen.getByRole("button", { name: "编辑" })).toBeVisible();
});

it("uses flex panes with independent list and detail scrolling", async () => {
  const split = renderAt("/?view=automation", 1100);
  await screen.findByRole("heading", { name: "每日检查" });
  const workspace = screen.getByTestId("automation-workspace");
  expect(workspace.className).toContain("flex-1");
  expect(workspace.className).toContain("min-h-0");
  const listScroll = screen.getByTestId("automation-list-scroll");
  expect(listScroll.className).toContain("overflow-y-auto");
  const detailScroll = screen.getByTestId("automation-detail-scroll");
  expect(detailScroll.className).toContain("overflow-y-auto");
  expect(screen.getByTestId("automation-list-column")).toContainElement(listScroll);
  split.unmount();

  vi.mocked(listJobs).mockResolvedValueOnce({ items: [] });
  const empty = renderAt("/?view=automation", 1100);
  const placeholder = await screen.findByText("选择一个自动化任务");
  const emptyState = placeholder.closest("[data-empty-state]");
  expect(emptyState?.className).toContain("flex-1");
  expect(emptyState?.className).not.toContain("100dvh");
  expect(screen.getByTestId("automation-list-scroll").className).toContain("overflow-y-auto");
  empty.unmount();
});

it("auto-displays the first job read-only on desktop first entry without history push or writes", async () => {
  renderAt("/?view=automation", 1100);
  expect(await screen.findByRole("heading", { name: "每日检查" })).toBeVisible();
  expect(screen.getByText("任务信息")).toBeVisible();
  expect(screen.getByRole("button", { name: /每日检查/ })).toHaveAttribute("aria-current", "true");
  expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=automation$/);
  expect(createJob).not.toHaveBeenCalled();
  expect(updateJob).not.toHaveBeenCalled();
  expect(deleteJob).not.toHaveBeenCalled();
  expect(runJobNow).not.toHaveBeenCalled();
  expect(cancelJobRun).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: /每日检查/ }));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&task=job_1"),
  );
  fireEvent.click(screen.getByRole("button", { name: /文档链接巡检/ }));
  await screen.findByRole("heading", { name: "文档链接巡检" });
  expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&task=job_2");
  // Switching within an existing detail must not pile a second history entry.
  fireEvent.click(screen.getByRole("button", { name: "test-back" }));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=automation$/),
  );
  // Returning to the list restores the object we came from instead of the first row.
  expect(await screen.findByRole("heading", { name: "文档链接巡检" })).toBeVisible();
  expect(screen.getByRole("button", { name: /文档链接巡检/ })).toHaveAttribute(
    "aria-current",
    "true",
  );
  expect(screen.getByRole("button", { name: /每日检查/ })).not.toHaveAttribute("aria-current");
});

it("keeps the split placeholder when the list is empty, fails, is stacked, or an explicit target is invalid", async () => {
  vi.mocked(listJobs).mockResolvedValueOnce({ items: [] });
  const empty = renderAt("/?view=automation", 1100);
  expect(await screen.findByText("还没有自动化任务")).toBeVisible();
  expect(screen.getByText("还没有自动化任务").closest("[data-empty-state]")).not.toBeNull();
  expect(screen.getByText("选择一个自动化任务")).toBeVisible();
  expect(screen.getByText("选择一个自动化任务").closest("[data-empty-state]")).not.toBeNull();
  expect(screen.queryByTestId("automation-detail")).toBeNull();
  empty.unmount();

  vi.mocked(listJobs).mockRejectedValueOnce(new ApiError(500, "INTERNAL", "raw secret error"));
  const errored = renderAt("/?view=automation", 1100);
  expect(await screen.findByText("任务列表读取失败，请刷新重试。")).toBeVisible();
  expect(screen.queryByTestId("automation-detail")).toBeNull();
  errored.unmount();

  const stacked = renderAt("/?view=automation", 899);
  await screen.findByRole("button", { name: /每日检查/ });
  expect(screen.queryByTestId("automation-detail")).toBeNull();
  expect(screen.getByRole("button", { name: /每日检查/ })).not.toHaveAttribute("aria-current");
  stacked.unmount();

  renderAt("/?view=automation&task=job_missing", 1100);
  expect(await screen.findByText("找不到该自动化任务")).toBeVisible();
  expect(screen.getByText("找不到该自动化任务").closest("[data-empty-state]")).not.toBeNull();
  expect(screen.queryByText("任务不存在或已被删除。")).toBeNull();
  expect(screen.queryByRole("heading", { name: "每日检查" })).toBeNull();
  expect(screen.getByRole("button", { name: /每日检查/ })).not.toHaveAttribute("aria-current");
  fireEvent.click(screen.getByRole("button", { name: "返回任务列表" }));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=automation$/),
  );
  expect(screen.queryByRole("heading", { name: "每日检查" })).toBeNull();
  expect(screen.getByText("选择一个自动化任务")).toBeVisible();
});

it("does not switch to another task after deleting the auto-displayed task", async () => {
  vi.mocked(deleteJob).mockResolvedValueOnce(undefined);
  vi.mocked(listJobs)
    .mockResolvedValueOnce({ items: [baseJob, secondJob] })
    .mockResolvedValue({ items: [secondJob] });
  renderAt("/?view=automation", 1100);
  expect(await screen.findByRole("heading", { name: "每日检查" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "删除任务" }));
  const dialog = await screen.findByRole("alertdialog", { name: "删除任务？" });
  fireEvent.click(within(dialog).getByRole("button", { name: "确认删除" }));
  await waitFor(() => expect(deleteJob).toHaveBeenCalledWith("job_1"));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=automation$/),
  );
  expect(await screen.findByText("选择一个自动化任务")).toBeVisible();
  expect(screen.getByText("选择一个自动化任务").closest("[data-empty-state]")).not.toBeNull();
  expect(screen.queryByRole("heading", { name: "文档链接巡检" })).toBeNull();
});

it("renders agent job details including session link and type metadata", async () => {
  renderAt("/?view=automation&task=job_agent");
  expect(await screen.findByRole("heading", { name: "Agent 巡检" })).toBeVisible();
  expect(screen.getByText(/Agent 任务/)).toBeVisible();
  expect(screen.getByText("完全自主")).toBeVisible();
  expect(screen.getByText("检查项目状态")).toBeVisible();
  expect(screen.getByRole("button", { name: "打开任务会话" })).toBeVisible();
  expect(
    screen.queryByText(
      "脚本以本机账户权限运行，可访问项目外文件和网络。输出有长度限制并经过脱敏。",
    ),
  ).toBeNull();
});

it("shows script permission warning, kind metadata and compact scheduling limits in script details", async () => {
  renderAt("/?view=automation&task=job_1");
  await screen.findByRole("heading", { name: "每日检查" });
  expect(screen.getByText(/脚本任务/)).toBeVisible();
  expect(
    screen.getByText("脚本以本机账户权限运行，可访问项目外文件和网络。输出有长度限制并经过脱敏。"),
  ).toBeVisible();
  expect(screen.getByText('console.log("ok")')).toBeVisible();
  const limits = screen.getByTestId("automation-schedule-limits");
  expect(within(limits).getByText("超时")).toBeVisible();
  expect(within(limits).getByText("600 秒")).toBeVisible();
  expect(within(limits).getByText("错过触发")).toBeVisible();
  expect(within(limits).getByText("跳过")).toBeVisible();
});

it("shows not found for a missing task route and returns to the list", async () => {
  renderAt("/?view=automation&task=job_missing");
  expect(await screen.findByText("找不到该自动化任务")).toBeVisible();
  expect(screen.queryByRole("heading", { name: "每日检查" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "返回任务列表" }));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=automation$/),
  );
});

it("keeps the edit flow's latest data after save and browser forward, isolating task B", async () => {
  const jobs: Record<string, ScheduledJobDto> = {
    job_1: { ...baseJob },
    job_2: { ...secondJob, id: "job_2", name: "文档链接巡检" },
  };
  vi.mocked(getJob).mockImplementation(async (id: string) => {
    const job = jobs[id];
    if (!job) throw new ApiError(404, "NOT_FOUND", "Job not found");
    return job;
  });
  vi.mocked(updateJob).mockImplementation(async (id: string, patch) => {
    const current = jobs[id];
    if (!current) throw new ApiError(404, "NOT_FOUND", "Job not found");
    const next: ScheduledJobDto = {
      ...current,
      name: patch.name ?? current.name,
      enabled: patch.enabled ?? current.enabled,
      updatedAt: current.updatedAt + 1_000,
    };
    jobs[id] = next;
    return next;
  });

  const first = renderAt("/?view=automation&task=job_1");
  await screen.findByRole("heading", { name: "每日检查" });
  fireEvent.click(screen.getByRole("button", { name: "编辑" }));
  const nameInput = await screen.findByLabelText("任务名称");
  expect(nameInput).toHaveValue("每日检查");
  fireEvent.change(nameInput, { target: { value: "每日检查 v2" } });
  fireEvent.click(screen.getByRole("button", { name: "保存更改" }));
  await waitFor(() => expect(updateJob).toHaveBeenCalledWith("job_1", expect.any(Object)));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&task=job_1"),
  );
  expect(await screen.findByRole("heading", { name: "每日检查 v2" })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "test-forward" }));
  expect(await screen.findByLabelText("任务名称")).toHaveValue("每日检查 v2");
  expect(screen.getByTestId("test-url")).toHaveTextContent(
    "/?view=automation&task=job_1&mode=edit",
  );

  // Leaving and checking task B shows its original untouched data.
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&task=job_1"),
  );
  first.unmount();
  renderAt("/?view=automation&task=job_2");
  expect(await screen.findByRole("heading", { name: "文档链接巡检" })).toBeVisible();
  expect(jobs.job_2?.name).toBe("文档链接巡检");
  expect(jobs.job_1?.name).toBe("每日检查 v2");
});

it("blocks editing when the route is missing a task id and never renders a template", async () => {
  renderAt("/?view=automation&mode=edit");
  expect(await screen.findByText("找不到该自动化任务")).toBeVisible();
  expect(screen.getByText(/缺少有效的任务 ID/)).toBeVisible();
  expect(screen.queryByLabelText("任务名称")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "返回任务列表" }));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=automation$/),
  );
});

it("confirms before discarding dirty edits and restores the form on cancel", async () => {
  renderAt("/?view=automation&task=job_1&mode=edit");
  const nameInput = await screen.findByLabelText("任务名称");
  fireEvent.change(nameInput, { target: { value: "未保存的修改" } });
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  const dialog = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
  fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
  expect(nameInput).toHaveValue("未保存的修改");
  expect(screen.getByTestId("test-url")).toHaveTextContent(
    "/?view=automation&task=job_1&mode=edit",
  );
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  const second = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
  fireEvent.click(within(second).getByRole("button", { name: "放弃更改" }));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent("/?view=automation&task=job_1"),
  );
});

it("disables immutable project and kind controls while editing existing jobs", async () => {
  renderAt("/?view=automation&task=job_1&mode=edit");
  await screen.findByLabelText("任务名称");
  expect(screen.getByRole("button", { name: "项目" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "类型" })).toBeDisabled();
});

it("replaces direct edit history with the detail after saving", async () => {
  const updated = { ...baseJob, name: "直达编辑保存" };
  vi.mocked(updateJob).mockResolvedValueOnce(updated);
  vi.mocked(getJob).mockImplementation(async (id: string) => (id === "job_1" ? updated : baseJob));
  renderAt("/?view=automation&task=job_1&mode=edit");
  const name = await screen.findByLabelText("任务名称");
  fireEvent.change(name, { target: { value: "直达编辑保存" } });
  fireEvent.click(screen.getByRole("button", { name: "保存更改" }));
  await waitFor(() => expect(updateJob).toHaveBeenCalledWith("job_1", expect.any(Object)));
  await waitFor(() =>
    expect(screen.getByTestId("test-url")).toHaveTextContent(/^\/\?view=automation&task=job_1$/),
  );
  expect(screen.getByTestId("test-url")).not.toHaveTextContent("mode=edit");
  expect(await screen.findByRole("heading", { name: "直达编辑保存" })).toBeVisible();
});

it("validates interval bounds, timezone and script source inline with focus", async () => {
  renderAt("/?view=automation&mode=create");
  fireEvent.change(await screen.findByLabelText("任务名称"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
  expect(await screen.findByText("请填写任务名称")).toBeVisible();
  expect(screen.getByLabelText("任务名称")).toHaveAttribute("aria-invalid", "true");
  expect(document.activeElement).toBe(screen.getByLabelText("任务名称"));

  fireEvent.change(screen.getByLabelText("任务名称"), { target: { value: "边界任务" } });
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "触发方式" }));
  await user.click(screen.getByRole("menuitemradio", { name: "固定间隔" }));
  fireEvent.change(screen.getByLabelText("间隔（秒）"), { target: { value: "604801" } });
  fireEvent.change(screen.getByLabelText("时区（IANA）"), { target: { value: " " } });
  fireEvent.change(screen.getByLabelText("脚本源码（Node ESM）"), {
    target: { value: "  " },
  });
  fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
  expect(await screen.findByText("间隔不能超过 604800 秒")).toBeVisible();
  expect(screen.getByText("请填写 IANA 时区")).toBeVisible();
  expect(screen.getByText("请填写脚本源码")).toBeVisible();
  expect(createJob).not.toHaveBeenCalled();
});

it("scrolls lower-half script errors above the fixed mobile action bar at 390 and 320", async () => {
  for (const [width, height] of [
    [390, 844],
    [320, 568],
  ] as const) {
    const view = renderAt("/?view=automation&mode=create", width);
    fireEvent.change(await screen.findByLabelText("任务名称"), {
      target: { value: "焦点验证" },
    });
    const source = screen.getByLabelText("脚本源码（Node ESM）");
    fireEvent.change(source, { target: { value: "" } });
    const layout = mockMobileFormFocusLayout(width, height, {
      "auto-source": { top: height - 50, bottom: height + 110 },
      "error:请填写脚本源码": { top: height + 116, bottom: height + 134 },
    });
    try {
      fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
      const error = await findByAlert("请填写脚本源码");
      expect(source).toHaveAttribute("aria-invalid", "true");
      expectErrorAboveActionBar(layout, source, error);
    } finally {
      layout.restore();
      view.unmount();
    }
  }
});

it("scrolls Agent prompt and autonomous confirmation errors above the fixed mobile action bar", async () => {
  const user = userEvent.setup();
  const promptView = renderAt("/?view=automation&mode=create", 390);
  fireEvent.change(await screen.findByLabelText("任务名称"), {
    target: { value: "Agent 焦点" },
  });
  await user.click(screen.getByRole("button", { name: "类型" }));
  await user.click(screen.getByRole("menuitemradio", { name: "Agent" }));
  const prompt = screen.getByLabelText("Agent 提示词");
  const promptLayout = mockMobileFormFocusLayout(390, 844, {
    "auto-prompt": { top: 800, bottom: 912 },
    "error:请填写 Agent 提示词": { top: 918, bottom: 936 },
  });
  try {
    fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
    const error = await findByAlert("请填写 Agent 提示词");
    expect(prompt).toHaveAttribute("aria-invalid", "true");
    expectErrorAboveActionBar(promptLayout, prompt, error);
  } finally {
    promptLayout.restore();
    promptView.unmount();
  }

  const approvalView = renderAt("/?view=automation&mode=create", 390);
  fireEvent.change(await screen.findByLabelText("任务名称"), {
    target: { value: "完全自主焦点" },
  });
  await user.click(screen.getByRole("button", { name: "类型" }));
  await user.click(screen.getByRole("menuitemradio", { name: "Agent" }));
  fireEvent.change(screen.getByLabelText("Agent 提示词"), {
    target: { value: "检查项目" },
  });
  await user.click(screen.getByRole("button", { name: "审批策略" }));
  await user.click(screen.getByRole("menuitemradio", { name: "完全自主" }));
  const checkbox = screen.getByRole("checkbox");
  const approvalLayout = mockMobileFormFocusLayout(390, 844, {
    checkbox: { top: 850, bottom: 868 },
    "error:请先确认完全自主风险": { top: 874, bottom: 892 },
  });
  try {
    fireEvent.click(screen.getByRole("button", { name: "创建任务" }));
    const error = await findByAlert("请先确认完全自主风险");
    expect(checkbox).toHaveAttribute("aria-invalid", "true");
    expectErrorAboveActionBar(approvalLayout, checkbox, error);
  } finally {
    approvalLayout.restore();
    approvalView.unmount();
  }
});

it("opens a task session in the workspace from an Agent job", async () => {
  const { useNavigationStore } = await import("@/stores/navigationStore");
  renderAt("/?view=automation&task=job_agent");
  await screen.findByRole("heading", { name: "Agent 巡检" });
  fireEvent.click(screen.getByRole("button", { name: "打开任务会话" }));
  await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_job_agent"));
  expect(useNavigationStore.getState().pinnedSessionId).toBe("ses_job_agent");
  expect(await screen.findByTestId("workspace-stub")).toBeVisible();
});

it("uses a reachable sticky action bar with safe area and 44px controls on mobile forms", async () => {
  const create = renderAt("/?view=automation&mode=create", 390);
  const createActions = await screen.findByTestId("automation-form-actions");
  expect(screen.getByRole("group", { name: "表单操作" })).toBe(createActions);
  expect(createActions.className).toContain("fixed");
  expect(createActions.className).toContain("inset-x-0");
  expect(createActions.className).toContain("bottom-0");
  expect(createActions.className).toContain("pb-[calc(var(--ds-safe-bottom)+12px)]");
  expect(createActions.className).toContain("min-[900px]:static");
  expect(screen.getByTestId("automation-form").querySelector("form")?.className).toContain(
    "max-[899px]:pb-8",
  );
  const createButton = within(createActions).getByRole("button", { name: "创建任务" });
  const cancelCreate = within(createActions).getByRole("button", { name: "取消" });
  expect(createButton.className).toContain("min-h-11");
  expect(cancelCreate.className).toContain("min-h-11");
  create.unmount();

  renderAt("/?view=automation&task=job_1&mode=edit", 390);
  await screen.findByLabelText("任务名称");
  const editActions = screen.getByTestId("automation-form-actions");
  expect(editActions.className).toContain("fixed");
  expect(editActions.className).toContain("bottom-0");
  expect(within(editActions).getByRole("button", { name: "保存更改" }).className).toContain(
    "min-h-11",
  );
  expect(within(editActions).getByRole("button", { name: "取消" }).className).toContain("min-h-11");

  fireEvent.change(screen.getByLabelText("任务名称"), { target: { value: "移动草稿" } });
  fireEvent.click(within(editActions).getByRole("button", { name: "取消" }));
  const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
  fireEvent.click(within(leave).getByRole("button", { name: "取消" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(screen.getByLabelText("任务名称")).toHaveValue("移动草稿");
});

it("keeps immediate run and rerun disabled after RATE_LIMITED and recovers on a fresh read", async () => {
  const failedRun = makeRun({
    id: "run_failed",
    status: "failed",
    exitCode: 1,
    output: "check failed",
    errorCode: "JOB_SCRIPT_FAILED",
    errorMessage: "脚本以退出码 1 结束",
  });
  vi.mocked(listJobRuns).mockResolvedValue({ items: [failedRun], nextCursor: null });
  vi.mocked(runJobNow).mockRejectedValueOnce(
    new ApiError(429, "RATE_LIMITED", "Manual run is rate limited"),
  );
  const view = renderAt("/?view=automation&task=job_1&run=run_failed");
  await screen.findByText("check failed");

  fireEvent.click(screen.getByRole("button", { name: "立即运行" }));
  expect(await screen.findByText("操作过于频繁，请稍后重试。")).toBeVisible();
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "立即运行" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "重新运行" })).toBeDisabled();
  });
  expect(runJobNow).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "立即运行" }).textContent).toBe("立即运行");
  expect(screen.getByRole("button", { name: "重新运行" }).textContent).toBe("重新运行");

  await act(async () => {
    await view.client.invalidateQueries({ queryKey: jobKey("job_1") });
  });
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "立即运行" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "重新运行" })).toBeEnabled();
  });
  expect(runJobNow).toHaveBeenCalledTimes(1);
});

it("keeps conflict-blocked run actions disabled until a fresh read shows no active run", async () => {
  const failedRun = makeRun({
    id: "run_failed",
    status: "failed",
    exitCode: 1,
    output: "check failed",
    errorCode: "JOB_SCRIPT_FAILED",
    errorMessage: "脚本以退出码 1 结束",
  });
  const activeRun = makeRun({
    id: "run_live",
    status: "running",
    startedAt: now,
    endedAt: null,
    durationMs: null,
    exitCode: null,
    output: null,
    errorCode: null,
    errorMessage: null,
  });
  let runs = [failedRun, activeRun];
  vi.mocked(listJobRuns).mockImplementation(async () => ({ items: runs, nextCursor: null }));
  vi.mocked(runJobNow).mockRejectedValueOnce(
    new ApiError(409, "CONFLICT", "Job is already running"),
  );
  const view = renderAt("/?view=automation&task=job_1&run=run_failed");
  await screen.findByText("check failed");

  fireEvent.click(screen.getByRole("button", { name: "重新运行" }));
  expect(await screen.findByText("任务正在运行，请等待本次运行结束。")).toBeVisible();
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "立即运行" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "重新运行" })).toBeDisabled();
  });

  await act(async () => {
    await view.client.invalidateQueries({ queryKey: jobRunsKey("job_1") });
  });
  expect(screen.getByRole("button", { name: "立即运行" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "重新运行" })).toBeDisabled();

  runs = [
    failedRun,
    {
      ...activeRun,
      status: "succeeded",
      endedAt: now,
      durationMs: 1_000,
      exitCode: 0,
      output: "ok",
    },
  ];
  await act(async () => {
    await view.client.invalidateQueries({ queryKey: jobRunsKey("job_1") });
  });
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "立即运行" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "重新运行" })).toBeEnabled();
  });
  expect(runJobNow).toHaveBeenCalledTimes(1);
});
