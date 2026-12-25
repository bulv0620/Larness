import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { Timeline } from "./Timeline";

const realSend = useTimelineStore.getState().send;

beforeEach(() => {
  useTimelineStore.setState({
    items: [],
    loading: false,
    turn: turnState(),
  });
});

afterEach(() => {
  useTimelineStore.setState({ send: realSend });
});

const checkpoint = (goal: string, at: number) =>
  `Work state checkpoint (verified facts, observed at ${at}).\n{"goal":"${goal}"}`;

it("labels a context-rollover slice as continuing and does not show its answer as final", () => {
  useTimelineStore.setState({
    turn: turnState(),
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "长任务",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
        terminalReason: "continued",
        durationMs: 60_000,
      },
      {
        id: "a1",
        kind: "message",
        role: "assistant",
        text: "阶段性结论，任务还没结束。",
        createdAt: 2,
        turnId: "t1",
      },
    ],
  });

  render(<Timeline />);

  expect(screen.getByRole("button", { name: /执行过程 · 继续执行/ })).toBeInTheDocument();
  expect(screen.queryByText(/执行过程 · 已完成/)).toBeNull();
  expect(screen.queryByTestId("final-answer-bubble")).toBeNull();
});

it("reads a continued chain from its latest slice, not the budget-stopped first one", () => {
  useTimelineStore.setState({
    turn: turnState("running", "t2", 1),
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "重构 todo 页面",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
        terminalReason: "budget",
        durationMs: 60_000,
        fileResults: [
          {
            path: "docs/report.md",
            changeType: "created",
            version: "v1",
            existed: true,
            category: "deliverable",
          },
        ],
      },
      {
        id: "p1",
        kind: "plan",
        turnId: "t1",
        title: "第一片计划",
        createdAt: 2,
        steps: [{ id: "read", title: "读取页面", status: "done" }],
      },
      {
        id: "tool1",
        kind: "tool",
        name: "write_file",
        summary: "create docs/report.md",
        args: "",
        status: "done",
        createdAt: 3,
        turnId: "t1",
        resourceTarget: {
          kind: "file",
          scope: { projectId: "project" },
          path: "docs/report.md",
          version: "v1",
        },
      },
      {
        id: "a1",
        kind: "message",
        role: "assistant",
        text: "前半部分已完成。",
        createdAt: 4,
        turnId: "t1",
      },
      {
        id: "u2",
        kind: "message",
        role: "user",
        text: checkpoint("重构 todo", 5),
        createdAt: 5,
        turnId: "t2",
      },
      {
        id: "p2",
        kind: "plan",
        turnId: "t2",
        title: "第二片计划",
        createdAt: 6,
        steps: [{ id: "edit", title: "改写样式", status: "running" }],
      },
      {
        id: "a2",
        kind: "message",
        role: "assistant",
        text: "继续改写样式。",
        createdAt: 7,
        turnId: "t2",
        streaming: true,
      },
    ],
  });

  render(<Timeline />);

  // The task reads as one flow, and the checkpoint is never dumped.
  expect(screen.getAllByLabelText("对话轮次")).toHaveLength(1);
  expect(screen.queryByText(/Work state checkpoint/)).toBeNull();
  // The chain is still running, so nothing settle-only may appear yet.
  const runningHeader = screen.getByRole("button", { name: /执行过程 · 生成中/ });
  // The grouped chain already crossed a slice boundary; the running label says
  // so instead of looking like a fresh start.
  expect(runningHeader).toHaveAccessibleName(/已自动继续 1 次/);
  expect(screen.queryByRole("region", { name: "本次成果" })).toBeNull();
  expect(screen.queryByTestId("final-answer-bubble")).toBeNull();
  // The first slice's budget stop must not label a running chain.
  expect(screen.queryByRole("button", { name: /预算停止/ })).toBeNull();
  // Each slice publishing its own plan must not stack two plan cards.
  expect(screen.getByRole("list", { name: "计划 · 0/1 · 第二片计划" })).toBeTruthy();
  expect(screen.queryByRole("list", { name: /第一片计划/ })).toBeNull();
});

