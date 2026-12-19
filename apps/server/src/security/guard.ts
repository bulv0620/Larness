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
import { HMR_PATH } from "../dev-web/control.js";
import { HttpError } from "../errors.js";
import { type EntryDecision, rateLimitAddress } from "./access.js";
import { auditAccessDenied, entryRejectionCode } from "./access-audit.js";
import { classifyHttpRequest, currentAccessContext } from "./entry.js";
import { RateLimiter } from "./rate-limit.js";

export interface SecurityGuardDeps {
  db: Database;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  csrfKey: Buffer;
  limiter?: RateLimiter;
  now?: () => number;
  /** Enables the dedicated dev HMR upgrade route exemption. */
  devWeb?: boolean;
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

function headerText(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.join(", ");
  return null;
}

/**
 * True only for a Node HTTP upgrade handshake (GET + Upgrade: websocket plus a
 * Connection token). A bare Upgrade header is an ordinary HTTP request and
 * must still pass every guard check.
 */
export function isWebSocketUpgrade(request: Pick<FastifyRequest, "method" | "headers">): boolean {
  if (request.method.toUpperCase() !== "GET") return false;
  const upgrade = headerText(request.headers.upgrade);
  if (upgrade === null || upgrade.trim().toLowerCase() !== "websocket") return false;
  const connection = headerText(request.headers.connection);
  if (connection === null) return false;
  return connection.split(",").some((token) => token.trim().toLowerCase() === "upgrade");
}

export function isDedicatedUpgradeRequest(
  request: Pick<FastifyRequest, "method" | "headers">,
  pathname: string,
  devWeb = false,
): boolean {
  if (!isWebSocketUpgrade(request)) return false;
  return pathname === "/ws" || (devWeb && pathname === HMR_PATH);
}

function clientKey(request: FastifyRequest, decision: EntryDecision): string {
  if (decision.peerAddress === null) {
    return request.raw.socket.remoteAddress ?? request.ip ?? "unknown";
  }
  return rateLimitAddress(decision);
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

  app.addHook("onRequest", async (request, reply) => {
    const pathname = request.url.split("?")[0] ?? request.url;
    const timestamp = now();

    const upgrade = isWebSocketUpgrade(request);
    if (isDedicatedUpgradeRequest(request, pathname, deps.devWeb === true)) {
      // Exact /ws and dev HMR handshakes validate entry, Origin and session in
      // their own preValidation so rejections stay HTTP handshake responses.
      return;
    }
    if (upgrade) {
      // A non-dedicated Node upgrade bypasses Fastify's websocket onResponse
      // cleanup when rejected here; close the raw socket after the error reply.
      reply.raw.once("finish", () => {
        if (!request.raw.socket.destroyed) request.raw.socket.destroy();
      });
    }
    if (pathname === "/api/init" || pathname.startsWith("/api/init/")) {
      return;
    }

    let decision: EntryDecision;
    try {
      decision = classifyHttpRequest(request, currentAccessContext(deps.db, deps.config), {
        requireOrigin: upgrade,
      });
    } catch {
      auditAccessDenied(deps.db, {
        requestId: request.id,
        method: request.method,
        code: "INTERNAL",
        reason: "access_binding_unavailable",
        now: timestamp,
      });
      throw new HttpError("INTERNAL", "Access configuration unavailable", { status: 500 });
    }
    request.accessEntry = decision;

    if (
      !decision.allowed ||
      decision.kind === null ||
      decision.origin === null ||
      decision.hostname === null
    ) {
      const code = entryRejectionCode(decision);
      auditAccessDenied(deps.db, {
        requestId: request.id,
        method: request.method,
        code,
        reason: decision.reason ?? "invalid",
        now: timestamp,
      });
      throw new HttpError(
        code,
        code === "HTTPS_REQUIRED" ? "HTTPS is required" : "Origin is not allowed",
      );
    }

    const isApi = pathname.startsWith("/api/");
    const method = request.method.toUpperCase();

    if (!isApi) {
      if (!decision.capabilities.workspace && method !== "GET" && method !== "HEAD") {
        auditAccessDenied(deps.db, {
          requestId: request.id,
          method: request.method,
          code: "ORIGIN_INVALID",
          reason: "shell_read_only",
          now: timestamp,
        });
        throw new HttpError("ORIGIN_INVALID", "Access is limited to the public shell");
      }
      return;
    }

    if (pathname === "/api/health" || pathname === "/api/bootstrap") {
      return;
    }

    const applyRateLimit = (): void => {
      const scope = rateScope(request, decision);
      if (scope === null) {
        return;
      }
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
            details: { scope: scope.scope, method: request.method, requestId: request.id },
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
    };

    if (pathname.startsWith("/api/pairing/")) {
      if (!decision.capabilities.pair) {
        auditAccessDenied(deps.db, {
          requestId: request.id,
          method: request.method,
          code: "ORIGIN_INVALID",
          reason: "pairing_unavailable",
          now: timestamp,
        });
        throw new HttpError("ORIGIN_INVALID", "Pairing is not available for this entry");
      }
      applyRateLimit();
      return;
    }

    if (pathname.startsWith("/api/webauthn/")) {
      const registration = pathname.startsWith("/api/webauthn/registration/");
      const allowed = registration
        ? decision.capabilities.registerPasskey
        : decision.capabilities.usePasskey;
      if (!allowed) {
        auditAccessDenied(deps.db, {
          requestId: request.id,
          method: request.method,
          code: "ORIGIN_INVALID",
          reason: registration ? "passkey_registration_unavailable" : "passkey_unavailable",
          now: timestamp,
        });
        throw new HttpError("ORIGIN_INVALID", "Passkey is not available for this entry");
      }
      applyRateLimit();
      return;
    }

    if (!decision.capabilities.workspace) {
      if (method === "GET" && pathname === "/api/auth/session") {
        auditAccessDenied(deps.db, {
          requestId: request.id,
          method: request.method,
          code: "UNAUTHENTICATED",
          reason: "entry_unauthenticated",
          now: timestamp,
        });
        throw new HttpError("UNAUTHENTICATED", "Authentication required");
      }
      auditAccessDenied(deps.db, {
        requestId: request.id,
        method: request.method,
        code: "ORIGIN_INVALID",
        reason: "workspace_unavailable",
        now: timestamp,
      });
      throw new HttpError("ORIGIN_INVALID", "Workspace access is not available for this entry");
    }

    if (!isInitialized(deps.db)) {
      auditAccessDenied(deps.db, {
        requestId: request.id,
        method: request.method,
        code: "NOT_INITIALIZED",
        reason: "workspace_not_initialized",
        now: timestamp,
      });
      throw new HttpError("NOT_INITIALIZED", "Workspace is not initialized");
    }

    const mutating = MUTATING_METHODS.has(request.method);
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    const session = resolveActiveSession(deps.db, token, {
      now: timestamp,
      idleTtlMinutes: IDLE_TTL_MINUTES,
      origin: decision.origin,
    });

    if (session === null) {
      auditAccessDenied(deps.db, {
        requestId: request.id,
        method: request.method,
        code: "UNAUTHENTICATED",
        reason: token.length === 0 ? "session_missing" : "session_invalid",
        now: timestamp,
      });
      throw new HttpError("UNAUTHENTICATED", "Authentication required");
    }

    request.clientSession = session;

    if (mutating) {
      const csrf = request.headers["x-csrf-token"];
      const csrfToken = Array.isArray(csrf) ? csrf[0] : csrf;

      if (csrfToken === undefined || !verifyCsrfToken(csrfToken, session.id, deps.csrfKey)) {
        auditAccessDenied(deps.db, {
          requestId: request.id,
          method: request.method,
          code: "CSRF_INVALID",
          reason: csrfToken === undefined ? "csrf_missing" : "csrf_invalid",
          clientSessionId: session.id,
          now: timestamp,
        });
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
          details: { scope: "session", method: request.method, requestId: request.id },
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
