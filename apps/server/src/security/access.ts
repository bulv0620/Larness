import { isIPv4, isIPv6 } from "node:net";
import { isIpHostname } from "@larness/shared";

export type AccessKind =
  | "localhost"
  | "loopback-ip"
  | "lan-http"
  | "https"
  | "https-candidate"
  | "https-disabled";

export type AccessRejectReason =
  | "missing_source"
  | "host_invalid"
  | "host_not_allowed"
  | "port_mismatch"
  | "origin_invalid"
  | "https_required"
  | "forwarded_headers_unexpected"
  | "forwarded_headers_invalid"
  | "listener_invalid";

export interface EntryCapabilities {
  /** May create / poll / redeem a registration request for this entry. */
  pair: boolean;
  /** May authenticate with an existing session (or credential) for this entry. */
  authenticate: boolean;
  /** May register a passkey bound to this entry's RP within an approved enrollment. */
  registerPasskey: boolean;
  /** May use an existing passkey to authenticate on this entry. */
  usePasskey: boolean;
  /** May access workspace REST, business WS and dev HMR. */
  workspace: boolean;
}

export interface AccessInput {
  listenHost: string;
  listenPort: number;
  remoteAddress?: string | null;
  localAddress?: string | null;
  hostHeader?: string | string[] | undefined;
  originHeader?: string | string[] | null | undefined;
  /** Actual transport of the accepted socket, never a forwarded header. */
  protocol: "http" | "https" | string;
  headers?: Record<string, string | string[] | undefined>;
  method?: string;
  requireOrigin?: boolean;
  confirmedExternalOrigins?: readonly string[];
  disabledExternalOrigins?: readonly string[];
}

export interface EntryDecision {
  allowed: boolean;
  kind: AccessKind | null;
  origin: string | null;
  hostname: string | null;
  reason: AccessRejectReason | null;
  capabilities: EntryCapabilities;
  originMatches: boolean | null;
  requestOrigin: string | null;
  /** Normalized address of the actual TCP peer; never taken from request headers. */
  peerAddress: string | null;
  /** Client address claimed by forwarding headers, if any. Not an authorization input. */
  clientAddress: string | null;
  /** True when forwarded HTTPS entry rules matched; never an identity or loopback grant. */
  proxyTrusted: boolean;
}

export interface RequestAccessContext {
  listenHost: string;
  listenPort: number;
  confirmedExternalOrigins?: readonly string[];
  disabledExternalOrigins?: readonly string[];
}

export interface RequestLike {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  /** Present on the real Fastify request; deliberately ignored for trust. */
  ip?: string;
  raw: {
    socket: {
      remoteAddress?: string | null;
      localAddress?: string | null;
      encrypted?: boolean;
    };
  };
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const NO_CAPABILITIES: EntryCapabilities = {
  pair: false,
  authenticate: false,
  registerPasskey: false,
  usePasskey: false,
  workspace: false,
};

const LOCALHOST_CAPABILITIES: EntryCapabilities = {
  pair: true,
  authenticate: true,
  registerPasskey: true,
  usePasskey: true,
  workspace: true,
};

const CONFIRMED_HTTPS_CAPABILITIES: EntryCapabilities = {
  pair: true,
  authenticate: true,
  registerPasskey: true,
  usePasskey: true,
  workspace: true,
};

const CANDIDATE_HTTPS_CAPABILITIES: EntryCapabilities = {
  pair: true,
  authenticate: false,
  registerPasskey: true,
  usePasskey: false,
  workspace: false,
};

interface ParsedHost {
  hostname: string;
  displayHost: string;
  port: number | null;
}

interface OriginCheck {
  ok: boolean;
  matches: boolean | null;
  requestOrigin: string | null;
}

function normalizeAddress(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  let value = raw.trim();
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);
  const zone = value.indexOf("%");
  if (zone !== -1) value = value.slice(0, zone);
  if (isIPv4(value)) return value;
  if (!isIPv6(value)) return null;

