import {
  type AppConfig,
  IDLE_TTL_MINUTES,
  SESSION_TTL_MINUTES,
  type WebAuthnRuntime,
} from "@larness/shared";
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { csrfTokenFor } from "../auth/csrf.js";
import { isInitialized } from "../auth/initialized.js";
import { isActivePasskeySession, issueSession } from "../auth/sessions.js";
import { generateOpaqueToken, hashToken } from "../auth/tokens.js";
import type { Database, DbExecutor } from "../db/client.js";
import {
  AccessOriginError,
  createAccessOrigin,
  getOriginBindingState,
} from "../db/repositories/access-origins.js";
import { appendAudit } from "../db/repositories/audit.js";
import { listSessionsByDevice, revokeDeviceSessions } from "../db/repositories/browser-sessions.js";
import {
  expireIncompleteRequestsByOrigin,
  getDeviceRequestByEnrollmentTokenHash,
  getDeviceRequestById,
  updateDeviceRequest,
} from "../db/repositories/device-requests.js";
import { getMeta } from "../db/repositories/meta.js";
import {
  createTrustedDevice,
  getTrustedDevice,
  listTrustedDevices,
  revokeTrustedDevice,
  updateTrustedDeviceLastSeen,
} from "../db/repositories/trusted-devices.js";
import {
  consumeChallenge,
  createChallenge,
  getChallenge,
} from "../db/repositories/webauthn-challenges.js";
import {
  createWebAuthnCredential,
  getActiveCredentialByCredentialIdAndRpId,
  getActiveCredentialByDevice,
  getCredentialByCredentialId,
  getCredentialRecordById,
  listActiveCredentialsByRpId,
  listCredentialsByDevice,
  revokeCredential,
  updateCredentialUsage,
} from "../db/repositories/webauthn-credentials.js";
import type { DeviceRequestRow, TrustedDeviceRow, WebAuthnCredentialRow } from "../db/schema.js";
import { immediateTransaction } from "../db/transaction.js";
import { serverHostInfo } from "../modules/system/host.js";
import { emitDeviceRevoked } from "../security/session-events.js";
import { passkeyUserIdentity } from "./identity.js";
import { assertCanonicalOrigin, assertWebAuthnConfigured, WebAuthnError } from "./rp.js";

export const CHALLENGE_TTL_MS = 5 * 60_000;

export interface WebAuthnServiceOptions {
  db: Database;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  csrfKey: Buffer;
  now?: () => number;
  /** Server hostname used for the passkey display name; defaults to os.hostname(). */
  hostname?: () => string;
}

export interface WebAuthnSession {
  sessionId: string;
  deviceId: string;
  credentialId: string;
  kind: "passkey";
  token: string;
  csrfToken: string;
  createdAt: number;
  expiresAt: number;
  backupEligible: boolean;
  backupState: boolean;
}

export interface RegistrationOptionsResult {
  challengeId: string;
  options: Awaited<ReturnType<typeof generateRegistrationOptions>>;
}

export interface AuthenticationOptionsResult {
  challengeId: string;
  options: Awaited<ReturnType<typeof generateAuthenticationOptions>>;
}

export class DeviceAdminError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT";

  constructor(code: "NOT_FOUND" | "CONFLICT", message: string) {
    super(message);
    this.name = "DeviceAdminError";
    this.code = code;
  }
}

export interface DeviceWithCredentials {
  device: TrustedDeviceRow;
  credentials: WebAuthnCredentialRow[];
}

function requireInitialized(options: WebAuthnServiceOptions): void {
  if (!isInitialized(options.db)) {
    throw new WebAuthnError("NOT_INITIALIZED", "workspace is not initialized");
  }
}

function nowOf(options: WebAuthnServiceOptions): number {
  return (options.now ?? Date.now)();
}

function requireEnrollment(
  options: WebAuthnServiceOptions,
  enrollmentToken: string,
  now: number,
): DeviceRequestRow {
  if (enrollmentToken.length === 0) {
    throw new WebAuthnError("ENROLLMENT_EXPIRED", "Passkey enrollment has expired");
  }

  const enrollment = getDeviceRequestByEnrollmentTokenHash(options.db, hashToken(enrollmentToken));

  if (
    enrollment === null ||
    enrollment.status !== "enrollment_pending" ||
    enrollment.enrollmentExpiresAt === null ||
    enrollment.enrollmentExpiresAt <= now
  ) {
    throw new WebAuthnError("ENROLLMENT_EXPIRED", "Passkey enrollment has expired");
  }

  return enrollment;
}

