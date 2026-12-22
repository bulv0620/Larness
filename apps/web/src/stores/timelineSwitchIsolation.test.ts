import type { ApprovalItem, QuestionItem } from "@larness/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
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

const approval: ApprovalItem = {
  id: "apv_iso",
  kind: "approval",
  status: "pending",
  createdAt: 1,
  turnId: "t1",
  toolName: "apply_patch",
  summary: "update note.txt",
  expiresAt: Date.now() + 60_000,
};
const question: QuestionItem = {
  id: "inp_iso",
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

function latestSocket(): FakeWebSocket {
  const socket = FakeWebSocket.instances.at(-1);
  if (!socket) throw new Error("missing socket");
  return socket;
}

async function loadAndSubscribe(sessionId: string): Promise<void> {
  api.fetchAllEvents.mockResolvedValueOnce([]);
  await useTimelineStore.getState().load(sessionId);
  const socket = latestSocket();
  socket.serverOpen();
  socket.serverMessage({ kind: "subscribed", currentSequence: 0 });
  expect(useTimelineStore.getState().connection).toBe("connected");
  api.fetchAllEvents.mockReset();
}

function sessionDetail(id: string) {
  return {
    id,
    projectId: null,
    workspacePath: "/tmp",
    title: id,
    status: "active" as const,
    modelProfileId: null,
    approvalPolicyId: "standard" as const,
    agentProfile: "coding" as const,
    webSearchEnabled: false,
    createdAt: 1,
    updatedAt: 1,
    lastActivityAt: 1,
    activeTurn: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("WebSocket", FakeWebSocket);
  FakeWebSocket.instances = [];
  api.getSession.mockImplementation(async (id: string) => sessionDetail(id));
  api.fetchAllEvents.mockReset();
  useTimelineStore.setState({
    sessionId: "",
    items: [],
    loading: false,
    connection: "connected",
    loadError: null,
    turn: turnState(),
    contextTokens: 0,
    contextNotice: null,
    modelUsage: {},
    lastSeq: 0,
    scrollToLatestNonce: 0,
  });
});

afterEach(() => {
  useTimelineStore.getState().disconnect();
  vi.unstubAllGlobals();
});

it("ignores a delayed approval 409 after switching to a new draft and never fetches draft events", async () => {
  await loadAndSubscribe("ses_a");
  useTimelineStore.setState({ items: [{ ...approval }], lastSeq: 5 });
  const decision = deferred<never>();
  api.decide.mockImplementationOnce(() => decision.promise);

  const pending = useTimelineStore.getState().resolveApproval("apv_iso", "approve");
  expect(api.decide).toHaveBeenCalledTimes(1);
  await useTimelineStore.getState().load("draft_new");
  expect(useTimelineStore.getState().sessionId).toBe("draft_new");

  decision.reject(new ApiError(409, "APPROVAL_INVALID", "MARKER_409"));
  await expect(pending).rejects.toMatchObject({ code: "APPROVAL_INVALID" });

  expect(useTimelineStore.getState().connection).toBe("connected");
  expect(useTimelineStore.getState().items).toEqual([]);
  expect(api.fetchAllEvents).not.toHaveBeenCalled();

  await useTimelineStore.getState().syncEvents();
  useTimelineStore.getState().retryConnection();
  expect(api.fetchAllEvents).not.toHaveBeenCalled();
  expect(useTimelineStore.getState().connection).toBe("connected");
});

it("ignores a delayed question 409 after switching to another session", async () => {
  await loadAndSubscribe("ses_a");
  useTimelineStore.setState({ items: [{ ...question }], lastSeq: 5 });
  const answer = deferred<never>();
  api.answer.mockImplementationOnce(() => answer.promise);

  const pending = useTimelineStore
    .getState()
    .answerInput("inp_iso", "answer", [{ questionIndex: 0, selected: ["npm"] }]);
  expect(api.answer).toHaveBeenCalledTimes(1);

  await loadAndSubscribe("ses_b");
  api.fetchAllEvents.mockReset();
  answer.reject(new ApiError(409, "INPUT_REQUEST_INVALID", "MARKER_409"));
  await expect(pending).rejects.toMatchObject({ code: "INPUT_REQUEST_INVALID" });

  expect(useTimelineStore.getState().sessionId).toBe("ses_b");
  expect(useTimelineStore.getState().connection).toBe("connected");
  expect(useTimelineStore.getState().items).toEqual([]);
  expect(api.fetchAllEvents).not.toHaveBeenCalled();
  expect(api.answer).toHaveBeenCalledTimes(1);
});

it("ignores a delayed approval 409 from an older A load after A → B → A", async () => {
  await loadAndSubscribe("ses_a");
  useTimelineStore.setState({ items: [{ ...approval }], lastSeq: 5 });
  const decision = deferred<never>();
  api.decide.mockImplementationOnce(() => decision.promise);

  const pending = useTimelineStore.getState().resolveApproval("apv_iso", "approve");
  await loadAndSubscribe("ses_b");
  await loadAndSubscribe("ses_a");
  api.fetchAllEvents.mockReset();
  expect(useTimelineStore.getState().items).toEqual([]);

  decision.reject(new ApiError(409, "APPROVAL_INVALID", "MARKER_409"));
  await expect(pending).rejects.toMatchObject({ code: "APPROVAL_INVALID" });

  expect(useTimelineStore.getState().sessionId).toBe("ses_a");
  expect(useTimelineStore.getState().connection).toBe("connected");
  expect(useTimelineStore.getState().items).toEqual([]);
  expect(api.fetchAllEvents).not.toHaveBeenCalled();
});

it("ignores a delayed question 409 after auth cleanup disconnects the workspace", async () => {
  await loadAndSubscribe("ses_a");
  useTimelineStore.setState({ items: [{ ...question }], lastSeq: 5 });
  const answer = deferred<never>();
  api.answer.mockImplementationOnce(() => answer.promise);

  const pending = useTimelineStore
    .getState()
    .answerInput("inp_iso", "answer", [{ questionIndex: 0, selected: ["npm"] }]);
  useTimelineStore.getState().disconnect();

  answer.reject(new ApiError(409, "INPUT_REQUEST_INVALID", "MARKER_409"));
  await expect(pending).rejects.toMatchObject({ code: "INPUT_REQUEST_INVALID" });

  expect(useTimelineStore.getState().connection).toBe("connected");
  expect(useTimelineStore.getState().items.some((item) => item.kind === "error")).toBe(false);
  expect(api.fetchAllEvents).not.toHaveBeenCalled();
});