  try {
    const canonical = new URL(`http://[${value}]`).hostname.slice(1, -1).toLowerCase();
    if (canonical.startsWith("::ffff:")) {
      const rest = canonical.slice("::ffff:".length).split(":");
      if (rest.length === 2) {
        const high = Number.parseInt(rest[0] ?? "", 16);
        const low = Number.parseInt(rest[1] ?? "", 16);
        if (Number.isInteger(high) && Number.isInteger(low)) {
          return [high >> 8, high & 255, low >> 8, low & 255].join(".");
        }
      }
    }
    return canonical;
  } catch {
    return null;
  }
}

function isLoopbackAddress(address: string): boolean {
  if (isIPv4(address)) return address.split(".")[0] === "127";
  return address === "::1";
}

function isRfc1918Address(address: string): boolean {
  if (!isIPv4(address)) return false;
  const [first, second] = address.split(".").map(Number);
  if (first === 10) return true;
  if (first === 172 && second !== undefined && second >= 16 && second <= 31) return true;
  return first === 192 && second === 168;
}

function isLoopbackHostname(hostname: string): boolean {
  if (hostname === "localhost") return true;
  const normalized = normalizeAddress(hostname);
  return normalized !== null && isLoopbackAddress(normalized);
}

function isLoopbackListenHost(host: string): boolean {
  return isLoopbackHostname(host.trim().toLowerCase());
}

function inferLocalAddressFromListenHost(listenHost: string): string | null {
  const normalized = listenHost.trim().toLowerCase();
  if (normalized === "localhost") return "127.0.0.1";
  const address = normalizeAddress(normalized);
  return address !== null && isLoopbackAddress(address) ? address : null;
}

function parseHostHeader(value: string | string[] | undefined): ParsedHost | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (raw.length === 0 || raw.length > 255) return null;
  if (/[\s/\\?#@,]/.test(raw)) return null;

  let hostname: string;
  let displayHost: string;
  let portText: string | null = null;

  if (raw.startsWith("[")) {
    const end = raw.indexOf("]");
    if (end === -1) return null;
    const inner = raw.slice(1, end);
    if (inner.length === 0 || inner.includes("%") || !isIPv6(inner)) return null;
    const canonical = normalizeAddress(inner);
    if (canonical === null || isIPv4(canonical)) return null;
    hostname = canonical;
    displayHost = `[${canonical}]`;
    const rest = raw.slice(end + 1);
    if (rest.length > 0) {
      if (!rest.startsWith(":")) return null;
      portText = rest.slice(1);
    }
  } else {
    const firstColon = raw.indexOf(":");
    if (firstColon !== -1 && raw.indexOf(":", firstColon + 1) !== -1) return null;
    const hostPart = firstColon === -1 ? raw : raw.slice(0, firstColon);
    portText = firstColon === -1 ? null : raw.slice(firstColon + 1);
    const lower = hostPart.toLowerCase();
    if (lower.length === 0) return null;
    if (isIPv4(lower)) {
      hostname = lower;
      displayHost = lower;
    } else {
      if (/^[0-9.]+$/.test(lower)) return null;
      const label = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
      if (!new RegExp(`^${label}(?:\\.${label})*$`).test(lower)) return null;
      hostname = lower;
      displayHost = lower;
    }
  }

  let port: number | null = null;
  if (portText !== null) {
    if (!/^(0|[1-9][0-9]{0,4})$/.test(portText)) return null;
    port = Number.parseInt(portText, 10);
    if (port < 1 || port > 65535) return null;
  }

  return { hostname, displayHost, port };
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | string[] | undefined {
  const direct = headers[name];
  if (direct !== undefined) return direct;
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === name) return value;
  }
  return undefined;
}

function stringHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | null {
  const value = headerValue(headers, name);
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.join(", ");
  return value;
}

