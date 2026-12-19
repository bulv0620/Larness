import type { DbExecutor } from "../db/client.js";
import {
  createBrowserSession,
  getSessionByTokenHash,
} from "../db/repositories/browser-sessions.js";
import type { BrowserSessionRow } from "../db/schema.js";
import { generateOpaqueToken, hashToken } from "./tokens.js";

export const SESSION_COOKIE = "larness_session";
export const ENROLLMENT_COOKIE = "larness_enrollment";

export interface IssuedSession {
  session: BrowserSessionRow;
  token: string;
}

export interface IssueSessionInput {
  now: number;
  ttlMinutes: number;
  deviceId?: string;
  origin?: string;
  ip?: string;
  userAgent?: string;
}

export function issueSession(db: DbExecutor, input: IssueSessionInput): IssuedSession {
  const token = generateOpaqueToken();
  const session = createBrowserSession(db, {
    tokenHash: hashToken(token),
    kind: "passkey",
    createdAt: input.now,
    expiresAt: input.now + input.ttlMinutes * 60_000,
    deviceId: input.deviceId,
    origin: input.origin,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return { session, token };
}

export interface ResolveSessionOptions {
  now?: number;
  idleTtlMinutes?: number;
  origin?: string;
}

/** Shared validity rules for login-session listings and revocation checks. */
export function isActivePasskeySession(
  session: Pick<BrowserSessionRow, "kind" | "revokedAt" | "expiresAt" | "lastSeenAt">,
  now: number,
  idleTtlMinutes?: number,
): boolean {
  if (session.kind !== "passkey" || session.revokedAt !== null || session.expiresAt <= now) {
    return false;
  }

  if (idleTtlMinutes !== undefined && now - session.lastSeenAt > idleTtlMinutes * 60_000) {
    return false;
  }

  return true;
}

export function resolveActiveSession(
  db: DbExecutor,
  token: string,
  options: ResolveSessionOptions = {},
): BrowserSessionRow | null {
  if (token.length === 0) {
    return null;
  }

  const now = options.now ?? Date.now();
  const session = getSessionByTokenHash(db, hashToken(token));

  if (session === null) {
    return null;
  }

  if (!isActivePasskeySession(session, now, options.idleTtlMinutes)) {
    return null;
  }

  if (options.origin !== undefined && session.origin !== options.origin) {
    return null;
  }

  return session;
}

export function sessionCookieOptions(
  secure: boolean,
  expiresAt: number,
  now = Date.now(),
): {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: string;
  maxAge: number;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: Math.max(1, Math.floor((expiresAt - now) / 1_000)),
  };
}
