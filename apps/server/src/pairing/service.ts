import {
  type AccessConfirmation,
  type AccessKind,
  type AppConfig,
  isIpHostname,
  type WebAuthnRuntime,
} from "@larness/shared";
import { isInitialized } from "../auth/initialized.js";
import { generateOpaqueToken, hashToken, tokenMatchesHash } from "../auth/tokens.js";
import type { Database, DbExecutor } from "../db/client.js";
import {
  AccessOriginError,
  createAccessOrigin,
  getEnabledAccessOrigins,
  getOriginBindingState,
  setAccessOriginEnabled,
} from "../db/repositories/access-origins.js";
import { appendAudit } from "../db/repositories/audit.js";
import {
  listSessionsByOrigin,
  revokeSessionsByOrigin,
} from "../db/repositories/browser-sessions.js";
import {
  createDeviceRequest,
  expireIncompleteRequestsByOrigin,
  getDeviceRequestById,
  listDeviceRequests,
  updateDeviceRequest,
} from "../db/repositories/device-requests.js";
import { invalidateChallengesByOrigin } from "../db/repositories/webauthn-challenges.js";
import type { DeviceRequestRow, DeviceRequestStatus } from "../db/schema.js";
import { immediateTransaction } from "../db/transaction.js";
import { classifyOriginEntry, type AccessKind as EntryAccessKind } from "../security/access.js";
import { emitSessionRevoked } from "../security/session-events.js";
import { deriveEntryWebAuthn } from "../webauthn/rp.js";
import {
  ENROLLMENT_TTL_MS,
  generatePairingCode,
  generateShortCode,
  normalizePairingCode,
  PAIRING_CODE_MAX_ATTEMPTS,
  PAIRING_CODE_TTL_MS,
  PAIRING_REQUEST_TTL_MS,
} from "./code.js";

export type PairingErrorCode =
  | "NOT_INITIALIZED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PAIRING_DENIED"
  | "PAIRING_EXPIRED"
  | "CODE_INVALID"
  | "RATE_LIMITED"
  | "WEBAUTHN_NOT_CONFIGURED"
  | "ORIGIN_INVALID";

export class PairingError extends Error {
  readonly code: PairingErrorCode;
  readonly details?: { attemptsLeft: number };

  constructor(code: PairingErrorCode, message: string, details?: { attemptsLeft: number }) {
    super(message);
    this.name = "PairingError";
    this.code = code;
    this.details = details;
  }
}

export interface PairingServiceOptions {
  db: Database;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  csrfKey: Buffer;
}

export interface CreatePairingRequestInput {
  clientLabel?: string;
  clientOrigin: string;
  accessKind?: AccessKind;
  userAgent?: string;
  ip?: string;
  now?: number;
}

export interface CreatedPairingRequest {
  request: DeviceRequestRow;
  shortCode: string;
  pollToken: string;
  expiresAt: number;
}

export interface PairingStatusResult {
  status: DeviceRequestStatus;
  expiresAt: number;
}

export interface ApprovePairingInput {
  requestId: string;
  accessConfirmation: AccessConfirmation;
  now?: number;
}

export interface ApprovedPairing {
  code: string;
  expiresAt: number;
}

export interface RedeemPairingInput {
  requestId: string;
  code: string;
  pollToken: string;
  origin?: string | null;
  ip?: string;
  userAgent?: string;
  now?: number;
}

export type RedeemPairingResult = {
  kind: "enrollment";
  requestId: string;
  token: string;
  expiresAt: number;
};

function isUniqueConstraint(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "SQLITE_CONSTRAINT_UNIQUE";
}

function requireInitialized(db: Database): void {
  if (!isInitialized(db)) {
    throw new PairingError("NOT_INITIALIZED", "workspace is not initialized");
  }
}

function requireRequest(db: DbExecutor, requestId: string): DeviceRequestRow {
  const request = getDeviceRequestById(db, requestId);

  if (request === null) {
    throw new PairingError("NOT_FOUND", "pairing request not found");
  }

  return request;
}

function registrationKind(
  kind: EntryAccessKind,
): kind is "localhost" | "https" | "https-candidate" {
  return kind === "localhost" || kind === "https" || kind === "https-candidate";
}