function hasForwardingHeaders(headers: Record<string, string | string[] | undefined>): boolean {
  for (const key of Object.keys(headers)) {
    const lower = key.toLowerCase();
    if (
      lower === "forwarded" ||
      lower === "x-real-ip" ||
      lower === "cf-connecting-ip" ||
      lower === "true-client-ip" ||
      lower === "x-client-ip" ||
      lower.startsWith("x-forwarded-")
    ) {
      const value = headers[key];
      if (value !== undefined) return true;
    }
  }
  return false;
}

function normalizeConfirmedOrigin(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value.length === 0) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.origin !== value) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function normalizeConfirmedOrigins(values: readonly string[] | undefined): Set<string> {
  const confirmed = new Set<string>();
  for (const value of values ?? []) {
    const normalized = normalizeConfirmedOrigin(value);
    if (normalized !== null) confirmed.add(normalized);
  }
  return confirmed;
}

function checkOrigin(
  rawOrigin: string | string[] | null | undefined,
  expectedOrigin: string,
  requireOrigin: boolean,
  exactWhenPresent = false,
): OriginCheck {
  if (rawOrigin === undefined || rawOrigin === null) {
    return { ok: !requireOrigin, matches: null, requestOrigin: null };
  }
  if (typeof rawOrigin !== "string" || rawOrigin.length === 0) {
    return { ok: false, matches: false, requestOrigin: null };
  }
  if (Array.isArray(rawOrigin)) {
    return { ok: false, matches: false, requestOrigin: null };
  }
  let normalized: string;
  try {
    const url = new URL(rawOrigin);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.origin !== rawOrigin) {
      return { ok: false, matches: false, requestOrigin: rawOrigin };
    }
    normalized = url.origin;
  } catch {
    return { ok: false, matches: false, requestOrigin: rawOrigin };
  }
  const matches = normalized === expectedOrigin;
  return {
    ok: matches || (!requireOrigin && !exactWhenPresent),
    matches,
    requestOrigin: rawOrigin,
  };
}

function originFor(protocol: "http" | "https", host: ParsedHost, defaultPort: number): string {
  const port = host.port ?? defaultPort;
  return `${protocol}://${host.displayHost}${port === defaultPort ? "" : `:${port}`}`;
}

function deny(
  reason: AccessRejectReason,
  extra: Partial<
    Pick<
      EntryDecision,
      | "kind"
      | "origin"
      | "hostname"
      | "originMatches"
      | "requestOrigin"
      | "peerAddress"
      | "clientAddress"
      | "proxyTrusted"
    >
  > = {},
): EntryDecision {
  return {
    allowed: false,
    kind: extra.kind ?? null,
    origin: extra.origin ?? null,
    hostname: extra.hostname ?? null,
    reason,
    capabilities: { ...NO_CAPABILITIES },
    originMatches: extra.originMatches ?? null,
    requestOrigin: extra.requestOrigin ?? null,
    peerAddress: extra.peerAddress ?? null,
    clientAddress: extra.clientAddress ?? null,
    proxyTrusted: extra.proxyTrusted ?? false,
  };
}

function allow(
  kind: AccessKind,
  origin: string,
  hostname: string,
  capabilities: EntryCapabilities,
  originMatches: boolean | null,
  requestOrigin: string | null,
  extra: {
    peerAddress?: string | null;
    clientAddress?: string | null;
    proxyTrusted?: boolean;
  } = {},
): EntryDecision {
  return {
    allowed: true,
    kind,
    origin,
    hostname,
    reason: null,
    capabilities,
    originMatches,
    requestOrigin,
    peerAddress: extra.peerAddress ?? null,
    clientAddress: extra.clientAddress ?? null,
    proxyTrusted: extra.proxyTrusted ?? false,
  };
}

