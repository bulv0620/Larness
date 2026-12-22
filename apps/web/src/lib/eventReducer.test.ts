import type { ServerEvent, TimelineItem } from "@larness/shared";
import { describe, expect, it } from "vitest";
import {
  applyAssistantDelta,
  applyServerEvent,
  eventsToTimeline,
  isTerminalTurnEvent,
  modelUsageFromEvents,
} from "./eventReducer";

let sequence = 0;

function event(type: string, payload: Record<string, unknown>): ServerEvent {
  sequence += 1;
  return {
    kind: "event",
    eventId: `evt_${sequence}`,
    protocolVersion: 1,
    topic: "agent",
    streamId: "ses_1",
    sessionId: "ses_1",
    sequence,
    timestamp: 1_000 + sequence,
    type,
    payload,
  };
}

describe("event reducer", () => {
  it("replaces the optimistic user message and upserts assistant messages", () => {
    let items = eventsToTimeline([
      {
        ...event("user.message", { turnId: "trn_1", text: "hello" }),
        eventId: "evt_user",
      },
    ]);
    items = [
      { id: "optimistic_user_1", kind: "message", role: "user", text: "hello", createdAt: 1 },
      ...items,
    ];
    items = applyServerEvent(items, event("user.message", { turnId: "trn_1", text: "hello" }));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "message", role: "user", text: "hello" });

    items = applyServerEvent(
      items,
      event("assistant.message", { turnId: "trn_1", messageId: "msg_1", text: "hi" }),
    );
    items = applyServerEvent(
      items,
      event("assistant.message", { turnId: "trn_1", messageId: "msg_1", text: "hi again" }),
    );
    expect(items.filter((item) => item.kind === "message")).toHaveLength(2);
    expect(items.at(-1)).toMatchObject({ id: "msg_1", text: "hi again" });
  });

  it("appends assistant deltas to the same message", () => {
    let items = applyServerEvent([], event("assistant.delta", { turnId: "trn_1", text: "Hel" }));
    items = applyServerEvent(items, event("assistant.delta", { turnId: "trn_1", text: "lo" }));
    expect(items[0]).toMatchObject({ kind: "message", text: "Hello", streaming: true });
  });

  it("tracks a tool call lifecycle", () => {
    let items = applyServerEvent(
      [],
      event("tool.requested", {
        turnId: "trn_1",
        toolCallId: "call_1",
        name: "read_file",
        argsSummary: "read README.md",
      }),
    );
    expect(items[0]).toMatchObject({ kind: "tool", status: "running", name: "read_file" });

    items = applyServerEvent(
      items,
      event("tool.started", { turnId: "trn_1", toolCallId: "call_1", name: "read_file" }),
    );
    items = applyServerEvent(
      items,
      event("tool.completed", {
        turnId: "trn_1",
        toolCallId: "call_1",
        resultSummary: "42 bytes",
        resourceTarget: { kind: "file", scope: { projectId: "prj_1" }, path: "README.md" },
      }),
    );
    expect(items[0]).toMatchObject({
      status: "done",
      output: "42 bytes",
      resourceTarget: { kind: "file", path: "README.md" },
    });

    items = applyServerEvent(
      items,
      event("tool.completed", {
        turnId: "trn_1",
        toolCallId: "call_1",
        resultSummary: "terminal started",
        resourceTarget: {
          kind: "terminal",
          projectId: "prj_1",
          terminalId: "term_00000000-0000-0000-0000-000000000001",
          role: "frontend",
        },
      }),
    );
    expect(items[0]).toMatchObject({
      resourceTarget: {
        kind: "terminal",
        projectId: "prj_1",
        terminalId: "term_00000000-0000-0000-0000-000000000001",
        role: "frontend",
      },
    });

    items = applyServerEvent(
      items,
      event("tool.failed", {
        turnId: "trn_1",
        toolCallId: "call_1",
        errorCode: "VERSION_CONFLICT",
        message: "changed",
      }),
    );
    expect(items[0]).toMatchObject({
      status: "error",
      output: "VERSION_CONFLICT: changed",
    });
  });

  it("tracks tool approvals", () => {
    let items = applyServerEvent(
      [],
      event("tool.approval.required", {
        turnId: "trn_1",
        toolCallId: "call_1",
        approvalId: "apv_1",
        summary: "patch README.md",
        risk: "L1",
        expiresAt: 2_000,
      }),
    );
    expect(items[0]).toMatchObject({
      kind: "approval",
      id: "apv_1",
      status: "pending",
      toolName: undefined,
      summary: "patch README.md",
    });

    items = applyServerEvent(
      items,
      event("tool.approval.resolved", { approvalId: "apv_1", decision: "approved" }),
    );
    expect(items[0]).toMatchObject({ status: "approved" });

    items = applyServerEvent(
      items,
      event("tool.approval.resolved", { approvalId: "apv_1", decision: "denied" }),
    );
    expect(items[0]).toMatchObject({ status: "rejected" });
  });

  it("resolves stale pending approvals when the turn reaches a terminal state", () => {
    let items = applyServerEvent(
      [],
      event("tool.approval.required", {
        turnId: "trn_1",
        toolCallId: "call_1",
        approvalId: "apv_1",
        summary: "patch README.md",
        risk: "L1",
      }),
    );
    expect(items[0]).toMatchObject({ kind: "approval", id: "apv_1", status: "pending" });

    // 取消回合时服务器不会补发 tool.approval.resolved：滞留的待批准项应落为终态。
    items = applyServerEvent(items, event("turn.cancelled", { turnId: "trn_1", reason: "user" }));
    expect(items.find((item) => item.kind === "approval")).toMatchObject({ status: "rejected" });

    items = applyServerEvent(
      [],
      event("tool.approval.required", {
        turnId: "trn_2",
        toolCallId: "call_2",
        approvalId: "apv_2",
        summary: "deploy web-prod",
        risk: "L3",
      }),
    );
    items = applyServerEvent(items, event("turn.completed", { turnId: "trn_2" }));
    expect(items.find((item) => item.kind === "approval")).toMatchObject({ status: "rejected" });

    // 已有终态的批准项不应被改动，其它回合的待批准项也不应被误伤。
    items = applyServerEvent(
      [
        { id: "apv_3", kind: "approval", status: "approved", turnId: "trn_3", createdAt: 1 },
        { id: "apv_4", kind: "approval", status: "pending", turnId: "trn_4", createdAt: 2 },
      ] as TimelineItem[],
      event("turn.cancelled", { turnId: "trn_3", reason: "user" }),
    );
    const approvals = items.filter((item) => item.kind === "approval");
    expect(approvals.find((item) => item.id === "apv_3")).toMatchObject({ status: "approved" });
    expect(approvals.find((item) => item.id === "apv_4")).toMatchObject({ status: "pending" });
  });

  it("turns file changes, failures and cancellations into timeline items", () => {
    const items = eventsToTimeline([
      event("file.changed", {
        turnId: "trn_1",
        path: "README.md",
        changeType: "modified",
        version: "abc123",
      }),
      event("turn.failed", {
        turnId: "trn_1",
        errorCode: "PROVIDER_RATE_LIMITED",
        message: "rate limited",
      }),
      event("turn.cancelled", { turnId: "trn_2", reason: "user" }),
    ]);

    expect(items[0]).toMatchObject({ kind: "artifact", title: "已修改 README.md" });
    expect(items[1]).toMatchObject({
      kind: "error",
      message: "PROVIDER_RATE_LIMITED: 模型服务请求过于频繁，请稍后重试。",
    });
    expect(items[2]).toMatchObject({ kind: "error", message: "已停止当前执行。" });
    expect(isTerminalTurnEvent(event("turn.completed", { turnId: "trn_1" }))).toBe(true);
    expect(isTerminalTurnEvent(event("tool.completed", {}))).toBe(false);
  });

  it("stores the interruption's cause, not the sentence the timeline already says", () => {
    const items = eventsToTimeline([event("turn.interrupted", { turnId: "trn_9" })]);

    // The settle line renders "上次执行被中断 · <message>"; the item carries only
    // the reason, so the copy is written once and cannot drift between the two.
    expect(items[0]).toMatchObject({
      id: "interrupted_trn_9",
      kind: "error",
      message: "服务重启或退出",
    });
  });

  it("appends streaming assistant deltas into the final message id", () => {
    let items = applyAssistantDelta([], {
      messageId: "msg_stream",
      text: "hello",
      createdAt: 1_010,
    });
    items = applyAssistantDelta(items, {
      messageId: "msg_stream",
      text: " world",
      createdAt: 1_011,
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: "msg_stream",
      role: "assistant",
      text: "hello world",
      streaming: true,
    });

    items = applyServerEvent(
      items,
      event("assistant.message", {
        turnId: "trn_1",
        messageId: "msg_stream",
        text: "hello world",
      }),
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "msg_stream", text: "hello world" });
    expect(items[0]).not.toHaveProperty("streaming", true);
  });
});