function registrationWebAuthn(
  options: PairingServiceOptions,
  kind: EntryAccessKind,
  origin: string,
  hostname: string,
): WebAuthnRuntime {
  if (kind === "localhost") {
    if (origin !== options.webAuthn.origin) {
      throw new PairingError("ORIGIN_INVALID", "pairing origin is not the configured local origin");
    }
    return options.webAuthn;
  }
  if (kind === "https" || kind === "https-candidate") {
    return deriveEntryWebAuthn({ kind: "https", origin, hostname });
  }
  throw new PairingError("ORIGIN_INVALID", "passkey registration is not available for this entry");
}

function auditDenial(
  options: PairingServiceOptions,
  action: string,
  requestId: string,
  reason: string,
  now: number,
): void {
  try {
    appendAudit(options.db, {
      action,
      decision: "deny",
      resourceType: "device_request",
      resourceId: requestId,
      details: { reason },
      now,
    });
  } catch {
    // Preserve the original denial even if audit storage is unavailable.
  }
}

function errorReason(error: unknown): string {
  if (error instanceof PairingError) return error.code;
  if (error instanceof AccessOriginError) {
    return error.code === "CONFLICT" ? "CONFLICT" : "ACCESS_BINDING_UNAVAILABLE";
  }
  return "INTERNAL";
}

export function createPairingRequest(
  options: PairingServiceOptions,
  input: CreatePairingRequestInput,
): CreatedPairingRequest {
  requireInitialized(options.db);

  const now = input.now ?? Date.now();
  const enabledOrigins = getEnabledAccessOrigins(options.db);
  const entry = classifyOriginEntry(input.clientOrigin, enabledOrigins);
  if (entry === null) {
    throw new PairingError("ORIGIN_INVALID", "pairing origin is not an allowed entry");
  }
  if (input.accessKind !== undefined && input.accessKind !== entry.kind) {
    throw new PairingError("ORIGIN_INVALID", "pairing origin does not match the entry kind");
  }
  if (!registrationKind(entry.kind) || isIpHostname(entry.hostname)) {
    throw new PairingError(
      "ORIGIN_INVALID",
      "passkey registration is not available for this entry",
    );
  }
  const runtime = registrationWebAuthn(options, entry.kind, entry.origin, entry.hostname);
  if (!runtime.enabled) {
    throw new PairingError("WEBAUTHN_NOT_CONFIGURED", "WebAuthn is not configured");
  }
  const originRevision =
    entry.kind === "localhost" ? 0 : getOriginBindingState(options.db, entry.origin).revision;

  const pollToken = generateOpaqueToken();
  const pollTokenHash = hashToken(pollToken);
  const expiresAt = now + PAIRING_REQUEST_TTL_MS;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const shortCode = generateShortCode();

    try {
      const request = immediateTransaction(options.db, (tx) => {
        const row = createDeviceRequest(tx, {
          shortCode,
          pollTokenHash,
          createdAt: now,
          expiresAt,
          clientLabel: input.clientLabel,
          clientOrigin: entry.origin,
          accessKind: entry.kind,
          bindingRevision: originRevision,
          userAgent: input.userAgent,
          ip: input.ip,
        });

        appendAudit(tx, {
          action: "pairing.requested",
          decision: "info",
          resourceType: "device_request",
          resourceId: row.id,
          details: {
            origin: entry.origin,
            label: input.clientLabel,
            accessKind: entry.kind,
            bindingRevision: originRevision,
          },
          now,
        });

        return row;
      });

      return { request, shortCode, pollToken, expiresAt };
    } catch (error) {
      if (!isUniqueConstraint(error)) {
        throw error;
      }
    }
  }

  throw new PairingError("CONFLICT", "could not allocate a unique pairing short code");
}

export function getPairingStatus(
  options: PairingServiceOptions,
  input: { requestId: string; pollToken: string; origin?: string | null; now?: number },
): PairingStatusResult {
  const request = requireRequest(options.db, input.requestId);

  if (!tokenMatchesHash(input.pollToken, request.pollTokenHash)) {
    throw new PairingError("NOT_FOUND", "pairing request not found");
  }
  if (
    input.origin !== undefined &&
    input.origin !== null &&
    input.origin !== request.clientOrigin
  ) {
    throw new PairingError("NOT_FOUND", "pairing request not found");
  }

  const now = input.now ?? Date.now();
  let status = request.status;

  if (status === "pending" || status === "approved") {
    const codeExpired =
      status === "approved" && request.codeExpiresAt !== null && request.codeExpiresAt <= now;

    if (request.expiresAt <= now || codeExpired) {
      updateDeviceRequest(options.db, request.id, { status: "expired" });
      status = "expired";
    }
  }

  return {
    status,
    expiresAt: request.expiresAt,
  };
}