function normalizeForwardedFor(rawValue: string): string | null {
  let value = rawValue.trim();
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    value = value.slice(1, -1).trim();
  }
  if (value.length === 0 || value.includes("%")) return null;

  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    if (end === -1) return null;
    const inner = value.slice(1, end);
    if (inner.length === 0 || !isIPv6(inner)) return null;
    const rest = value.slice(end + 1);
    if (rest.length > 0) {
      if (!/^:[0-9]{1,5}$/.test(rest)) return null;
      const port = Number.parseInt(rest.slice(1), 10);
      if (port < 1 || port > 65535) return null;
    }
    return normalizeAddress(inner);
  }

  const firstColon = value.indexOf(":");
  if (firstColon !== -1 && value.indexOf(":", firstColon + 1) === -1) {
    const host = value.slice(0, firstColon);
    const portText = value.slice(firstColon + 1);
    if (!isIPv4(host) || !/^[0-9]{1,5}$/.test(portText)) return null;
    const port = Number.parseInt(portText, 10);
    if (port < 1 || port > 65535) return null;
    return normalizeAddress(host);
  }
  return normalizeAddress(value);
}

function validSingleForwardedHeader(
  raw: string,
  expectedOrigin: string,
  expectedPort: number,
): { ok: boolean; protoHttps: boolean; forAddress: string | null } {
  if (raw.length === 0 || raw.includes(","))
    return { ok: false, protoHttps: false, forAddress: null };
  let proto: string | null = null;
  let host: string | null = null;
  let forAddress: string | null = null;
  const seen = new Set<string>();

  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (trimmed.length === 0) continue;
    const equals = trimmed.indexOf("=");
    if (equals <= 0) return { ok: false, protoHttps: false, forAddress: null };
    const key = trimmed.slice(0, equals).trim().toLowerCase();
    if (seen.has(key)) return { ok: false, protoHttps: false, forAddress: null };
    seen.add(key);
    let value = trimmed.slice(equals + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1);
    }
    if (value.length === 0) return { ok: false, protoHttps: false, forAddress: null };
    if (key === "proto") {
      const lower = value.toLowerCase();
      if (lower !== "https" && lower !== "http") {
        return { ok: false, protoHttps: false, forAddress: null };
      }
      proto = lower;
    } else if (key === "host") {
      host = value;
    } else if (key === "for") {
      const normalized = normalizeForwardedFor(value);
      if (normalized === null) return { ok: false, protoHttps: false, forAddress: null };
      forAddress = normalized;
    } else {
      return { ok: false, protoHttps: false, forAddress: null };
    }
  }

  if (proto !== null && proto !== "https") {
    return { ok: false, protoHttps: false, forAddress: null };
  }
  if (host !== null) {
    const parsed = parseHostHeader(host);
    if (parsed === null) return { ok: false, protoHttps: false, forAddress: null };
    if (
      originFor("https", parsed, 443) !== expectedOrigin ||
      (parsed.port ?? 443) !== expectedPort
    ) {
      return { ok: false, protoHttps: false, forAddress: null };
    }
  }
  return { ok: true, protoHttps: proto === "https", forAddress };
}

