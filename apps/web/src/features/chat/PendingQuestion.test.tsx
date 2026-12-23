import type { QuestionItem } from "@larness/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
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
  useNavigationStore.setState({ focusComposerNonce: 0 });
  useTimelineStore.setState({ items: [question], sessionId: "ses_1" });
});

it("walks multiple questions one at a time and submits on the last step", async () => {
  render(<PendingQuestion />);

  expect(screen.getByRole("heading", { name: "用哪个包管理器？" })).toBeVisible();
  expect(screen.getByText("需要你回答")).toBeVisible();
  expect(screen.getByText(/^\d+s$/)).toBeVisible();
  const primary = screen.getByRole("button", { name: "下一个" });
  const skip = screen.getByRole("button", { name: "跳过" });
  expect(primary.compareDocumentPosition(skip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole("button", { name: "上一个" })).toBeNull();
  expect(screen.queryByRole("button", { name: "提交" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /pnpm/ }));
  expect(screen.getByRole("button", { name: /pnpm/ }).getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(screen.getByRole("button", { name: "下一个" }));
  expect(screen.getByText("还要改哪些？")).toBeVisible();
  expect(screen.queryByRole("button", { name: "下一个" })).toBeNull();
  expect(screen.getByRole("button", { name: "上一个" })).toBeTruthy();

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

it("keeps earlier answers when stepping back", async () => {
  render(<PendingQuestion />);

  fireEvent.click(screen.getByRole("button", { name: /pnpm/ }));
  fireEvent.click(screen.getByRole("button", { name: "下一个" }));
  fireEvent.click(screen.getByRole("button", { name: /api/ }));
  fireEvent.click(screen.getByRole("button", { name: "上一个" }));

  expect(screen.getByText("用哪个包管理器？")).toBeVisible();
  expect(screen.getByRole("button", { name: /pnpm/ }).getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(screen.getByRole("button", { name: "下一个" }));
  expect(screen.getByRole("button", { name: /api/ }).getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(screen.getByRole("button", { name: "提交" }));

  await waitFor(() => {
    expect(useTimelineStore.getState().items[0]).toMatchObject({
      status: "answered",
      answers: [
        { questionIndex: 0, selected: ["pnpm"] },
        { questionIndex: 1, selected: ["api"] },
      ],
    });
  });
});

it("jumps to a question with the header tabs", async () => {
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
  fireEvent.click(screen.getByRole("button", { name: "下一个" }));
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

it("selects options with number keys and advances or submits with Cmd/Ctrl+Enter", async () => {
  render(<PendingQuestion />);
  const panel = screen.getByRole("region", { name: "需要你的选择" });

  fireEvent.keyDown(panel, { key: "2" });
  expect(screen.getByRole("button", { name: "npm" }).getAttribute("aria-pressed")).toBe("true");

  fireEvent.keyDown(panel, { key: "Enter", metaKey: true });
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "pending" });
  expect(screen.getByText("还要改哪些？")).toBeVisible();

  fireEvent.keyDown(panel, { key: "Enter", ctrlKey: true });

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

it("moves real keyboard focus with arrow navigation so Enter activates the highlighted option", async () => {
  const user = userEvent.setup();
  render(<PendingQuestion />);
  const pnpm = screen.getByRole("button", { name: /pnpm/ });
  const npm = screen.getByRole("button", { name: "npm" });
  pnpm.focus();
  await user.keyboard("{ArrowDown}");
  expect(npm).toHaveFocus();
  expect(npm).toHaveClass("is-highlighted");
  expect(pnpm).not.toHaveClass("is-highlighted");
  await user.keyboard("{Enter}");
  expect(npm).toHaveAttribute("aria-pressed", "true");
  expect(pnpm).toHaveAttribute("aria-pressed", "false");
  expect(document.activeElement).toBe(npm);

  fireEvent.click(screen.getByRole("button", { name: "下一个" }));
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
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

it("returns focus to the composer after the pending question is answered", async () => {
  render(<PendingQuestion />);
  fireEvent.click(screen.getByRole("button", { name: /pnpm/ }));
  fireEvent.click(screen.getByRole("button", { name: "下一个" }));
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
  await waitFor(() => {
    expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "answered" });
  });
  await waitFor(() => {
    expect(useNavigationStore.getState().focusComposerNonce).toBe(1);
  });
});

it("supports Space multi-select, number keys and leaves IME composition untouched", async () => {
  const user = userEvent.setup();
  render(<PendingQuestion />);
  const panel = screen.getByRole("region", { name: "需要你的选择" });
  fireEvent.keyDown(panel, { key: "2" });
  expect(screen.getByRole("button", { name: "npm" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.keyDown(panel, { key: "1" });
  expect(screen.getByRole("button", { name: /pnpm/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "npm" })).toHaveAttribute("aria-pressed", "false");

  fireEvent.click(screen.getByRole("tab", { name: "范围" }));
  const api = screen.getByRole("button", { name: "api" });
  api.focus();
  await user.keyboard("{ArrowDown}");
  const web = screen.getByRole("button", { name: "web" });
  expect(web).toHaveFocus();
  await user.keyboard("[Space]");
  expect(web).toHaveAttribute("aria-pressed", "true");
  expect(api).toHaveAttribute("aria-pressed", "false");

  const composing = new KeyboardEvent("keydown", {
    key: "Enter",
    bubbles: true,
    cancelable: true,
    isComposing: true,
  });
  fireEvent(panel, composing);
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "pending" });

  fireEvent.keyDown(panel, { key: "Escape" });
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "pending" });
});
