import {
  type AccessKind,
  isIpHostname,
  WEBAUTHN_RP_NAME,
  type WebAuthnRuntime,
} from "@larness/shared";

export type WebAuthnErrorCode =
  | "NOT_INITIALIZED"
  | "WEBAUTHN_NOT_CONFIGURED"
  | "ORIGIN_INVALID"
  | "ENROLLMENT_EXPIRED"
  | "CHALLENGE_EXPIRED"
  | "PASSKEY_REGISTRATION_FAILED"
  | "PASSKEY_AUTH_FAILED";

export class WebAuthnError extends Error {
  readonly code: WebAuthnErrorCode;

  constructor(code: WebAuthnErrorCode, message: string) {
    super(message);
    this.name = "WebAuthnError";
    this.code = code;
  }
}

export function assertWebAuthnConfigured(webAuthn: WebAuthnRuntime): void {
  if (!webAuthn.enabled) {
    throw new WebAuthnError(
      "WEBAUTHN_NOT_CONFIGURED",
      "WebAuthn is not configured for the current access entry",
    );
  }
}

export function assertCanonicalOrigin(webAuthn: WebAuthnRuntime, origin: string | null): void {
  if (origin === null || origin !== webAuthn.origin) {
    throw new WebAuthnError("ORIGIN_INVALID", "Origin does not match the current access entry");
  }
}

export interface EntryWebAuthnInput {
  kind: AccessKind;
  origin: string;
  hostname: string;
}

export function deriveEntryWebAuthn(input: EntryWebAuthnInput): WebAuthnRuntime {
  const base = { origin: input.origin, rpId: input.hostname, rpName: WEBAUTHN_RP_NAME };
  if (input.kind === "localhost") {
    return { ...base, enabled: !isIpHostname(input.hostname), reason: null };
  }
  if (input.kind === "loopback-ip") {
    return { ...base, enabled: false, reason: "rp_id_is_ip" };
  }
  if (input.kind === "lan-http") {
    return { ...base, enabled: false, reason: "remote_http" };
  }
  if (input.kind === "https-candidate") {
    return { ...base, enabled: false, reason: "unconfirmed_origin" };
  }
  if (input.kind === "https-disabled") {
    return { ...base, enabled: false, reason: "disabled_origin" };
  }
  return isIpHostname(input.hostname)
    ? { ...base, enabled: false, reason: "rp_id_is_ip" }
    : { ...base, enabled: true, reason: null };
}