export function approvePairingRequest(
  options: PairingServiceOptions,
  input: ApprovePairingInput,
): ApprovedPairing {
  const now = input.now ?? Date.now();

  let outcome: { kind: "approved"; code: string; expiresAt: number } | { kind: "expired" };
  try {
    outcome = immediateTransaction(options.db, (tx) => {
      const request = requireRequest(tx, input.requestId);

      if (request.expiresAt <= now) {
        updateDeviceRequest(tx, request.id, { status: "expired" });
        return { kind: "expired" as const };
      }

      if (request.status !== "pending") {
        throw new PairingError("CONFLICT", "pairing request is no longer pending");
      }

      const enabledOrigins = getEnabledAccessOrigins(tx);
      const kind = request.accessKind;
      const origin = request.clientOrigin;
      if (kind === null || origin === null) {
        throw new PairingError("ORIGIN_INVALID", "pairing request entry is not recorded");
      }
      const entry = classifyOriginEntry(origin, enabledOrigins);
      if (entry === null || entry.kind !== kind || !registrationKind(kind)) {
        throw new PairingError("ORIGIN_INVALID", "pairing origin is no longer valid");
      }
      if (isIpHostname(entry.hostname)) {
        throw new PairingError("ORIGIN_INVALID", "pairing origin cannot use Passkey");
      }
      if (request.bindingRevision === null) {
        throw new PairingError("CONFLICT", "pairing request has no binding revision");
      }
      const currentRevision =
        kind === "localhost" ? 0 : getOriginBindingState(tx, entry.origin).revision;
      if (currentRevision !== request.bindingRevision) {
        throw new PairingError("CONFLICT", "access origin changed");
      }

      const confirmation = input.accessConfirmation;
      if (confirmation.origin !== origin || confirmation.accessKind !== kind) {
        throw new PairingError("ORIGIN_INVALID", "access confirmation does not match");
      }
      if (
        confirmation.bindingRevision !== currentRevision ||
        confirmation.bindingRevision !== request.bindingRevision
      ) {
        throw new PairingError("CONFLICT", "access origin changed");
      }

      const runtime = registrationWebAuthn(options, kind, entry.origin, entry.hostname);
      if (!runtime.enabled) {
        throw new PairingError("WEBAUTHN_NOT_CONFIGURED", "WebAuthn is not configured");
      }

      const code = generatePairingCode();
      const codeExpiresAt = now + PAIRING_CODE_TTL_MS;

      updateDeviceRequest(tx, request.id, {
        status: "approved",
        codeHash: hashToken(code),
        codeExpiresAt,
        decidedAt: now,
      });

      appendAudit(tx, {
        action: "pairing.approved",
        decision: "allow",
        resourceType: "device_request",
        resourceId: request.id,
        details: {
          origin,
          accessKind: kind,
          bindingRevision: currentRevision,
        },
        now,
      });

      return { kind: "approved" as const, code, expiresAt: codeExpiresAt };
    });
  } catch (error) {
    auditDenial(options, "pairing.approve_denied", input.requestId, errorReason(error), now);
    if (error instanceof AccessOriginError) {
      if (error.code === "CONFLICT") {
        throw new PairingError("CONFLICT", "access origin conflict");
      }
      if (error.code === "CORRUPT") {
        throw new PairingError("ORIGIN_INVALID", "access origin metadata is corrupt");
      }
      throw error;
    }
    throw error;
  }

  if (outcome.kind === "expired") {
    auditDenial(options, "pairing.approve_denied", input.requestId, "PAIRING_EXPIRED", now);
    throw new PairingError("PAIRING_EXPIRED", "pairing request expired");
  }

  return { code: outcome.code, expiresAt: outcome.expiresAt };
}

export function denyPairingRequest(
  options: PairingServiceOptions,
  input: { requestId: string; now?: number },
): void {
  const now = input.now ?? Date.now();

  let outcome: { kind: "denied" } | { kind: "expired" };
  try {
    outcome = immediateTransaction(options.db, (tx) => {
      const request = requireRequest(tx, input.requestId);

      if (request.expiresAt <= now) {
        updateDeviceRequest(tx, request.id, { status: "expired" });
        return { kind: "expired" as const };
      }

      if (request.status !== "pending") {
        throw new PairingError("CONFLICT", "pairing request is no longer pending");
      }

      updateDeviceRequest(tx, request.id, { status: "denied", decidedAt: now });

      appendAudit(tx, {
        action: "pairing.denied",
        decision: "deny",
        resourceType: "device_request",
        resourceId: request.id,
        now,
      });

      return { kind: "denied" as const };
    });
  } catch (error) {
    auditDenial(options, "pairing.deny_denied", input.requestId, errorReason(error), now);
    throw error;
  }

  if (outcome.kind === "expired") {
    auditDenial(options, "pairing.deny_denied", input.requestId, "PAIRING_EXPIRED", now);
    throw new PairingError("PAIRING_EXPIRED", "pairing request expired");
  }
}

