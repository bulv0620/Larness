import { existsSync } from "node:fs";
import { isOriginUrl } from "@larness/shared";
import BetterSqlite3 from "better-sqlite3";
import { parseInitPending } from "../init/recovery.js";
import { appliedMigrationCount, quickCheck } from "./migrate.js";

export interface DatabaseInspection {
  ok: boolean;
  schemaVersion: number;
  initialized: boolean;
  detail: string;
}

function hasAuthSettings(sqlite: BetterSqlite3.Database): boolean {
  try {
    const row = sqlite.prepare("SELECT count(*) AS count FROM auth_settings").get() as
      | { count: number }
      | undefined;
    const pending = sqlite.prepare("SELECT value FROM app_meta WHERE key = ?").get("init_pending");
    return (row?.count ?? 0) > 0 && pending === undefined;
  } catch {
    return false;
  }
}

export function inspectDatabase(file: string): DatabaseInspection | null {
  if (!existsSync(file)) {
    return null;
  }

  let sqlite: BetterSqlite3.Database | null = null;

  try {
    sqlite = new BetterSqlite3(file, { readonly: true, fileMustExist: true });
    const schemaVersion = appliedMigrationCount(sqlite);
    const ok = quickCheck(sqlite);
    const initialized = hasAuthSettings(sqlite);

    return {
      ok,
      schemaVersion,
      initialized,
      detail: ok ? "quick_check ok" : "quick_check failed",
    };
  } catch (error) {
    return {
      ok: false,
      schemaVersion: 0,
      initialized: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  } finally {
    sqlite?.close();
  }
}

// Read-only planning for the supervisor. Only the locked server publishes it.
export function inspectPendingInitialization(file: string) {
  if (!existsSync(file)) return null;
  const sqlite = new BetterSqlite3(file, { readonly: true, fileMustExist: true });
  try {
    if (
      !sqlite
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'app_meta'")
        .get()
    )
      return null;
    const row = sqlite.prepare("SELECT value FROM app_meta WHERE key = ?").get("init_pending") as
      | { value: string }
      | undefined;
    if (!row) return null;
    return parseInitPending(row.value).config;
  } finally {
    sqlite.close();
  }
}

export interface AccessBindingInspection {
  ok: boolean;
  externalOrigin: string | null;
  revision: number;
  detail: string;
}

export function inspectAccessBinding(file: string): AccessBindingInspection | null {
  if (!existsSync(file)) return null;
  let sqlite: BetterSqlite3.Database | null = null;
  try {
    sqlite = new BetterSqlite3(file, { readonly: true, fileMustExist: true });
    if (
      !sqlite
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'app_meta'")
        .get()
    ) {
      return { ok: true, externalOrigin: null, revision: 0, detail: "not initialized" };
    }
    const rows = sqlite
      .prepare("SELECT key, value FROM app_meta WHERE key IN (?, ?)")
      .all("access_external_origin", "access_binding_revision") as {
      key: string;
      value: string;
    }[];
    const values = new Map(rows.map((row) => [row.key, row.value]));
    const rawRevision = values.get("access_binding_revision");
    let revision = 0;
    if (rawRevision !== undefined) {
      if (!/^(0|[1-9][0-9]*)$/.test(rawRevision) || !Number.isSafeInteger(Number(rawRevision))) {
        return {
          ok: false,
          externalOrigin: null,
          revision: 0,
          detail: "access binding revision metadata is corrupt",
        };
      }
      revision = Number(rawRevision);
    }
    const rawOrigin = values.get("access_external_origin");
    let externalOrigin: string | null = null;
    if (rawOrigin !== undefined) {
      if (!isOriginUrl(rawOrigin)) {
        return {
          ok: false,
          externalOrigin: null,
          revision,
          detail: "access binding origin metadata is corrupt",
        };
      }
      const url = new URL(rawOrigin);
      if (url.protocol !== "https:" || url.origin !== rawOrigin) {
        return {
          ok: false,
          externalOrigin: null,
          revision,
          detail: "access binding origin metadata is corrupt",
        };
      }
      externalOrigin = url.origin;
      if (revision === 0) {
        return {
          ok: false,
          externalOrigin: null,
          revision: 0,
          detail: "access binding revision metadata is corrupt",
        };
      }
    }
    return { ok: true, externalOrigin, revision, detail: "ok" };
  } catch {
    return {
      ok: false,
      externalOrigin: null,
      revision: 0,
      detail: "access binding metadata is unreadable",
    };
  } finally {
    sqlite?.close();
  }
}
