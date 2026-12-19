import type { Database } from "../db/client.js";
import {
  AccessOriginError,
  getAccessOrigin,
  listAccessOrigins,
  normalizeExternalOrigin,
  setAccessOriginEnabled as updateOriginRow,
} from "../db/repositories/access-origins.js";
import { appendAudit } from "../db/repositories/audit.js";
import {
  listSessionsByOrigin,
  revokeSessionsByOrigin,
} from "../db/repositories/browser-sessions.js";
import { expireIncompleteRequestsByOrigin } from "../db/repositories/device-requests.js";
import { invalidateChallengesByOrigin } from "../db/repositories/webauthn-challenges.js";
import { immediateTransaction } from "../db/transaction.js";
import { emitSessionRevoked } from "./session-events.js";

export interface AccessOriginDto {
  origin: string;
  enabled: boolean;
  bindingRevision: number;
}

export interface SetAccessOriginEnabledResult extends AccessOriginDto {}

function toDto(row: { origin: string; enabled: boolean; revision: number }): AccessOriginDto {
  return {
    origin: row.origin,
    enabled: row.enabled,
    bindingRevision: row.revision,
  };
}

export function listAccessOriginsForIpc(db: Database): AccessOriginDto[] {
  return listAccessOrigins(db).map(toDto);
}

export function setAccessOriginEnabled(
  db: Database,
  input: { origin: string; enabled: boolean; expectedRevision: number; now?: number },
): SetAccessOriginEnabledResult {
  const now = input.now ?? Date.now();
  let normalizedOrigin: string | null = null;
  try {
    normalizedOrigin = normalizeExternalOrigin(input.origin);
  } catch {
    normalizedOrigin = null;
  }

  try {
    const outcome = immediateTransaction(db, (tx) => {
      const current = getAccessOrigin(tx, input.origin);
      if (current === null) {
        throw new AccessOriginError("CONFLICT", "access origin is not registered");
      }
      if (current.revision !== input.expectedRevision) {
        throw new AccessOriginError("CONFLICT", "access origin revision conflict");
      }
      if (current.enabled === input.enabled) {
        return { row: current, revokedSessionIds: [] as string[] };
      }

      let revokedSessionIds: string[] = [];
      let expiredRequests = 0;
      let invalidatedChallenges = 0;
      if (!input.enabled) {
        revokedSessionIds = listSessionsByOrigin(tx, current.origin)
          .filter((session) => session.revokedAt === null)
          .map((session) => session.id);
        expiredRequests = expireIncompleteRequestsByOrigin(tx, current.origin, now);
        invalidatedChallenges = invalidateChallengesByOrigin(tx, current.origin, now);
      }

      const updated = updateOriginRow(tx, {
        origin: current.origin,
        enabled: input.enabled,
        expectedRevision: input.expectedRevision,
        now,
      });

      if (!input.enabled) {
        const revokedSessions = revokeSessionsByOrigin(tx, current.origin, now);
        appendAudit(tx, {
          action: "access.origin.disabled",
          decision: "allow",
          resourceType: "access_origin",
          resourceId: current.origin,
          details: {
            origin: current.origin,
            enabled: false,
            bindingRevision: updated.revision,
            revokedSessions,
            expiredRequests,
            invalidatedChallenges,
          },
          now,
        });
      } else {
        appendAudit(tx, {
          action: "access.origin.enabled",
          decision: "allow",
          resourceType: "access_origin",
          resourceId: current.origin,
          details: {
            origin: current.origin,
            enabled: true,
            bindingRevision: updated.revision,
            firstRegistration: false,
          },
          now,
        });
      }

      return { row: updated, revokedSessionIds };
    });

    try {
      for (const sessionId of outcome.revokedSessionIds) {
        emitSessionRevoked(sessionId, "origin_disabled");
      }
    } catch {
      // Session events are only notifications; the database commit already blocks reuse.
    }
    return toDto(outcome.row);
  } catch (error) {
    try {
      appendAudit(db, {
        action: "access.origin.denied",
        decision: "deny",
        resourceType: "access_origin",
        ...(normalizedOrigin === null ? {} : { resourceId: normalizedOrigin }),
        details: {
          reason: error instanceof AccessOriginError ? error.code : "INTERNAL",
        },
        now,
      });
    } catch {
      // Preserve the original refusal even if audit storage is unavailable.
    }
    throw error;
  }
}