function assertEnrollmentOrigin(enrollment: DeviceRequestRow, origin: string | null): void {
  if (origin === null || enrollment.clientOrigin !== origin) {
    throw new WebAuthnError("ORIGIN_INVALID", "enrollment does not belong to this origin");
  }
}

function assertEnrollmentActive(
  db: DbExecutor,
  enrollment: DeviceRequestRow,
  webAuthn: WebAuthnRuntime,
): void {
  const origin = enrollment.clientOrigin;
  if (origin === null || origin !== webAuthn.origin) {
    throw new WebAuthnError("ORIGIN_INVALID", "enrollment does not belong to this origin");
  }
  if (enrollment.accessKind === "localhost") {
    if (webAuthn.rpId !== "localhost" || enrollment.bindingRevision !== 0) {
      throw new WebAuthnError("ENROLLMENT_EXPIRED", "Passkey enrollment has expired");
    }
    return;
  }
  if (enrollment.accessKind !== "https" && enrollment.accessKind !== "https-candidate") {
    throw new WebAuthnError("ENROLLMENT_EXPIRED", "Passkey enrollment has expired");
  }
  let state: ReturnType<typeof getOriginBindingState>;
  try {
    state = getOriginBindingState(db, origin);
  } catch {
    throw new WebAuthnError("ORIGIN_INVALID", "Origin is not available");
  }
  if (enrollment.bindingRevision === null || state.revision !== enrollment.bindingRevision) {
    throw new WebAuthnError("ENROLLMENT_EXPIRED", "Passkey enrollment has expired");
  }
  if (enrollment.accessKind === "https" && !state.enabled) {
    throw new WebAuthnError("ENROLLMENT_EXPIRED", "Passkey enrollment has expired");
  }
  if (enrollment.accessKind === "https-candidate" && state.registered) {
    throw new WebAuthnError("ENROLLMENT_EXPIRED", "Passkey enrollment has expired");
  }
  if (webAuthn.rpId !== new URL(origin).hostname.toLowerCase()) {
    throw new WebAuthnError("ORIGIN_INVALID", "Origin does not match the RP ID");
  }
}

function assertEnabledAuthenticationOrigin(db: DbExecutor, webAuthn: WebAuthnRuntime): number {
  if (webAuthn.origin.startsWith("https://")) {
    if (webAuthn.rpId !== new URL(webAuthn.origin).hostname.toLowerCase()) {
      throw new WebAuthnError("ORIGIN_INVALID", "Origin does not match the RP ID");
    }
    let state: ReturnType<typeof getOriginBindingState>;
    try {
      state = getOriginBindingState(db, webAuthn.origin);
    } catch {
      throw new WebAuthnError("ORIGIN_INVALID", "Origin is not available");
    }
    if (!state.enabled) {
      throw new WebAuthnError("ORIGIN_INVALID", "Origin is not enabled");
    }
    return state.revision;
  }
  if (!/^http:\/\/localhost(?::\d+)?$/.test(webAuthn.origin) || webAuthn.rpId !== "localhost") {
    throw new WebAuthnError("ORIGIN_INVALID", "Origin is not available");
  }
  return 0;
}

function readReportedCounter(response: AuthenticationResponseJSON): number | null {
  const encoded = response.response.authenticatorData;

  if (typeof encoded !== "string") {
    return null;
  }

  try {
    const bytes = isoBase64URL.toBuffer(encoded);

    if (bytes.length < 37) {
      return null;
    }

    return (
      (((bytes[33] ?? 0) << 24) |
        ((bytes[34] ?? 0) << 16) |
        ((bytes[35] ?? 0) << 8) |
        (bytes[36] ?? 0)) >>>
      0
    );
  } catch {
    return null;
  }
}

function parseTransports(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((entry) => typeof entry === "string")
      ? parsed
      : [];
  } catch {
    return [];
  }
}

function auditFailure(
  options: WebAuthnServiceOptions,
  action: string,
  now: number,
  details: Record<string, unknown> = {},
): void {
  try {
    appendAudit(options.db, {
      action,
      decision: "deny",
      resourceType: "passkey",
      details,
      now,
    });
  } catch {
    // Preserve the original failure; success paths audit inside their transaction.
  }
}

