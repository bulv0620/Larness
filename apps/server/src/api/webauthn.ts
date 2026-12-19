import "@fastify/cookie";
import { ERROR_HTTP_STATUS, type WebAuthnRuntime } from "@larness/shared";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { ENROLLMENT_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "../auth/sessions.js";
import { listAccessOrigins } from "../db/repositories/access-origins.js";
import { HttpError } from "../errors.js";
import { classifyOriginEntry } from "../security/access.js";
import { deriveEntryWebAuthn, WebAuthnError } from "../webauthn/rp.js";
import {
  authenticationOptions,
  DeviceAdminError,
  registrationOptions,
  verifyAuthentication,
  verifyRegistration,
  type WebAuthnServiceOptions,
  type WebAuthnSession,
} from "../webauthn/service.js";

const VerifySchema = z
  .object({
    challengeId: z.string().min(1).max(128),
    response: z.unknown(),
  })
  .strict();

export interface WebAuthnApiDeps extends WebAuthnServiceOptions {}

function firstHeader(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function parseVerifyBody(body: unknown): {
  challengeId: string;
  response: Record<string, unknown>;
} {
  const parsed = VerifySchema.safeParse(body ?? {});

  if (!parsed.success) {
    throw new HttpError("VALIDATION_ERROR", "Invalid request");
  }

  if (
    typeof parsed.data.response !== "object" ||
    parsed.data.response === null ||
    Array.isArray(parsed.data.response)
  ) {
    throw new HttpError("VALIDATION_ERROR", "Invalid WebAuthn response");
  }

  return {
    challengeId: parsed.data.challengeId,
    response: parsed.data.response as Record<string, unknown>,
  };
}

function throwWebAuthn(error: unknown): never {
  if (error instanceof WebAuthnError) {
    throw new HttpError(error.code, error.message, {
      status: ERROR_HTTP_STATUS[error.code],
    });
  }

  if (error instanceof DeviceAdminError) {
    throw new HttpError(error.code === "NOT_FOUND" ? "NOT_FOUND" : "CONFLICT", error.message);
  }

  throw error;
}

function availableWebAuthn(deps: WebAuthnApiDeps, origin: string | null): WebAuthnRuntime {
  if (origin === null || origin.length === 0) {
    throw new WebAuthnError("ORIGIN_INVALID", "Origin is required");
  }
  const origins = listAccessOrigins(deps.db);
  const entry = classifyOriginEntry(
    origin,
    origins.filter((row) => row.enabled).map((row) => row.origin),
    origins.filter((row) => !row.enabled).map((row) => row.origin),
  );
  if (entry === null) {
    throw new WebAuthnError("ORIGIN_INVALID", "Origin is not a valid access entry");
  }
  if (entry.kind === "localhost") {
    if (entry.origin !== deps.webAuthn.origin) {
      throw new WebAuthnError("ORIGIN_INVALID", "Origin does not match the local origin");
    }
    return deps.webAuthn;
  }
  if (entry.kind === "https" || entry.kind === "https-candidate") {
    return deriveEntryWebAuthn({
      kind: "https",
      origin: entry.origin,
      hostname: entry.hostname,
    });
  }
  throw new WebAuthnError("ORIGIN_INVALID", "WebAuthn is not available for this entry");
}

function resolveRegistrationWebAuthn(
  deps: WebAuthnApiDeps,
  origin: string | null,
): WebAuthnRuntime {
  if (origin === null || origin.length === 0) {
    throw new WebAuthnError("ORIGIN_INVALID", "Origin is required");
  }
  const origins = listAccessOrigins(deps.db);
  const entry = classifyOriginEntry(
    origin,
    origins.filter((row) => row.enabled).map((row) => row.origin),
    origins.filter((row) => !row.enabled).map((row) => row.origin),
  );
  if (entry === null) {
    throw new WebAuthnError("ORIGIN_INVALID", "Origin is not a valid access entry");
  }
  if (entry.kind === "localhost") {
    if (entry.origin !== deps.webAuthn.origin) {
      throw new WebAuthnError("ORIGIN_INVALID", "Origin does not match the local origin");
    }
    return deps.webAuthn;
  }
  if (entry.kind === "https" || entry.kind === "https-candidate") {
    return deriveEntryWebAuthn({
      kind: "https",
      origin: entry.origin,
      hostname: entry.hostname,
    });
  }
  throw new WebAuthnError(
    "ORIGIN_INVALID",
    "WebAuthn registration is not available for this entry",
  );
}

function sessionBody(session: WebAuthnSession): Record<string, unknown> {
  return {
    clientSessionId: session.sessionId,
    deviceId: session.deviceId,
    kind: session.kind,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    csrfToken: session.csrfToken,
    capabilities: ["workspace.read", "workspace.write"],
    passkey: {
      backupEligible: session.backupEligible,
      backupState: session.backupState,
    },
  };
}

function setSessionCookie(
  reply: FastifyReply,
  deps: WebAuthnApiDeps,
  session: WebAuthnSession,
  webAuthn: WebAuthnRuntime,
): void {
  reply.setCookie(
    SESSION_COOKIE,
    session.token,
    sessionCookieOptions(webAuthn.origin.startsWith("https://"), session.expiresAt, deps.now?.()),
  );
}

export function registerWebAuthnRoutes(app: FastifyInstance, deps: WebAuthnApiDeps): void {
  app.post("/api/webauthn/registration/options", async (request) => {
    const enrollmentToken = request.cookies[ENROLLMENT_COOKIE] ?? "";
    const origin = firstHeader(request.headers.origin);

    try {
      const webAuthn = resolveRegistrationWebAuthn(deps, origin);
      return await registrationOptions(deps, {
        origin,
        enrollmentToken,
        webAuthn,
      });
    } catch (error) {
      throwWebAuthn(error);
    }
  });

  app.post("/api/webauthn/registration/verify", async (request, reply) => {
    const body = parseVerifyBody(request.body);
    const enrollmentToken = request.cookies[ENROLLMENT_COOKIE] ?? "";
    const origin = firstHeader(request.headers.origin);

    try {
      const webAuthn = resolveRegistrationWebAuthn(deps, origin);
      const session = await verifyRegistration(deps, {
        origin,
        enrollmentToken,
        challengeId: body.challengeId,
        response: body.response as unknown as RegistrationResponseJSON,
        webAuthn,
        ip: request.ip,
        userAgent: firstHeader(request.headers["user-agent"]) ?? undefined,
      });

      setSessionCookie(reply, deps, session, webAuthn);
      reply.clearCookie(ENROLLMENT_COOKIE, {
        path: "/api/webauthn/registration",
        secure: webAuthn.origin.startsWith("https://"),
      });
      reply.code(201);
      return sessionBody(session);
    } catch (error) {
      throwWebAuthn(error);
    }
  });

  app.post("/api/webauthn/authentication/options", async (request) => {
    const origin = firstHeader(request.headers.origin);
    try {
      const webAuthn = availableWebAuthn(deps, origin);
      return await authenticationOptions(deps, { origin, webAuthn });
    } catch (error) {
      throwWebAuthn(error);
    }
  });

  app.post("/api/webauthn/authentication/verify", async (request, reply) => {
    const body = parseVerifyBody(request.body);
    const origin = firstHeader(request.headers.origin);

    try {
      const webAuthn = availableWebAuthn(deps, origin);
      const session = await verifyAuthentication(deps, {
        origin,
        challengeId: body.challengeId,
        response: body.response as unknown as AuthenticationResponseJSON,
        webAuthn,
        ip: request.ip,
        userAgent: firstHeader(request.headers["user-agent"]) ?? undefined,
      });

      setSessionCookie(reply, deps, session, webAuthn);
      return sessionBody(session);
    } catch (error) {
      throwWebAuthn(error);
    }
  });
}
