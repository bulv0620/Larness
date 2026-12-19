import {
  type AppConfig,
  IDLE_TTL_MINUTES,
  localBrowserUrl,
  type WebAuthnRuntime,
} from "@larness/shared";
import type { z } from "zod";
import { isInitialized } from "../auth/initialized.js";
import type { Database } from "../db/client.js";
import { AccessOriginError, getOriginBindingState } from "../db/repositories/access-origins.js";
import { appendAudit, listRecentAudit } from "../db/repositories/audit.js";
import { listActivePasskeySessions } from "../db/repositories/browser-sessions.js";
import { listAllCredentials } from "../db/repositories/webauthn-credentials.js";
import { countOnlineSessions, countPendingPairings } from "../db/stats.js";
import { runDoctor } from "../doctor.js";
import { applyInit, InitError } from "../init/service.js";
import {
  approvePairingRequest,
  denyPairingRequest,
  listPairingRequests,
  PairingError,
  type PairingErrorCode,
} from "../pairing/service.js";
import { listAccessOriginsForIpc, setAccessOriginEnabled } from "../security/access-admin.js";
import { shortMarkers } from "../security/record-markers.js";
import {
  listActiveSessionsForIpc,
  revokeActiveSessionForIpc,
  SessionAdminError,
} from "../security/session-admin.js";
import { collectStatus } from "../status.js";
import { DeviceAdminError, listDevices, revokeDevice } from "../webauthn/service.js";
import { readNewestLogLines } from "./logs.js";
import {
  AccessListParamsSchema,
  AccessSetEnabledParamsSchema,
  AuditTailParamsSchema,
  DeviceRevokeParamsSchema,
  EmptyParamsSchema,
  InitApplyParamsSchema,
  IpcError,
  type IpcErrorCode,
  LogsTailParamsSchema,
  PairingApproveParamsSchema,
  PairingDenyParamsSchema,
  PairingListParamsSchema,
  SessionRevokeParamsSchema,
  ShutdownParamsSchema,
} from "./protocol.js";
import type { IpcHandler } from "./server.js";

export interface IpcHandlerDeps {
  db: Database;
  dataDir: string;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  csrfKey: Buffer;
  requestShutdown: (reason: string) => void;
  now?: () => number;
  env?: NodeJS.ProcessEnv;
}

function parseParams<T>(schema: z.ZodType<T>, params: unknown): T {
  const parsed = schema.safeParse(params ?? {});

  if (!parsed.success) {
    throw new IpcError(
      "VALIDATION_ERROR",
      parsed.error.issues.map((issue) => issue.message).join("; "),
    );
  }

  return parsed.data;
}

const PAIRING_IPC_ERRORS: Record<PairingErrorCode, IpcErrorCode> = {
  NOT_INITIALIZED: "NOT_INITIALIZED",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  PAIRING_DENIED: "FORBIDDEN",
  PAIRING_EXPIRED: "FORBIDDEN",
  CODE_INVALID: "VALIDATION_ERROR",
  RATE_LIMITED: "RATE_LIMITED",
  WEBAUTHN_NOT_CONFIGURED: "FORBIDDEN",
  ORIGIN_INVALID: "FORBIDDEN",
};

function mapPairingError(error: unknown): unknown {
  if (error instanceof PairingError) {
    return new IpcError(PAIRING_IPC_ERRORS[error.code], error.message);
  }

  return error;
}

