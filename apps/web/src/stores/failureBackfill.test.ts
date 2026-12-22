import type { ServerEvent } from "@larness/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { applyServerEvent, eventsToTimeline, safeTurnFailureMessage } from "@/lib/eventReducer";
import { useTimelineStore } from "./timelineStore";

const api = vi.hoisted(() => ({ fetchAllEvents: vi.fn() }));
vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  fetchAllEvents: api.fetchAllEvents,
}));

const marker = "INTERNAL_DIAGNOSTIC_156_SECRET";
const unknownCode = "AUDIT_PRIVATE_DIAGNOSTIC";
function failedEvent(errorCode: unknown = "INTERNAL", message: unknown = marker): ServerEvent {
  return {
    kind: "event",
    protocolVersion: 1,
    topic: "agent",
    streamId: "ses_a",
    sessionId: "ses_a",
    eventId: "evt_fail",
    sequence: 2,
    timestamp: 2,
    type: "turn.failed",
    payload: { turnId: "trn_1", errorCode, message },
  };
}

beforeEach(() => {
  api.fetchAllEvents.mockReset();
});

it("redacts provider and internal failure detail for replay and live events while keeping codes", () => {
  expect(safeTurnFailureMessage("PROVIDER_UNAVAILABLE", "fixture temporary failure")).toBe(
    "PROVIDER_UNAVAILABLE: 模型服务暂时不可用，请稍后重试。",
  );
  expect(safeTurnFailureMessage("INTERNAL", marker)).toBe("INTERNAL: 执行失败，请稍后重试。");
  expect(safeTurnFailureMessage("bad code with spaces", marker)).toBe(
    "INTERNAL: 执行失败，请稍后重试。",
  );
  expect(safeTurnFailureMessage("AUDIT_PRIVATE_DIAGNOSTIC", marker)).toBe(
    "INTERNAL: 执行失败，请稍后重试。",
  );
  expect(safeTurnFailureMessage(unknownCode, marker)).toBe("INTERNAL: 执行失败，请稍后重试。");
  expect(safeTurnFailureMessage(42, marker)).toBe("INTERNAL: 执行失败，请稍后重试。");
  expect(safeTurnFailureMessage(null, marker)).toBe("INTERNAL: 执行失败，请稍后重试。");

  const replay = eventsToTimeline([failedEvent()]);
  const live = applyServerEvent([], failedEvent());
  for (const items of [replay, live]) {
    expect(items[0]).toMatchObject({ kind: "error", turnId: "trn_1" });
    expect(JSON.stringify(items)).not.toContain(marker);
    expect(JSON.stringify(items)).toContain("INTERNAL");
    expect(JSON.stringify(items)).toContain("执行失败，请稍后重试。");
  }
  const provider = eventsToTimeline([failedEvent("PROVIDER_UNAVAILABLE", marker)]);
  expect(JSON.stringify(provider)).not.toContain(marker);
  expect(JSON.stringify(provider)).toContain("PROVIDER_UNAVAILABLE");
  expect(JSON.stringify(provider)).toContain("模型服务暂时不可用");

  // Only error codes declared by the shared contract may enter the card.
  for (const code of [unknownCode, 42, null, { code: unknownCode }]) {
    const replayUnknown = eventsToTimeline([failedEvent(code)]);
    const liveUnknown = applyServerEvent([], failedEvent(code));
    for (const items of [replayUnknown, liveUnknown]) {
      const serialized = JSON.stringify(items);
      expect(serialized).not.toContain(marker);
      expect(serialized).not.toContain(unknownCode);
      expect(serialized).toContain("INTERNAL");
      expect(serialized).toContain("执行失败，请稍后重试。");
    }
  }
});

