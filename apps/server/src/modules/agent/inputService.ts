import {
  type AskUserQuestion,
  type ErrorCode,
  INPUT_MAX_ANSWERS_BYTES,
  INPUT_MAX_QUESTIONS_BYTES,
  type InputAnswer,
  InputAnswersSchema,
  type InputQuestion,
  type InputRequestKind,
  type InputRequestStatus,
  MAX_INPUT_OTHER_CHARS,
} from "@larness/shared";
import { and, eq, lte } from "drizzle-orm";
import type { Database, DbExecutor } from "../../db/client.js";
import { newId } from "../../db/ids.js";
import { appendAudit } from "../../db/repositories/audit.js";
import { type AgentEventRow, type InputRequestRow, inputRequests } from "../../db/schema.js";
import { immediateTransaction } from "../../db/transaction.js";
import { getTurnById, updateTurnRow } from "../sessions/repository.js";
import { appendAgentEvent } from "./events.js";

export class InputRequestError extends Error {
  readonly code: ErrorCode;
  readonly details?: unknown;
  /** Events already committed before the rejection (for example lazy expiry). */
  readonly eventRows: AgentEventRow[];

  constructor(
    code: ErrorCode,
    message: string,
    details?: unknown,
    eventRows: AgentEventRow[] = [],
  ) {
    super(message);
    this.name = "InputRequestError";
    this.code = code;
    this.details = details;
    this.eventRows = eventRows;
  }
}

export interface InputRequestDto {
  id: string;
  sessionId: string;
  turnId: string;
  toolCallId: string;
  kind: InputRequestKind;
  status: InputRequestStatus;
  questions: InputQuestion[];
  answers: InputAnswer[] | null;
  expiresAt: number;
  resolvedAt: number | null;
  resolvedBy: string | null;
  createdAt: number;
}

export interface InputRequestServiceOptions {
  db: Database;
  now?: () => number;
}

export interface CreateInputRequestInput {
  sessionId: string;
  turnId: string;
  toolCallId: string;
  questions: AskUserQuestion[];
  ttlMs?: number;
}

export type ResolveInputRequestInput =
  | { id: string; action: "answer"; answers: unknown; resolvedBy: string }
  | { id: string; action: "cancel"; resolvedBy: string };

export interface InputRequestResult {
  request: InputRequestDto;
  eventRows: AgentEventRow[];
}