function parseDetails(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

export function createIpcHandler(deps: IpcHandlerDeps): IpcHandler {
  const now = deps.now ?? Date.now;

  return async (request, context) => {
    switch (request.method) {
      case "system.ping":
        return { ok: true, now: now() };

      case "system.status": {
        const status = await collectStatus({ dataDir: deps.dataDir });
        const initialized = isInitialized(deps.db);

        return {
          ...status,
          initialized,
          running: true,
          listen: {
            host: deps.config.server.host,
            port: deps.config.server.port,
          },
          browserUrl: localBrowserUrl(deps.config.server.host, deps.config.server.port),
          webauthn: {
            enabled: deps.webAuthn.enabled,
            rpId: deps.webAuthn.rpId,
            origin: deps.webAuthn.origin,
            reason: deps.webAuthn.reason,
          },
          ipc: { ok: true, clients: context.ipcClients },
          sessions: {
            online: countOnlineSessions(deps.db, now(), IDLE_TTL_MINUTES),
            pendingPairings: countPendingPairings(deps.db),
          },
        };
      }

      case "system.doctor":
        return runDoctor({ dataDir: deps.dataDir });

      case "init.status":
        return {
          initialized: isInitialized(deps.db),
          requiredFields: [],
        };

      case "init.apply": {
        const params = parseParams(InitApplyParamsSchema, request.params);

        try {
          const result = await applyInit({
            db: deps.db,
            dataDir: deps.dataDir,
            currentConfig: deps.config,
            now: now(),
            input: params,
            env: deps.env,
          });

          return { ok: true, ...result };
        } catch (error) {
          if (error instanceof InitError) {
            throw new IpcError(error.code, error.message);
          }
          throw error;
        }
      }

      case "pairing.list": {
        const params = parseParams(PairingListParamsSchema, request.params);
        const requests = listPairingRequests(deps, { status: params.status, now: now() }).map(
          (row) => {
            const bindingRevision =
              row.clientOrigin !== null &&
              (row.accessKind === "https" || row.accessKind === "https-candidate")
                ? getOriginBindingState(deps.db, row.clientOrigin).revision
                : 0;
            return {
              requestId: row.id,
              shortCode: row.shortCode,
              status: row.status,
              clientLabel: row.clientLabel,
              clientOrigin: row.clientOrigin,
              accessKind: row.accessKind,
              bindingRevision,
              userAgent: row.userAgent,
              createdAt: row.createdAt,
              expiresAt: row.expiresAt,
            };
          },
        );

        return { requests };
      }

      case "pairing.approve": {
        const params = parseParams(PairingApproveParamsSchema, request.params);

        try {
          const result = approvePairingRequest(deps, {
            requestId: params.requestId,
            accessConfirmation: params.accessConfirmation,
            now: now(),
          });
          return { code: result.code, expiresAt: result.expiresAt };
        } catch (error) {
          throw mapPairingError(error);
        }
      }

      case "pairing.deny": {
        const params = parseParams(PairingDenyParamsSchema, request.params);

        try {
          denyPairingRequest(deps, { requestId: params.requestId, now: now() });
          return { ok: true };
        } catch (error) {
          throw mapPairingError(error);
        }
      }

      case "access.list": {
        parseParams(AccessListParamsSchema, request.params);
        return { origins: listAccessOriginsForIpc(deps.db) };
      }

      case "access.setEnabled": {
        const params = parseParams(AccessSetEnabledParamsSchema, request.params);
        try {
          return setAccessOriginEnabled(deps.db, {
            origin: params.origin,
            enabled: params.enabled,
            expectedRevision: params.bindingRevision,
            now: now(),
          });
        } catch (error) {
          if (error instanceof AccessOriginError) {
            throw new IpcError(
              error.code === "VALIDATION_ERROR"
                ? "VALIDATION_ERROR"
                : error.code === "CONFLICT"
                  ? "CONFLICT"
                  : "INTERNAL",
              error.message,
            );
          }
          throw error;
        }
      }

      case "devices.list": {
        parseParams(EmptyParamsSchema, request.params);
        const activeSessions = listActivePasskeySessions(deps.db, now(), IDLE_TTL_MINUTES);
        const markers = shortMarkers(
          listAllCredentials(deps.db).map((credential) => credential.id),
        );
        const activeByDevice = new Map<string, number>();
        for (const session of activeSessions) {
          if (session.deviceId === null) continue;
          activeByDevice.set(session.deviceId, (activeByDevice.get(session.deviceId) ?? 0) + 1);
        }
        return {
          devices: listDevices(deps).map(({ device, credentials }) => ({
            id: device.id,
            label: device.label,
            createdAt: device.createdAt,
            lastSeenAt: device.lastSeenAt,
            revokedAt: device.revokedAt,
            credentials: credentials.map((credential) => ({
              id: credential.id,
              marker: markers.get(credential.id) ?? credential.id.slice(0, 8),
              rpId: credential.rpId,
              type: "passkey",
              backupEligible: credential.backupEligible,
              backupState: credential.backupState,
              createdAt: credential.createdAt,
              lastUsedAt: credential.lastUsedAt,
              revokedAt: credential.revokedAt,
              activeSessionCount:
                credentials.length === 1 &&
                device.revokedAt === null &&
                credential.revokedAt === null
                  ? (activeByDevice.get(device.id) ?? 0)
                  : 0,
            })),
          })),
        };
      }

      case "devices.revoke": {
        const params = parseParams(DeviceRevokeParamsSchema, request.params);

        try {
          const result = revokeDevice(deps, {
            deviceId: params.deviceId,
            credentialId: params.credentialId,
          });
          return { ok: true, ...result };
        } catch (error) {
          if (error instanceof DeviceAdminError) {
            throw new IpcError(
              error.code === "NOT_FOUND" ? "NOT_FOUND" : "CONFLICT",
              error.message,
            );
          }
          throw error;
        }
      }

      case "sessions.list": {
        parseParams(EmptyParamsSchema, request.params);
        return { sessions: listActiveSessionsForIpc(deps.db, now(), IDLE_TTL_MINUTES) };
      }

      case "sessions.revoke": {
        const params = parseParams(SessionRevokeParamsSchema, request.params);
        try {
          return revokeActiveSessionForIpc(deps.db, {
            sessionId: params.sessionId,
            now: now(),
            idleTtlMinutes: IDLE_TTL_MINUTES,
          });
        } catch (error) {
          if (error instanceof SessionAdminError) {
            throw new IpcError(
              error.code === "NOT_FOUND" ? "NOT_FOUND" : "CONFLICT",
              error.message,
            );
          }
          throw error;
        }
      }

      case "logs.tail": {
        const params = parseParams(LogsTailParamsSchema, request.params);
        return { lines: await readNewestLogLines(deps.dataDir, params.lines ?? 200) };
      }

      case "audit.tail": {
        const params = parseParams(AuditTailParamsSchema, request.params);
        const items = listRecentAudit(deps.db, params.limit ?? 200).map((row) => ({
          id: row.id,
          action: row.action,
          decision: row.decision,
          resourceType: row.resourceType,
          resourceId: row.resourceId,
          createdAt: row.createdAt,
          details: parseDetails(row.detailsJson),
        }));

        return { items };
      }

      case "server.shutdown": {
        const params = parseParams(ShutdownParamsSchema, request.params);
        const source = params.source ?? "tui";
        appendAudit(deps.db, {
          action: "server.shutdown",
          decision: "allow",
          resourceType: "server",
          resourceId: source,
          now: now(),
        });
        setTimeout(() => deps.requestShutdown(`ipc:${source}`), 100).unref();
        return { ok: true };
      }

      default:
        throw new IpcError("METHOD_NOT_FOUND", `unknown IPC method: ${request.method}`);
    }
  };
}
