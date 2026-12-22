import type { ApprovalItem, QuestionItem, ServerEvent } from "@larness/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError, SafeMessageError } from "@/lib/api";
import { turnState, useTimelineStore } from "./timelineStore";

const api = vi.hoisted(() => ({
  decide: vi.fn(),
  answer: vi.fn(),
  fetchAllEvents: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  decideApproval: api.decide,
  answerInputRequest: api.answer,
  fetchAllEvents: api.fetchAllEvents,
  getSession: api.getSession,
}));

class FakeWebSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeWebSocket[] = [];
  readonly url: string;
  readyState = FakeWebSocket.CONNECTING;

  constructor(url: string | URL) {
    super();
    this.url = String(url);
    FakeWebSocket.instances.push(this);
  }

  send(_data: string): void {}

  close(): void {
    if (this.readyState === FakeWebSocket.CLOSED) return;
    this.readyState = FakeWebSocket.CLOSED;
  }

  serverOpen(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  serverMessage(data: unknown): void {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(data) }));
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function event(sequence: number, type: string, payload: Record<string, unknown>): ServerEvent {
  return {
    kind: "event",
    protocolVersion: 1,
    topic: "agent",
    streamId: "s",
    sessionId: "s",
    eventId: `evt_${sequence}`,
    sequence,
    timestamp: sequence,
    type,
    payload,
  };
}

const approval: ApprovalItem = {
  id: "apv_cal",
  kind: "approval",
  status: "pending",
  createdAt: 1,
  turnId: "t1",
  toolName: "apply_patch",
  summary: "update note.txt",
  expiresAt: Date.now() + 60_000,
};
const question: QuestionItem = {
  id: "inp_cal",
  kind: "question",
  status: "pending",
  createdAt: 1,
  turnId: "t1",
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
const rejected = event(6, "tool.approval.resolved", {
  turnId: "t1",
  approvalId: "apv_cal",
  decision: "denied",
});
const answered = event(6, "input.resolved", {
  turnId: "t1",
  inputRequestId: "inp_cal",
  status: "answered",
  answers: [{ questionIndex: 0, selected: ["npm"] }],
});

function latestSocket(): FakeWebSocket {
  const socket = FakeWebSocket.instances.at(-1);
  if (!socket) throw new Error("missing socket");
  return socket;
}

async function setupSubscribedSession(): Promise<void> {
  api.fetchAllEvents.mockResolvedValueOnce([]);
  await useTimelineStore.getState().load("s");
  const socket = latestSocket();
  socket.serverOpen();
  socket.serverMessage({ kind: "subscribed", currentSequence: 0 });
  expect(useTimelineStore.getState().connection).toBe("connected");
  api.fetchAllEvents.mockReset();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("WebSocket", FakeWebSocket);
  FakeWebSocket.instances = [];
  api.getSession.mockResolvedValue({
    id: "s",
    projectId: null,
    workspacePath: "/tmp",
    title: "s",
    status: "active",
    modelProfileId: null,
    approvalPolicyId: "standard",
    agentProfile: "coding",
    webSearchEnabled: false,
    createdAt: 1,
    updatedAt: 1,
    lastActivityAt: 1,
    activeTurn: null,
  });
  useTimelineStore.setState({
    sessionId: "s",
    items: [{ ...approval }, { ...question }],
    loading: false,
    connection: "connected",
    loadError: null,
    turn: turnState(),
    contextTokens: 0,
    contextNotice: null,
    modelUsage: {},
    lastSeq: 5,
    scrollToLatestNonce: 0,
  });
});

