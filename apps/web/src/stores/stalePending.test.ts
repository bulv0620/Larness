import type { ApprovalItem, QuestionItem } from "@larness/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiError, SafeMessageError } from "@/lib/api";
import { useTimelineStore } from "./timelineStore";

const api = vi.hoisted(() => ({ decide: vi.fn(), answer: vi.fn() }));
vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  decideApproval: api.decide,
  answerInputRequest: api.answer,
}));

const approval: ApprovalItem = {
  id: "apv_stale",
  kind: "approval",
  status: "pending",
  createdAt: 1,
  toolName: "apply_patch",
  summary: "update note.txt",
  expiresAt: Date.now() + 60_000,
};
const question: QuestionItem = {
  id: "inp_stale",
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
const originalResolve = useTimelineStore.getState().resolveApproval;
const originalAnswer = useTimelineStore.getState().answerInput;

beforeEach(() => {
  api.decide.mockReset();
  api.answer.mockReset();
  useTimelineStore.setState({
    sessionId: "ses_1",
    connection: "connected",
    items: [{ ...approval }, { ...question }],
    resolveApproval: originalResolve,
    answerInput: originalAnswer,
    syncEvents: vi.fn().mockResolvedValue(undefined),
  });
});

it("refuses stale approval and question submissions while the connection is not confirmed", async () => {
  for (const connection of [
    "reconnecting",
    "connecting",
    "awaiting_subscribe",
    "subscribed_syncing",
    "sync_failed",
  ] as const) {
    useTimelineStore.setState({ connection });
    await expect(
      useTimelineStore.getState().resolveApproval("apv_stale", "approve"),
    ).rejects.toBeInstanceOf(SafeMessageError);
    await expect(
      useTimelineStore
        .getState()
        .answerInput("inp_stale", "answer", [{ questionIndex: 0, selected: ["pnpm"] }]),
    ).rejects.toBeInstanceOf(SafeMessageError);
    await expect(
      useTimelineStore.getState().answerInput("inp_stale", "cancel"),
    ).rejects.toBeInstanceOf(SafeMessageError);
    expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "pending" });
    expect(useTimelineStore.getState().items[1]).toMatchObject({ status: "pending" });
  }
  expect(api.decide).not.toHaveBeenCalled();
  expect(api.answer).not.toHaveBeenCalled();
});

it("reopens actions after reconnect and sync, accepting only the valid pending id", async () => {
  useTimelineStore.setState({ connection: "reconnecting" });
  await expect(
    useTimelineStore.getState().resolveApproval("apv_stale", "approve"),
  ).rejects.toBeInstanceOf(SafeMessageError);
  useTimelineStore.setState({ connection: "connected" });
  api.decide.mockResolvedValueOnce(undefined);
  await useTimelineStore.getState().resolveApproval("apv_stale", "approve");
  expect(api.decide).toHaveBeenCalledWith("apv_stale", "approve");
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "approved" });
  // A resolved item is no longer actionable even while connected.
  await useTimelineStore.getState().resolveApproval("apv_stale", "reject");
  expect(api.decide).toHaveBeenCalledTimes(1);

  api.answer.mockResolvedValueOnce(undefined);
  await useTimelineStore
    .getState()
    .answerInput("inp_stale", "answer", [{ questionIndex: 0, selected: ["npm"] }]);
  expect(api.answer).toHaveBeenCalledWith("inp_stale", "answer", [
    { questionIndex: 0, selected: ["npm"] },
  ]);
  expect(useTimelineStore.getState().items[1]).toMatchObject({ status: "answered" });
});

it("actively reconciles a 409 approval conflict instead of leaving a stale pending card", async () => {
  api.decide.mockRejectedValueOnce(new ApiError(409, "APPROVAL_INVALID", "MARKER_409"));
  useTimelineStore.setState({
    syncEvents: vi.fn(async () => {
      useTimelineStore.setState((state) => ({
        items: state.items.map((item) =>
          item.kind === "approval" && item.id === "apv_stale"
            ? { ...item, status: "rejected" }
            : item,
        ),
      }));
    }),
  });
  await expect(
    useTimelineStore.getState().resolveApproval("apv_stale", "approve"),
  ).rejects.toMatchObject({ code: "APPROVAL_INVALID" });
  expect(useTimelineStore.getState().syncEvents).toHaveBeenCalledTimes(1);
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "rejected" });
});

