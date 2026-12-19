import type { AppConfig, WebAuthnRuntime } from "@larness/shared";
import type { FastifyRequest } from "fastify";
import type { Database } from "../db/client.js";
import { listAccessOrigins } from "../db/repositories/access-origins.js";
import { deriveEntryWebAuthn } from "../webauthn/rp.js";
import { classifyRequest, type EntryDecision, type RequestAccessContext } from "./access.js";

export function currentAccessContext(db: Database, config: AppConfig): RequestAccessContext {
  const origins = listAccessOrigins(db);
  return {
    listenHost: config.server.host,
    listenPort: config.server.port,
    confirmedExternalOrigins: origins.filter((row) => row.enabled).map((row) => row.origin),
    disabledExternalOrigins: origins.filter((row) => !row.enabled).map((row) => row.origin),
  };
}

export function classifyHttpRequest(
  request: FastifyRequest,
  context: RequestAccessContext,
  options: { requireOrigin?: boolean; method?: string } = {},
): EntryDecision {
  return classifyRequest(request, context, options);
}

export function requestEntryOrigin(request: FastifyRequest): string | undefined {
  return request.accessEntry?.origin ?? undefined;
}

export function webAuthnForRequest(
  request: FastifyRequest,
  local: WebAuthnRuntime,
): WebAuthnRuntime | null {
  const entry = request.accessEntry;
  if (
    entry === null ||
    entry === undefined ||
    !entry.allowed ||
    entry.kind === null ||
    entry.origin === null ||
    entry.hostname === null
  ) {
    return null;
  }
  if (entry.kind === "localhost" && local.origin === entry.origin) {
    return local;
  }
  return deriveEntryWebAuthn({
    kind: entry.kind,
    origin: entry.origin,
    hostname: entry.hostname,
  });
}