export async function registrationOptions(
  options: WebAuthnServiceOptions,
  input: { origin: string | null; enrollmentToken: string; webAuthn?: WebAuthnRuntime },
): Promise<RegistrationOptionsResult> {
  requireInitialized(options);
  const webAuthn = input.webAuthn ?? options.webAuthn;
  assertWebAuthnConfigured(webAuthn);
  assertCanonicalOrigin(webAuthn, input.origin);

  const now = nowOf(options);
  const enrollment = requireEnrollment(options, input.enrollmentToken, now);
  assertEnrollmentOrigin(enrollment, input.origin);
  assertEnrollmentActive(options.db, enrollment, webAuthn);
  const instanceId = getMeta(options.db, "instance_id") ?? "larness-instance";
  const identity = passkeyUserIdentity({
    instanceId,
    hostname: serverHostInfo(options.hostname === undefined ? {} : { hostname: options.hostname })
      .hostname,
    domain: webAuthn.rpId,
  });

  const challenge = generateOpaqueToken();
  const optionsJSON = await generateRegistrationOptions({
    rpName: webAuthn.rpName,
    rpID: webAuthn.rpId,
    userID: identity.userId,
    userName: identity.userName,
    userDisplayName: identity.userDisplayName,
    attestationType: "none",
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
    excludeCredentials: listActiveCredentialsByRpId(options.db, webAuthn.rpId).map(
      (credential) => ({
        id: credential.credentialId,
        transports: parseTransports(credential.transportsJson),
      }),
    ),
    timeout: 60_000,
    challenge,
  });

  const row = createChallenge(options.db, {
    type: "registration",
    challenge: optionsJSON.challenge,
    requestId: enrollment.id,
    origin: webAuthn.origin,
    createdAt: now,
    expiresAt: now + CHALLENGE_TTL_MS,
  });

  return { challengeId: row.id, options: optionsJSON };
}