it("replays valid plan replacements and ignores malformed plan events", () => {
  const plan = {
    id: "plan_trn_1",
    kind: "plan",
    title: "修复",
    turnId: "trn_1",
    createdAt: 1,
    steps: [{ id: "a", title: "检查", status: "running" }],
  };
  const items = eventsToTimeline([
    event("plan.updated", { turnId: "trn_1", plan }),
    event("plan.updated", {
      turnId: "trn_1",
      plan: { ...plan, steps: [{ ...plan.steps[0], status: "done" }] },
    }),
    event("plan.updated", { plan: { ...plan, steps: [{ status: "invented" }] } }),
  ]);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ turnId: "trn_1", steps: [{ status: "done" }] });
});

it("marks the earlier failed attempt as retried when the retry succeeds", () => {
  let items = eventsToTimeline([
    event("user.message", { turnId: "t1", text: "run the check" }),
    event("tool.requested", {
      turnId: "t1",
      toolCallId: "call_1",
      name: "run_command",
      argsSummary: "run the check",
    }),
    event("tool.failed", {
      turnId: "t1",
      toolCallId: "call_1",
      errorCode: "NONZERO_EXIT",
      message: "Command FAILED; exit code 1",
    }),
    event("tool.requested", {
      turnId: "t1",
      toolCallId: "call_2",
      name: "run_command",
      argsSummary: "run the check",
    }),
  ]);
  items = applyServerEvent(
    items,
    event("tool.completed", {
      turnId: "t1",
      toolCallId: "call_2",
      resultSummary: "Command COMPLETED; exit code 0",
      supersedes: ["call_1"],
    }),
  );

  expect(items.find((item) => item.kind === "tool" && item.id === "t1:call_1")).toMatchObject({
    status: "error",
    retried: true,
  });
  expect(items.find((item) => item.kind === "tool" && item.id === "t1:call_2")).toMatchObject({
    status: "done",
  });
});

