import { isActivePasskeySession } from "../auth/sessions.js";
import type { Database, DbExecutor } from "../db/client.js";
import { appendAudit } from "../db/repositories/audit.js";
import {
  getSessionById,
  listActivePasskeySessions,
  revokeSession,
} from "../db/repositories/browser-sessions.js";
import { listAllCredentials } from "../db/repositories/webauthn-credentials.js";
import { immediateTransaction } from "../db/transaction.js";
import { shortMarkers } from "./record-markers.js";
import { summarizeUserAgent, type UserAgentSummary } from "./session-display.js";
import { emitSessionRevoked } from "./session-events.js";

export class SessionAdminError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT";

  constructor(code: "NOT_FOUND" | "CONFLICT", message: string) {
    super(message);
    this.name = "SessionAdminError";
    this.code = code;
  }
}

export interface SessionListItem extends UserAgentSummary {
  id: string;
  deviceId: string | null;
  kind: "passkey";
  origin: string | null;
  credentialId: string | null;
  credentialMarker: string | null;
  status: "active";
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  revokedAt: null;
}

export function listActiveSessionsForIpc(
  db: Database,
  now: number,
  idleTtlMinutes: number,
): SessionListItem[] {
  const credentials = listAllCredentials(db);
  const markers = shortMarkers(credentials.map((credential) => credential.id));
  const credentialsByDevice = new Map<string, string[]>();
  for (const credential of credentials) {
    const records = credentialsByDevice.get(credential.deviceId) ?? [];
    records.push(credential.id);
    credentialsByDevice.set(credential.deviceId, records);
  }

  return listActivePasskeySessions(db, now, idleTtlMinutes).map((session) => {
    const records =
      session.deviceId === null ? undefined : credentialsByDevice.get(session.deviceId);
    const summary = summarizeUserAgent(session.userAgent);
    const credentialId =
      records !== undefined && records.length === 1 ? (records[0] ?? null) : null;
    return {
      id: session.id,
      deviceId: session.deviceId,
      kind: "passkey",
      origin: session.origin,
      browser: summary.browser,
      system: summary.system,
      credentialId,
      credentialMarker:
        credentialId === null ? null : (markers.get(credentialId) ?? credentialId.slice(0, 8)),
      status: "active",
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt,
      expiresAt: session.expiresAt,
      revokedAt: null,
    };
  });
}

export function revokeActiveSessionForIpc(
  db: Database,
  input: { sessionId: string; now: number; idleTtlMinutes: number },
): { ok: true } {
  try {
    immediateTransaction(db, (tx: DbExecutor) => {
      const session = getSessionById(tx, input.sessionId);
      if (session === null || !isActivePasskeySession(session, input.now, input.idleTtlMinutes)) {
        throw new SessionAdminError("NOT_FOUND", "session not found or no longer active");
      }
      if (!revokeSession(tx, session.id, input.now)) {
        throw new SessionAdminError("NOT_FOUND", "session not found or no longer active");
      }
      appendAudit(tx, {
        action: "session.revoked",
        decision: "allow",
        resourceType: "session",
        resourceId: session.id,
        now: input.now,
      });
    });
  } catch (error) {
    if (error instanceof SessionAdminError) {
      try {
        appendAudit(db, {
          action: "session.revoke_denied",
          decision: "deny",
          resourceType: "session",
          resourceId: input.sessionId,
          details: { reason: error.code },
          now: input.now,
        });
      } catch {
        // Preserve the original refusal even if audit storage is unavailable.
      }
    }
    throw error;
  }

  emitSessionRevoked(input.sessionId, "tui");
  return { ok: true };
}
