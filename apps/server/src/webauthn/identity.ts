import { createHash } from "node:crypto";

/** WebAuthn caps `user.name` and `user.displayName` at 64 characters. */
export const PASSKEY_USER_ENTITY_MAX = 64;

const DISPLAY_LABEL_MAX = 40;
const SLUG_MAX = 32;
const SUFFIX_LENGTH = 4;
const FALLBACK_SLUG = "larness";
const FALLBACK_LABEL = "Larness";

export interface PasskeyUserIdentity {
  /** Same bytes as before: sha256(instance_id), so existing credentials keep their identity. */
  userId: Uint8Array<ArrayBuffer>;
  userName: string;
  userDisplayName: string;
  /** Hostname label shown to the operator, capped for the display name. */
  label: string;
  /** Short instance code that keeps two machines with the same hostname apart. */
  suffix: string;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** First four hex characters of sha256(instance_id). */
export function instanceSuffix(instanceId: string): string {
  return sha256Hex(instanceId).slice(0, SUFFIX_LENGTH);
}

/**
 * Folds a normalized hostname into an ASCII slug. Hostnames are already
 * normalized by `serverHostInfo`; anything else becomes `-` so the name stays
 * readable in system password managers that dislike punctuation.
 */
export function hostnameSlug(hostname: string): string {
  const slug = Array.from(hostname)
    .map((character) => (/^[a-z0-9]$/i.test(character) ? character.toLowerCase() : "-"))
    .join("")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/, "");

  return slug.length === 0 ? FALLBACK_SLUG : slug;
}

/**
 * Derives the WebAuthn user entity for this workspace. The name only affects
 * what the authenticator displays; authorization still keys off the credential
 * ID, RP ID and origin.
 */
export function passkeyUserIdentity(input: {
  instanceId: string;
  hostname: string;
}): PasskeyUserIdentity {
  const suffix = instanceSuffix(input.instanceId);
  const label =
    Array.from(input.hostname).slice(0, DISPLAY_LABEL_MAX).join("").trim() || FALLBACK_LABEL;

  return {
    userId: Uint8Array.from(createHash("sha256").update(input.instanceId, "utf8").digest()),
    userName: `operator@${hostnameSlug(input.hostname)}-${suffix}`,
    userDisplayName: `Larness · ${label} · ${suffix}`,
    label,
    suffix,
  };
}