it("keeps legitimate messages and structured file details next to the redacted failure", () => {
  const events: ServerEvent[] = [
    {
      ...failedEvent(),
      eventId: "evt_user",
      sequence: 1,
      type: "user.message",
      payload: { turnId: "trn_1", text: "请修复" },
    },
    failedEvent(),
    {
      ...failedEvent(),
      eventId: "evt_user2",
      sequence: 3,
      type: "user.message",
      payload: { turnId: "trn_2", text: "继续" },
    },
    {
      ...failedEvent(),
      eventId: "evt_assistant",
      sequence: 4,
      type: "assistant.message",
      payload: { turnId: "trn_2", messageId: "msg_ok", text: "正常答复" },
    },
    {
      ...failedEvent(),
      eventId: "evt_done",
      sequence: 5,
      type: "turn.completed",
      payload: {
        turnId: "trn_2",
        fileResults: [
          {
            path: "note.txt",
            changeType: "modified",
            version: "v2",
            existed: true,
            category: "deliverable",
          },
        ],
      },
    },
  ];
  const items = eventsToTimeline(events);
  expect(JSON.stringify(items)).toContain("请修复");
  expect(JSON.stringify(items)).toContain("正常答复");
  expect(JSON.stringify(items)).toContain("note.txt");
  expect(JSON.stringify(items)).not.toContain(marker);
});

it("redacts backfilled failure events through syncEvents", async () => {
  useTimelineStore.setState({
    sessionId: "ses_a",
    items: [],
    lastSeq: 0,
    connection: "subscribed_syncing",
    loadError: null,
    turn: { id: null, phase: "idle", startedAt: null },
    contextTokens: 0,
    contextNotice: null,
    modelUsage: {},
    scrollToLatestNonce: 0,
  });
  api.fetchAllEvents.mockResolvedValueOnce([failedEvent()]);
  await useTimelineStore.getState().syncEvents();
  const items = useTimelineStore.getState().items;
  expect(items.some((item) => item.kind === "error")).toBe(true);
  expect(JSON.stringify(items)).not.toContain(marker);
  expect(JSON.stringify(items)).toContain("INTERNAL");
  expect(JSON.stringify(items)).toContain("执行失败，请稍后重试。");
});

it("redacts an unknown uppercase code arriving through backfill and keeps a normal message intact", async () => {
  useTimelineStore.setState({
    sessionId: "ses_a",
    items: [
      {
        id: "msg_ok",
        kind: "message",
        role: "assistant",
        text: "正常说明保持原样",
        createdAt: 1,
      },
      {
        id: "msg_user",
        kind: "message",
        role: "user",
        text: "失败请求",
        turnId: "trn_1",
        createdAt: 1,
      },
    ],
    lastSeq: 0,
    connection: "subscribed_syncing",
    loadError: null,
    turn: { id: null, phase: "idle", startedAt: null },
    contextTokens: 0,
    contextNotice: null,
    modelUsage: {},
    scrollToLatestNonce: 0,
  });
  api.fetchAllEvents.mockResolvedValueOnce([
    failedEvent(unknownCode, marker),
    {
      ...failedEvent(),
      eventId: "evt_done",
      sequence: 3,
      type: "turn.completed",
      payload: {
        turnId: "trn_1",
        status: "COMPLETED",
        fileResults: [
          {
            path: "note.txt",
            changeType: "modified",
            version: "v2",
            existed: true,
            category: "deliverable",
          },
        ],
      },
    },
  ]);
  await useTimelineStore.getState().syncEvents();
  const items = useTimelineStore.getState().items;
  const serialized = JSON.stringify(items);
  expect(serialized).not.toContain(marker);
  expect(serialized).not.toContain(unknownCode);
  expect(serialized).toContain("INTERNAL: 执行失败，请稍后重试。");
  expect(items.some((item) => item.kind === "message" && item.text === "正常说明保持原样")).toBe(
    true,
  );
  expect(
    items.some((item) => item.kind === "message" && item.fileResults?.[0]?.path === "note.txt"),
  ).toBe(true);
});
