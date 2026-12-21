import type { ApprovalItem, QuestionItem } from "@larness/shared";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useTimelineStore } from "@/stores/timelineStore";
import { PendingApproval } from "./PendingApproval";
import { PendingQuestion } from "./PendingQuestion";

vi.mock("@/lib/env", () => ({ USE_MOCKS: true }));
vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({
    data: {
      projects: [{ id: "prj_a", kind: "project", name: "项目 A" }],
      sessions: [],
      models: [],
    },
    status: "ready",
    isPending: false,
    isError: false,
    isRefetchError: false,
    refetch: async () => undefined,
  }),
}));

const approval: ApprovalItem = {
  id: "apv_sync",
  kind: "approval",
  status: "pending",
  createdAt: 1,
  toolName: "apply_patch",
  summary: "update note.txt",
  expiresAt: Date.now() + 60_000,
};
const question: QuestionItem = {
  id: "inp_sync",
  kind: "question",
  status: "pending",
  createdAt: 1,
  turnId: "turn_1",
  expiresAt: Date.now() + 60_000,
  questions: [
    {
      index: 0,
      header: "包管理器",
      question: "用哪个包管理器？",
      options: [{ label: "pnpm" }, { label: "npm" }],
    },
  ],
};

beforeEach(() => {
  useTimelineStore.setState({
    sessionId: "ses_1",
    items: [{ ...approval }, { ...question }],
    connection: "reconnecting",
  });
});

it("disables approval submission while disconnected and re-enables it after sync", async () => {
  const resolve = vi.fn().mockResolvedValue(undefined);
  useTimelineStore.setState({ resolveApproval: resolve });
  render(<PendingApproval />);
  const panel = screen.getByRole("region", { name: "待处理审批" });
  expect(within(panel).getByText("正在同步最新状态，暂不能提交审批。")).toBeVisible();
  expect(within(panel).getByRole("button", { name: "批准执行" })).toBeDisabled();
  expect(within(panel).getByRole("button", { name: "拒绝" })).toBeDisabled();
  fireEvent.click(within(panel).getByRole("button", { name: "批准执行" }));
  expect(resolve).not.toHaveBeenCalled();

  act(() => useTimelineStore.setState({ connection: "connected" }));
  const approve = within(panel).getByRole("button", { name: "批准执行" });
  expect(approve).toBeEnabled();
  fireEvent.click(approve);
  expect(resolve).toHaveBeenCalledWith("apv_sync", "approve");
});

it("keeps question input readable/editable while disconnected but blocks submit and skip", () => {
  const answerInput = vi.fn().mockResolvedValue(undefined);
  useTimelineStore.setState({ answerInput });
  render(<PendingQuestion />);
  const panel = screen.getByRole("region", { name: "需要你的选择" });
  expect(within(panel).getByText("正在同步最新状态，暂不能提交回答。")).toBeVisible();
  fireEvent.click(within(panel).getByRole("button", { name: /pnpm/ }));
  expect(within(panel).getByRole("button", { name: /pnpm/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(within(panel).getByRole("button", { name: "跳过" })).toBeDisabled();
  expect(within(panel).getByRole("button", { name: "提交" })).toBeDisabled();
  fireEvent.click(within(panel).getByRole("button", { name: "提交" }));
  expect(answerInput).not.toHaveBeenCalled();

  act(() => useTimelineStore.setState({ connection: "connected" }));
  expect(within(panel).getByRole("button", { name: "提交" })).toBeEnabled();
  fireEvent.click(within(panel).getByRole("button", { name: "提交" }));
  expect(answerInput).toHaveBeenCalledWith("inp_sync", "answer", [
    { questionIndex: 0, selected: ["pnpm"] },
  ]);
});
