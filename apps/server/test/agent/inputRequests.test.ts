import path from "node:path";
import { describe, expect, it } from "vitest";
import { type OpenedDatabase, openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import { listSessionEvents } from "../../src/modules/agent/events.js";
import {
  cancelTurnInputRequests,
  createInputRequest,
  expirePendingInputRequests,
  getInputRequest,
  InputRequestError,
  parseInputAnswers,
  resolveInputRequest,
} from "../../src/modules/agent/inputService.js";
import { getTurnById } from "../../src/modules/sessions/repository.js";
import { createSession } from "../../src/modules/sessions/service.js";
import { createTurn } from "../../src/modules/sessions/turns.js";
import { withTempDir } from "../helpers.js";

async function openWorkspace(dir: string): Promise<OpenedDatabase> {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);
  return opened;
}

const questions = [
  {
    header: "包管理器",
    question: "用哪个包管理器？",
    options: [{ label: "pnpm" }, { label: "npm", description: "改用 package-lock.json" }],
  },
  {
    header: "范围",
    question: "还要改哪些？",
    multiple: true,
    options: [{ label: "api" }, { label: "web" }],
  },
];

async function fixture(dir: string) {
  const opened = await openWorkspace(dir);
  const options = { db: opened.db, dataDir: dir, now: () => 1_000 };
  const session = await createSession(options, {});
  const turn = createTurn(options, { sessionId: session.id, text: "ask" });
  return { opened, options, session, turn };
}