it("keeps identical provider call IDs distinct across turns and restores terminal turn metadata", () => {
  const items = eventsToTimeline([
    event("user.message", { turnId: "t1", text: "first" }),
    event("tool.requested", { turnId: "t1", toolCallId: "same", name: "read_file" }),
    event("tool.completed", { turnId: "t1", toolCallId: "same", resultSummary: "first result" }),
    event("turn.cancelled", { turnId: "t1", durationMs: 2000 }),
    event("user.message", { turnId: "t2", text: "second" }),
    event("tool.requested", { turnId: "t2", toolCallId: "same", name: "read_file" }),
  ]);
  expect(items.filter((item) => item.kind === "tool")).toMatchObject([
    { turnId: "t1", status: "done", output: "first result" },
    { turnId: "t2", status: "running" },
  ]);
  expect(items[0]).toMatchObject({ turnOutcome: "cancelled", durationMs: 2000 });

  const budgetEvent = {
    kind: "event",
    eventId: "e1",
    protocolVersion: 1,
    topic: "agent",
    streamId: "s1",
    sessionId: "s1",
    sequence: 5,
    timestamp: 3_000,
    type: "turn.completed",
    payload: { turnId: "t1", status: "COMPLETED", terminalReason: "budget", durationMs: 900 },
  } as const;
  const budgetItems = applyServerEvent(
    [{ id: "u1", kind: "message", role: "user", text: "go", createdAt: 1, turnId: "t1" }],
    budgetEvent,
  );
  expect(budgetItems[0]).toMatchObject({
    turnOutcome: "completed",
    terminalReason: "budget",
    durationMs: 900,
  });

  const continuedItems = applyServerEvent(
    [{ id: "u1", kind: "message", role: "user", text: "go", createdAt: 1, turnId: "t1" }],
    {
      ...budgetEvent,
      payload: {
        turnId: "t1",
        status: "COMPLETED",
        terminalReason: "continued",
        durationMs: 900,
      },
    },
  );
  expect(continuedItems[0]).toMatchObject({
    turnOutcome: "completed",
    terminalReason: "continued",
    durationMs: 900,
  });

  const unknownReasonItems = applyServerEvent(
    [{ id: "u1", kind: "message", role: "user", text: "go", createdAt: 1, turnId: "t1" }],
    {
      ...budgetEvent,
      payload: { turnId: "t1", status: "COMPLETED", terminalReason: "not-a-reason" },
    },
  );
  expect(unknownReasonItems[0]).not.toHaveProperty("terminalReason");
});