export async function verifyRegistration(
  options: WebAuthnServiceOptions,
  input: {
    origin: string | null;
    enrollmentToken: string;
    challengeId: string;
    response: RegistrationResponseJSON;
    webAuthn?: WebAuthnRuntime;
    ip?: string;
    userAgent?: string;
  },
): Promise<WebAuthnSession> {
  requireInitialized(options);
  const webAuthn = input.webAuthn ?? options.webAuthn;
  assertWebAuthnConfigured(webAuthn);
  assertCanonicalOrigin(webAuthn, input.origin);

  const now = nowOf(options);
  const enrollment = requireEnrollment(options, input.enrollmentToken, now);
  assertEnrollmentOrigin(enrollment, input.origin);
  assertEnrollmentActive(options.db, enrollment, webAuthn);
  const challenge = getChallenge(options.db, input.challengeId);

  if (
    challenge === null ||
    challenge.type !== "registration" ||
    challenge.origin !== webAuthn.origin ||
    challenge.expiresAt <= now
  ) {
    throw new WebAuthnError("CHALLENGE_EXPIRED", "registration challenge expired");
  }

  if (!consumeChallenge(options.db, challenge.id, now)) {
    throw new WebAuthnError("CHALLENGE_EXPIRED", "registration challenge was already used");
  }

  if (challenge.requestId !== enrollment.id) {
    throw new WebAuthnError("PASSKEY_REGISTRATION_FAILED", "registration failed");
  }

  let verification: Awaited<ReturnType<typeof verifyRegistrationResponse>>;

  try {
    verification = await verifyRegistrationResponse({
      response: input.response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: webAuthn.origin,
      expectedRPID: webAuthn.rpId,
      requireUserVerification: true,
    });
  } catch {
    auditFailure(options, "auth.passkey.registration_failed", now);
    throw new WebAuthnError("PASSKEY_REGISTRATION_FAILED", "registration failed");
  }

  if (!verification.verified) {
    auditFailure(options, "auth.passkey.registration_failed", now);
    throw new WebAuthnError("PASSKEY_REGISTRATION_FAILED", "registration failed");
  }

  const info = verification.registrationInfo;

  try {
    const created = immediateTransaction(options.db, (tx) => {
      const current = getDeviceRequestById(tx, enrollment.id);

      if (
        current === null ||
        current.status !== "enrollment_pending" ||
        current.enrollmentExpiresAt === null ||
        current.enrollmentExpiresAt <= now ||
        current.enrollmentTokenHash !== hashToken(input.enrollmentToken)
      ) {
        throw new WebAuthnError("ENROLLMENT_EXPIRED", "Passkey enrollment has expired");
      }
      assertEnrollmentOrigin(current, input.origin);
      assertEnrollmentActive(tx, current, webAuthn);

      const device = createTrustedDevice(tx, {
        label: current.clientLabel ?? "Passkey device",
        createdByRequestId: current.id,
        userAgent: current.userAgent ?? undefined,
        createdAt: now,
      });

      const credential = createWebAuthnCredential(tx, {
        deviceId: device.id,
        credentialId: info.credential.id,
        publicKey: isoBase64URL.fromBuffer(info.credential.publicKey),
        rpId: webAuthn.rpId,
        counter: info.credential.counter,
        transportsJson: JSON.stringify(info.credential.transports ?? []),
        aaguid: info.aaguid,
        backupEligible: info.credentialDeviceType === "multiDevice",
        backupState: info.credentialBackedUp,
        createdAt: now,
      });

      updateDeviceRequest(tx, current.id, {
        status: "redeemed",
        redeemedAt: now,
        enrollmentTokenHash: null,
        enrollmentExpiresAt: null,
      });

      let originRevision =
        current.accessKind === "https" ? getOriginBindingState(tx, webAuthn.origin).revision : 0;
      if (current.accessKind === "https-candidate") {
        const origin = createAccessOrigin(tx, {
          origin: webAuthn.origin,
          enabled: true,
          now,
        });
        originRevision = origin.revision;
        updateDeviceRequest(tx, current.id, { bindingRevision: originRevision });
        expireIncompleteRequestsByOrigin(tx, webAuthn.origin, now);
        appendAudit(tx, {
          action: "access.origin.enabled",
          decision: "allow",
          resourceType: "access_origin",
          resourceId: webAuthn.origin,
          details: {
            origin: webAuthn.origin,
            bindingRevision: originRevision,
            firstRegistration: true,
            requestId: current.id,
          },
          now,
        });
      }

      const issued = issueSession(tx, {
        now,
        ttlMinutes: SESSION_TTL_MINUTES,
        deviceId: device.id,
        origin: webAuthn.origin,
        ip: input.ip ?? current.ip ?? undefined,
        userAgent: input.userAgent ?? current.userAgent ?? undefined,
      });

      appendAudit(tx, {
        action: "auth.passkey.registered",
        decision: "allow",
        resourceType: "device",
        resourceId: device.id,
        details: {
          aaguid: info.aaguid,
          credentialDeviceType: info.credentialDeviceType,
          backedUp: info.credentialBackedUp,
          requestId: current.id,
          origin: webAuthn.origin,
          rpId: webAuthn.rpId,
          bindingRevision: originRevision,
        },
        now,
      });

      return { device, credential, issued };
    });

    return {
      sessionId: created.issued.session.id,
      deviceId: created.device.id,
      credentialId: created.credential.credentialId,
      kind: "passkey",
      token: created.issued.token,
      csrfToken: csrfTokenFor(created.issued.session.id, options.csrfKey),
      createdAt: created.issued.session.createdAt,
      expiresAt: created.issued.session.expiresAt,
      backupEligible: created.credential.backupEligible,
      backupState: created.credential.backupState,
    };
  } catch (error) {
    auditFailure(options, "auth.passkey.registration_failed", now);

    if (error instanceof WebAuthnError) {
      throw error;
    }
    if (error instanceof AccessOriginError && error.code === "CORRUPT") {
      throw new WebAuthnError("ORIGIN_INVALID", "Origin is not available");
    }

    throw new WebAuthnError("PASSKEY_REGISTRATION_FAILED", "registration failed");
  }
}

export async function authenticationOptions(
  options: WebAuthnServiceOptions,
  input: { origin: string | null; webAuthn?: WebAuthnRuntime },
): Promise<AuthenticationOptionsResult> {
  requireInitialized(options);
  const webAuthn = input.webAuthn ?? options.webAuthn;
  assertWebAuthnConfigured(webAuthn);
  assertCanonicalOrigin(webAuthn, input.origin);
  assertEnabledAuthenticationOrigin(options.db, webAuthn);

  const now = nowOf(options);
  const challenge = generateOpaqueToken();
  const optionsJSON = await generateAuthenticationOptions({
    rpID: webAuthn.rpId,
    allowCredentials: [],
    userVerification: "required",
    timeout: 60_000,
    challenge,
  });

  const row = createChallenge(options.db, {
    type: "authentication",
    challenge: optionsJSON.challenge,
    origin: webAuthn.origin,
    createdAt: now,
    expiresAt: now + CHALLENGE_TTL_MS,
  });

  return { challengeId: row.id, options: optionsJSON };
}

