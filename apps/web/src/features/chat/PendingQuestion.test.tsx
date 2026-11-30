import type { QuestionItem } from "@larness/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useTimelineStore } from "@/stores/timelineStore";
import { PendingQuestion } from "./PendingQuestion";

vi.mock("@/lib/env", () => ({ USE_MOCKS: true }));

const question: QuestionItem = {
  id: "inp_1",
  kind: "question",
  turnId: "turn_1",
  toolCallId: "call_ask",
  status: "pending",
  expiresAt: Date.now() + 60_000,
  createdAt: 1,
  questions: [
    {
      index: 0,
      header: "包管理器",
      question: "用哪个包管理器？",
      options: [{ label: "pnpm", description: "仓库已有 lock" }, { label: "npm" }],
    },
    {
      index: 1,
      header: "范围",
      question: "还要改哪些？",
      multiple: true,
      options: [{ label: "api" }, { label: "web" }],
    },
  ],
};

beforeEach(() => {
  useTimelineStore.setState({ items: [question], sessionId: "ses_1" });
});

it("answers a single question and submits every question in one request", async () => {
  render(<PendingQuestion />);

  fireEvent.click(screen.getByRole("button", { name: /pnpm/ }));
  expect(screen.getByRole("button", { name: /pnpm/ }).getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(screen.getByRole("button", { name: "提交" }));

  await waitFor(() => {
    expect(useTimelineStore.getState().items[0]).toMatchObject({
      kind: "question",
      status: "answered",
      answers: [
        { questionIndex: 0, selected: ["pnpm"] },
        { questionIndex: 1, selected: [] },
      ],
    });
  });
});

it("supports multiple choices plus free text", async () => {
  render(<PendingQuestion />);

  fireEvent.click(screen.getByRole("tab", { name: "范围" }));
  fireEvent.click(screen.getByRole("button", { name: /api/ }));
  fireEvent.click(screen.getByRole("button", { name: /web/ }));
  fireEvent.click(screen.getByRole("button", { name: /其他/ }));
  fireEvent.change(screen.getByLabelText("其他回答"), {
    target: { value: "还要改文档" },
  });
  fireEvent.click(screen.getByRole("button", { name: "提交" }));

  await waitFor(() => {
    expect(useTimelineStore.getState().items[0]).toMatchObject({
      status: "answered",
      answers: [
        { questionIndex: 0, selected: [] },
        { questionIndex: 1, selected: ["api", "web"], other: "还要改文档" },
      ],
    });
  });
});

it("replaces an option with free text in single-choice mode", async () => {
  render(<PendingQuestion />);

  fireEvent.click(screen.getByRole("button", { name: /pnpm/ }));
  fireEvent.click(screen.getByRole("button", { name: /其他/ }));
  fireEvent.change(screen.getByLabelText("其他回答"), {
    target: { value: "yarn" },
  });

  expect(screen.getByRole("button", { name: /pnpm/ }).getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(screen.getByRole("button", { name: "提交" }));

  await waitFor(() => {
    expect(useTimelineStore.getState().items[0]).toMatchObject({
      status: "answered",
      answers: [
        { questionIndex: 0, selected: [], other: "yarn" },
        { questionIndex: 1, selected: [] },
      ],
    });
  });
});

it("skips only after a second confirmation", async () => {
  render(<PendingQuestion />);

  fireEvent.click(screen.getByRole("button", { name: "跳过" }));
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "pending" });
  fireEvent.click(screen.getByRole("button", { name: "确认跳过" }));

  await waitFor(() => {
    expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "cancelled" });
  });
});

it("selects options with number keys and submits with Cmd/Ctrl+Enter", async () => {
  render(<PendingQuestion />);

  fireEvent.keyDown(screen.getByRole("region", { name: "需要你的选择" }), { key: "2" });
  expect(screen.getByRole("button", { name: "npm" }).getAttribute("aria-pressed")).toBe("true");

  fireEvent.keyDown(screen.getByRole("region", { name: "需要你的选择" }), {
    key: "Enter",
    metaKey: true,
  });

  await waitFor(() => {
    expect(useTimelineStore.getState().items[0]).toMatchObject({
      status: "answered",
      answers: [
        { questionIndex: 0, selected: ["npm"] },
        { questionIndex: 1, selected: [] },
      ],
    });
  });
});