it("accumulates the results of every slice in a continued chain", () => {
  useTimelineStore.setState({
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "整理文档",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
        terminalReason: "budget",
        durationMs: 60_000,
        fileResults: [
          {
            path: "docs/report.md",
            changeType: "created",
            version: "v1",
            existed: true,
            category: "deliverable",
          },
          {
            path: "tmp/probe.mjs",
            changeType: "created",
            version: "v1",
            existed: true,
            category: "process",
          },
        ],
      },
      {
        id: "tool-report",
        kind: "tool",
        name: "write_file",
        summary: "create docs/report.md",
        args: "",
        status: "done",
        createdAt: 2,
        turnId: "t1",
        resourceTarget: {
          kind: "file",
          scope: { projectId: "project" },
          path: "docs/report.md",
          version: "v1",
        },
      },
      {
        id: "tool-probe",
        kind: "tool",
        name: "write_file",
        summary: "create tmp/probe.mjs",
        args: "",
        status: "done",
        createdAt: 3,
        turnId: "t1",
        resourceTarget: {
          kind: "file",
          scope: { projectId: "project" },
          path: "tmp/probe.mjs",
          version: "v1",
        },
      },
      {
        id: "a1",
        kind: "message",
        role: "assistant",
        text: "报告已成文。",
        createdAt: 4,
        turnId: "t1",
      },
      {
        id: "u2",
        kind: "message",
        role: "user",
        text: checkpoint("整理文档", 5),
        createdAt: 5,
        turnId: "t2",
        turnOutcome: "completed",
        durationMs: 30_000,
        fileResultsOmitted: 2,
        fileResults: [
          {
            path: "docs/README.md",
            changeType: "modified",
            version: "v2",
            existed: true,
            category: "deliverable",
          },
        ],
      },
      {
        id: "tool-readme",
        kind: "tool",
        name: "apply_patch",
        summary: "update docs/README.md",
        args: "",
        status: "done",
        createdAt: 6,
        turnId: "t2",
        resourceTarget: {
          kind: "file",
          scope: { projectId: "project" },
          path: "docs/README.md",
          version: "v2",
        },
      },
      {
        id: "a2",
        kind: "message",
        role: "assistant",
        text: "全部完成。",
        createdAt: 7,
        turnId: "t2",
      },
    ],
  });

  render(<Timeline />);

  const results = screen.getByRole("region", { name: "本次成果" });
  // Deliverables from every slice stay listed; process files stay out.
  expect(within(results).getByRole("button", { name: "查看文件 · docs/report.md" })).toBeTruthy();
  expect(within(results).getByRole("button", { name: "查看文件 · docs/README.md" })).toBeTruthy();
  expect(within(results).queryByRole("button", { name: "查看文件 · tmp/probe.mjs" })).toBeNull();
  expect(screen.getByText("另有 2 个文件未列出")).toBeTruthy();
  // The chain reports the summed wall clock and the last slice's outcome.
  expect(
    screen.getByRole("button", { name: /已完成 · 3 次调用 · 90 秒 · 已自动继续 1 次/ }),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: /预算停止/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^执行过程/ }));
  expect(screen.getByText("报告已成文。")).toBeTruthy();
});

it("names the budget that actually fired instead of a generic stop", () => {
  useTimelineStore.setState({
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "跑个长任务",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
        terminalReason: "budget",
        budgetCause: "tokens",
        durationMs: 30_000,
      },
      {
        id: "tool1",
        kind: "tool",
        name: "read_file",
        summary: "read src/app.ts",
        args: "",
        status: "done",
        createdAt: 2,
        turnId: "t1",
      },
    ],
  });

  render(<Timeline />);

  // A spend stop is continuable, so the label names the limit that fired.
  expect(screen.getByRole("button", { name: /已达花费上限/ })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /预算停止/ })).toBeNull();
});

it("keeps the generic wording for turns recorded before the cause existed", () => {
  useTimelineStore.setState({
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "旧任务",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
        terminalReason: "budget",
        durationMs: 30_000,
      },
      {
        id: "tool1",
        kind: "tool",
        name: "read_file",
        summary: "read src/app.ts",
        args: "",
        status: "done",
        createdAt: 2,
        turnId: "t1",
      },
    ],
  });

  render(<Timeline />);

  expect(screen.getByRole("button", { name: /预算停止/ })).toBeTruthy();
});

it("names a stall guard instead of hinting at a continuation", () => {
  useTimelineStore.setState({
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "超时任务",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
        terminalReason: "budget",
        budgetCause: "duration",
        durationMs: 3_600_000,
      },
      {
        id: "tool1",
        kind: "tool",
        name: "read_file",
        summary: "read src/app.ts",
        args: "",
        status: "done",
        createdAt: 2,
        turnId: "t1",
      },
    ],
  });

  render(<Timeline />);

  expect(screen.getByRole("button", { name: /执行超时中止/ })).toBeTruthy();
});

it("hides a superseded slice's interrupted notice once the task continues", () => {
  useTimelineStore.setState({
    turn: turnState("running", "t2", 1),
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "跑完测试",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "interrupted",
      },
      {
        id: "interrupted_t1",
        kind: "error",
        turnId: "t1",
        message: "服务重启或退出",
        createdAt: 2,
      },
      {
        id: "u2",
        kind: "message",
        role: "user",
        text: checkpoint("跑完测试", 3),
        createdAt: 3,
        turnId: "t2",
      },
    ],
  });

  render(<Timeline />);

  // The continuation and its predecessor read as one task, but only the live
  // slice may speak: the old interruption is already answered by continuing.
  expect(screen.getAllByLabelText("对话轮次")).toHaveLength(1);
  const head = document.querySelector(".ws321-head");
  expect(head).toHaveTextContent("启动中");
  expect(within(head as HTMLElement).queryByRole("button")).toBeNull();
  expect(screen.queryByText("上次执行被中断")).toBeNull();
  expect(screen.queryByRole("button", { name: "重试" })).toBeNull();
});