export function classifyAccess(input: AccessInput): EntryDecision {
  const headers: Record<string, string | string[] | undefined> = {};
  for (const [key, value] of Object.entries(input.headers ?? {})) {
    headers[key.toLowerCase()] = value;
  }
  if (input.hostHeader !== undefined && headers.host === undefined) {
    headers.host = input.hostHeader;
  }
  if (input.originHeader !== undefined && headers.origin === undefined) {
    headers.origin = input.originHeader ?? undefined;
  }

  const hostRaw = input.hostHeader !== undefined ? input.hostHeader : headerValue(headers, "host");
  const originRaw =
    input.originHeader !== undefined ? input.originHeader : headerValue(headers, "origin");
  const method = (input.method ?? "GET").toUpperCase();
  const requireOrigin = input.requireOrigin === true || MUTATING_METHODS.has(method);

  if (typeof hostRaw !== "string") return deny("host_invalid");
  const host = parseHostHeader(hostRaw);
  if (host === null) return deny("host_invalid");

  const peer = normalizeAddress(input.remoteAddress);
  if (peer === null) return deny("missing_source");

  const localProvided = input.localAddress !== undefined && input.localAddress !== null;
  const localRaw = localProvided
    ? input.localAddress
    : inferLocalAddressFromListenHost(input.listenHost);
  const local = normalizeAddress(localRaw);
  if (local === null) return deny("missing_source");

  const withPeer = (decision: EntryDecision): EntryDecision => ({ ...decision, peerAddress: peer });
  const forwarding = hasForwardingHeaders(headers);

  if (forwarding) {
    if (!localProvided) {
      return withPeer(deny("missing_source"));
    }
    if (
      isRfc1918Address(peer) &&
      isRfc1918Address(local) &&
      !isLoopbackListenHost(input.listenHost) &&
      isIPv4(host.hostname) &&
      normalizeAddress(host.hostname) === local &&
      (host.port ?? 80) === input.listenPort
    ) {
      return withPeer(deny("forwarded_headers_unexpected"));
    }
    if (isLoopbackHostname(host.hostname) || isIpHostname(host.hostname)) {
      return withPeer(deny("host_not_allowed"));
    }

    const xfp = stringHeader(headers, "x-forwarded-proto");
    if (xfp === null || xfp.trim().length === 0) {
      return withPeer(deny("forwarded_headers_invalid"));
    }
    if (xfp.includes(",") || xfp.includes(";")) {
      return withPeer(deny("forwarded_headers_invalid"));
    }
    const proto = xfp.trim().toLowerCase();
    if (proto === "http") {
      return withPeer(deny("https_required"));
    }
    if (proto !== "https") {
      return withPeer(deny("forwarded_headers_invalid"));
    }

    const expectedOrigin = originFor("https", host, 443);
    const expectedPort = host.port ?? 443;

    const xfh = stringHeader(headers, "x-forwarded-host");
    if (xfh !== null) {
      if (xfh.includes(",")) return withPeer(deny("forwarded_headers_invalid"));
      const parsedXfh = parseHostHeader(xfh);
      if (parsedXfh === null || originFor("https", parsedXfh, 443) !== expectedOrigin) {
        return withPeer(deny("forwarded_headers_invalid"));
      }
    }

    const xfPort = stringHeader(headers, "x-forwarded-port");
    if (xfPort !== null) {
      if (!/^[1-9][0-9]{0,4}$/.test(xfPort.trim())) {
        return withPeer(deny("forwarded_headers_invalid"));
      }
      if (Number.parseInt(xfPort.trim(), 10) !== expectedPort) {
        return withPeer(deny("forwarded_headers_invalid"));
      }
    }

    let clientAddress: string | null = null;
    const xff = stringHeader(headers, "x-forwarded-for");
    if (xff !== null) {
      if (xff.includes(",")) return withPeer(deny("forwarded_headers_invalid"));
      const normalized = normalizeAddress(xff.trim());
      if (normalized === null) return withPeer(deny("forwarded_headers_invalid"));
      clientAddress = normalized;
    }
    const realIp = stringHeader(headers, "x-real-ip");
    if (realIp !== null) {
      if (realIp.includes(",")) return withPeer(deny("forwarded_headers_invalid"));
      const normalized = normalizeAddress(realIp.trim());
      if (normalized === null) return withPeer(deny("forwarded_headers_invalid"));
      if (clientAddress !== null && clientAddress !== normalized) {
        return withPeer(deny("forwarded_headers_invalid"));
      }
      clientAddress ??= normalized;
    }

    const forwarded = stringHeader(headers, "forwarded");
    if (forwarded !== null) {
      const checked = validSingleForwardedHeader(forwarded, expectedOrigin, expectedPort);
      if (!checked.ok) return withPeer(deny("forwarded_headers_invalid"));
      if (checked.forAddress !== null) {
        if (clientAddress !== null && clientAddress !== checked.forAddress) {
          return withPeer(deny("forwarded_headers_invalid"));
        }
        clientAddress ??= checked.forAddress;
      }
    }

    const confirmed = normalizeConfirmedOrigins(input.confirmedExternalOrigins);
    const disabled = normalizeConfirmedOrigins(input.disabledExternalOrigins);
    const isConfirmed = confirmed.has(expectedOrigin);
    const isDisabled = !isConfirmed && disabled.has(expectedOrigin);
    const kind: AccessKind = isConfirmed
      ? "https"
      : isDisabled
        ? "https-disabled"
        : "https-candidate";
    const originCheck = checkOrigin(originRaw, expectedOrigin, requireOrigin, true);
    if (!originCheck.ok) {
      return withPeer(
        deny("origin_invalid", {
          kind,
          origin: expectedOrigin,
          hostname: host.hostname,
          originMatches: originCheck.matches,
          requestOrigin: originCheck.requestOrigin,
          clientAddress,
          proxyTrusted: true,
        }),
      );
    }

    const capabilities = isConfirmed
      ? CONFIRMED_HTTPS_CAPABILITIES
      : isDisabled
        ? NO_CAPABILITIES
        : CANDIDATE_HTTPS_CAPABILITIES;
    return withPeer(
      allow(
        kind,
        expectedOrigin,
        host.hostname,
        { ...capabilities },
        originCheck.matches,
        originCheck.requestOrigin,
        { clientAddress, proxyTrusted: true },
      ),
    );
  }

  if (isLoopbackAddress(peer) && isLoopbackAddress(local)) {
    if (input.protocol !== "http") return withPeer(deny("https_required"));
    if (!isLoopbackHostname(host.hostname)) return withPeer(deny("host_not_allowed"));
    const effectivePort = host.port ?? 80;
    if (effectivePort !== input.listenPort) return withPeer(deny("port_mismatch"));
    const expectedOrigin = originFor("http", host, 80);
    const originCheck = checkOrigin(originRaw, expectedOrigin, requireOrigin);
    if (!originCheck.ok) {
      return withPeer(
        deny("origin_invalid", {
          kind: host.hostname === "localhost" ? "localhost" : "loopback-ip",
          origin: expectedOrigin,
          hostname: host.hostname,
          originMatches: originCheck.matches,
          requestOrigin: originCheck.requestOrigin,
        }),
      );
    }
    const kind: AccessKind = host.hostname === "localhost" ? "localhost" : "loopback-ip";
    return withPeer(
      allow(
        kind,
        expectedOrigin,
        host.hostname,
        kind === "localhost" ? { ...LOCALHOST_CAPABILITIES } : { ...NO_CAPABILITIES },
        originCheck.matches,
        originCheck.requestOrigin,
      ),
    );
  }

  if (isLoopbackAddress(peer)) {
    return withPeer(deny("host_not_allowed"));
  }

  if (!isRfc1918Address(peer) || !isRfc1918Address(local)) {
    if (input.protocol !== "https") return withPeer(deny("https_required"));
    return withPeer(deny("host_not_allowed"));
  }

  if (isLoopbackListenHost(input.listenHost)) {
    return withPeer(deny("host_not_allowed"));
  }

  const listenAddress = normalizeAddress(input.listenHost);
  if (
    listenAddress !== null &&
    !isLoopbackAddress(listenAddress) &&
    listenAddress !== "0.0.0.0" &&
    listenAddress !== "::" &&
    listenAddress !== local
  ) {
    return withPeer(deny("listener_invalid"));
  }
  if (input.protocol !== "http") return withPeer(deny("https_required"));

  if (!isIPv4(host.hostname) || normalizeAddress(host.hostname) !== local) {
    return withPeer(deny("host_not_allowed"));
  }
  const effectivePort = host.port ?? 80;
  if (effectivePort !== input.listenPort) return withPeer(deny("port_mismatch"));

  const expectedOrigin = originFor("http", host, 80);
  const originCheck = checkOrigin(originRaw, expectedOrigin, requireOrigin);
  if (!originCheck.ok) {
    return withPeer(
      deny("origin_invalid", {
        kind: "lan-http",
        origin: expectedOrigin,
        hostname: host.hostname,
        originMatches: originCheck.matches,
        requestOrigin: originCheck.requestOrigin,
      }),
    );
  }

  return withPeer(
    allow(
      "lan-http",
      expectedOrigin,
      host.hostname,
      { ...NO_CAPABILITIES },
      originCheck.matches,
      originCheck.requestOrigin,
    ),
  );
}

