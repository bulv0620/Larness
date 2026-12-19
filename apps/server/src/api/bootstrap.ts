import "@fastify/cookie";
import { type AppConfig, IDLE_TTL_MINUTES, type WebAuthnRuntime } from "@larness/shared";
import type { FastifyInstance } from "fastify";
import { isInitialized } from "../auth/initialized.js";
import { resolveActiveSession, SESSION_COOKIE } from "../auth/sessions.js";
import type { Database } from "../db/client.js";
import { listActiveCredentialsByRpId } from "../db/repositories/webauthn-credentials.js";
import { webAuthnForRequest } from "../security/entry.js";
import { SERVER_VERSION } from "../version.js";

export interface BootstrapApiDeps {
  db: Database;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  now?: () => number;
}

export function registerBootstrapRoutes(app: FastifyInstance, deps: BootstrapApiDeps): void {
  app.get("/api/bootstrap", async (request) => {
    const initialized = isInitialized(deps.db);
    const entry = request.accessEntry;
    const candidate = entry?.kind === "https-candidate";
    const runtime = webAuthnForRequest(request, deps.webAuthn);
    const workspaceUsable = entry?.allowed === true && entry.capabilities.workspace;
    const session =
      initialized &&
      workspaceUsable &&
      entry !== null &&
      entry !== undefined &&
      entry.origin !== null
        ? resolveActiveSession(deps.db, request.cookies[SESSION_COOKIE] ?? "", {
            now: deps.now?.(),
            idleTtlMinutes: IDLE_TTL_MINUTES,
            origin: entry.origin,
          })
        : null;
    const pairingEnabled = initialized && entry?.capabilities.pair === true;
    const passkeyEnabled =
      initialized &&
      !candidate &&
      entry?.capabilities.usePasskey === true &&
      runtime?.enabled === true;
    const passkeyRegistered =
      passkeyEnabled && runtime !== null
        ? listActiveCredentialsByRpId(deps.db, runtime.rpId).length > 0
        : false;
    const passkeyOrigin = entry?.allowed === true ? (entry.origin ?? "") : "";

    return {
      app: { name: "Larness", version: SERVER_VERSION },
      initialized,
      auth: {
        authenticated: session !== null,
        pairingEnabled,
        passkeyEnabled,
        passkeyOrigin,
        passkeyRegistered,
      },
      features: { preview: false },
      serverTime: deps.now?.() ?? Date.now(),
    };
  });
}
