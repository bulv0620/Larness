import type { Database } from "../db/client.js";
import { appendAudit } from "../db/repositories/audit.js";
import type { EntryDecision } from "./access.js";

export function entryRejectionCode(decision: EntryDecision): "HTTPS_REQUIRED" | "ORIGIN_INVALID" {
  return decision.reason === "https_required" || decision.reason === "proxy_untrusted"
    ? "HTTPS_REQUIRED"
    : "ORIGIN_INVALID";
}

export interface AccessDeniedAuditInput {
  requestId: string;
  method: string;
  code: string;
  reason: string;
  clientSessionId?: string;
  now?: number;
}

/** Redacted, request-correlated audit for any rejected management request. */
export function auditAccessDenied(db: Database, input: AccessDeniedAuditInput): void {
  try {
    appendAudit(db, {
      action: "security.access_denied",
      decision: "deny",
      ...(input.clientSessionId === undefined ? {} : { clientSessionId: input.clientSessionId }),
      resourceType: "request",
      details: {
        code: input.code,
        reason: input.reason,
        method: input.method,
        requestId: input.requestId,
      },
      ...(input.now === undefined ? {} : { now: input.now }),
    });
  } catch {
    // Denial still applies if audit storage is unavailable.
  }
}