export function rateLimitAddress(
  decision: Pick<EntryDecision, "kind" | "peerAddress" | "clientAddress">,
): string {
  const forwarded =
    decision.kind === "https" ||
    decision.kind === "https-candidate" ||
    decision.kind === "https-disabled";
  if (
    forwarded &&
    decision.peerAddress !== null &&
    isLoopbackAddress(decision.peerAddress) &&
    decision.clientAddress !== null
  ) {
    return decision.clientAddress;
  }
  return decision.peerAddress ?? decision.clientAddress ?? "unknown";
}

export interface OriginEntry {
  kind: AccessKind;
  origin: string;
  hostname: string;
}

export function classifyOriginEntry(
  origin: string,
  confirmedExternalOrigins?: readonly string[],
  disabledExternalOrigins?: readonly string[],
): OriginEntry | null {
  if (typeof origin !== "string" || origin.length === 0) return null;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.origin !== origin ||
    url.username !== "" ||
    url.password !== "" ||
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    return null;
  }

  const bracketed = url.hostname.startsWith("[") && url.hostname.endsWith("]");
  const rawHostname = bracketed ? url.hostname.slice(1, -1) : url.hostname.toLowerCase();
  const normalized = normalizeAddress(rawHostname);
  const hostname = normalized ?? rawHostname.toLowerCase();

  if (url.protocol === "http:") {
    if (rawHostname === "localhost") {
      return { kind: "localhost", origin: url.origin, hostname: "localhost" };
    }
    if (normalized !== null && isLoopbackAddress(normalized)) {
      return { kind: "loopback-ip", origin: url.origin, hostname };
    }
    if (normalized !== null && isRfc1918Address(normalized)) {
      return { kind: "lan-http", origin: url.origin, hostname };
    }
    return null;
  }

  if (rawHostname === "localhost" || (normalized !== null && isLoopbackAddress(normalized))) {
    return null;
  }
  const confirmed = normalizeConfirmedOrigins(confirmedExternalOrigins);
  const disabled = normalizeConfirmedOrigins(disabledExternalOrigins);
  return {
    kind: confirmed.has(url.origin)
      ? "https"
      : disabled.has(url.origin)
        ? "https-disabled"
        : "https-candidate",
    origin: url.origin,
    hostname,
  };
}

export function requestAccessInput(
  request: RequestLike,
  context: RequestAccessContext,
  options: { requireOrigin?: boolean; method?: string } = {},
): AccessInput {
  const socket = request.raw.socket;
  return {
    listenHost: context.listenHost,
    listenPort: context.listenPort,
    remoteAddress: socket.remoteAddress ?? null,
    localAddress: socket.localAddress ?? null,
    hostHeader: request.headers.host,
    originHeader: request.headers.origin,
    protocol: socket.encrypted === true ? "https" : "http",
    headers: request.headers,
    method: options.method ?? request.method,
    requireOrigin: options.requireOrigin,
    confirmedExternalOrigins: context.confirmedExternalOrigins,
    disabledExternalOrigins: context.disabledExternalOrigins,
  };
}

export function classifyRequest(
  request: RequestLike,
  context: RequestAccessContext,
  options: { requireOrigin?: boolean; method?: string } = {},
): EntryDecision {
  return classifyAccess(requestAccessInput(request, context, options));
}
