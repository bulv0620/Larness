import {
  type ApprovalItem,
  type ArtifactItem,
  CommandParamsSchema,
  ERROR_CODES,
  type ErrorItem,
  type InputAnswer,
  InputAnswerSchema,
  type InputQuestion,
  InputQuestionSchema,
  type MessageAttachmentRef,
  type MessageItem,
  PlanItemSchema,
  type QuestionItem,
  ResourceTargetSchema,
  type ServerEvent,
  type TimelineItem,
  type ToolItem,
  TURN_BUDGET_CAUSES,
  type TurnBudgetCause,
  TurnFileResultsSchema,
  type TurnTerminalReason,
} from "@larness/shared";

type Payload = Record<string, unknown>;

function payload(event: ServerEvent): Payload {
  return (event.payload ?? {}) as Payload;
}

function stringField(source: Payload, key: string): string | undefined {
  const value = source[key];
  return typeof value === "string" ? value : undefined;
}

function numberField(source: Payload, key: string): number | undefined {
  const value = source[key];
  return typeof value === "number" ? value : undefined;
}

const TERMINAL_REASONS = new Set<TurnTerminalReason>([
  "normal",
  "continued",
  "budget",
  "output_truncated",
  "provider_error",
  "error",
  "cancelled",
  "interrupted",
]);

function terminalReasonField(source: Payload): TurnTerminalReason | undefined {
  const value = source.terminalReason;
  return typeof value === "string" && TERMINAL_REASONS.has(value as TurnTerminalReason)
    ? (value as TurnTerminalReason)
    : undefined;
}

const BUDGET_CAUSES = new Set<TurnBudgetCause>(TURN_BUDGET_CAUSES);

/**
 * `turn.failed` events are replayed from REST, pushed over WebSocket and
 * backfilled after a reconnect. Only a bounded stable code is trusted from the
 * payload; the provider/exception detail is replaced with fixed Chinese copy so
 * internal diagnostics, stack text or provider internals never reach the UI.
 */
const TURN_FAILURE_COPY: Record<string, string> = {
  PROVIDER_UNAVAILABLE: "模型服务暂时不可用，请稍后重试。",
  PROVIDER_AUTH_FAILED: "模型服务认证失败，请检查模型与凭据。",
  PROVIDER_RATE_LIMITED: "模型服务请求过于频繁，请稍后重试。",
  PROVIDER_QUOTA_EXHAUSTED: "模型服务额度已用尽。",
  PROVIDER_CONTEXT_LIMIT: "上下文超过模型限制。",
  PROVIDER_CONTENT_FILTERED: "模型服务拒绝了该内容。",
  PROVIDER_UNKNOWN: "模型服务执行失败，请稍后重试。",
  MODEL_CREDENTIAL_MISSING: "缺少模型凭据，请检查模型设置。",
  MODEL_CATALOG_INVALID: "模型目录无效，请检查模型设置。",
  MODEL_UNSUPPORTED: "当前模型不支持该操作。",
  APPROVAL_INVALID: "审批已失效或未获批准，请重新发起。",
  RESOURCE_LOCKED: "项目正在写入，请稍后重试。",
  VALIDATION_ERROR: "请求无效，请核对后重试。",
  FORBIDDEN: "当前操作没有权限。",
  NOT_FOUND: "请求的内容不存在或已被移除。",
  INTERNAL: "执行失败，请稍后重试。",
};

const CONTRACT_ERROR_CODES = new Set<string>(Object.values(ERROR_CODES));

export function safeTurnFailureMessage(codeValue: unknown, _detail?: unknown): string {
  const raw = typeof codeValue === "string" ? codeValue : "";
  const code = CONTRACT_ERROR_CODES.has(raw) ? raw : "INTERNAL";
  const reason = TURN_FAILURE_COPY[code] ?? "执行失败，请稍后重试。";
  return `${code}: ${reason}`;
}