describe("input request service", () => {
  it("stores questions with indices and records WAITING_INPUT", async () => {
    await withTempDir(async (dir) => {
      const { opened, session, turn } = await fixture(dir);
      try {
        const created = createInputRequest(
          { db: opened.db, now: () => 2_000 },
          {
            sessionId: session.id,
            turnId: turn.turnId,
            toolCallId: "call_ask",
            questions,
            ttlMs: 60_000,
          },
        );

        expect(created.request.status).toBe("pending");
        expect(created.request.questions.map((question) => question.index)).toEqual([0, 1]);
        expect(created.request.expiresAt).toBe(62_000);
        expect(getTurnById(opened.db, turn.turnId)?.status).toBe("WAITING_INPUT");

        const events = listSessionEvents(opened.db, session.id, { after: 0, limit: 50 }).items;
        const inputEvents = events.filter(
          (event) => event.type === "input.requested" || event.type === "turn.status",
        );
        expect(inputEvents.map((event) => event.type)).toEqual(["input.requested", "turn.status"]);
        expect(inputEvents[1]?.payload).toMatchObject({ status: "WAITING_INPUT" });

        const read = getInputRequest({ db: opened.db, now: () => 3_000 }, created.request.id);
        expect(read.request).toMatchObject({ status: "pending", toolCallId: "call_ask" });
      } finally {
        opened.close();
      }
    });
  });

  it("answers once, normalizes missing questions and is idempotent", async () => {
    await withTempDir(async (dir) => {
      const { opened, session, turn } = await fixture(dir);
      try {
        const created = createInputRequest(
          { db: opened.db, now: () => 2_000 },
          { sessionId: session.id, turnId: turn.turnId, toolCallId: "call_ask", questions },
        );
        const answered = resolveInputRequest(
          { db: opened.db, now: () => 3_000 },
          {
            id: created.request.id,
            action: "answer",
            answers: [{ questionIndex: 0, selected: ["pnpm"] }],
            resolvedBy: "client_a",
          },
        );

        expect(answered.request.status).toBe("answered");
        expect(answered.request.answers).toEqual([
          { questionIndex: 0, selected: ["pnpm"] },
          { questionIndex: 1, selected: [] },
        ]);
        expect(answered.eventRows).toHaveLength(1);

        const retry = resolveInputRequest(
          { db: opened.db, now: () => 4_000 },
          {
            id: created.request.id,
            action: "answer",
            answers: [{ questionIndex: 0, selected: ["pnpm"] }],
            resolvedBy: "client_b",
          },
        );
        expect(retry.eventRows).toHaveLength(0);
        expect(retry.request.status).toBe("answered");

        expect(() =>
          resolveInputRequest(
            { db: opened.db, now: () => 5_000 },
            {
              id: created.request.id,
              action: "answer",
              answers: [{ questionIndex: 0, selected: ["npm"] }],
              resolvedBy: "client_c",
            },
          ),
        ).toThrowError(expect.objectContaining({ code: "INPUT_REQUEST_INVALID" }));
      } finally {
        opened.close();
      }
    });
  });

  it("supports skip, conflicts with a later answer and expires lazily", async () => {
    await withTempDir(async (dir) => {
      const { opened, session, turn } = await fixture(dir);
      try {
        const created = createInputRequest(
          { db: opened.db, now: () => 2_000 },
          {
            sessionId: session.id,
            turnId: turn.turnId,
            toolCallId: "call_ask",
            questions,
            ttlMs: 1_000,
          },
        );
        const cancelled = resolveInputRequest(
          { db: opened.db, now: () => 2_500 },
          { id: created.request.id, action: "cancel", resolvedBy: "client_a" },
        );
        expect(cancelled.request.status).toBe("cancelled");

        const again = resolveInputRequest(
          { db: opened.db, now: () => 2_600 },
          { id: created.request.id, action: "cancel", resolvedBy: "client_b" },
        );
        expect(again.eventRows).toHaveLength(0);

        expect(() =>
          resolveInputRequest(
            { db: opened.db, now: () => 2_700 },
            {
              id: created.request.id,
              action: "answer",
              answers: [{ questionIndex: 0, selected: ["pnpm"] }],
              resolvedBy: "client_c",
            },
          ),
        ).toThrowError(expect.objectContaining({ code: "INPUT_REQUEST_INVALID" }));

        const expiring = createInputRequest(
          { db: opened.db, now: () => 10_000 },
          {
            sessionId: session.id,
            turnId: turn.turnId,
            toolCallId: "call_ask2",
            questions,
            ttlMs: 1_000,
          },
        );
        const read = getInputRequest({ db: opened.db, now: () => 11_500 }, expiring.request.id);
        expect(read.request.status).toBe("expired");
        expect(read.eventRows).toHaveLength(1);
        expect(() =>
          resolveInputRequest(
            { db: opened.db, now: () => 11_600 },
            {
              id: expiring.request.id,
              action: "answer",
              answers: [{ questionIndex: 0, selected: ["pnpm"] }],
              resolvedBy: "client_a",
            },
          ),
        ).toThrowError(expect.objectContaining({ code: "INPUT_REQUEST_EXPIRED" }));
      } finally {
        opened.close();
      }
    });
  });

  it("expires and cancels pending rows in bulk", async () => {
    await withTempDir(async (dir) => {
      const { opened, session, turn } = await fixture(dir);
      try {
        const otherSession = await createSession(
          { db: opened.db, dataDir: dir, now: () => 1_000 },
          {},
        );
        const other = createTurn(
          { db: opened.db, now: () => 1_000 },
          { sessionId: otherSession.id, text: "second ask" },
        );
        const first = createInputRequest(
          { db: opened.db, now: () => 1_000 },
          {
            sessionId: session.id,
            turnId: turn.turnId,
            toolCallId: "call_a",
            questions,
            ttlMs: 1_000,
          },
        );
        const second = createInputRequest(
          { db: opened.db, now: () => 1_000 },
          {
            sessionId: otherSession.id,
            turnId: other.turnId,
            toolCallId: "call_b",
            questions,
            ttlMs: 10_000,
          },
        );

        expect(expirePendingInputRequests({ db: opened.db, now: () => 3_000 })).toBe(1);
        expect(
          getInputRequest({ db: opened.db, now: () => 3_000 }, first.request.id).request.status,
        ).toBe("expired");

        const cancelled = cancelTurnInputRequests(
          { db: opened.db, now: () => 3_100 },
          other.turnId,
        );
        expect(cancelled.cancelled).toBe(1);
        expect(cancelled.eventRows).toHaveLength(1);
        expect(
          getInputRequest({ db: opened.db, now: () => 3_100 }, second.request.id).request.status,
        ).toBe("cancelled");
      } finally {
        opened.close();
      }
    });
  });

  it("validates submitted answers against the stored questions", async () => {
    const stored = questions.map((question, index) => ({ ...question, index }));

    expect(
      parseInputAnswers(stored, [
        { questionIndex: 0, selected: ["pnpm"] },
        { questionIndex: 1, selected: ["web", "api"] },
      ]),
    ).toEqual([
      { questionIndex: 0, selected: ["pnpm"] },
      { questionIndex: 1, selected: ["web", "api"] },
    ]);

    const invalid = (answers: unknown) =>
      expect(() => parseInputAnswers(stored, answers)).toThrowError(InputRequestError);

    invalid([
      { questionIndex: 0, selected: ["pnpm"] },
      { questionIndex: 0, selected: ["npm"] },
    ]);
    invalid([{ questionIndex: 2, selected: ["pnpm"] }]);
    invalid([{ questionIndex: 0, selected: ["yarn"] }]);
    invalid([{ questionIndex: 0, selected: ["pnpm", "npm"] }]);
    invalid([{ questionIndex: 0, selected: ["pnpm"], other: "x" }]);
    invalid([{ questionIndex: 1, selected: ["api", "api"] }]);
    invalid([{ questionIndex: 0, selected: [], other: "x".repeat(2_001) }]);
    invalid([{ questionIndex: 0, selected: "pnpm" }]);
  });
});
