import path from "node:path";
import { createFakeProvider, createFileToolRegistry, type ProviderChunk } from "@larness/agent";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type OpenedDatabase, openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import { approvals, sessions } from "../../src/db/schema.js";
import {
  createAskUserTool,
  repairAskUserArgs,
  requestsCredentials,
} from "../../src/modules/agent/askUserTool.js";
import { listSessionEvents } from "../../src/modules/agent/events.js";
import {
  pendingTurnInputRequest,
  resolveInputRequest,
} from "../../src/modules/agent/inputService.js";
import { TurnRunner } from "../../src/modules/agent/turnRunner.js";
import { createSession } from "../../src/modules/sessions/service.js";
import { createTurn } from "../../src/modules/sessions/turns.js";
import { withTempDir } from "../helpers.js";

async function openWorkspace(dir: string): Promise<OpenedDatabase> {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);
  return opened;
}

function toolStep(toolCall: { id: string; name: string; args: unknown }): {
  chunks: ProviderChunk[];
} {
  return {
    chunks: [
      { type: "tool-call", toolCall },
      { type: "finish", finishReason: "tool-calls" },
    ],
  };
}

function textStep(text: string): { chunks: ProviderChunk[] } {
  return {
    chunks: [
      { type: "text-delta", text },
      {
        type: "finish",
        finishReason: "stop",
        usage: { inputTokens: 3, outputTokens: 2, totalTokens: 5 },
      },
    ],
  };
}

async function waitFor(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error("condition not met in time");
}

const questions = [
  {
    header: "包管理器",
    question: "用哪个包管理器？",
    options: [{ label: "pnpm" }, { label: "npm" }],
  },
];

function runnerFor(opened: OpenedDatabase, steps: Array<{ chunks: ProviderChunk[] }>) {
  const registry = createFileToolRegistry();
  registry.register(createAskUserTool());
  const provider = createFakeProvider(steps);
  const runner = new TurnRunner({
    db: opened.db,
    registry,
    resolveProvider: () => ({ adapter: provider, model: "fake" }),
    approvalPollMs: 5,
  });
  return { runner, provider };
}

