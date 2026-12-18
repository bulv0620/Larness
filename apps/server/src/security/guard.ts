import {
  type AppConfig,
  ERROR_HTTP_STATUS,
  IDLE_TTL_MINUTES,
  type WebAuthnRuntime,
} from "@larness/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { APP_CSP } from "../api/static.js";
import { verifyCsrfToken } from "../auth/csrf.js";
import { isInitialized } from "../auth/initialized.js";
import { resolveActiveSession, SESSION_COOKIE } from "../auth/sessions.js";
import { hashToken } from "../auth/tokens.js";
import type { Database } from "../db/client.js";
import { appendAudit } from "../db/repositories/audit.js";
import { touchSession } from "../db/repositories/browser-sessions.js";
import { HttpError } from "../errors.js";
import type { EntryDecision } from "./access.js";
import { classifyHttpRequest, currentAccessContext } from "./entry.js";
import { RateLimiter } from "./rate-limit.js";

export interface SecurityGuardDeps {
  db: Database;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  csrfKey: Buffer;
  limiter?: RateLimiter;
  now?: () => number;
}

const RATE_WINDOW_MS = 60_000;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function readCookie(header: string | undefined, name: string): string {
  if (header === undefined) {
    return "";
  }

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");

    if (separator === -1) {
      continue;
    }

    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }

  return "";
}

function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/api/bootstrap" ||
    pathname.startsWith("/api/pairing/") ||
    pathname.startsWith("/api/webauthn/")
  );
}

function rejectionCode(decision: EntryDecision): "HTTPS_REQUIRED" | "ORIGIN_INVALID" {
  return decision.reason === "https_required" || decision.reason === "proxy_untrusted"
    ? "HTTPS_REQUIRED"
    : "ORIGIN_INVALID";
}

function auditAccessDenied(
  db: Database,
  request: FastifyRequest,
  code: string,
  reason: string,
  now: number,
): void {
  try {
    appendAudit(db, {
      action: "security.access_denied",
      decision: "deny",
      resourceType: "request",
      details: { code, reason, method: request.method, requestId: request.id },
      now,
    });
  } catch {
    // Denial still applies if audit storage is unavailable.
  }
}

function clientKey(request: FastifyRequest, decision: EntryDecision): string {
  return decision.clientAddress ?? request.raw.socket.remoteAddress ?? request.ip ?? "unknown";
}

function rateScope(
  request: FastifyRequest,
  decision: EntryDecision,
): { scope: string; key: string; limit: number } | null {
  const pathname = (request.url.split("?")[0] ?? request.url).replace(/\/$/, "");
  const method = request.method;
  const key = clientKey(request, decision);

  if (pathname === "/api/pairing/requests" && method === "POST") {
    return { scope: "pairing.create", key, limit: 10 };
  }

  if (pathname.startsWith("/api/pairing/requests/") && method === "GET") {
    const pollToken = request.headers["x-pairing-token"];
    const token = Array.isArray(pollToken) ? pollToken[0] : pollToken;
    return {
      scope: "pairing.poll",
      key: token === undefined ? key : hashToken(token),
      limit: 60,
    };
  }

  if (pathname === "/api/pairing/redeem" && method === "POST") {
    return { scope: "pairing.redeem", key, limit: 10 };
  }

  if (pathname.startsWith("/api/webauthn/") && method === "POST") {
    return { scope: "webauthn", key, limit: 10 };
  }

  return null;
}