function parseJson<T>(json: string | null, fallback: T): T {
  if (json === null) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

function dto(row: InputRequestRow): InputRequestDto {
  return {
    id: row.id,
    sessionId: row.sessionId,
    turnId: row.turnId,
    toolCallId: row.toolCallId,
    kind: row.kind,
    status: row.status,
    questions: parseJson<InputQuestion[]>(row.questionsJson, []),
    answers: parseJson<InputAnswer[] | null>(row.answersJson, null),
    expiresAt: row.expiresAt,
    resolvedAt: row.resolvedAt,
    resolvedBy: row.resolvedBy,
    createdAt: row.createdAt,
  };
}

function requestedEvent(
  db: DbExecutor,
  row: InputRequestRow,
  questions: InputQuestion[],
  now: number,
): AgentEventRow {
  return appendAgentEvent(db, {
    sessionId: row.sessionId,
    turnId: row.turnId,
    type: "input.requested",
    payload: {
      turnId: row.turnId,
      inputRequestId: row.id,
      toolCallId: row.toolCallId,
      kind: row.kind,
      questions,
      expiresAt: row.expiresAt,
    },
    now,
  });
}

function resolvedEvent(
  db: DbExecutor,
  row: InputRequestRow,
  now: number,
  answers?: InputAnswer[],
): AgentEventRow {
  appendAudit(db, {
    action: "input.resolved",
    decision: "info",
    sessionId: row.sessionId,
    resourceType: "input_request",
    resourceId: row.id,
    details: {
      turnId: row.turnId,
      status: row.status,
      questionCount: parseJson<InputQuestion[]>(row.questionsJson, []).length,
      latencyMs: Math.max(0, now - row.createdAt),
    },
    now,
  });

  return appendAgentEvent(db, {
    sessionId: row.sessionId,
    turnId: row.turnId,
    type: "input.resolved",
    payload: {
      turnId: row.turnId,
      inputRequestId: row.id,
      status: row.status,
      ...(answers === undefined ? {} : { answers }),
      resolvedAt: now,
    },
    now,
  });
}

function getRow(db: DbExecutor, id: string): InputRequestRow | null {
  return db.select().from(inputRequests).where(eq(inputRequests.id, id)).get() ?? null;
}

export function createInputRequest(
  options: InputRequestServiceOptions,
  input: CreateInputRequestInput,
): InputRequestResult {
  const now = options.now?.() ?? Date.now();
  const ttlMs = input.ttlMs ?? 5 * 60_000;

  if (!Number.isInteger(ttlMs) || ttlMs <= 0 || ttlMs > 15 * 60_000) {
    throw new InputRequestError("VALIDATION_ERROR", "invalid input request ttl");
  }

  const questions: InputQuestion[] = input.questions.map((question, index) => ({
    ...question,
    index,
  }));

  for (const [index, question] of questions.entries()) {
    const labels = (question.options ?? []).map((option) => option.label);

    if (new Set(labels).size !== labels.length) {
      throw new InputRequestError("VALIDATION_ERROR", "duplicate option label", {
        issues: [{ path: `questions.${index}.options`, message: "labels must be unique" }],
      });
    }
  }

  const questionsJson = JSON.stringify(questions);

  if (Buffer.byteLength(questionsJson, "utf8") > INPUT_MAX_QUESTIONS_BYTES) {
    throw new InputRequestError("VALIDATION_ERROR", "questions are too large");
  }

  return immediateTransaction(options.db, (tx) => {
    const turn = getTurnById(tx, input.turnId);

    if (turn === null) {
      throw new InputRequestError("NOT_FOUND", "turn not found");
    }

    if (turn.sessionId !== input.sessionId) {
      throw new InputRequestError("NOT_FOUND", "turn not found in this session");
    }

    const pending = tx
      .select({ id: inputRequests.id })
      .from(inputRequests)
      .where(and(eq(inputRequests.turnId, input.turnId), eq(inputRequests.status, "pending")))
      .get();

    if (pending !== undefined) {
      throw new InputRequestError(
        "INPUT_REQUEST_INVALID",
        "this turn already has a pending input request",
      );
    }

    const row: InputRequestRow = {
      id: newId("inp"),
      turnId: input.turnId,
      sessionId: input.sessionId,
      toolCallId: input.toolCallId,
      kind: "question",
      status: "pending",
      questionsJson,
      answersJson: null,
      expiresAt: now + ttlMs,
      resolvedAt: null,
      resolvedBy: null,
      createdAt: now,
    };

    tx.insert(inputRequests).values(row).run();
    const requested = requestedEvent(tx, row, questions, now);
    appendAudit(tx, {
      action: "input.requested",
      decision: "info",
      sessionId: row.sessionId,
      resourceType: "input_request",
      resourceId: row.id,
      details: { turnId: row.turnId, questionCount: questions.length },
      now,
    });
    updateTurnRow(tx, input.turnId, { status: "WAITING_INPUT" });
    const status = appendAgentEvent(tx, {
      sessionId: row.sessionId,
      turnId: row.turnId,
      type: "turn.status",
      payload: { turnId: row.turnId, status: "WAITING_INPUT" as const },
      now,
    });

    return { request: dto(row), eventRows: [requested, status] };
  });
}

export function getInputRequest(
  options: InputRequestServiceOptions,
  id: string,
): InputRequestResult {
  const now = options.now?.() ?? Date.now();

  return immediateTransaction(options.db, (tx) => {
    const row = getRow(tx, id);

    if (row === null) {
      throw new InputRequestError("NOT_FOUND", "input request not found");
    }

    if (row.status === "pending" && row.expiresAt <= now) {
      const expired = expireRow(tx, row, now);
      return { request: dto(expired), eventRows: [resolvedEvent(tx, expired, now)] };
    }

    return { request: dto(row), eventRows: [] };
  });
}

export function resolveInputRequest(
  options: InputRequestServiceOptions,
  input: ResolveInputRequestInput,
): InputRequestResult {
  const now = options.now?.() ?? Date.now();
  let expiredNow = false;
  let expiredEvents: AgentEventRow[] = [];

  const result = immediateTransaction(options.db, (tx) => {
    const row = getRow(tx, input.id);

    if (row === null) {
      throw new InputRequestError("NOT_FOUND", "input request not found");
    }

    if (row.status === "pending" && row.expiresAt <= now) {
      const expired = expireRow(tx, row, now);
      const event = resolvedEvent(tx, expired, now);
      expiredNow = true;
      expiredEvents = [event];
      return { request: dto(expired), eventRows: [event] };
    }

    if (input.action === "cancel") {
      if (row.status === "cancelled") {
        return { request: dto(row), eventRows: [] };
      }
      if (row.status === "pending") {
        const cancelled: InputRequestRow = {
          ...row,
          status: "cancelled",
          resolvedAt: now,
          resolvedBy: input.resolvedBy,
        };
        tx.update(inputRequests)
          .set({ status: "cancelled", resolvedAt: now, resolvedBy: input.resolvedBy })
          .where(eq(inputRequests.id, row.id))
          .run();
        return { request: dto(cancelled), eventRows: [resolvedEvent(tx, cancelled, now)] };
      }
      throw new InputRequestError(
        row.status === "expired" ? "INPUT_REQUEST_EXPIRED" : "INPUT_REQUEST_INVALID",
        "input request is no longer pending",
      );
    }

    const questions = parseJson<InputQuestion[]>(row.questionsJson, []);
    const answers = parseInputAnswers(questions, input.answers);

    if (row.status === "answered") {
      const stored = parseJson<InputAnswer[]>(row.answersJson, []);
      if (sameAnswers(stored, answers)) {
        return { request: dto(row), eventRows: [] };
      }
      throw new InputRequestError(
        "INPUT_REQUEST_INVALID",
        "this input request was already answered",
      );
    }

    if (row.status !== "pending") {
      throw new InputRequestError(
        row.status === "expired" ? "INPUT_REQUEST_EXPIRED" : "INPUT_REQUEST_INVALID",
        "input request is no longer pending",
      );
    }

    const answered: InputRequestRow = {
      ...row,
      status: "answered",
      answersJson: JSON.stringify(answers),
      resolvedAt: now,
      resolvedBy: input.resolvedBy,
    };
    tx.update(inputRequests)
      .set({
        status: "answered",
        answersJson: answered.answersJson,
        resolvedAt: now,
        resolvedBy: input.resolvedBy,
      })
      .where(eq(inputRequests.id, row.id))
      .run();

    return { request: dto(answered), eventRows: [resolvedEvent(tx, answered, now, answers)] };
  });

  if (expiredNow) {
    throw new InputRequestError(
      "INPUT_REQUEST_EXPIRED",
      "input request expired",
      undefined,
      expiredEvents,
    );
  }

  return result;
}

function expireRow(db: DbExecutor, row: InputRequestRow, now: number): InputRequestRow {
  db.update(inputRequests)
    .set({ status: "expired", resolvedAt: now, resolvedBy: null })
    .where(eq(inputRequests.id, row.id))
    .run();
  return { ...row, status: "expired", resolvedAt: now, resolvedBy: null };
}

export function expirePendingInputRequests(options: InputRequestServiceOptions): number {
  const now = options.now?.() ?? Date.now();
  const rows = options.db
    .select()
    .from(inputRequests)
    .where(and(eq(inputRequests.status, "pending"), lte(inputRequests.expiresAt, now)))
    .all();
  let expired = 0;

  for (const row of rows) {
    immediateTransaction(options.db, (tx) => {
      const current = getRow(tx, row.id);
      if (current === null || current.status !== "pending" || current.expiresAt > now) {
        return;
      }
      const next = expireRow(tx, current, now);
      resolvedEvent(tx, next, now);
      expired += 1;
    });
  }

  return expired;
}

export function cancelTurnInputRequests(
  options: InputRequestServiceOptions,
  turnId: string,
): { cancelled: number; eventRows: AgentEventRow[] } {
  const now = options.now?.() ?? Date.now();
  const rows = options.db
    .select()
    .from(inputRequests)
    .where(and(eq(inputRequests.turnId, turnId), eq(inputRequests.status, "pending")))
    .all();

  return immediateTransaction(options.db, (tx) => {
    let cancelled = 0;
    const eventRows: AgentEventRow[] = [];

    for (const row of rows) {
      const current = getRow(tx, row.id);
      if (current === null || current.status !== "pending") continue;
      const next: InputRequestRow = {
        ...current,
        status: "cancelled",
        resolvedAt: now,
        resolvedBy: null,
      };
      tx.update(inputRequests)
        .set({ status: "cancelled", resolvedAt: now, resolvedBy: null })
        .where(eq(inputRequests.id, current.id))
        .run();
      eventRows.push(resolvedEvent(tx, next, now));
      cancelled += 1;
    }

    return { cancelled, eventRows };
  });
}

/** Exported so the runner can reuse the same preflight without a second row. */
export function pendingTurnInputRequest(db: DbExecutor, turnId: string): InputRequestRow | null {
  return (
    db
      .select()
      .from(inputRequests)
      .where(and(eq(inputRequests.turnId, turnId), eq(inputRequests.status, "pending")))
      .get() ?? null
  );
}

/**
 * Validates and normalizes a submission against the stored questions. Missing
 * questions are filled so the model always receives one answer per question.
 */
export function parseInputAnswers(questions: InputQuestion[], value: unknown): InputAnswer[] {
  const parsed = InputAnswersSchema.safeParse(value);

  if (!parsed.success) {
    throw new InputRequestError("VALIDATION_ERROR", "invalid answers", {
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const byIndex = new Map<number, InputAnswer>();

  for (const answer of parsed.data) {
    if (answer.questionIndex >= questions.length) {
      throw new InputRequestError("VALIDATION_ERROR", "answer index is out of range");
    }
    if (byIndex.has(answer.questionIndex)) {
      throw new InputRequestError("VALIDATION_ERROR", "duplicate answer index");
    }

    const question = questions[answer.questionIndex];

    if (question === undefined) {
      throw new InputRequestError("VALIDATION_ERROR", "answer index is out of range");
    }

    if (new Set(answer.selected).size !== answer.selected.length) {
      throw new InputRequestError("VALIDATION_ERROR", "duplicate selected option");
    }

    const options = question.options ?? [];
    const labels = new Set(options.map((option) => option.label));

    for (const selected of answer.selected) {
      if (!labels.has(selected)) {
        throw new InputRequestError("VALIDATION_ERROR", "selected option is not offered");
      }
    }

    if (question.multiple !== true && answer.selected.length > 1) {
      throw new InputRequestError("VALIDATION_ERROR", "this question accepts one option");
    }

    const other = answer.other?.trim();

    if (question.multiple !== true && answer.selected.length === 1 && (other ?? "").length > 0) {
      throw new InputRequestError(
        "VALIDATION_ERROR",
        "a single-choice answer cannot combine an option and free text",
      );
    }

    byIndex.set(answer.questionIndex, {
      questionIndex: answer.questionIndex,
      selected: answer.selected,
      ...(other === undefined || other.length === 0 ? {} : { other }),
    });
  }

  const normalized: InputAnswer[] = [];

  for (let index = 0; index < questions.length; index += 1) {
    normalized.push(byIndex.get(index) ?? { questionIndex: index, selected: [] });
  }

  if (Buffer.byteLength(JSON.stringify(normalized), "utf8") > INPUT_MAX_ANSWERS_BYTES) {
    throw new InputRequestError("VALIDATION_ERROR", "answers are too large");
  }

  return normalized;
}

export function sameAnswers(left: InputAnswer[], right: InputAnswer[]): boolean {
  return answerKey(left) === answerKey(right);
}

function answerKey(answers: InputAnswer[]): string {
  return JSON.stringify(
    answers.map((answer) => [
      answer.questionIndex,
      [...answer.selected].sort(),
      answer.other ?? null,
    ]),
  );
}

/** Bounded free text; the schema keeps the raw shape, this guards the field. */
export function normalizeOtherText(value: string): string {
  return value.trim().slice(0, MAX_INPUT_OTHER_CHARS);
}
