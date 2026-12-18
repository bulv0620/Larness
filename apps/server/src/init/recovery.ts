import { randomUUID } from "node:crypto";
import { closeSync, fsyncSync, openSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { type AppConfig, AppConfigSchema, serializeConfig } from "@larness/shared";
import { z } from "zod";
import { configFilePath } from "../bootstrap/config.js";
import type { Database } from "../db/client.js";
import { deleteMeta, getMeta } from "../db/repositories/meta.js";

export const INIT_PENDING_VERSION = 2;

export const InitPendingSchema = z.strictObject({
  version: z.literal(INIT_PENDING_VERSION),
  config: AppConfigSchema,
});

export type InitPending = z.infer<typeof InitPendingSchema>;

export function parseInitPending(raw: string): InitPending {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("invalid initialization recovery record; restore the database backup");
  }

  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (value as { version?: unknown }).version === 1
  ) {
    throw new Error(
      "legacy initialization recovery record (version 1); complete recovery with the previous version of Larness",
    );
  }

  const parsed = InitPendingSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error("invalid initialization recovery record; restore the database backup");
  }

  return parsed.data;
}

export function serializeInitPending(config: AppConfig): string {
  return JSON.stringify({
    version: INIT_PENDING_VERSION,
    config: AppConfigSchema.parse(config),
  });
}

// The intent is committed together with auth settings and audit. A failed DB
// transaction never replaces the old file; a committed intent is replayable.
export function recoverInitialization(db: Database, dataDir: string): boolean {
  const raw = getMeta(db, "init_pending");
  if (raw === null) return false;
  const pending = parseInitPending(raw);

  const target = configFilePath(dataDir);
  const temporary = `${target}.tmp-${randomUUID()}`;
  try {
    const fd = openSync(temporary, "wx", 0o600);
    try {
      writeFileSync(fd, serializeConfig(pending.config));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temporary, target);
    // Make the rename durable before forgetting the recovery intent on POSIX.
    if (process.platform !== "win32") {
      const directory = openSync(dataDir, "r");
      try {
        fsyncSync(directory);
      } finally {
        closeSync(directory);
      }
    }
    deleteMeta(db, "init_pending");
    return true;
  } finally {
    rmSync(temporary, { force: true });
  }
}