describe("ask_user", () => {
  it("waits for the answer and continues the same turn", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      try {
        const sessionOptions = { db: opened.db, dataDir: dir };
        const session = await createSession(sessionOptions, {});
        const turn = createTurn(sessionOptions, {
          sessionId: session.id,
          text: "ask",
          clientSessionId: "bs_test",
        });
        const { runner, provider } = runnerFor(opened, [
          toolStep({ id: "call_ask", name: "ask_user", args: { questions } }),
          textStep("using pnpm"),
        ]);

        const run = runner.run(turn.turnId);
        await waitFor(() => pendingTurnInputRequest(opened.db, turn.turnId) !== null);
        const pending = pendingTurnInputRequest(opened.db, turn.turnId);
        if (pending === null) throw new Error("pending request missing");

        resolveInputRequest(
          { db: opened.db },
          {
            id: pending.id,
            action: "answer",
            answers: [{ questionIndex: 0, selected: ["pnpm"] }],
            resolvedBy: "client_a",
          },
        );

        const result = await run;
        expect(result.status).toBe("COMPLETED");

        const events = listSessionEvents(opened.db, session.id, { after: 0, limit: 100 }).items;
        expect(events.map((event) => event.type)).toContain("input.requested");
        expect(events.map((event) => event.type)).toContain("input.resolved");

        const toolCompleted = events.find((event) => event.type === "tool.completed");
        expect(toolCompleted?.payload).toMatchObject({ resultSummary: "用户已回答（1 个问题）" });

        const modelMessages = JSON.stringify(provider.calls.at(-1)?.messages);
        expect(modelMessages).toContain("User answered your questions");
        expect(modelMessages).toContain("pnpm");
      } finally {
        opened.close();
      }
    });
  });

  it("treats a skip as a successful tool result and continues", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      try {
        const sessionOptions = { db: opened.db, dataDir: dir };
        const session = await createSession(sessionOptions, {});
        const turn = createTurn(sessionOptions, {
          sessionId: session.id,
          text: "skip",
          clientSessionId: "bs_test",
        });
        const { runner, provider } = runnerFor(opened, [
          toolStep({ id: "call_ask", name: "ask_user", args: { questions } }),
          textStep("assuming pnpm"),
        ]);

        const run = runner.run(turn.turnId);
        await waitFor(() => pendingTurnInputRequest(opened.db, turn.turnId) !== null);
        const pending = pendingTurnInputRequest(opened.db, turn.turnId);
        if (pending === null) throw new Error("pending request missing");

        resolveInputRequest(
          { db: opened.db },
          { id: pending.id, action: "cancel", resolvedBy: "client_a" },
        );

        expect((await run).status).toBe("COMPLETED");
        const events = listSessionEvents(opened.db, session.id, { after: 0, limit: 100 }).items;
        expect(events.find((event) => event.type === "tool.completed")?.payload).toMatchObject({
          resultSummary: "用户跳过",
        });
        expect(JSON.stringify(provider.calls.at(-1)?.messages)).toContain(
          "The user skipped the question",
        );
      } finally {
        opened.close();
      }
    });
  });

  it("still asks under autonomous and creates no approval row", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      try {
        const sessionOptions = { db: opened.db, dataDir: dir };
        const session = await createSession(sessionOptions, {});
        opened.db
          .update(sessions)
          .set({ approvalPolicyId: "autonomous" })
          .where(eq(sessions.id, session.id))
          .run();
        const turn = createTurn(sessionOptions, {
          sessionId: session.id,
          text: "autonomous",
          clientSessionId: "bs_test",
        });
        const { runner } = runnerFor(opened, [
          toolStep({ id: "call_ask", name: "ask_user", args: { questions } }),
          textStep("done"),
        ]);

        const run = runner.run(turn.turnId);
        await waitFor(() => pendingTurnInputRequest(opened.db, turn.turnId) !== null);
        const pending = pendingTurnInputRequest(opened.db, turn.turnId);
        if (pending === null) throw new Error("pending request missing");

        resolveInputRequest(
          { db: opened.db },
          {
            id: pending.id,
            action: "answer",
            answers: [{ questionIndex: 0, selected: ["pnpm"] }],
            resolvedBy: "client_a",
          },
        );

        expect((await run).status).toBe("COMPLETED");
        expect(opened.db.select().from(approvals).all()).toHaveLength(0);
      } finally {
        opened.close();
      }
    });
  });

  it("rejects ask_user in scheduled sessions", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      try {
        const sessionOptions = { db: opened.db, dataDir: dir };
        const session = await createSession(sessionOptions, {});
        opened.db
          .update(sessions)
          .set({ origin: "scheduled" })
          .where(eq(sessions.id, session.id))
          .run();
        const turn = createTurn(sessionOptions, {
          sessionId: session.id,
          text: "scheduled",
          clientSessionId: "bs_test",
        });
        const { runner } = runnerFor(opened, [
          toolStep({ id: "call_ask", name: "ask_user", args: { questions } }),
          textStep("fallback"),
        ]);

        expect((await runner.run(turn.turnId)).status).toBe("COMPLETED");
        const events = listSessionEvents(opened.db, session.id, { after: 0, limit: 100 }).items;
        expect(events.find((event) => event.type === "tool.failed")?.payload).toMatchObject({
          errorCode: "USER_INPUT_UNAVAILABLE",
        });
        expect(pendingTurnInputRequest(opened.db, turn.turnId)).toBeNull();
      } finally {
        opened.close();
      }
    });
  });

  it("normalizes aliases without relaxing the schema", async () => {
    expect(
      repairAskUserArgs({
        questions: [
          {
            question: "Pick one?",
            choices: ["a", "b"],
            multi_select: true,
          },
        ],
      }),
    ).toEqual({
      questions: [
        {
          question: "Pick one?",
          header: "Pick one?",
          options: [{ label: "a" }, { label: "b" }],
          multiple: true,
        },
      ],
    });

    const tool = createAskUserTool();
    const invalid = await tool.execute(
      { questions: [{ header: "h", question: "q", unexpected: true }] },
      { projectRoot: "/tmp" },
    );
    expect(invalid).toMatchObject({ ok: false, errorCode: "VALIDATION_ERROR" });
  });

  it("blocks credential requests", async () => {
    expect(
      requestsCredentials([
        {
          header: "密钥",
          question: "请提供你的 API key",
          options: [{ label: "a" }, { label: "b" }],
        },
      ]),
    ).toBe(true);
    expect(
      requestsCredentials([
        {
          header: "包管理器",
          question: "用哪个？",
          options: [{ label: "pnpm" }, { label: "npm" }],
        },
      ]),
    ).toBe(false);

    const tool = createAskUserTool();
    const result = await tool.execute(
      { questions: [{ header: "密码", question: "你的 password 是什么？" }] },
      { projectRoot: "/tmp" },
    );
    expect(result).toMatchObject({ ok: false, errorCode: "FORBIDDEN" });
  });
});
