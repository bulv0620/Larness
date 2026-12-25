import type { TimelineItem } from "@larness/shared";
import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";
import { PendingApproval } from "./PendingApproval";
import { Timeline } from "./Timeline";

vi.mock("@/lib/env", () => ({ USE_MOCKS: true }));
vi.mock("@/lib/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries")>()),
  useSessionDetail: () => null,
  useSnapshot: () => ({
    data: {
      models: [{ id: "deepseek-flash", label: "DeepSeek Flash", maxContextTokens: 128000 }],
      projects: [],
      sessions: [],
    },
  }),
  useModelCatalog: () => ({
    catalog: {
      provider: "deepseek",
      credentialProfileId: "cred_mock",
      syncedAt: 1,
      stale: false,
      lastRefreshError: null,
      models: [
        {
          id: "deepseek-flash",
          label: "DeepSeek Flash",
          contextWindow: 128000,
          thinking: {
            supported: true,
            levels: [
              { id: "low", label: "低" },
              { id: "medium", label: "中" },
              { id: "high", label: "高" },
            ],
          },
          default: true,
        },
      ],
    },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  }),
}));
const base: TimelineItem[] = [
  {
    id: "u",
    kind: "message",
    role: "user",
    text: "修复",
    turnId: "turn_a",
    turnOutcome: "completed",
    createdAt: 1,
  },
  {
    id: "m",
    kind: "message",
    role: "assistant",
    text: "先检查文件",
    turnId: "turn_a",
    createdAt: 2,
  },
  {
    id: "t",
    kind: "tool",
    name: "read_file",
    summary: "读取文件",
    args: "",
    status: "done",
    createdAt: 3,
  },
  {
    id: "f",
    kind: "message",
    role: "assistant",
    text: "已完成修复",
    turnId: "turn_a",
    createdAt: 4,
  },
];
const approval: TimelineItem = {
  id: "apv_a",
  kind: "approval",
  toolName: "run_command",
  summary: "pnpm check",
  status: "pending",
  createdAt: 5,
  expiresAt: Date.now() + 60000,
};
beforeEach(() => {
  useNavigationStore.setState({ sessionId: "test-session", projectId: null });
  useTimelineStore.setState({
    items: [],
    sessionId: "test-session",
    turn: turnState(),
    loading: false,
  });
});
it("keeps commentary inside a collapsed turn process and final answer outside", () => {
  useTimelineStore.setState({ items: base });
  render(<Timeline />);
  expect(screen.getByText("已完成修复")).toBeVisible();
  expect(screen.queryByText("先检查文件")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /执行过程 · 已完成 · 1 次调用/ }));
  expect(screen.getByText("先检查文件")).toBeVisible();
  expect(screen.getAllByText("已完成修复")).toHaveLength(1);
  act(() =>
    useTimelineStore.setState({
      items: [...base, { id: "u2", kind: "message", role: "user", text: "下一轮", createdAt: 6 }],
    }),
  );
  expect(screen.getByText("先检查文件")).toBeVisible();
});
it("shows no empty process for a plain answer and renders a real collapsible plan", () => {
  useTimelineStore.setState({
    items: [base[0], base[3]].filter((item): item is TimelineItem => Boolean(item)),
  });
  const view = render(<Timeline />);
  expect(screen.queryByRole("button", { name: /执行过程/ })).toBeNull();
  act(() =>
    useTimelineStore.setState({
      items: [
        ...useTimelineStore.getState().items,
        {
          id: "p",
          kind: "plan",
          title: "修复",
          steps: [
            { id: "a", title: "检查", status: "done" },
            { id: "b", title: "验证", status: "running" },
          ],
          createdAt: 7,
        },
      ],
    }),
  );
  expect(screen.getByRole("list", { name: /^计划 · 1\/2/ })).toBeTruthy();
  expect(screen.getByText("检查")).toBeVisible();
  view.unmount();
});
it("puts interactive approval in the timeline thread above the composer and retains it until confirmed", async () => {
  let confirm: (() => void) | undefined;
  const resolve = vi.fn(
    () =>
      new Promise<void>((done) => {
        confirm = done;
      }),
  );
  useTimelineStore.setState({
    items: [...base, approval],
    turn: turnState("waiting_approval", "turn_approval", 1),
    resolveApproval: resolve,
  });
  render(
    <>
      <Timeline />
      <footer>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Composer />
          </TooltipProvider>
        </QueryClientProvider>
      </footer>
    </>,
  );
  const log = screen.getByRole("log", { name: "会话时间线" });
  const panel = within(log).getByRole("region", { name: "待处理审批" });
  expect(within(panel).getByRole("button", { name: "批准执行" })).toBeVisible();
  const pendingZone = screen.getByTestId("pending-zone");
  expect(pendingZone.contains(panel)).toBe(true);
  fireEvent.click(within(panel).getByRole("button", { name: "批准执行" }));
  expect(panel).toBeVisible();
  expect(within(panel).getByRole("button", { name: "批准执行" })).toBeDisabled();
  await act(async () => {
    confirm?.();
  });
  expect(resolve).toHaveBeenCalledTimes(1);
});
it("shows approval failure inline, disables expired requests and navigates multiple requests", async () => {
  const resolve = vi.fn().mockRejectedValue(new Error("offline"));
  useTimelineStore.setState({
    items: [approval, { ...approval, id: "apv_b", summary: "other", expiresAt: 1 }],
    resolveApproval: resolve,
  });
  render(<PendingApproval />);
  fireEvent.click(screen.getByRole("button", { name: "批准执行" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("审批提交失败，请重试");
  expect(screen.getByRole("alert")).not.toHaveTextContent("offline");
  expect(screen.getByRole("button", { name: "批准执行" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "下一项审批" }));
  expect(screen.getByText("other")).toBeVisible();
  expect(screen.getByRole("button", { name: "批准执行" })).toBeDisabled();
});
it("keeps composer focus when a failure notice settles into the timeline", () => {
  useTimelineStore.setState({
    items: [
      {
        id: "user-fail",
        kind: "message",
        role: "user",
        text: "跑测试",
        createdAt: 1,
        turnId: "turn-fail",
        turnOutcome: "failed",
      },
    ],
    turn: turnState(),
  });
  render(
    <>
      <Timeline />
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Composer />
        </TooltipProvider>
      </QueryClientProvider>
    </>,
  );
  const input = screen.getByRole("textbox", { name: "对话输入" });
  input.focus();
  act(() =>
    useTimelineStore.setState((state) => ({
      items: [
        ...state.items,
        {
          id: "error_turn-fail",
          kind: "error",
          turnId: "turn-fail",
          message: "PROVIDER_UNAVAILABLE: 模型服务暂时不可用，请稍后重试。",
          createdAt: 2,
        },
      ],
    })),
  );
  expect(screen.getByTestId("timeline-error")).toBeVisible();
  expect(input).toHaveFocus();
});

it("Enter never stops a running turn and IME Enter never sends; stop stays explicit", async () => {
  const stop = vi.fn();
  const send = vi.fn();
  useTimelineStore.setState({ turn: turnState("running", "turn_stop", 1), stop, send });
  render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Composer />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  const input = screen.getByRole("textbox", { name: "对话输入" });
  fireEvent.change(input, { target: { value: "下一个任务" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(stop).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "停止执行" }));
  expect(stop).toHaveBeenCalledTimes(1);
  act(() => useTimelineStore.setState({ turn: turnState() }));
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  expect(send).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(send).toHaveBeenCalledWith("下一个任务"));
  expect(screen.queryByText(/正在执行，可先编辑/)).toBeNull();
});

it("shows the persisted reply time next to copy only after streaming ends", () => {
  const timestamp = new Date("2026-11-04T13:20:00Z").getTime();
  const reply: TimelineItem = {
    id: "reply",
    kind: "message",
    role: "assistant",
    text: "回复内容",
    createdAt: timestamp,
    streaming: true,
  };
  useTimelineStore.setState({ items: [reply] });
  const view = render(<Timeline />);
  expect(view.container.querySelector("time")).toBeNull();
  expect(screen.queryByRole("button", { name: "复制答复" })).toBeNull();
  act(() => useTimelineStore.setState({ items: [{ ...reply, streaming: false }] }));
  const copy = screen.getByRole("button", { name: "复制答复" });
  const time = copy.nextElementSibling;
  expect(time?.tagName).toBe("TIME");
  expect(time).toHaveAttribute("dateTime", new Date(timestamp).toISOString());
  expect(time?.textContent).toMatch(/^\d{2}:\d{2}$/);
});

it("hides approval history from the conversation while retaining the live approval panel", () => {
  useTimelineStore.setState({
    items: [
      ...base,
      { ...approval, summary: "待批动作" },
      { ...approval, id: "approved", status: "approved", summary: "已批动作" },
      { ...approval, id: "rejected", status: "rejected", summary: "拒绝动作" },
    ],
  });
  render(<Timeline />);
  const log = screen.getByRole("log", { name: "会话时间线" });
  const panel = within(log).getByRole("region", { name: "待处理审批" });
  expect(panel).toHaveTextContent("待批动作");
  expect(within(log).queryByText(/已批动作|拒绝动作/)).toBeNull();
});