it("keeps the latest single-request usage per model", () => {
  const usage = modelUsageFromEvents([
    event("model.usage", {
      turnId: "trn_1",
      model: "deepseek-flash",
      inputTokens: 40_000,
      contextWindow: 1_048_576,
    }),
    event("model.usage", {
      turnId: "trn_1",
      model: "deepseek-flash",
      inputTokens: 80_000,
      contextWindow: 1_048_576,
    }),
    event("model.usage", {
      turnId: "trn_2",
      model: "deepseek-chat",
      inputTokens: 20_000,
      contextWindow: 128_000,
    }),
  ]);

  expect(usage["deepseek-flash"]).toMatchObject({
    inputTokens: 80_000,
    contextWindow: 1_048_576,
  });
  expect(usage["deepseek-chat"]).toMatchObject({
    inputTokens: 20_000,
    contextWindow: 128_000,
  });
});

describe("turn file results", () => {
  it("attaches per-file dispositions from the terminal event", () => {
    let items = applyServerEvent([], event("user.message", { turnId: "trn_1", text: "go" }));
    const fileResults = [
      {
        path: "docs/report.md",
        changeType: "created" as const,
        version: "v1",
        existed: true,
        category: "deliverable" as const,
      },
      {
        path: "tmp/probe.mjs",
        changeType: "created" as const,
        version: "v2",
        existed: false,
        category: "process" as const,
      },
    ];

    items = applyServerEvent(
      items,
      event("turn.completed", { turnId: "trn_1", fileResults, fileResultsOmitted: 3 }),
    );

    expect(items[0]).toMatchObject({
      turnOutcome: "completed",
      fileResults,
      fileResultsOmitted: 3,
    });
  });

  it("ignores malformed file results", () => {
    let items = applyServerEvent([], event("user.message", { turnId: "trn_1", text: "go" }));

    items = applyServerEvent(
      items,
      event("turn.completed", {
        turnId: "trn_1",
        fileResults: [{ path: "x", changeType: "moved", category: "deliverable" }],
      }),
    );

    expect(items[0]).toMatchObject({ turnOutcome: "completed" });
    expect(items[0]).not.toHaveProperty("fileResults");
  });

  it("renders attachment refs without duplicating them as screenshots", () => {
    const attachmentId = "att_11111111-1111-4111-8111-111111111111";
    const items = eventsToTimeline([
      event("user.message", {
        turnId: "trn_1",
        text: "总结这份文档",
        attachmentIds: [attachmentId],
        attachments: [
          {
            id: attachmentId,
            filename: "看板需求.pdf",
            mime: "application/pdf",
            kind: "document",
            sizeBytes: 2048,
            status: "ready",
            method: "text-layer",
            pageCount: 4,
          },
        ],
      }),
    ]);

    expect(items[0]).toMatchObject({ kind: "message", role: "user" });
    expect(items[0]).not.toHaveProperty("screenshots");
    expect(items[0]).toHaveProperty("attachments");
  });

  it("keeps inline screenshots for pre-088 events without refs", () => {
    const screenshotId = "att_22222222-2222-4222-8222-222222222222";
    const items = eventsToTimeline([
      event("user.message", {
        turnId: "trn_1",
        text: "看这个",
        attachmentIds: [screenshotId],
      }),
    ]);

    expect(items[0]).toMatchObject({
      screenshots: { sessionId: "ses_1", ids: [screenshotId] },
    });
    expect(items[0]).not.toHaveProperty("attachments");
  });

  it("tracks a question from requested to answered", () => {
    let items = applyServerEvent(
      [],
      event("input.requested", {
        turnId: "trn_1",
        inputRequestId: "inp_1",
        toolCallId: "call_ask",
        kind: "question",
        expiresAt: 10_000,
        questions: [
          {
            index: 0,
            header: "包管理器",
            question: "用哪个？",
            options: [{ label: "pnpm" }, { label: "npm" }],
          },
          { index: 1, header: "范围", question: "还要改哪些？", multiple: true },
        ],
      }),
    );

    expect(items[0]).toMatchObject({
      kind: "question",
      id: "inp_1",
      turnId: "trn_1",
      status: "pending",
      expiresAt: 10_000,
    });
    expect(items[0]).toHaveProperty("questions.1.multiple", true);

    items = applyServerEvent(
      items,
      event("input.resolved", {
        turnId: "trn_1",
        inputRequestId: "inp_1",
        status: "answered",
        answers: [{ questionIndex: 0, selected: ["pnpm"] }],
        resolvedAt: 2_000,
      }),
    );

    expect(items[0]).toMatchObject({
      status: "answered",
      answers: [{ questionIndex: 0, selected: ["pnpm"] }],
      resolvedAt: 2_000,
    });
  });

  it("closes a pending question when the turn settles without a resolution", () => {
    let items = applyServerEvent(
      [],
      event("input.requested", {
        turnId: "trn_1",
        inputRequestId: "inp_1",
        kind: "question",
        expiresAt: 10_000,
        questions: [
          { index: 0, header: "h", question: "q", options: [{ label: "a" }, { label: "b" }] },
        ],
      }),
    );

    items = applyServerEvent(items, event("turn.cancelled", { turnId: "trn_1", reason: "user" }));
    expect(items[0]).toMatchObject({ kind: "question", status: "cancelled" });
  });

  it("orders an authoritative assistant message after a delta kept from a backfill race", () => {
    const user = applyServerEvent([], event("user.message", { turnId: "trn_1", text: "list" }))[0];
    if (!user) throw new Error("missing user message");
    // A live delta for the final step arrived while an earlier backfill pass
    // was still loading; its placeholder must not precede earlier messages.
    let items = applyAssistantDelta([user], {
      messageId: "msg_final",
      text: "项目文件已列出。",
      createdAt: 3,
      turnId: "trn_1",
    });
    items = applyServerEvent(
      items,
      event("assistant.message", {
        turnId: "trn_1",
        messageId: "msg_first",
        text: "我先看一下。",
      }),
    );
    items = applyServerEvent(
      items,
      event("tool.requested", {
        turnId: "trn_1",
        toolCallId: "call_list",
        name: "list_files",
        argsSummary: "list .",
      }),
    );
    items = applyServerEvent(
      items,
      event("assistant.message", {
        turnId: "trn_1",
        messageId: "msg_final",
        text: "项目文件已列出。",
      }),
    );
    items = applyServerEvent(
      items,
      event("turn.completed", { turnId: "trn_1", status: "COMPLETED" }),
    );

    expect(items.map((item) => (item.kind === "message" ? item.id : item.kind))).toEqual([
      "msg_trn_1_user",
      "msg_first",
      "tool",
      "msg_final",
    ]);
    const final = items.find((item) => item.kind === "message" && item.id === "msg_final");
    expect(final).toMatchObject({ role: "assistant", text: "项目文件已列出。" });
    expect(final).not.toHaveProperty("streaming", true);

    const afterLateDelta = applyAssistantDelta(items, {
      messageId: "msg_final",
      text: "项目文件已列出。",
      createdAt: 4,
      turnId: "trn_1",
    });
    const lateFinal = afterLateDelta.find(
      (item) => item.kind === "message" && item.id === "msg_final",
    );
    expect(lateFinal).toMatchObject({ text: "项目文件已列出。" });
    expect(afterLateDelta).toHaveLength(items.length);
  });
});
