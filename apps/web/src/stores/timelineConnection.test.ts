import type { ServerEvent } from "@larness/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchAllEvents, getSession } from "@/lib/workspaceApi";
import { turnState, useTimelineStore } from "./timelineStore";

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  fetchAllEvents: vi.fn(),
  getSession: vi.fn(),
}));

class FakeWebSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeWebSocket[] = [];
  readonly url: string;
  readyState = FakeWebSocket.CONNECTING;
  sent: string[] = [];
  closedByClient = false;

  constructor(url: string | URL) {
    super();
    this.url = String(url);
    FakeWebSocket.instances.push(this);
  }

  send(data: string): void {
    if (this.readyState !== FakeWebSocket.OPEN) throw new Error("send before open");
    this.sent.push(String(data));
  }

  close(): void {
    if (this.readyState === FakeWebSocket.CLOSED) return;
    this.closedByClient = true;
    this.readyState = FakeWebSocket.CLOSED;
    this.emitClose(1000, "");
  }

  serverOpen(): void {
    if (this.readyState !== FakeWebSocket.CONNECTING) return;
    this.readyState = FakeWebSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  serverMessage(data: unknown): void {
    if (this.readyState === FakeWebSocket.CLOSED) return;
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(data) }));
  }

  serverClose(code: number, reason = ""): void {
    if (this.readyState === FakeWebSocket.CLOSED) return;
    this.readyState = FakeWebSocket.CLOSED;
    this.emitClose(code, reason);
  }

  private emitClose(code: number, reason: string): void {
    const event = new Event("close") as Event & { code: number; reason: string };
    event.code = code;
    event.reason = reason;
    this.dispatchEvent(event);
  }

  subscriptions(): Array<Record<string, unknown>> {
    return this.sent.flatMap((message) => {
      try {
        const parsed = JSON.parse(message) as {
          type?: string;
          subscriptions?: Array<Record<string, unknown>>;
        };
        return parsed.type === "subscribe" ? (parsed.subscriptions ?? []) : [];
      } catch {
        return [];
      }
    });
  }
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

