import { z } from "zod";

export const LOG_LEVELS = ["trace", "debug", "info", "warn", "error", "fatal"] as const;
export const UPDATE_CHANNELS = ["stable", "beta"] as const;

export const LogLevelSchema = z.enum(LOG_LEVELS);
export const UpdateChannelSchema = z.enum(UPDATE_CHANNELS);

export const SESSION_TTL_MINUTES = 720;
export const IDLE_TTL_MINUTES = 30;
export const WEBAUTHN_RP_NAME = "Larness";

export const ACCESS_KINDS = [
  "localhost",
  "loopback-ip",
  "lan-http",
  "https",
  "https-candidate",
  "https-disabled",
] as const;
export type AccessKind = (typeof ACCESS_KINDS)[number];

export interface AccessConfirmation {
  origin: string;
  accessKind: AccessKind;
  bindingRevision: number;
}

export function isOriginUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  return (
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.username === "" &&
    url.password === "" &&
    url.pathname === "/" &&
    url.search === "" &&
    url.hash === ""
  );
}

export const OriginUrlSchema = z
  .string()
  .max(2048)
  .refine(isOriginUrl, "must be an http(s) origin without path, query or credentials");

const HostSchema = z.string().min(1).max(255);
const PortSchema = z.int().min(1).max(65535);

/** Complete runtime server settings. */
export const ServerConfigSchema = z.strictObject({
  host: HostSchema,
  port: PortSchema,
});

/** Config-file form where only explicitly supplied access fields are required. */
export const ServerConfigFileSchema = z.strictObject({
  host: HostSchema.default("127.0.0.1"),
  port: PortSchema.default(3210),
});

export const LoggingConfigSchema = z.strictObject({
  level: LogLevelSchema,
  retentionDays: z.int().min(1).max(3650),
});

export const UpdatesConfigSchema = z.strictObject({
  channel: UpdateChannelSchema,
  autoCheck: z.boolean(),
  autoInstall: z.boolean(),
});

export const PreviewConfigSchema = z.strictObject({
  enabled: z.boolean().default(true),
  port: z.number().int().min(1).max(65535).default(3211),
});

const DEFAULT_PREVIEW_CONFIG = PreviewConfigSchema.parse({});

export const CleanupRetentionSchema = z.strictObject({
  events: z.number().int().min(1).max(3650).default(90),
  turns: z.number().int().min(1).max(3650).default(180),
  summaries: z.number().int().min(1).max(3650).default(90),
});

/**
 * Retention cleanup is opt-in (ADR-058 decision 4): disabled by default and
 * dry-run only until a human turns it on.
 */
export const CleanupConfigSchema = z.strictObject({
  enabled: z.boolean().default(false),
  /** Remove the session row as well; default keeps history entries visible. */
  deleteSessions: z.boolean().default(false),
  keepPinned: z.boolean().default(true),
  retentionDays: CleanupRetentionSchema.default({ events: 90, turns: 180, summaries: 90 }),
  /** Hard size budget in bytes; 0 disables the check. */
  maxBytes: z.number().int().min(0).default(0),
});

export const DEFAULT_CLEANUP_CONFIG = CleanupConfigSchema.parse({});

export const AgentMemoryConfigSchema = z.strictObject({
  enabled: z.boolean().default(true),
});

export const AgentConfigSchema = z.strictObject({
  memory: AgentMemoryConfigSchema.default({ enabled: true }),
});

export const AttachmentOcrConfigSchema = z.strictObject({
  /** `auto-local` never sends documents to a provider; `vision` needs a connection. */
  mode: z.enum(["off", "auto-local", "vision"]).default("auto-local"),
  maxPagesPerTurn: z.number().int().min(1).max(200).default(20),
  visionConnectionId: z.string().min(1).max(128).nullable().default(null),
});

export const AttachmentsConfigSchema = z.strictObject({
  enabled: z.boolean().default(true),
  maxFileBytes: z
    .number()
    .int()
    .min(1)
    .max(100 * 1024 * 1024)
    .default(20 * 1024 * 1024),
  maxFilesPerTurn: z.number().int().min(1).max(32).default(8),
  maxFilesPerSession: z.number().int().min(1).max(2_000).default(200),
  maxExtractedChars: z.number().int().min(1_000).max(2_000_000).default(200_000),
  maxPdfPages: z.number().int().min(1).max(5_000).default(400),
  inlineTokensPerFile: z.number().int().min(256).max(128_000).default(8_000),
  inlineContextRatio: z.number().min(0.01).max(0.8).default(0.15),
  extractionTimeoutMs: z.number().int().min(1_000).max(600_000).default(60_000),
  ocr: AttachmentOcrConfigSchema.default({
    mode: "auto-local",
    maxPagesPerTurn: 20,
    visionConnectionId: null,
  }),
});

export const DEFAULT_ATTACHMENTS_CONFIG = AttachmentsConfigSchema.parse({});

const DEFAULT_AGENT_CONFIG = AgentConfigSchema.parse({});

