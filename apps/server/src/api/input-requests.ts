import { ERROR_HTTP_STATUS } from "@larness/shared";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Database } from "../db/client.js";
import type { AgentEventRow } from "../db/schema.js";
import { HttpError } from "../errors.js";
import { toServerEvent } from "../modules/agent/events.js";
import {
  getInputRequest,
  InputRequestError,
  resolveInputRequest,
} from "../modules/agent/inputService.js";
import { getSessionById } from "../modules/sessions/repository.js";
import { publishAgentEvent } from "../ws/publisher.js";

const InputRequestIdSchema = z.string().min(1).max(128);

const ActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("answer"), answers: z.unknown() }).strict(),
  z.object({ action: z.literal("cancel") }).strict(),
]);

export interface InputRequestApiDeps {
  db: Database;
  now?: () => number;
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    throw new HttpError("VALIDATION_ERROR", "Invalid request", {
      details: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  return parsed.data;
}

function publishRows(db: Database, rows: AgentEventRow[]): void {
  for (const row of rows) {
    try {
      const session = getSessionById(db, row.sessionId);
      if (session !== null) publishAgentEvent(toServerEvent(row, session));
    } catch {
      // The event is already durable; a closed websocket must not fail the POST.
    }
  }
}

function throwInputRequest(error: unknown, db: Database): never {
  if (error instanceof InputRequestError) {
    publishRows(db, error.eventRows);
    throw new HttpError(error.code, error.message, {
      status: ERROR_HTTP_STATUS[error.code],
      details: error.details,
    });
  }

  throw error;
}

export function registerInputRequestRoutes(app: FastifyInstance, deps: InputRequestApiDeps): void {
  app.get<{ Params: { id: string } }>("/api/input-requests/:id", async (request) => {
    const id = parse(InputRequestIdSchema, request.params.id);
    const options = { db: deps.db, now: deps.now };

    try {
      const result = getInputRequest(options, id);
      publishRows(deps.db, result.eventRows);
      return result.request;
    } catch (error) {
      throwInputRequest(error, deps.db);
    }
  });

  app.post<{ Params: { id: string } }>("/api/input-requests/:id", async (request) => {
    const id = parse(InputRequestIdSchema, request.params.id);
    const body = parse(ActionSchema, request.body);
    const resolvedBy = request.clientSession?.id;

    if (resolvedBy === undefined) {
      throw new HttpError("UNAUTHENTICATED", "authentication required");
    }

    const options = { db: deps.db, now: deps.now };

    try {
      const result = resolveInputRequest(
        options,
        body.action === "answer"
          ? { id, action: "answer", answers: body.answers, resolvedBy }
          : { id, action: "cancel", resolvedBy },
      );
      publishRows(deps.db, result.eventRows);
      return result.request;
    } catch (error) {
      throwInputRequest(error, deps.db);
    }
  });
}