const running = event(1, "turn.status", { turnId: "t1", status: "RUNNING" });
const completed = event(2, "turn.completed", { turnId: "t1", status: "COMPLETED" });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function sessionDetail() {
  return {
    id: "s",
    projectId: null,
    workspacePath: "/tmp",
    title: "s",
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

function latestSocket(): FakeWebSocket {
  const socket = FakeWebSocket.instances.at(-1);
  if (!socket) throw new Error("missing socket");
  return socket;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("WebSocket", FakeWebSocket);
  FakeWebSocket.instances = [];
  vi.mocked(getSession).mockResolvedValue(sessionDetail() as never);
  vi.mocked(fetchAllEvents).mockReset();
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("timeline WebSocket recovery state machine", () => {
  it("keeps the session syncing until subscribed confirmation and gap backfill both complete", async () => {
    vi.mocked(fetchAllEvents).mockResolvedValueOnce([running]);
    await useTimelineStore.getState().load("s");
    const socket = latestSocket();
    expect(useTimelineStore.getState().connection).toBe("connecting");
    socket.serverOpen();
    expect(useTimelineStore.getState().connection).toBe("awaiting_subscribe");
    expect(socket.subscriptions()).toEqual([{ topic: "agent", resourceId: "s" }]);

    const backfill = deferred<ServerEvent[]>();
    vi.mocked(fetchAllEvents).mockImplementationOnce(() => backfill.promise);
    socket.serverMessage({ kind: "subscribed", currentSequence: 2 });
    expect(useTimelineStore.getState().connection).toBe("subscribed_syncing");
    backfill.resolve([completed]);
    await vi.waitFor(() => expect(useTimelineStore.getState().connection).toBe("connected"));
    expect(useTimelineStore.getState().lastSeq).toBe(2);
    expect(useTimelineStore.getState().turn.phase).toBe("idle");
  });

  it("surfaces backfill exhaustion and lets manual retry reuse the confirmed subscription", async () => {
    vi.useFakeTimers();
    vi.mocked(fetchAllEvents).mockResolvedValueOnce([]);
    await useTimelineStore.getState().load("s");
    const socket = latestSocket();
    socket.serverOpen();
    vi.mocked(fetchAllEvents).mockRejectedValue(new Error("offline secret"));
    socket.serverMessage({ kind: "subscribed", currentSequence: 2 });
    await vi.advanceTimersByTimeAsync(500);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(useTimelineStore.getState().connection).toBe("sync_failed");
    expect(useTimelineStore.getState().items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "error", message: "事件补拉失败，请重试。" }),
      ]),
    );
    const socketCount = FakeWebSocket.instances.length;

    vi.mocked(fetchAllEvents).mockResolvedValueOnce([completed]);
    useTimelineStore.getState().retryConnection();
    expect(useTimelineStore.getState().connection).toBe("subscribed_syncing");
    await vi.waitFor(() => expect(useTimelineStore.getState().connection).toBe("connected"));
    expect(FakeWebSocket.instances).toHaveLength(socketCount);
    expect(useTimelineStore.getState().lastSeq).toBe(2);
  });

  it("replaces an open-but-unsubscribed socket on manual retry and ignores late old frames", async () => {
    vi.mocked(fetchAllEvents).mockResolvedValueOnce([]);
    await useTimelineStore.getState().load("s");
    const first = latestSocket();
    first.serverOpen();
    expect(useTimelineStore.getState().connection).toBe("awaiting_subscribe");

    useTimelineStore.getState().retryConnection();
    const second = latestSocket();
    expect(second).not.toBe(first);
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(first.closedByClient).toBe(true);
    first.serverMessage({ kind: "subscribed", currentSequence: 0 });
    first.serverMessage({ ...completed });
    expect(useTimelineStore.getState().connection).toBe("connecting");
    expect(useTimelineStore.getState().items).toEqual([]);

    second.serverOpen();
    second.serverMessage({ kind: "subscribed", currentSequence: 0 });
    expect(useTimelineStore.getState().connection).toBe("connected");
    expect(FakeWebSocket.instances).toHaveLength(2);
  });

  it("does not mark connected on a failed live gap and ignores events from superseded sockets", async () => {
    vi.useFakeTimers();
    vi.mocked(fetchAllEvents).mockResolvedValueOnce([running]);
    await useTimelineStore.getState().load("s");
    const first = latestSocket();
    first.serverOpen();
    first.serverMessage({ kind: "subscribed", currentSequence: 1 });
    expect(useTimelineStore.getState().connection).toBe("connected");

    vi.mocked(fetchAllEvents).mockRejectedValue(new Error("backfill down"));
    first.serverMessage({ ...completed, sequence: 3 });
    expect(useTimelineStore.getState().connection).toBe("subscribed_syncing");
    await vi.advanceTimersByTimeAsync(1_500);
    expect(useTimelineStore.getState().connection).toBe("sync_failed");
    expect(useTimelineStore.getState().lastSeq).toBe(1);

    first.serverClose(4001, "test outage");
    expect(useTimelineStore.getState().connection).toBe("reconnecting");
    useTimelineStore.getState().retryConnection();
    const second = latestSocket();
    second.serverOpen();
    second.serverMessage({ kind: "subscribed", currentSequence: 1 });
    expect(useTimelineStore.getState().connection).toBe("connected");
    const before = useTimelineStore.getState().items;
    first.serverMessage({ ...completed, sequence: 2 });
    expect(useTimelineStore.getState().items).toBe(before);
    expect(useTimelineStore.getState().lastSeq).toBe(1);
  });

  it("keeps explicit 1008 auth-close cleanup without scheduling reconnect", async () => {
    vi.useFakeTimers();
    const unauth = vi.fn();
    window.addEventListener("larness:unauthenticated", unauth);
    try {
      vi.mocked(fetchAllEvents).mockResolvedValueOnce([]);
      await useTimelineStore.getState().load("s");
      const socket = latestSocket();
      socket.serverOpen();
      socket.serverClose(1008, "device revoked");
      expect(unauth).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(FakeWebSocket.instances).toHaveLength(1);
    } finally {
      window.removeEventListener("larness:unauthenticated", unauth);
    }
  });

  it("drops a late backfill result after switching sessions", async () => {
    vi.mocked(fetchAllEvents).mockResolvedValueOnce([running]);
    await useTimelineStore.getState().load("s");
    const socket = latestSocket();
    socket.serverOpen();
    socket.serverMessage({ kind: "subscribed", currentSequence: 1 });
    const late = deferred<ServerEvent[]>();
    vi.mocked(fetchAllEvents).mockImplementationOnce(() => late.promise);
    socket.serverMessage({ ...completed, sequence: 3 });

    vi.mocked(fetchAllEvents).mockResolvedValueOnce([]);
    await useTimelineStore.getState().load("other");
    late.resolve([event(3, "turn.completed", { turnId: "t1", status: "COMPLETED" })]);
    await Promise.resolve();
    await Promise.resolve();
    expect(useTimelineStore.getState().sessionId).toBe("other");
    expect(useTimelineStore.getState().items).toEqual([]);
    expect(useTimelineStore.getState().lastSeq).toBe(0);
  });

  it("keeps only the newest socket when retry is clicked rapidly and ignores duplicate subscribed", async () => {
    vi.mocked(fetchAllEvents).mockResolvedValueOnce([]);
    await useTimelineStore.getState().load("s");
    const first = latestSocket();
    first.serverOpen();
    useTimelineStore.getState().retryConnection();
    const second = latestSocket();
    useTimelineStore.getState().retryConnection();
    const third = latestSocket();
    expect(new Set([first, second, third]).size).toBe(3);
    expect(first.closedByClient).toBe(true);
    expect(second.closedByClient).toBe(true);
    expect(third.closedByClient).toBe(false);
    third.serverOpen();
    third.serverMessage({ kind: "subscribed", currentSequence: 0 });
    expect(useTimelineStore.getState().connection).toBe("connected");
    const eventsBefore = vi.mocked(fetchAllEvents).mock.calls.length;
    third.serverMessage({ kind: "subscribed", currentSequence: 3 });
    expect(vi.mocked(fetchAllEvents).mock.calls.length).toBe(eventsBefore);
    expect(useTimelineStore.getState().connection).toBe("connected");
  });
});
