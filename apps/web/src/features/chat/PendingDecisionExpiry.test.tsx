import type { ApprovalItem, QuestionItem } from "@larness/shared";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTimelineStore } from "@/stores/timelineStore";
import { PendingApproval } from "./PendingApproval";
import { PendingQuestion } from "./PendingQuestion";

vi.mock("@/lib/env", () => ({ USE_MOCKS: true }));
vi.mock("@/lib/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: { projects: [], sessions: [], models: [] },
    status: "ready",
    isPending: false,
    isError: false,
    isRefetchError: false,
    refetch: async () => undefined,
  }),
}));

const baseTime = new Date("2026-12-22T00:00:00.000Z").getTime();
const originalResolve = useTimelineStore.getState().resolveApproval;
const originalAnswer = useTimelineStore.getState().answerInput;

function approval(expiresAt?: number): ApprovalItem {
  return {
    id: "apv_expiry",
    kind: "approval",
    status: "pending",
    createdAt: baseTime,
    toolName: "apply_patch",
    summary: "update note.txt",
    ...(expiresAt === undefined ? {} : { expiresAt }),
  };
}

function question(expiresAt: number): QuestionItem {
  return {
    id: "inp_expiry",
    kind: "question",
    status: "pending",
    createdAt: baseTime,
    turnId: "turn_1",
    expiresAt,
    questions: [
      {
        index: 0,
        header: "包管理器",
        question: "用哪个包管理器？",
        options: [{ label: "pnpm" }, { label: "npm" }],
      },
    ],
  };
}

let resolveApproval = vi.fn(
  async (_approvalId: string, _decision: "approve" | "reject") => undefined,
);
let answerInput = vi.fn(
  async (
    _inputRequestId: string,
    _action: "answer" | "cancel",
    _answers?: Array<{ questionIndex: number; selected: string[]; other?: string }>,
  ) => undefined,
);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(baseTime);
  resolveApproval = vi.fn(
    async (_approvalId: string, _decision: "approve" | "reject") => undefined,
  );
  answerInput = vi.fn(
    async (
      _inputRequestId: string,
      _action: "answer" | "cancel",
      _answers?: Array<{ questionIndex: number; selected: string[]; other?: string }>,
    ) => undefined,
  );
  useTimelineStore.setState({
    sessionId: "ses_expiry",
    connection: "connected",
    items: [],
    resolveApproval,
    answerInput,
  });
});

afterEach(() => {
  vi.useRealTimers();
  useTimelineStore.setState({
    items: [],
    resolveApproval: originalResolve,
    answerInput: originalAnswer,
  });
});

it("allows approval just before the deadline and keeps approval without expiresAt compatible", () => {
  useTimelineStore.setState({ items: [{ ...approval(baseTime + 650), id: "apv_early" }] });
  const first = render(<PendingApproval />);
  vi.setSystemTime(baseTime + 649);
  fireEvent.click(screen.getByRole("button", { name: "批准执行" }));
  expect(resolveApproval).toHaveBeenCalledWith("apv_early", "approve");
  first.unmount();

  resolveApproval.mockClear();
  useTimelineStore.setState({ items: [{ ...approval(), id: "apv_legacy" }] });
  render(<PendingApproval />);
  fireEvent.click(screen.getByRole("button", { name: "批准执行" }));
  expect(resolveApproval).toHaveBeenCalledWith("apv_legacy", "approve");
});

it("blocks approve, reject and exact-deadline approval before the next timer tick", () => {
  for (const action of ["approve", "reject"] as const) {
    resolveApproval.mockClear();
    vi.setSystemTime(baseTime);
    const item = { ...approval(baseTime + 650), id: `apv_${action}` };
    useTimelineStore.setState({ items: [item] });
    const view = render(<PendingApproval />);
    const button =
      action === "approve"
        ? screen.getByRole("button", { name: "批准执行" })
        : screen.getByRole("button", { name: "拒绝" });
    vi.setSystemTime(baseTime + 650);
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(resolveApproval).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: action === "approve" ? "批准执行" : "拒绝" }),
    ).toBeDisabled();
    expect(screen.getByText("审批已过期，等待任务更新。")).toBeVisible();
    view.unmount();
  }
});

it("refreshes approval expiry when the tab becomes visible again", () => {
  useTimelineStore.setState({ items: [approval(baseTime + 650)] });
  render(<PendingApproval />);
  vi.setSystemTime(baseTime + 900);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(screen.getByRole("button", { name: "批准执行" })).toBeDisabled();
  expect(screen.getByText("审批已过期，等待任务更新。")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "批准执行" }));
  expect(resolveApproval).not.toHaveBeenCalled();
});

it("allows question submit before expiry and blocks stale submit plus confirmed skip after expiry", async () => {
  useTimelineStore.setState({ items: [question(baseTime + 650)] });
  const first = render(<PendingQuestion />);
  vi.setSystemTime(baseTime + 649);
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
  expect(answerInput).toHaveBeenCalledWith("inp_expiry", "answer", [
    { questionIndex: 0, selected: [] },
  ]);
  first.unmount();

  answerInput.mockClear();
  vi.setSystemTime(baseTime);
  useTimelineStore.setState({ items: [question(baseTime + 650)] });
  const second = render(<PendingQuestion />);
  vi.setSystemTime(baseTime + 750);
  expect(screen.getByRole("button", { name: "提交" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
  expect(answerInput).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "提交" })).toBeDisabled();
  expect(screen.getByText("已超时，Agent 将继续。")).toBeVisible();
  second.unmount();

  answerInput.mockClear();
  vi.setSystemTime(baseTime);
  useTimelineStore.setState({ items: [question(baseTime + 650)] });
  render(<PendingQuestion />);
  fireEvent.click(screen.getByRole("button", { name: "跳过" }));
  expect(screen.getByRole("button", { name: "确认跳过" })).toBeVisible();
  vi.setSystemTime(baseTime + 800);
  fireEvent.click(screen.getByRole("button", { name: "确认跳过" }));
  expect(answerInput).not.toHaveBeenCalled();
  expect(screen.getByText("已超时，Agent 将继续。")).toBeVisible();
});

it("blocks question at the exact deadline and updates expiry on focus recovery", () => {
  useTimelineStore.setState({ items: [question(baseTime + 650)] });
  const view = render(<PendingQuestion />);
  vi.setSystemTime(baseTime + 650);
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
  expect(answerInput).not.toHaveBeenCalled();
  expect(screen.getByText("已超时，Agent 将继续。")).toBeVisible();
  view.unmount();

  vi.setSystemTime(baseTime);
  useTimelineStore.setState({ items: [question(baseTime + 650)] });
  render(<PendingQuestion />);
  vi.setSystemTime(baseTime + 900);
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
  expect(screen.getByRole("button", { name: "提交" })).toBeDisabled();
  expect(screen.getByText("已超时，Agent 将继续。")).toBeVisible();
});