type RedeemOutcome =
  | { kind: "enrollment"; token: string; expiresAt: number; revokedSessionIds: string[] }
  | { kind: "invalid"; attemptsLeft: number }
  | { kind: "expired" }
  | { kind: "rate_limited" };

export function redeemPairingCode(
  options: PairingServiceOptions,
  input: RedeemPairingInput,
): RedeemPairingResult {
  requireInitialized(options.db);

  const now = input.now ?? Date.now();
  const normalized = normalizePairingCode(input.code);

  let outcome: RedeemOutcome;
  try {
    outcome = immediateTransaction(options.db, (tx): RedeemOutcome => {
      const request = requireRequest(tx, input.requestId);

      if (
        typeof input.pollToken !== "string" ||
        input.pollToken.length === 0 ||
        !tokenMatchesHash(input.pollToken, request.pollTokenHash)
      ) {
        throw new PairingError("NOT_FOUND", "pairing request not found");
      }

      if (
        typeof input.origin !== "string" ||
        input.origin.length === 0 ||
        input.origin !== request.clientOrigin
      ) {
        throw new PairingError(
          "ORIGIN_INVALID",
          "redeem origin does not match the pairing request",
        );
      }

      if (request.attempts >= PAIRING_CODE_MAX_ATTEMPTS) {
        appendAudit(tx, {
          action: "security.rate_limited",
          decision: "deny",
          resourceType: "device_request",
          resourceId: request.id,
          now,
        });
        return { kind: "rate_limited" };
      }

      if (request.status === "denied") {
        throw new PairingError("PAIRING_DENIED", "pairing request was denied");
      }

      if (request.status === "redeemed" || request.status === "enrollment_pending") {
        throw new PairingError("CONFLICT", "pairing request has already been redeemed");
      }

      if (request.status === "expired" || request.expiresAt <= now) {
        updateDeviceRequest(tx, request.id, { status: "expired" });
        return { kind: "expired" };
      }

      if (
        request.status !== "approved" ||
        request.codeHash === null ||
        request.codeExpiresAt === null
      ) {
        throw new PairingError("CONFLICT", "pairing request is not approved");
      }

      if (request.codeExpiresAt <= now) {
        updateDeviceRequest(tx, request.id, { status: "expired" });
        return { kind: "expired" };
      }

      if (!tokenMatchesHash(normalized, request.codeHash)) {
        const attempts = request.attempts + 1;
        const attemptsLeft = Math.max(0, PAIRING_CODE_MAX_ATTEMPTS - attempts);

        updateDeviceRequest(tx, request.id, {
          attempts,
          status: attempts >= PAIRING_CODE_MAX_ATTEMPTS ? "denied" : request.status,
        });

        appendAudit(tx, {
          action: "pairing.redeem_failed",
          decision: "deny",
          resourceType: "device_request",
          resourceId: request.id,
          details: { attemptsLeft },
          now,
        });

        return { kind: "invalid", attemptsLeft };
      }

      const enabledOrigins = getEnabledAccessOrigins(tx);
      const kind = request.accessKind;
      const origin = request.clientOrigin;
      if (kind === null || origin === null) {
        throw new PairingError("ORIGIN_INVALID", "pairing request entry is not recorded");
      }
      const entry = classifyOriginEntry(origin, enabledOrigins);
      if (entry === null || !registrationKind(kind) || entry.kind !== kind) {
        if (kind === "https" || kind === "https-candidate") {
          throw new PairingError("CONFLICT", "access origin changed");
        }
        throw new PairingError("ORIGIN_INVALID", "pairing entry no longer matches");
      }
      if (isIpHostname(entry.hostname)) {
        throw new PairingError("ORIGIN_INVALID", "pairing origin cannot use Passkey");
      }
      const originState = kind === "localhost" ? null : getOriginBindingState(tx, origin);
      if (
        (kind === "https" || kind === "https-candidate") &&
        (request.bindingRevision === null ||
          originState === null ||
          request.bindingRevision !== originState.revision)
      ) {
        throw new PairingError("CONFLICT", "access origin changed");
      }
      if (kind === "localhost" && request.bindingRevision !== 0) {
        throw new PairingError("CONFLICT", "access origin changed");
      }

      let revokedSessionIds: string[] = [];
      let confirmedRevision = request.bindingRevision ?? 0;
      if (kind === "https-candidate") {
        const previousOrigins = [...enabledOrigins];
        const previousOrigin = previousOrigins[0] ?? null;
        const toRevoke = new Set<string>();
        for (const candidateOrigin of [...previousOrigins, origin]) {
          for (const session of listSessionsByOrigin(tx, candidateOrigin)) {
            if (session.revokedAt === null) toRevoke.add(session.id);
          }
        }

        for (const previous of previousOrigins) {
          const state = getOriginBindingState(tx, previous);
          setAccessOriginEnabled(tx, {
            origin: previous,
            enabled: false,
            expectedRevision: state.revision,
            now,
          });
          expireIncompleteRequestsByOrigin(tx, previous, now);
        }
        const nextState = originState?.registered
          ? setAccessOriginEnabled(tx, {
              origin,
              enabled: true,
              expectedRevision: originState.revision,
              now,
            })
          : createAccessOrigin(tx, { origin, enabled: true, now });
        for (const candidateOrigin of [...previousOrigins, origin]) {
          revokeSessionsByOrigin(tx, candidateOrigin, now);
          invalidateChallengesByOrigin(tx, candidateOrigin, now);
        }
        revokedSessionIds = [...toRevoke];
        confirmedRevision = nextState.revision;
        appendAudit(tx, {
          action: "access.binding.changed",
          decision: "allow",
          resourceType: "access_binding",
          resourceId: origin,
          details: {
            previousOrigin,
            externalOrigin: origin,
            bindingRevision: nextState.revision,
            requestId: request.id,
          },
          now,
        });
      }

      const enrollmentToken = generateOpaqueToken();
      const enrollmentExpiresAt = now + ENROLLMENT_TTL_MS;

      updateDeviceRequest(tx, request.id, {
        status: "enrollment_pending",
        codeHash: null,
        enrollmentTokenHash: hashToken(enrollmentToken),
        enrollmentExpiresAt,
        bindingRevision: confirmedRevision,
      });

      appendAudit(tx, {
        action: "pairing.redeemed",
        decision: "allow",
        resourceType: "device_request",
        resourceId: request.id,
        details: {
          kind: "enrollment",
          enrollmentExpiresAt,
          origin,
          accessKind: kind,
          bindingRevision: confirmedRevision,
        },
        now,
      });

      return {
        kind: "enrollment",
        token: enrollmentToken,
        expiresAt: enrollmentExpiresAt,
        revokedSessionIds,
      };
    });
  } catch (error) {
    auditDenial(options, "pairing.redeem_failed", input.requestId, errorReason(error), now);
    if (error instanceof AccessOriginError) {
      if (error.code === "CONFLICT") {
        throw new PairingError("CONFLICT", "access origin conflict");
      }
      if (error.code === "CORRUPT") {
        throw new PairingError("ORIGIN_INVALID", "access origin metadata is corrupt");
      }
      throw error;
    }
    throw error;
  }

  switch (outcome.kind) {
    case "invalid":
      throw new PairingError("CODE_INVALID", "pairing code is incorrect", {
        attemptsLeft: outcome.attemptsLeft,
      });
    case "expired":
      auditDenial(options, "pairing.redeem_failed", input.requestId, "PAIRING_EXPIRED", now);
      throw new PairingError("PAIRING_EXPIRED", "pairing code expired");
    case "rate_limited":
      throw new PairingError("RATE_LIMITED", "too many pairing code attempts");
    case "enrollment":
      for (const sessionId of outcome.revokedSessionIds) {
        emitSessionRevoked(sessionId, "binding_changed");
      }
      return {
        kind: "enrollment",
        requestId: input.requestId,
        token: outcome.token,
        expiresAt: outcome.expiresAt,
      };
  }
}

export function listPairingRequests(
  options: PairingServiceOptions,
  input: { status?: DeviceRequestStatus; now?: number } = {},
): DeviceRequestRow[] {
  const now = input.now ?? Date.now();
  const rows = listDeviceRequests(options.db, input.status);

  if (input.status === "pending") {
    return rows.filter((row) => row.expiresAt > now);
  }

  return rows;
}