it("reconciles a 409 question conflict and keeps the effective answer state", async () => {
  api.answer.mockRejectedValueOnce(new ApiError(409, "INPUT_REQUEST_EXPIRED", "MARKER_409"));
  useTimelineStore.setState({
    syncEvents: vi.fn(async () => {
      useTimelineStore.setState((state) => ({
        items: state.items.map((item) =>
          item.kind === "question" && item.id === "inp_stale"
            ? { ...item, status: "cancelled" }
            : item,
        ),
      }));
    }),
  });
  await expect(
    useTimelineStore
      .getState()
      .answerInput("inp_stale", "answer", [{ questionIndex: 0, selected: ["pnpm"] }]),
  ).rejects.toMatchObject({ code: "INPUT_REQUEST_EXPIRED" });
  expect(useTimelineStore.getState().syncEvents).toHaveBeenCalledTimes(1);
  expect(useTimelineStore.getState().items[1]).toMatchObject({ status: "cancelled" });
});

it("rejects expired approval and question decisions before any POST or resync", async () => {
  const sync = vi.fn().mockResolvedValue(undefined);
  useTimelineStore.setState({
    connection: "connected",
    items: [
      { ...approval, expiresAt: Date.now() - 1 },
      { ...question, expiresAt: Date.now() - 1 },
    ],
    syncEvents: sync,
  });
  await expect(
    useTimelineStore.getState().resolveApproval("apv_stale", "approve"),
  ).rejects.toBeInstanceOf(SafeMessageError);
  await expect(
    useTimelineStore.getState().resolveApproval("apv_stale", "reject"),
  ).rejects.toBeInstanceOf(SafeMessageError);
  await expect(
    useTimelineStore
      .getState()
      .answerInput("inp_stale", "answer", [{ questionIndex: 0, selected: ["pnpm"] }]),
  ).rejects.toBeInstanceOf(SafeMessageError);
  await expect(
    useTimelineStore.getState().answerInput("inp_stale", "cancel"),
  ).rejects.toBeInstanceOf(SafeMessageError);
  expect(api.decide).not.toHaveBeenCalled();
  expect(api.answer).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
  expect(useTimelineStore.getState().items).toMatchObject([
    { status: "pending" },
    { status: "pending" },
  ]);
});

it("enforces the exact expiry boundary and preserves legacy approvals without expiresAt", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(1_000);
  try {
    useTimelineStore.setState({
      connection: "connected",
      items: [{ ...approval, id: "apv_exact", expiresAt: 1_000 }],
    });
    await expect(
      useTimelineStore.getState().resolveApproval("apv_exact", "approve"),
    ).rejects.toBeInstanceOf(SafeMessageError);
    expect(api.decide).not.toHaveBeenCalled();

    useTimelineStore.setState({
      connection: "reconnecting",
      items: [{ ...approval, id: "apv_reconnected", expiresAt: 1_000 }],
    });
    await expect(
      useTimelineStore.getState().resolveApproval("apv_reconnected", "approve"),
    ).rejects.toBeInstanceOf(SafeMessageError);
    useTimelineStore.setState({ connection: "connected" });
    await expect(
      useTimelineStore.getState().resolveApproval("apv_reconnected", "reject"),
    ).rejects.toBeInstanceOf(SafeMessageError);
    expect(api.decide).not.toHaveBeenCalled();

    useTimelineStore.setState({
      connection: "connected",
      items: [{ ...approval, id: "apv_before", expiresAt: 1_001 }],
    });
    api.decide.mockResolvedValueOnce(undefined);
    await useTimelineStore.getState().resolveApproval("apv_before", "approve");
    expect(api.decide).toHaveBeenCalledWith("apv_before", "approve");

    const legacyApproval: ApprovalItem = { ...approval };
    delete legacyApproval.expiresAt;
    useTimelineStore.setState({
      connection: "connected",
      items: [{ ...legacyApproval, id: "apv_legacy" }],
    });
    api.decide.mockResolvedValueOnce(undefined);
    await useTimelineStore.getState().resolveApproval("apv_legacy", "reject");
    expect(api.decide).toHaveBeenCalledWith("apv_legacy", "reject");
  } finally {
    clock.mockRestore();
  }
});
