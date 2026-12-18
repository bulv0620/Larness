import "@fastify/cookie";
import { type AppConfig, ERROR_HTTP_STATUS, type WebAuthnRuntime } from "@larness/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { ENROLLMENT_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "../auth/sessions.js";
import type { Database } from "../db/client.js";
import { getAccessBinding } from "../db/repositories/access-binding.js";
import { HttpError } from "../errors.js";
import {
  createPairingRequest,
  getPairingStatus,
  PairingError,
  redeemPairingCode,
} from "../pairing/service.js";
import { classifyOriginEntry, type OriginEntry } from "../security/access.js";

const CreatePairingRequestSchema = z
  .object({ clientLabel: z.string().max(100).optional() })
  .strict();

const RedeemPairingSchema = z
  .object({
    requestId: z.string().min(1).max(128),
    code: z.string().min(1).max(64),
  })
  .strict();

export interface PairingApiDeps {
  db: Database;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  csrfKey: Buffer;
  now?: () => number;
}

function firstHeader(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function throwHttp(error: unknown): never {
  if (error instanceof PairingError) {
    throw new HttpError(error.code, error.message, {
      status: ERROR_HTTP_STATUS[error.code],
      details: error.details,
    });
  }

  throw error;
}

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body ?? {});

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

function isHttpsOrigin(origin: string): boolean {
  try {
    return new URL(origin).protocol === "https:";
  } catch {
    return false;
  }
}

function resolveEntry(deps: PairingApiDeps, origin: string | null): OriginEntry {
  if (origin === null || origin.length === 0) {
    throw new HttpError("ORIGIN_INVALID", "Origin is required");
  }
  const binding = getAccessBinding(deps.db);
  const entry = classifyOriginEntry(origin, binding.externalOrigin);
  if (entry === null) {
    throw new HttpError("ORIGIN_INVALID", "Origin is not a valid access entry");
  }
  if (entry.kind === "localhost" || entry.kind === "loopback-ip" || entry.kind === "lan-http") {
    const url = new URL(entry.origin);
    const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
    if (port !== deps.config.server.port) {
      throw new HttpError("ORIGIN_INVALID", "Origin does not match the listening port");
    }
  }
  return entry;
}

function setSessionCookie(
  reply: FastifyReply,
  deps: PairingApiDeps,
  token: string,
  expiresAt: number,
  secure: boolean,
): void {
  reply.setCookie(SESSION_COOKIE, token, sessionCookieOptions(secure, expiresAt, deps.now?.()));
}

function setEnrollmentCookie(
  reply: FastifyReply,
  deps: PairingApiDeps,
  token: string,
  expiresAt: number,
  secure: boolean,
): void {
  reply.setCookie(ENROLLMENT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/api/webauthn/registration",
    maxAge: Math.max(1, Math.floor((expiresAt - (deps.now?.() ?? Date.now())) / 1_000)),
  });
}

export function registerPairingRoutes(app: FastifyInstance, deps: PairingApiDeps): void {
  app.post("/api/pairing/requests", async (request, reply) => {
    const body = parseBody(CreatePairingRequestSchema, request.body);

    try {
      const origin = firstHeader(request.headers.origin);
      const entry = resolveEntry(deps, origin);
      const created = createPairingRequest(
        {
          db: deps.db,
          config: deps.config,
          webAuthn: deps.webAuthn,
          csrfKey: deps.csrfKey,
        },
        {
          clientLabel: body.clientLabel,
          clientOrigin: entry.origin,
          accessKind: entry.kind,
          userAgent: firstHeader(request.headers["user-agent"]) ?? undefined,
          ip: request.ip,
          now: deps.now?.(),
        },
      );

      reply.code(201);
      return {
        requestId: created.request.id,
        shortCode: created.shortCode,
        pollToken: created.pollToken,
        expiresAt: created.expiresAt,
      };
    } catch (error) {
      throwHttp(error);
    }
  });

  app.get<{ Params: { requestId: string } }>(
    "/api/pairing/requests/:requestId",
    async (request) => {
      const pollToken = firstHeader(request.headers["x-pairing-token"]);

      if (pollToken === null) {
        throw new HttpError("NOT_FOUND", "pairing request not found");
      }

      try {
        const origin = firstHeader(request.headers.origin) ?? request.accessEntry?.origin ?? null;
        return getPairingStatus(
          {
            db: deps.db,
            config: deps.config,
            webAuthn: deps.webAuthn,
            csrfKey: deps.csrfKey,
          },
          {
            requestId: request.params.requestId,
            pollToken,
            origin,
            now: deps.now?.(),
          },
        );
      } catch (error) {
        throwHttp(error);
      }
    },
  );

  app.post("/api/pairing/redeem", async (request, reply) => {
    const body = parseBody(RedeemPairingSchema, request.body);

    try {
      const origin = firstHeader(request.headers.origin);
      if (origin === null) {
        throw new HttpError("ORIGIN_INVALID", "Origin is required");
      }
      const secure = isHttpsOrigin(origin);
      const result = redeemPairingCode(
        {
          db: deps.db,
          config: deps.config,
          webAuthn: deps.webAuthn,
          csrfKey: deps.csrfKey,
        },
        {
          requestId: body.requestId,
          code: body.code,
          origin,
          ip: request.ip,
          userAgent: firstHeader(request.headers["user-agent"]) ?? undefined,
          now: deps.now?.(),
        },
      );

      if (result.kind === "session") {
        setSessionCookie(reply, deps, result.token, result.expiresAt, secure);

        return {
          status: "session",
          clientSessionId: result.clientSessionId,
          kind: "once",
          deviceId: null,
          csrfToken: result.csrfToken,
          expiresAt: result.expiresAt,
        };
      }

      setEnrollmentCookie(reply, deps, result.token, result.expiresAt, secure);

      return {
        status: "passkey_required",
        requestId: result.requestId,
        enrollmentExpiresAt: result.expiresAt,
      };
    } catch (error) {
      throwHttp(error);
    }
  });
}