export async function verifyAuthentication(
  options: WebAuthnServiceOptions,
  input: {
    origin: string | null;
    challengeId: string;
    response: AuthenticationResponseJSON;
    webAuthn?: WebAuthnRuntime;
    ip?: string;
    userAgent?: string;
  },
): Promise<WebAuthnSession> {
  requireInitialized(options);
  const webAuthn = input.webAuthn ?? options.webAuthn;
  assertWebAuthnConfigured(webAuthn);
  assertCanonicalOrigin(webAuthn, input.origin);
  const originRevision = assertEnabledAuthenticationOrigin(options.db, webAuthn);

  const now = nowOf(options);
  const challenge = getChallenge(options.db, input.challengeId);

  if (
    challenge === null ||
    challenge.type !== "authentication" ||
    challenge.origin !== webAuthn.origin ||
    challenge.expiresAt <= now
  ) {
    throw new WebAuthnError("CHALLENGE_EXPIRED", "authentication challenge expired");
  }

  if (!consumeChallenge(options.db, challenge.id, now)) {
    throw new WebAuthnError("CHALLENGE_EXPIRED", "authentication challenge was already used");
  }

  const credential =
    typeof input.response.id === "string"
      ? getCredentialByCredentialId(options.db, input.response.id)
      : null;
  const device = credential === null ? null : getTrustedDevice(options.db, credential.deviceId);

  if (
    credential === null ||
    credential.revokedAt !== null ||
    credential.rpId !== webAuthn.rpId ||
    device === null ||
    device.revokedAt !== null
  ) {
    auditFailure(options, "auth.passkey.login_failed", now);
    throw new WebAuthnError("PASSKEY_AUTH_FAILED", "passkey authentication failed");
  }

  let verification: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
  const reportedCounter = readReportedCounter(input.response);
  // Synced passkeys may legitimately not increase the counter. The spec allows a
  // rollback as long as it is audited, so relax only the library's monotonic check
  // while still verifying the signature and everything else.
  const counterForVerification =
    reportedCounter !== null && reportedCounter <= credential.counter && credential.counter > 0
      ? reportedCounter === 0
        ? -1
        : reportedCounter - 1
      : credential.counter;

  try {
    verification = await verifyAuthenticationResponse({
      response: input.response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: webAuthn.origin,
      expectedRPID: webAuthn.rpId,
      credential: {
        id: credential.credentialId,
        publicKey: isoBase64URL.toBuffer(credential.publicKey),
        counter: counterForVerification,
        transports: parseTransports(credential.transportsJson),
      },
      requireUserVerification: true,
    });
  } catch {
    auditFailure(options, "auth.passkey.login_failed", now);
    throw new WebAuthnError("PASSKEY_AUTH_FAILED", "passkey authentication failed");
  }

  if (!verification.verified) {
    auditFailure(options, "auth.passkey.login_failed", now);
    throw new WebAuthnError("PASSKEY_AUTH_FAILED", "passkey authentication failed");
  }

  if (verification.authenticationInfo.newCounter < credential.counter && credential.counter > 0) {
    try {
      appendAudit(options.db, {
        action: "auth.passkey.counter_anomaly",
        decision: "info",
        resourceType: "device",
        resourceId: device.id,
        details: {
          storedCounter: credential.counter,
          receivedCounter: verification.authenticationInfo.newCounter,
        },
        now,
      });
    } catch {
      // Counter rollback is informational; verification already passed.
    }
  }

  const backupEligible =
    credential.backupEligible ||
    verification.authenticationInfo.credentialDeviceType === "multiDevice";
  const backupState = verification.authenticationInfo.credentialBackedUp;

  let created: ReturnType<typeof issueSession>;
  try {
    created = immediateTransaction(options.db, (tx) => {
      // Verification awaits an async signature check; re-check authorization inside
      // the commit transaction so a concurrent disable/re-enable or revocation wins.
      const currentOriginRevision = assertEnabledAuthenticationOrigin(tx, webAuthn);
      if (currentOriginRevision !== originRevision) {
        throw new WebAuthnError("ORIGIN_INVALID", "Origin state changed during authentication");
      }
      const activeCredential = getActiveCredentialByCredentialIdAndRpId(
        tx,
        credential.credentialId,
        webAuthn.rpId,
      );
      const currentDevice = getTrustedDevice(tx, device.id);
      if (
        activeCredential === null ||
        activeCredential.id !== credential.id ||
        activeCredential.deviceId !== device.id ||
        currentDevice === null ||
        currentDevice.revokedAt !== null
      ) {
        throw new WebAuthnError("PASSKEY_AUTH_FAILED", "passkey authentication failed");
      }

      updateCredentialUsage(tx, credential.id, {
        counter: verification.authenticationInfo.newCounter,
        lastUsedAt: now,
        backupEligible,
        backupState,
      });
      updateTrustedDeviceLastSeen(tx, device.id, now);

      const issued = issueSession(tx, {
        now,
        ttlMinutes: SESSION_TTL_MINUTES,
        deviceId: device.id,
        origin: webAuthn.origin,
        ip: input.ip,
        userAgent: input.userAgent,
      });

      appendAudit(tx, {
        action: "auth.passkey.login",
        decision: "allow",
        resourceType: "device",
        resourceId: device.id,
        details: { credentialDeviceType: verification.authenticationInfo.credentialDeviceType },
        now,
      });

      return issued;
    });
  } catch (error) {
    auditFailure(options, "auth.passkey.login_failed", now);
    if (error instanceof WebAuthnError) {
      throw error;
    }
    throw new WebAuthnError("PASSKEY_AUTH_FAILED", "passkey authentication failed");
  }

  return {
    sessionId: created.session.id,
    deviceId: device.id,
    credentialId: credential.credentialId,
    kind: "passkey",
    token: created.token,
    csrfToken: csrfTokenFor(created.session.id, options.csrfKey),
    createdAt: created.session.createdAt,
    expiresAt: created.session.expiresAt,
    backupEligible,
    backupState,
  };
}