export const DEFAULT_SERVER_CONFIG = { host: "127.0.0.1", port: 3210 } as const;
export const DEFAULT_LOGGING_CONFIG = { level: "info", retentionDays: 14 } as const;
export const DEFAULT_UPDATES_CONFIG = {
  channel: "stable",
  autoCheck: true,
  autoInstall: false,
} as const;

/**
 * Disk config accepts omitted defaultable sections. The removed access keys
 * (server.publicUrl, server.trustedProxies, auth, webauthn) are rejected before
 * this schema so callers get an actionable replacement example.
 */
export const ConfigFileSchema = z.strictObject({
  version: z.literal(1).default(1),
  server: ServerConfigFileSchema.default({
    host: DEFAULT_SERVER_CONFIG.host,
    port: DEFAULT_SERVER_CONFIG.port,
  }),
  logging: LoggingConfigSchema.default({
    level: DEFAULT_LOGGING_CONFIG.level,
    retentionDays: DEFAULT_LOGGING_CONFIG.retentionDays,
  }),
  updates: UpdatesConfigSchema.default({
    channel: DEFAULT_UPDATES_CONFIG.channel,
    autoCheck: DEFAULT_UPDATES_CONFIG.autoCheck,
    autoInstall: DEFAULT_UPDATES_CONFIG.autoInstall,
  }),
  preview: PreviewConfigSchema.default(DEFAULT_PREVIEW_CONFIG),
  cleanup: CleanupConfigSchema.default(DEFAULT_CLEANUP_CONFIG),
  agent: AgentConfigSchema.default(DEFAULT_AGENT_CONFIG),
  attachments: AttachmentsConfigSchema.default(DEFAULT_ATTACHMENTS_CONFIG),
});

/** Complete runtime configuration with every defaultable section resolved. */
export const AppConfigSchema = z.strictObject({
  version: z.literal(1),
  server: ServerConfigSchema,
  logging: LoggingConfigSchema,
  updates: UpdatesConfigSchema,
  preview: PreviewConfigSchema,
  cleanup: CleanupConfigSchema,
  agent: AgentConfigSchema,
  attachments: AttachmentsConfigSchema,
});

export type ServerConfig = z.infer<typeof ServerConfigSchema>;
export type LogLevel = z.infer<typeof LogLevelSchema>;
export type LoggingConfig = z.infer<typeof LoggingConfigSchema>;
export type UpdateChannel = z.infer<typeof UpdateChannelSchema>;
export type UpdatesConfig = z.infer<typeof UpdatesConfigSchema>;
export type PreviewConfig = z.infer<typeof PreviewConfigSchema>;
export type CleanupConfig = z.infer<typeof CleanupConfigSchema>;
export type AgentConfig = z.infer<typeof AgentConfigSchema>;
export type AttachmentsConfig = z.infer<typeof AttachmentsConfigSchema>;
export type ConfigFile = z.infer<typeof ConfigFileSchema>;
export type AppConfig = z.infer<typeof AppConfigSchema>;

export const DEFAULT_APP_CONFIG: AppConfig = {
  version: 1,
  server: { ...DEFAULT_SERVER_CONFIG },
  logging: { ...DEFAULT_LOGGING_CONFIG },
  updates: { ...DEFAULT_UPDATES_CONFIG },
  preview: DEFAULT_PREVIEW_CONFIG,
  cleanup: DEFAULT_CLEANUP_CONFIG,
  agent: DEFAULT_AGENT_CONFIG,
  attachments: DEFAULT_ATTACHMENTS_CONFIG,
};

export function localBrowserUrl(host: string, port: number): string {
  const normalized = host.trim().toLowerCase();
  const displayHost =
    normalized === "127.0.0.1" ||
    normalized === "localhost" ||
    normalized === "0.0.0.0" ||
    normalized === "::" ||
    normalized === "::1" ||
    normalized === "[::1]" ||
    normalized === "::ffff:127.0.0.1"
      ? "localhost"
      : normalized.includes(":")
        ? `[${normalized.replace(/^\[|\]$/g, "")}]`
        : normalized;
  // URL origin serialization omits the default HTTP port and lowercases hosts.
  return new URL(`http://${displayHost}:${port}`).origin;
}

export function serializeConfig(config: AppConfig): string {
  return `${JSON.stringify(AppConfigSchema.parse(config), null, 2)}\n`;
}

export type WebAuthnDisabledReason =
  | "rp_id_is_ip"
  | "remote_http"
  | "unconfirmed_origin"
  | "disabled_origin";

export interface WebAuthnRuntime {
  enabled: boolean;
  origin: string;
  rpId: string;
  rpName: string;
  reason: WebAuthnDisabledReason | null;
}

export function isIpHostname(hostname: string): boolean {
  const host = hostname.replace(/^\[/, "").replace(/\]$/, "");

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return true;
  }

  return host.includes(":") && /^[0-9a-f:]+$/i.test(host);
}

/** Default localhost Passkey runtime; remote entries derive their own RP. */
export function deriveWebAuthn(
  server: Pick<ServerConfig, "port">,
  rpName: string = WEBAUTHN_RP_NAME,
): WebAuthnRuntime {
  return {
    enabled: true,
    origin: new URL(`http://localhost:${server.port}`).origin,
    rpId: "localhost",
    rpName,
    reason: null,
  };
}
