import { ACCESS_KINDS } from "@larness/shared";
import { z } from "zod";

export const StatusSchema = z.object({
  version: z.string(),
  running: z.boolean(),
  initialized: z.boolean(),
  listen: z.object({ host: z.string(), port: z.number() }),
  browserUrl: z.string(),
  accessOrigins: z.array(
    z.object({
      origin: z.string(),
      enabled: z.boolean(),
      bindingRevision: z.number().int().min(0),
    }),
  ),
  sessions: z.object({ online: z.number(), pendingPairings: z.number() }),
  warnings: z.array(z.string()),
});
export type ScreenStatus = z.infer<typeof StatusSchema>;
export const InitStatusSchema = z.object({ initialized: z.boolean() });
export const InitResultSchema = z.object({
  origin: z.string(),
  rpId: z.string(),
  restartRequired: z.boolean(),
});
export const LogLinesSchema = z.object({ lines: z.array(z.string()).max(500) });
export const AuditSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        action: z.string(),
        decision: z.string().nullable(),
        resourceType: z.string().nullable(),
        resourceId: z.string().nullable(),
        createdAt: z.number(),
        details: z.unknown(),
      }),
    )
    .max(200),
});

export const PairingListSchema = z.object({
  requests: z.array(
    z.object({
      requestId: z.string(),
      shortCode: z.string(),
      status: z.string(),
      clientLabel: z.string().nullable(),
      clientOrigin: z.string().nullable(),
      accessKind: z.enum(ACCESS_KINDS),
      bindingRevision: z.number().int().min(0),
      userAgent: z.string().nullable(),
      createdAt: z.number(),
      expiresAt: z.number(),
    }),
  ),
});
export const DevicesSchema = z.object({
  devices: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      createdAt: z.number(),
      lastSeenAt: z.number().nullable(),
      revokedAt: z.number().nullable(),
      credentials: z.array(
        z.object({
          id: z.string(),
          marker: z.string(),
          rpId: z.string().nullable(),
          type: z.string(),
          backupEligible: z.boolean(),
          backupState: z.boolean(),
          createdAt: z.number(),
          lastUsedAt: z.number().nullable(),
          revokedAt: z.number().nullable(),
          activeSessionCount: z.number().int().min(0),
        }),
      ),
    }),
  ),
});
export const SessionItemSchema = z.object({
  id: z.string(),
  deviceId: z.string().nullable(),
  kind: z.literal("passkey"),
  origin: z.string().nullable(),
  browser: z.string().nullable(),
  system: z.string().nullable(),
  credentialId: z.string().nullable(),
  credentialMarker: z.string().nullable(),
  status: z.literal("active"),
  createdAt: z.number(),
  lastSeenAt: z.number(),
  expiresAt: z.number(),
  revokedAt: z.null(),
});
export const SessionsSchema = z.object({ sessions: z.array(SessionItemSchema) });
export const PairCodeSchema = z.object({ code: z.string().min(1).max(64), expiresAt: z.number() });
export const RevokeSchema = z.object({
  ok: z.literal(true),
  revokedCredentials: z.number(),
  revokedSessions: z.number(),
});
export const AccessOriginSchema = z.object({
  origin: z.string(),
  enabled: z.boolean(),
  bindingRevision: z.number().int().min(0),
});
export const AccessListSchema = z.object({ origins: z.array(AccessOriginSchema) });
export const OkSchema = z.object({ ok: z.literal(true) });