function budgetCauseField(source: Payload): TurnBudgetCause | undefined {
  const value = source.budgetCause;
  return typeof value === "string" && BUDGET_CAUSES.has(value as TurnBudgetCause)
    ? (value as TurnBudgetCause)
    : undefined;
}

function upsert(items: TimelineItem[], item: TimelineItem): TimelineItem[] {
  const index = items.findIndex((candidate) => candidate.id === item.id);

  if (index === -1) {
    return [...items, item];
  }

  const next = [...items];
  next[index] = item;
  return next;
}

function patchTool(items: TimelineItem[], id: string, patch: Partial<ToolItem>): TimelineItem[] {
  return items.map((item) =>
    item.kind === "tool" && item.id === id ? { ...item, ...patch } : item,
  );
}

function patchApproval(
  items: TimelineItem[],
  id: string,
  status: ApprovalItem["status"],
): TimelineItem[] {
  return items.map((item) =>
    item.kind === "approval" && item.id === id ? { ...item, status } : item,
  );
}

function parseQuestions(value: unknown): InputQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const parsed = InputQuestionSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

function parseAnswers(value: unknown): InputAnswer[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const answers = value.flatMap((entry) => {
    const parsed = InputAnswerSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
  return answers.length === 0 ? undefined : answers;
}

function toolId(event: ServerEvent, source: Payload): string {
  const id = stringField(source, "toolCallId") ?? `${event.eventId}_tool`;
  const turnId = stringField(source, "turnId");
  return turnId === undefined ? id : `${turnId}:${id}`;
}

export function applyAssistantDelta(
  items: TimelineItem[],
  delta: { messageId: string; text: string; createdAt: number; turnId?: string },
): TimelineItem[] {
  const existing = items.find(
    (item): item is MessageItem => item.kind === "message" && item.id === delta.messageId,
  );
  // An authoritative persisted message is complete; a delayed ephemeral delta
  // must not append to it again or turn it back into a streaming placeholder.
  if (existing !== undefined && existing.streaming !== true) return items;

  return upsert(items, {
    id: delta.messageId,
    kind: "message",
    role: "assistant",
    text: `${existing?.text ?? ""}${delta.text}`,
    createdAt: existing?.createdAt ?? delta.createdAt,
    ...(existing?.turnId === undefined && delta.turnId === undefined
      ? {}
      : { turnId: existing?.turnId ?? delta.turnId }),
    streaming: true,
  });
}

function attachmentRefs(data: Record<string, unknown>): MessageAttachmentRef[] {
  if (!Array.isArray(data.attachments)) return [];
  return data.attachments
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .flatMap((item) => {
      const id =
        typeof item.id === "string" && /^att_[a-f0-9-]{36}$/.test(item.id) ? item.id : null;
      if (id === null) return [];
      const kind = item.kind === "image" ? "image" : "document";
      const status = item.status === "pending" || item.status === "failed" ? item.status : "ready";
      const method =
        item.method === "native" ||
        item.method === "text-layer" ||
        item.method === "ocr" ||
        item.method === "vision"
          ? item.method
          : "none";
      return [
        {
          id,
          filename: typeof item.filename === "string" ? item.filename : "attachment",
          mime: typeof item.mime === "string" ? item.mime : "application/octet-stream",
          kind,
          sizeBytes: typeof item.sizeBytes === "number" ? item.sizeBytes : 0,
          status,
          method,
          pageCount: typeof item.pageCount === "number" ? item.pageCount : null,
          tokenCount: typeof item.tokenCount === "number" ? item.tokenCount : 0,
          errorCode: typeof item.errorCode === "string" ? item.errorCode : null,
        },
      ];
    })
    .slice(0, 8) as MessageAttachmentRef[];
}

function reduceServerEvent(items: TimelineItem[], event: ServerEvent): TimelineItem[] {
  const data = payload(event);
  const turnId = stringField(data, "turnId") ?? event.eventId;

  switch (event.type) {
    case "user.message": {
      const text = stringField(data, "text") ?? "";
      const ids = Array.isArray(data.attachmentIds)
        ? data.attachmentIds
            .filter((id): id is string => typeof id === "string" && /^att_[a-f0-9-]{36}$/.test(id))
            .slice(0, 8)
        : [];
      const refs = attachmentRefs(data);
      const withoutOptimistic = items.filter((item) => !item.id.startsWith("optimistic_user_"));
      return upsert(withoutOptimistic, {
        id: `msg_${turnId}_user`,
        kind: "message",
        role: "user",
        text,
        createdAt: event.timestamp,
        // Pre-088 events carry only ids: those ARE the inline screenshots.
        // New events carry a ref for every attachment, so rendering the ids as
        // screenshots duplicated every tag and painted documents (PDF, DOCX)
        // as broken images.
        ...(refs.length === 0 && ids.length
          ? { screenshots: { sessionId: event.streamId, ids } }
          : {}),
        ...(refs.length ? { attachments: refs } : {}),
        turnId,
      });
    }
    case "assistant.message": {
      const text = stringField(data, "text") ?? "";
      const messageId = stringField(data, "messageId") ?? `msg_${turnId}_assistant`;
      const message: MessageItem = {
        id: messageId,
        kind: "message",
        role: "assistant",
        text,
        createdAt: event.timestamp,
        turnId,
      };
      const existingIndex = items.findIndex((item) => item.id === messageId);
      const existing = existingIndex === -1 ? undefined : items[existingIndex];
      // A delta placeholder can have arrived while an earlier backfill was
      // still loading. Move the authoritative message to its persisted
      // position so it stays after earlier messages and tools.
      if (existing?.kind === "message" && existing.streaming === true) {
        return [...items.filter((_, index) => index !== existingIndex), message];
      }
      return upsert(items, message);
    }
    case "assistant.delta": {
      const delta = stringField(data, "text") ?? "";
      const messageId = stringField(data, "messageId") ?? `msg_${turnId}_assistant`;
      return applyAssistantDelta(items, {
        messageId,
        text: delta,
        createdAt: event.timestamp,
        turnId,
      });
    }
    case "tool.requested": {
      const tool: ToolItem = {
        id: toolId(event, data),
        kind: "tool",
        turnId,
        name: stringField(data, "name") ?? "tool",
        summary: stringField(data, "argsSummary") ?? "",
        args: "",
        status: "running",
        createdAt: event.timestamp,
      };
      return upsert(items, tool);
    }
    case "tool.started": {
      const id = toolId(event, data);
      return items.some((item) => item.kind === "tool" && item.id === id)
        ? patchTool(items, id, { status: "running" })
        : upsert(items, {
            id,
            kind: "tool",
            turnId,
            name: stringField(data, "name") ?? "tool",
            summary: "",
            args: "",
            status: "running",
            createdAt: event.timestamp,
          });
    }
    case "tool.command.created": {
      const commandId = stringField(data, "commandId");
      const command = CommandParamsSchema.safeParse(data.command);
      return commandId && /^cmd_[a-f0-9-]{36}$/.test(commandId)
        ? patchTool(items, toolId(event, data), {
            commandId,
            ...(command.success
              ? {
                  args: JSON.stringify(command.data, null, 2),
                  commandLabel: [
                    command.data.executable.split(/[\\/]/).at(-1),
                    ...command.data.args,
                  ].join(" "),
                }
              : {}),
          })
        : items;
    }
    case "tool.completed": {
      const id = toolId(event, data);
      const target = ResourceTargetSchema.safeParse(data.resourceTarget);
      const supersedes = Array.isArray(data.supersedes)
        ? data.supersedes.filter((value): value is string => typeof value === "string")
        : [];
      const completed = patchTool(items, id, {
        status: "done",
        output: stringField(data, "resultSummary") ?? "",
        ...(target.success ? { resourceTarget: target.data } : {}),
      });
      return supersedes.reduce<TimelineItem[]>(
        (next, callId) =>
          patchTool(next, toolId(event, { turnId, toolCallId: callId }), { retried: true }),
        completed,
      );
    }
    case "tool.failed": {
      const id = toolId(event, data);
      const output = `${stringField(data, "errorCode") ?? "TOOL_ERROR"}: ${
        stringField(data, "message") ?? "tool failed"
      }`;
      return patchTool(items, id, { status: "error", output });
    }
    case "file.changed": {
      const path = stringField(data, "path") ?? "file";
      const version = stringField(data, "version") ?? "";
      const changeType = stringField(data, "changeType") ?? "modified";
      const artifact: ArtifactItem = {
        id: `file_${turnId}_${path}_${version}`,
        kind: "artifact",
        turnId,
        title: `${changeType === "created" ? "已创建" : "已修改"} ${path}`,
        description: `文件变更 · ${changeType}`,
        meta: version.slice(0, 12),
        createdAt: event.timestamp,
      };
      return upsert(items, artifact);
    }
    case "tool.approval.required": {
      const approval: ApprovalItem = {
        id: stringField(data, "approvalId") ?? `approval_${event.eventId}`,
        kind: "approval",
        turnId,
        toolName: stringField(data, "toolName"),
        summary: stringField(data, "summary"),
        risk: stringField(data, "risk"),
        scope: data.scope,
        expiresAt: numberField(data, "expiresAt"),
        status: "pending",
        createdAt: event.timestamp,
      };
      return upsert(items, approval);
    }
    case "tool.approval.resolved": {
      const id = stringField(data, "approvalId") ?? "";
      const decision = stringField(data, "decision");
      const status: ApprovalItem["status"] = decision === "approved" ? "approved" : "rejected";
      return items.some((item) => item.kind === "approval" && item.id === id)
        ? patchApproval(items, id, status)
        : items;
    }
    case "input.requested": {
      const id = stringField(data, "inputRequestId");
      const questions = parseQuestions(data.questions);
      const expiresAt = numberField(data, "expiresAt");

      if (id === undefined || questions.length === 0 || expiresAt === undefined) return items;

      const question: QuestionItem = {
        id,
        kind: "question",
        turnId,
        toolCallId: stringField(data, "toolCallId"),
        questions,
        status: "pending",
        expiresAt,
        createdAt: event.timestamp,
      };
      return upsert(items, question);
    }
    case "input.resolved": {
      const id = stringField(data, "inputRequestId");
      const status = stringField(data, "status");

      if (
        id === undefined ||
        (status !== "answered" && status !== "cancelled" && status !== "expired")
      )
        return items;

      const answers = parseAnswers(data.answers);
      return items.map((item) =>
        item.kind === "question" && item.id === id
          ? {
              ...item,
              status,
              ...(answers === undefined ? {} : { answers }),
              resolvedAt: numberField(data, "resolvedAt") ?? event.timestamp,
            }
          : item,
      );
    }
    case "plan.updated": {
      const plan = PlanItemSchema.safeParse(data.plan);
      return plan.success ? upsert(items, plan.data) : items;
    }
    case "artifact.created": {
      const artifact = data.artifact as ArtifactItem | undefined;
      return artifact === undefined ? items : upsert(items, artifact);
    }
    case "turn.failed": {
      const error: ErrorItem = {
        id: `error_${turnId}`,
        kind: "error",
        turnId,
        message: safeTurnFailureMessage(data.errorCode, data.message),
        createdAt: event.timestamp,
      };
      return upsert(items, error);
    }
    case "turn.interrupted": {
      // The timeline line already says the turn was interrupted, so the item
      // only carries the reason it stopped being watched.
      return upsert(items, {
        id: `interrupted_${turnId}`,
        kind: "error",
        turnId,
        message: "服务重启或退出",
        createdAt: event.timestamp,
      });
    }
    case "turn.cancelled": {
      return upsert(items, {
        id: `cancelled_${turnId}`,
        kind: "error",
        turnId,
        message: "已停止当前执行。",
        createdAt: event.timestamp,
      });
    }
    default:
      return items;
  }
}

export function applyServerEvent(items: TimelineItem[], event: ServerEvent): TimelineItem[] {
  const next = reduceServerEvent(items, event);
  if (!isTerminalTurnEvent(event)) return next;
  const data = payload(event);
  const turnId = eventTurnId(event);
  const outcome =
    event.type === "turn.completed"
      ? "completed"
      : event.type === "turn.failed"
        ? "failed"
        : event.type === "turn.cancelled"
          ? "cancelled"
          : "interrupted";
  const terminalReason = terminalReasonField(data);
  const budgetCause = budgetCauseField(data);
  const fileResults = TurnFileResultsSchema.safeParse(data.fileResults);
  const omittedResults = numberField(data, "fileResultsOmitted");
  return next.map((item) => {
    if (item.kind === "message" && item.turnId === turnId) {
      return {
        ...item,
        streaming: false,
        ...(item.role === "user"
          ? {
              turnOutcome: outcome,
              durationMs: numberField(data, "durationMs"),
              ...(terminalReason === undefined ? {} : { terminalReason }),
              ...(budgetCause === undefined ? {} : { budgetCause }),
              ...(fileResults.success ? { fileResults: fileResults.data } : {}),
              ...(omittedResults === undefined ? {} : { fileResultsOmitted: omittedResults }),
            }
          : {}),
      };
    }
    if (
      item.kind === "approval" &&
      item.status === "pending" &&
      turnId !== null &&
      item.turnId === turnId
    ) {
      // 回合已到终态但缺少 tool.approval.resolved（例如回合被取消）：
      // 把滞留的待批准项落为终态，避免通知区一直挂着失效的批准提示。
      return { ...item, status: "rejected" };
    }
    if (
      item.kind === "question" &&
      item.status === "pending" &&
      turnId !== null &&
      item.turnId === turnId
    ) {
      // The turn ended without input.resolved (cancel, crash, forced stop):
      // close the card instead of leaving a permanent ghost question.
      return { ...item, status: "cancelled", resolvedAt: event.timestamp };
    }
    return item;
  });
}

export interface ModelUsageEntry {
  inputTokens?: number;
  outputTokens?: number;
  durationMs?: number;
  contextWindow?: number;
  updatedAt: number;
}

export function modelUsageFromEvents(events: ServerEvent[]): Record<string, ModelUsageEntry> {
  const usage: Record<string, ModelUsageEntry> = {};

  for (const event of events) {
    if (event.type !== "model.usage") continue;

    const source = payload(event);
    const model = stringField(source, "model");
    const inputTokens = numberField(source, "inputTokens");
    const outputTokens = numberField(source, "outputTokens");
    const durationMs = numberField(source, "durationMs");
    const contextWindow = numberField(source, "contextWindow");

    if (model === undefined) continue;

    usage[model] = {
      ...usage[model],
      ...(inputTokens === undefined ? {} : { inputTokens }),
      ...(outputTokens === undefined ? {} : { outputTokens }),
      ...(durationMs === undefined ? {} : { durationMs }),
      ...(contextWindow === undefined ? {} : { contextWindow }),
      updatedAt: event.timestamp,
    };
  }

  return usage;
}

export function eventsToTimeline(events: ServerEvent[]): TimelineItem[] {
  return events.reduce<TimelineItem[]>((items, event) => applyServerEvent(items, event), []);
}

export function isTerminalTurnEvent(event: ServerEvent): boolean {
  return (
    event.type === "turn.completed" ||
    event.type === "turn.failed" ||
    event.type === "turn.cancelled" ||
    event.type === "turn.interrupted"
  );
}

export function eventTurnId(event: ServerEvent): string | null {
  return stringField(payload(event), "turnId") ?? null;
}
