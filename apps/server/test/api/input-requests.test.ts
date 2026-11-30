import { describe, expect, it } from "vitest";
import { createInputRequest } from "../../src/modules/agent/inputService.js";
import { withTempDir } from "../helpers.js";
import { startAuthorizedServer, stopAuthorizedServer } from "../support/server.js";

describe("input requests API", () => {
  it("returns a pending question, accepts one answer and is idempotent", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(dir);

      try {
        const auth = {
          cookie: started.cookie,
          origin: started.origin,
          "x-csrf-token": started.csrf,
        };
        const sessionResponse = await started.running.app.inject({
          method: "POST",
          url: "/api/sessions",
          headers: auth,
          payload: {},
        });
        const session = sessionResponse.json() as { id: string };
        const turnResponse = await started.running.app.inject({
          method: "POST",
          url: `/api/sessions/${session.id}/turns`,
          headers: { ...auth, "idempotency-key": "input-1" },
          payload: { input: "ask me" },
        });
        const turn = turnResponse.json() as { turnId: string };

        const created = createInputRequest(
          { db: started.running.db },
          {
            sessionId: session.id,
            turnId: turn.turnId,
            toolCallId: "call_ask",
            questions: [
              {
                header: "包管理器",
                question: "用哪个包管理器？",
                options: [{ label: "pnpm" }, { label: "npm" }],
              },
            ],
          },
        );

        const details = await started.running.app.inject({
          method: "GET",
          url: `/api/input-requests/${created.request.id}`,
          headers: { cookie: started.cookie },
        });
        expect(details.statusCode).toBe(200);
        expect(details.json()).toMatchObject({
          id: created.request.id,
          status: "pending",
          questions: [{ index: 0, header: "包管理器" }],
        });

        const answered = await started.running.app.inject({
          method: "POST",
          url: `/api/input-requests/${created.request.id}`,
          headers: auth,
          payload: { action: "answer", answers: [{ questionIndex: 0, selected: ["pnpm"] }] },
        });
        expect(answered.statusCode).toBe(200);
        expect(answered.json()).toMatchObject({
          status: "answered",
          answers: [{ questionIndex: 0, selected: ["pnpm"] }],
        });

        const repeated = await started.running.app.inject({
          method: "POST",
          url: `/api/input-requests/${created.request.id}`,
          headers: auth,
          payload: { action: "answer", answers: [{ questionIndex: 0, selected: ["pnpm"] }] },
        });
        expect(repeated.statusCode).toBe(200);

        const conflicting = await started.running.app.inject({
          method: "POST",
          url: `/api/input-requests/${created.request.id}`,
          headers: auth,
          payload: { action: "answer", answers: [{ questionIndex: 0, selected: ["npm"] }] },
        });
        expect(conflicting.statusCode).toBe(409);
        expect(conflicting.json()).toMatchObject({ error: { code: "INPUT_REQUEST_INVALID" } });

        const unauthenticated = await started.running.app.inject({
          method: "GET",
          url: `/api/input-requests/${created.request.id}`,
        });
        expect(unauthenticated.statusCode).toBe(401);

        const missing = await started.running.app.inject({
          method: "GET",
          url: "/api/input-requests/inp_missing",
          headers: { cookie: started.cookie },
        });
        expect(missing.statusCode).toBe(404);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });

  it("supports skip and rejects invalid answers", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(dir);

      try {
        const auth = {
          cookie: started.cookie,
          origin: started.origin,
          "x-csrf-token": started.csrf,
        };
        const sessionResponse = await started.running.app.inject({
          method: "POST",
          url: "/api/sessions",
          headers: auth,
          payload: {},
        });
        const session = sessionResponse.json() as { id: string };
        const turnResponse = await started.running.app.inject({
          method: "POST",
          url: `/api/sessions/${session.id}/turns`,
          headers: { ...auth, "idempotency-key": "input-2" },
          payload: { input: "ask me again" },
        });
        const turn = turnResponse.json() as { turnId: string };

        const created = createInputRequest(
          { db: started.running.db },
          {
            sessionId: session.id,
            turnId: turn.turnId,
            toolCallId: "call_ask",
            questions: [
              {
                header: "范围",
                question: "还要改哪些？",
                multiple: true,
                options: [{ label: "api" }, { label: "web" }],
              },
            ],
          },
        );

        const invalid = await started.running.app.inject({
          method: "POST",
          url: `/api/input-requests/${created.request.id}`,
          headers: auth,
          payload: { action: "answer", answers: [{ questionIndex: 0, selected: ["nope"] }] },
        });
        expect(invalid.statusCode).toBe(400);

        const cancelled = await started.running.app.inject({
          method: "POST",
          url: `/api/input-requests/${created.request.id}`,
          headers: auth,
          payload: { action: "cancel" },
        });
        expect(cancelled.statusCode).toBe(200);
        expect(cancelled.json()).toMatchObject({ status: "cancelled" });

        const answerAfterSkip = await started.running.app.inject({
          method: "POST",
          url: `/api/input-requests/${created.request.id}`,
          headers: auth,
          payload: { action: "answer", answers: [{ questionIndex: 0, selected: ["api"] }] },
        });
        expect(answerAfterSkip.statusCode).toBe(409);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });
});
