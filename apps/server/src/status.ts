import path from "node:path";
import { localBrowserUrl, type WebAuthnRuntime } from "@larness/shared";
import { loadConfig } from "./bootstrap/config.js";
import { inspectInstanceLock } from "./bootstrap/lock.js";
import { inspectAccessBinding, inspectDatabase } from "./db/inspect.js";
import { findMainLogFile } from "./log-files.js";
import type { BarrierReason } from "./modules/locks/barriers.js";
import { resolveDataDir } from "./platform/paths.js";
import { SERVER_VERSION } from "./version.js";

export interface StatusReport {
  version: string;
  initialized: boolean;
  running: boolean;
  pid: number | null;
  uptimeMs: number | null;
  listen: { host: string; port: number };
  db: { ok: boolean; schemaVersion: number; detail: string } | null;
  ipc: { ok: boolean; clients: number; detail: string } | null;
  sessions: { online: number; pendingPairings: number };
  browserUrl: string;
  externalOrigin: string | null;
  bindingRevision: number;
  webauthn: {
    enabled: boolean;
    rpId: string;
    origin: string;
    reason: WebAuthnRuntime["reason"];
  };
  warnings: string[];
  dataDir: string;
  mode: "foreground" | "background" | "unknown" | null;
  dev: boolean;
  logPath: string | null;
  daemonLogPath: string | null;
  formalServices: { managedSeparately: true; note: string };
  /** Present when the database has resource tables; omitted on old servers. */
  resourceBarriers?: ResourceBarrierSummary;
}

/** Read-only summary of durable write barriers; computed by the CLI only. */
export interface ResourceBarrierItem {
  id: string;
  type: "operation" | "lock";
  kind: string;
  status: string;
  reason: BarrierReason;
  pid: number | null;
  rootRealPath: string | null;
}

export interface ResourceBarrierSummary {
  items: ResourceBarrierItem[];
  retained: number;
  settleable: number;
}

const FORMAL_SERVICES_NOTE =
  "PM2 services run separately; larness stop does not stop or restart them";

export interface CollectStatusOptions {
  dataDir?: string;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
}

export async function collectStatus(options: CollectStatusOptions = {}): Promise<StatusReport> {
  const env = options.env ?? process.env;
  const dataDir = options.dataDir ?? resolveDataDir(env);
  const now = options.now ?? Date.now;
  const loaded = await loadConfig({ dataDir, env });
  const lock = await inspectInstanceLock(dataDir);
  const database = inspectDatabase(path.join(dataDir, "larness.db"));
  const mainLog = await findMainLogFile(dataDir);
  const running = lock?.alive === true;
  const record = lock?.record ?? null;
  const warnings: string[] = [];

  if (loaded.source === "defaults") {
    warnings.push("config.json is missing; the workspace is not initialized");
  }

  const binding = inspectAccessBinding(path.join(dataDir, "larness.db"));
  if (binding !== null && !binding.ok) {
    warnings.push(binding.detail);
  }

  if (lock !== null && !running) {
    warnings.push(
      record
        ? `stale lock file from pid ${record.pid}; it will be replaced on the next start`
        : "lock file is unreadable; verify no server is running before removing it",
    );
  }

  if (!running) {
    warnings.push("server is not running");
  }

  if (database === null) {
    warnings.push("database is not initialized; start the server to run migrations");
  } else if (!database.ok) {
    warnings.push(`database check failed: ${database.detail}`);
  }

  return {
    version: SERVER_VERSION,
    initialized: database?.initialized ?? false,
    running,
    pid: running ? (record?.pid ?? null) : null,
    uptimeMs: running && record ? Math.max(0, now() - record.startedAt) : null,
    listen: {
      host: loaded.config.server.host,
      port: loaded.config.server.port,
    },
    db: database,
    ipc: null,
    sessions: { online: 0, pendingPairings: 0 },
    browserUrl: localBrowserUrl(loaded.config.server.host, loaded.config.server.port),
    externalOrigin: binding?.ok === true ? binding.externalOrigin : null,
    bindingRevision: binding?.ok === true ? binding.revision : 0,
    webauthn: {
      enabled: loaded.webAuthn.enabled,
      rpId: loaded.webAuthn.rpId,
      origin: loaded.webAuthn.origin,
      reason: loaded.webAuthn.reason,
    },
    warnings,
    dataDir,
    mode: running ? (record?.mode ?? "unknown") : null,
    dev: running && record?.dev === true,
    logPath: mainLog,
    daemonLogPath:
      running && record?.mode === "background" ? path.join(dataDir, "logs", "daemon.log") : null,
    formalServices: { managedSeparately: true, note: FORMAL_SERVICES_NOTE },
  };
}