it("keeps only the current slice's stop notice after stopping a continuation", () => {
  useTimelineStore.setState({
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "跑完测试",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "interrupted",
      },
      {
        id: "interrupted_t1",
        kind: "error",
        turnId: "t1",
        message: "服务重启或退出",
        createdAt: 2,
      },
      {
        id: "u2",
        kind: "message",
        role: "user",
        text: checkpoint("跑完测试", 3),
        createdAt: 3,
        turnId: "t2",
        turnOutcome: "cancelled",
      },
      {
        id: "tool_t2",
        kind: "tool",
        name: "read_file",
        summary: "读取配置",
        args: "",
        status: "done",
        createdAt: 4,
        turnId: "t2",
      },
      {
        id: "cancelled_t2",
        kind: "error",
        turnId: "t2",
        message: "已停止当前执行。",
        createdAt: 5,
      },
    ],
  });

  render(<Timeline />);

  expect(screen.getByText("已停止当前执行。")).toBeTruthy();
  expect(screen.queryByText("上次执行被中断")).toBeNull();
  expect(screen.getAllByRole("button", { name: "重试" })).toHaveLength(1);
  expect(screen.getByRole("button", { name: /执行过程 · 已停止/ })).toBeTruthy();
});

it("retries the slice that stopped instead of the task's first prompt", () => {
  const send = vi.fn(async () => {});
  useTimelineStore.setState({ send });
  const resumedInput = checkpoint("跑完测试", 3);
  useTimelineStore.setState({
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "原始任务",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "interrupted",
      },
      {
        id: "interrupted_t1",
        kind: "error",
        turnId: "t1",
        message: "服务重启或退出",
        createdAt: 2,
      },
      {
        id: "u2",
        kind: "message",
        role: "user",
        text: resumedInput,
        createdAt: 3,
        turnId: "t2",
        turnOutcome: "cancelled",
      },
      {
        id: "cancelled_t2",
        kind: "error",
        turnId: "t2",
        message: "已停止当前执行。",
        createdAt: 4,
      },
    ],
  });

  render(<Timeline />);

  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(send).toHaveBeenCalledTimes(1);
  // A continued slice retries its checkpoint, keeping the already verified
  // facts instead of restarting from the task's original wording.
  expect(send).toHaveBeenCalledWith(resumedInput);
  expect(send).not.toHaveBeenCalledWith("原始任务");
});

it("retries a checkpoint slice that was interrupted again instead of resuming it", () => {
  const send = vi.fn(async () => {});
  useTimelineStore.setState({ send });
  const resumedInput = checkpoint("跑完测试", 3);
  useTimelineStore.setState({
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "原始任务",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "interrupted",
      },
      {
        id: "interrupted_t1",
        kind: "error",
        turnId: "t1",
        message: "服务重启或退出",
        createdAt: 2,
      },
      {
        id: "u2",
        kind: "message",
        role: "user",
        text: resumedInput,
        createdAt: 3,
        turnId: "t2",
        turnOutcome: "interrupted",
      },
      {
        id: "interrupted_t2",
        kind: "error",
        turnId: "t2",
        message: "服务重启或退出",
        createdAt: 4,
      },
    ],
  });

  render(<Timeline />);

  // A continuation stopped before it could rebuild facts has nothing for the
  // server to resume, so the slice is retried with the checkpoint it already
  // carries instead of offering a resume that would answer 409.
  expect(screen.getAllByText("上次执行被中断")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(resumedInput);
});

it("keeps a client-level error and retries the latest slice", () => {
  const send = vi.fn(async () => {});
  useTimelineStore.setState({ send });
  const resumedInput = checkpoint("整理文档", 3);
  useTimelineStore.setState({
    items: [
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "整理文档",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "interrupted",
      },
      {
        id: "u2",
        kind: "message",
        role: "user",
        text: resumedInput,
        createdAt: 2,
        turnId: "t2",
        turnOutcome: "cancelled",
      },
      {
        id: "error_client",
        kind: "error",
        message: "发送失败：网络中断",
        createdAt: 3,
      },
    ],
  });

  render(<Timeline />);

  // A client-level error keeps its own wording, split the same way as a
  // server notice: what happened on the header, why underneath.
  expect(screen.getByText("发送失败")).toBeTruthy();
  expect(screen.getByText("网络中断")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(send).toHaveBeenCalledWith(resumedInput);
});
