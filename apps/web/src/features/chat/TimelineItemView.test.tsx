import type { QuestionItem } from "@larness/shared";
import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { TimelineItemView } from "./TimelineItemView";

const settled: QuestionItem = {
  id: "inp_1",
  kind: "question",
  turnId: "turn_1",
  toolCallId: "call_ask",
  status: "answered",
  expiresAt: 10_000,
  createdAt: 1,
  questions: [
    {
      index: 0,
      header: "包管理器",
      question: "用哪个包管理器？",
      options: [{ label: "pnpm" }, { label: "npm" }],
    },
    {
      index: 1,
      header: "范围",
      question: "还要改哪些？",
      multiple: true,
      options: [{ label: "api" }, { label: "web" }],
    },
  ],
  answers: [
    { questionIndex: 0, selected: ["pnpm"] },
    { questionIndex: 1, selected: ["api", "web"], other: "还要改文档" },
  ],
};

it("renders a settled ask as a card with every question and answer", () => {
  render(<TimelineItemView item={settled} />);

  expect(screen.getByText("问答")).toBeVisible();
  const list = screen.getByRole("list", { name: "问答 · 2/2" });
  expect(within(list).getByText("用哪个包管理器？")).toBeVisible();
  expect(within(list).getByText("pnpm")).toBeVisible();
  expect(within(list).getByText("还要改哪些？")).toBeVisible();
  expect(within(list).getByText("api、web、还要改文档")).toBeVisible();
  // The record is a card like the plan, not a collapsed one-line row.
  expect(screen.queryByRole("button")).toBeNull();
});

it("keeps questions that were skipped, marked as unanswered", () => {
  render(
    <TimelineItemView
      item={{ ...settled, status: "cancelled", answers: [{ questionIndex: 0, selected: [] }] }}
    />,
  );

  const list = screen.getByRole("list", { name: "问答 · 0/2 · 已跳过" });
  expect(within(list).getAllByText("未回答")).toHaveLength(2);
});

it("shows a timeout instead of answers", () => {
  render(<TimelineItemView item={{ ...settled, status: "expired", answers: undefined }} />);

  expect(screen.getByRole("list", { name: "问答 · 0/2 · 已超时" })).toBeVisible();
  expect(screen.getByText("已超时")).toBeTruthy();
});

it("does not duplicate the pending question, which lives above the composer", () => {
  const { container } = render(<TimelineItemView item={{ ...settled, status: "pending" }} />);
  expect(container).toBeEmptyDOMElement();
});