afterEach(() => {
  useTimelineStore.getState().disconnect();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("locks immediately on an approval 409, queues a fresh pass behind an in-flight sync and only unlocks after it applies", async () => {
  await setupSubscribedSession();
  useTimelineStore.setState({
    items: [{ ...approval }, { ...question }],
    lastSeq: 5,
  });
  const first = deferred<ServerEvent[]>();
  const second = deferred<ServerEvent[]>();
  api.fetchAllEvents
    .mockImplementationOnce(() => first.promise)
    .mockImplementationOnce(() => second.promise);
  const earlierSync = useTimelineStore.getState().syncEvents();
  api.decide.mockRejectedValueOnce(new ApiError(409, "APPROVAL_INVALID", "MARKER_409"));

  await expect(
    useTimelineStore.getState().resolveApproval("apv_cal", "approve"),
  ).rejects.toMatchObject({ code: "APPROVAL_INVALID" });
  expect(useTimelineStore.getState().connection).not.toBe("connected");
  expect(api.decide).toHaveBeenCalledTimes(1);

  // A second click while the fresh authoritative pass is queued must not POST.
  await expect(
    useTimelineStore.getState().resolveApproval("apv_cal", "approve"),
  ).rejects.toBeInstanceOf(SafeMessageError);
  expect(api.decide).toHaveBeenCalledTimes(1);

  // The old in-flight pass must not unlock the locked session on its own.
  first.resolve([]);
  await Promise.resolve();
  await Promise.resolve();
  expect(useTimelineStore.getState().connection).not.toBe("connected");
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "pending" });

  second.resolve([rejected]);
  await earlierSync;
  await vi.waitFor(() => expect(useTimelineStore.getState().connection).toBe("connected"));
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "rejected" });
  expect(api.decide).toHaveBeenCalledTimes(1);
  expect(useTimelineStore.getState().items[1]).toMatchObject({ status: "pending" });
});

it("keeps a question conflict locked through rejected backfill and delayed retries", async () => {
  vi.useFakeTimers();
  await setupSubscribedSession();
  useTimelineStore.setState({
    items: [{ ...approval }, { ...question }],
    lastSeq: 5,
  });
  api.answer.mockRejectedValueOnce(new ApiError(409, "INPUT_REQUEST_INVALID", "MARKER_409"));
  api.fetchAllEvents
    .mockRejectedValueOnce(new Error("backfill down"))
    .mockRejectedValueOnce(new Error("backfill down again"))
    .mockResolvedValueOnce([answered]);

  await expect(
    useTimelineStore
      .getState()
      .answerInput("inp_cal", "answer", [{ questionIndex: 0, selected: ["npm"] }]),
  ).rejects.toMatchObject({ code: "INPUT_REQUEST_INVALID" });
  expect(useTimelineStore.getState().connection).not.toBe("connected");
  expect(useTimelineStore.getState().items[1]).toMatchObject({ status: "pending" });
  expect(api.answer).toHaveBeenCalledTimes(1);

  await expect(
    useTimelineStore
      .getState()
      .answerInput("inp_cal", "answer", [{ questionIndex: 0, selected: ["npm"] }]),
  ).rejects.toBeInstanceOf(SafeMessageError);
  expect(api.answer).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(500);
  expect(useTimelineStore.getState().connection).not.toBe("connected");
  expect(api.fetchAllEvents).toHaveBeenCalledTimes(2);

  await vi.advanceTimersByTimeAsync(1_000);
  await vi.advanceTimersByTimeAsync(0);
  expect(useTimelineStore.getState().connection).toBe("connected");
  expect(useTimelineStore.getState().items[1]).toMatchObject({
    status: "answered",
    answers: [{ questionIndex: 0, selected: ["npm"] }],
  });
  expect(api.answer).toHaveBeenCalledTimes(1);
});

it("keeps an exhausted backfill locked until a manual retry lands authoritative state", async () => {
  vi.useFakeTimers();
  await setupSubscribedSession();
  useTimelineStore.setState({
    items: [{ ...approval }, { ...question }],
    lastSeq: 5,
  });
  api.decide.mockRejectedValueOnce(new ApiError(409, "APPROVAL_INVALID", "MARKER_409"));
  api.fetchAllEvents
    .mockRejectedValueOnce(new Error("backfill down"))
    .mockRejectedValueOnce(new Error("backfill down"))
    .mockRejectedValueOnce(new Error("backfill down"))
    .mockResolvedValueOnce([rejected]);

  await expect(
    useTimelineStore.getState().resolveApproval("apv_cal", "approve"),
  ).rejects.toMatchObject({ code: "APPROVAL_INVALID" });
  await vi.advanceTimersByTimeAsync(500);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(useTimelineStore.getState().connection).toBe("sync_failed");
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "pending" });

  await expect(
    useTimelineStore.getState().resolveApproval("apv_cal", "approve"),
  ).rejects.toBeInstanceOf(SafeMessageError);
  expect(api.decide).toHaveBeenCalledTimes(1);

  useTimelineStore.getState().retryConnection();
  expect(useTimelineStore.getState().connection).toBe("subscribed_syncing");
  await vi.advanceTimersByTimeAsync(0);
  expect(useTimelineStore.getState().connection).toBe("connected");
  expect(useTimelineStore.getState().items[0]).toMatchObject({ status: "rejected" });
  expect(api.decide).toHaveBeenCalledTimes(1);
});