export function listDevices(options: WebAuthnServiceOptions): DeviceWithCredentials[] {
  return listTrustedDevices(options.db, true).map((device) => ({
    device,
    credentials: listCredentialsByDevice(options.db, device.id),
  }));
}

export function getActiveCredential(
  options: WebAuthnServiceOptions,
  deviceId: string,
): WebAuthnCredentialRow | null {
  return getActiveCredentialByDevice(options.db, deviceId);
}

export function revokeDevice(
  options: WebAuthnServiceOptions,
  input: { deviceId: string; credentialId: string },
): { revokedCredentials: number; revokedSessions: number } {
  const now = nowOf(options);
  let result: { revokedCredentials: number; revokedSessions: number };

  try {
    result = immediateTransaction(options.db, (tx: DbExecutor) => {
      const device = getTrustedDevice(tx, input.deviceId);
      const credential = getCredentialRecordById(tx, input.credentialId);

      if (device === null || credential === null) {
        throw new DeviceAdminError(
          "NOT_FOUND",
          "registration record or credential record not found",
        );
      }
      if (credential.deviceId !== device.id) {
        throw new DeviceAdminError(
          "CONFLICT",
          "selected registration record and credential do not match",
        );
      }
      const linked = listCredentialsByDevice(tx, device.id);
      if (linked.length !== 1) {
        throw new DeviceAdminError(
          "CONFLICT",
          "registration record has an ambiguous credential association",
        );
      }
      if (device.revokedAt !== null || credential.revokedAt !== null) {
        throw new DeviceAdminError("CONFLICT", "credential record is already revoked");
      }
      if (!revokeCredential(tx, credential.id, now)) {
        throw new DeviceAdminError("CONFLICT", "credential record is already revoked");
      }
      // Count only sessions that are still valid at commit time while still revoking
      // every historical unrevoked row associated with this registration record.
      const revokedSessions = listSessionsByDevice(tx, device.id).filter((session) =>
        isActivePasskeySession(session, now, IDLE_TTL_MINUTES),
      ).length;
      revokeDeviceSessions(tx, device.id, now);
      revokeTrustedDevice(tx, device.id, now);

      appendAudit(tx, {
        action: "device.revoked",
        decision: "allow",
        resourceType: "device",
        resourceId: device.id,
        details: {
          credentialRecordId: credential.id,
          rpId: credential.rpId,
          revokedCredentials: 1,
          revokedSessions,
        },
        now,
      });

      return { revokedCredentials: 1, revokedSessions };
    });
  } catch (error) {
    if (error instanceof DeviceAdminError) {
      try {
        appendAudit(options.db, {
          action: "device.revoke_denied",
          decision: "deny",
          resourceType: "device",
          resourceId: input.deviceId,
          details: { reason: error.code },
          now,
        });
      } catch {
        // Preserve the original refusal even if audit storage is unavailable.
      }
    }
    throw error;
  }

  emitDeviceRevoked(input.deviceId, "revoked");
  return result;
}