export function installSecurityGuard(app: FastifyInstance, deps: SecurityGuardDeps): void {
  const limiter = deps.limiter ?? new RateLimiter();
  const now = deps.now ?? Date.now;

  app.decorateRequest("clientSession", null);
  app.decorateRequest("accessEntry", null);

  app.addHook("onRequest", async (request) => {
    const pathname = request.url.split("?")[0] ?? request.url;
    const timestamp = now();

    if (request.headers.upgrade?.toLowerCase() === "websocket") {
      // /ws and dev HMR validate the complete entry and session in their own
      // upgrade preValidation so rejections stay HTTP handshake responses.
      return;
    }
    if (pathname === "/api/init" || pathname.startsWith("/api/init/")) {
      return;
    }

    let decision: EntryDecision;
    try {
      decision = classifyHttpRequest(request, currentAccessContext(deps.db, deps.config), {
        requireOrigin:
          request.headers.upgrade?.toLowerCase() === "websocket" ||
          pathname === "/ws" ||
          pathname.startsWith("/ws/"),
      });
    } catch {
      auditAccessDenied(deps.db, request, "INTERNAL", "access_binding_unavailable", timestamp);
      throw new HttpError("INTERNAL", "Access configuration unavailable", { status: 500 });
    }
    request.accessEntry = decision;

    if (
      !decision.allowed ||
      decision.kind === null ||
      decision.origin === null ||
      decision.hostname === null
    ) {
      const code = rejectionCode(decision);
      auditAccessDenied(deps.db, request, code, decision.reason ?? "invalid", timestamp);
      throw new HttpError(
        code,
        code === "HTTPS_REQUIRED" ? "HTTPS is required" : "Origin is not allowed",
      );
    }

    const isApi = pathname.startsWith("/api/");

    if (!isApi) {
      if (
        decision.kind === "https-candidate" &&
        request.method !== "GET" &&
        request.method !== "HEAD"
      ) {
        auditAccessDenied(deps.db, request, "ORIGIN_INVALID", "candidate_shell_only", timestamp);
        throw new HttpError("ORIGIN_INVALID", "Access is limited to pairing before confirmation");
      }
      return;
    }

    if (isApi) {
      if (pathname === "/api/health") {
        return;
      }
      if (
        decision.kind === "https-candidate" &&
        !(pathname === "/api/bootstrap" || pathname.startsWith("/api/pairing/"))
      ) {
        if (pathname === "/api/auth/session" && request.method === "GET") {
          auditAccessDenied(
            deps.db,
            request,
            "UNAUTHENTICATED",
            "candidate_pairing_only",
            timestamp,
          );
          throw new HttpError("UNAUTHENTICATED", "Authentication required");
        }
        auditAccessDenied(deps.db, request, "ORIGIN_INVALID", "candidate_pairing_only", timestamp);
        throw new HttpError("ORIGIN_INVALID", "Access is limited to pairing before confirmation");
      }

      if (pathname.startsWith("/api/webauthn/") && !decision.capabilities.usePasskey) {
        auditAccessDenied(deps.db, request, "ORIGIN_INVALID", "passkey_unavailable", timestamp);
        throw new HttpError("ORIGIN_INVALID", "Passkey is not available for this entry");
      }

      const scope = rateScope(request, decision);
      if (scope !== null) {
        const rate = limiter.consume(
          `${scope.scope}:${scope.key}`,
          scope.limit,
          RATE_WINDOW_MS,
          timestamp,
        );
        if (!rate.allowed) {
          try {
            appendAudit(deps.db, {
              action: "security.rate_limited",
              decision: "deny",
              details: { scope: scope.scope },
              now: timestamp,
            });
          } catch {
            // Rate limiting still applies if audit storage is unavailable.
          }
          throw new HttpError("RATE_LIMITED", "Too many requests", {
            status: ERROR_HTTP_STATUS.RATE_LIMITED,
            details: { retryAfterMs: rate.retryAfterMs },
          });
        }
      }

      if (isPublicPath(pathname)) {
        return;
      }
    }

    if (!isInitialized(deps.db)) {
      throw new HttpError("NOT_INITIALIZED", "Workspace is not initialized");
    }

    if (!decision.capabilities.workspace) {
      auditAccessDenied(deps.db, request, "ORIGIN_INVALID", "workspace_unavailable", timestamp);
      throw new HttpError("ORIGIN_INVALID", "Workspace access is not available for this entry");
    }

    const mutating = MUTATING_METHODS.has(request.method);
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    const session = resolveActiveSession(deps.db, token, {
      now: timestamp,
      idleTtlMinutes: IDLE_TTL_MINUTES,
      origin: decision.origin,
    });

    if (session === null) {
      throw new HttpError("UNAUTHENTICATED", "Authentication required");
    }

    request.clientSession = session;

    if (mutating) {
      const csrf = request.headers["x-csrf-token"];
      const csrfToken = Array.isArray(csrf) ? csrf[0] : csrf;

      if (csrfToken === undefined || !verifyCsrfToken(csrfToken, session.id, deps.csrfKey)) {
        throw new HttpError("CSRF_INVALID", "CSRF token is invalid");
      }
    }

    const passivePoll =
      (request.method === "GET" && pathname === "/api/auth/session") ||
      (request.method === "GET" && pathname === "/api/bootstrap");

    if (!passivePoll && timestamp - session.lastSeenAt >= 60_000) {
      touchSession(deps.db, session.id, timestamp);
    }

    const sessionDecision = limiter.consume(
      `session:${session.id}`,
      600,
      RATE_WINDOW_MS,
      timestamp,
    );

    if (!sessionDecision.allowed) {
      try {
        appendAudit(deps.db, {
          action: "security.rate_limited",
          decision: "deny",
          details: { scope: "session" },
          now: timestamp,
        });
      } catch {
        // Rate limiting still applies if audit storage is unavailable.
      }

      throw new HttpError("RATE_LIMITED", "Too many requests", {
        status: ERROR_HTTP_STATUS.RATE_LIMITED,
      });
    }
  });

  app.addHook("onSend", async (request, reply, payload) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    reply.header("x-frame-options", "DENY");

    reply.header(
      "content-security-policy",
      request.url.startsWith("/api/") ? "default-src 'none'; frame-ancestors 'none'" : APP_CSP,
    );

    return payload;
  });
}
