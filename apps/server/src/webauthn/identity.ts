import { createHash } from "node:crypto";

/** WebAuthn caps `user.name` and `user.displayName` at 64 UTF-8 bytes. */
export const PASSKEY_USER_ENTITY_MAX = 64;

const SLUG_MAX = 32;
const SUFFIX_LENGTH = 4;
const DOMAIN_MARKER_LENGTH = 4;
const FALLBACK_SLUG = "larness";
const FALLBACK_LABEL = "Larness";
const SEPARATOR = " · ";
const DISPLAY_PREFIX = `Larness${SEPARATOR}`;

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

function utf8Bytes(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

function truncateUtf8(value: string, maxBytes: number): string {
  if (maxBytes <= 0) return "";
  let result = "";
  let used = 0;
  for (const character of Array.from(value)) {
    const size = utf8Bytes(character);
    if (used + size > maxBytes) break;
    result += character;
    used += size;
  }
  return result;
}

function normalizeDomain(domain: string): string {
  const trimmed = domain.trim();
  if (trimmed.length === 0) return "localhost";
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    const hostname = url.hostname.toLowerCase();
    if (hostname.length > 0) return hostname;
  } catch {
    // Fall back to a conservative ASCII fold below.
  }
  const folded = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return folded.length === 0 ? "localhost" : folded;
}

function shortenDomain(domain: string, maxBytes: number): string {
  if (utf8Bytes(domain) <= maxBytes) return domain;
  const marker = sha256Hex(domain).slice(0, DOMAIN_MARKER_LENGTH);
  const suffix = `…-${marker}`;
  const markerBytes = utf8Bytes(suffix);
  if (maxBytes <= markerBytes) return truncateUtf8(marker, maxBytes);
  const remaining = maxBytes - markerBytes;
  const prefixBudget = Math.floor(remaining / 2);
  const prefix = truncateUtf8(domain, prefixBudget);
  const suffixBudget = remaining - utf8Bytes(prefix);
  const characters = Array.from(domain);
  const tail: string[] = [];
  let tailBytes = 0;
  for (let index = characters.length - 1; index >= 0; index -= 1) {
    const character = characters[index] ?? "";
    const size = utf8Bytes(character);
    if (tailBytes + size > suffixBudget) break;
    tail.unshift(character);
    tailBytes += size;
  }
  return `${prefix}${suffix}${tail.join("")}`;
}

function fitField(prefix: string, domain: string, machine: string, suffix: string): string {
  const normalizedDomain = normalizeDomain(domain);
  const suffixPart = `${SEPARATOR}${suffix}`;
  const fixedBytes = utf8Bytes(prefix) + utf8Bytes(SEPARATOR) + utf8Bytes(suffixPart);
  const budget = Math.max(1, PASSKEY_USER_ENTITY_MAX - fixedBytes);
  const firstMachineChar = Array.from(machine)[0] ?? "x";
  const minMachineBytes = utf8Bytes(firstMachineChar);
  const domainBudget = Math.max(1, budget - minMachineBytes);
  const domainPart = shortenDomain(normalizedDomain, domainBudget);
  const remaining = Math.max(0, budget - utf8Bytes(domainPart));
  let machinePart = truncateUtf8(machine, remaining);
  if (machinePart.length === 0) machinePart = truncateUtf8(firstMachineChar, remaining);
  return `${prefix}${domainPart}${SEPARATOR}${machinePart}${suffixPart}`;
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
  domain: string;
}): PasskeyUserIdentity {
  const suffix = instanceSuffix(input.instanceId);
  const machineLabel = Array.from(input.hostname.trim()).join("") || FALLBACK_LABEL;
  const machineSlug = hostnameSlug(input.hostname);
  const userName = fitField("", input.domain, machineSlug, suffix);
  const userDisplayName = fitField(DISPLAY_PREFIX, input.domain, machineLabel, suffix);

  return {
    userId: Uint8Array.from(createHash("sha256").update(input.instanceId, "utf8").digest()),
    userName,
    userDisplayName,
    label: machineLabel,
    suffix,
  };
}
