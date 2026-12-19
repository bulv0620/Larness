import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isOriginUrl } from "@larness/shared";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { Database, OpenedDatabase } from "./client.js";

const SERVER_PACKAGE_NAME = "@larness/server";

export function findServerRoot(startDirectory: string): string {
  let directory = startDirectory;

  for (;;) {
    const packageFile = path.join(directory, "package.json");

    if (existsSync(packageFile)) {
      try {
        const parsed = JSON.parse(readFileSync(packageFile, "utf8")) as { name?: unknown };
        if (parsed.name === SERVER_PACKAGE_NAME) {
          return directory;
        }
      } catch {
        // Keep walking up from an unreadable package.json.
      }
    }

    const parent = path.dirname(directory);

    if (parent === directory) {
      throw new Error(`cannot locate the ${SERVER_PACKAGE_NAME} package root`);
    }

    directory = parent;
  }
}

export function migrationsDirectory(): string {
  const here = fileURLToPath(new URL(".", import.meta.url));
  return path.join(findServerRoot(here), "drizzle");
}

export class AccessMigrationError extends Error {
  readonly code = "CORRUPT";

  constructor(message: string) {
    super(message);
    this.name = "AccessMigrationError";
  }
}

function hasTable(sqlite: OpenedDatabase["sqlite"], name: string): boolean {
  return (
    sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !==
    undefined
  );
}

/**
 * Validate pre-0041 single-origin metadata before running 0041 so corrupt
 * records fail closed without changing the database or fabricating origins.
 */
export function validateLegacyAccessBindingForMigration(sqlite: OpenedDatabase["sqlite"]): void {
  if (hasTable(sqlite, "access_origins") || !hasTable(sqlite, "app_meta")) {
    return;
  }
  const rows = sqlite
    .prepare("SELECT key, value FROM app_meta WHERE key IN (?, ?)")
    .all("access_external_origin", "access_binding_revision") as {
    key: string;
    value: string;
  }[];
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const rawOrigin = values.get("access_external_origin");
  const rawRevision = values.get("access_binding_revision");
  if (rawOrigin === undefined && rawRevision === undefined) {
    return;
  }

  let revision = 0;
  if (rawRevision !== undefined) {
    if (!/^(0|[1-9][0-9]*)$/.test(rawRevision) || !Number.isSafeInteger(Number(rawRevision))) {
      throw new AccessMigrationError("access binding revision metadata is corrupt");
    }
    revision = Number(rawRevision);
  }
  if (rawOrigin !== undefined) {
    if (rawRevision === undefined) {
      throw new AccessMigrationError("access binding revision metadata is corrupt");
    }
    if (!isOriginUrl(rawOrigin)) {
      throw new AccessMigrationError("access binding origin metadata is corrupt");
    }
    const url = new URL(rawOrigin);
    if (url.protocol !== "https:" || url.origin !== rawOrigin) {
      throw new AccessMigrationError("access binding origin metadata is corrupt");
    }
    if (revision <= 0) {
      throw new AccessMigrationError("access binding revision metadata is corrupt");
    }
  }
}

export function runMigrations(db: Database, folder = migrationsDirectory()): void {
  if (!existsSync(path.join(folder, "meta", "_journal.json"))) {
    throw new Error(`migration directory is invalid or empty: ${folder}`);
  }

  validateLegacyAccessBindingForMigration(db.$client);
  migrate(db, { migrationsFolder: folder });
}

export function appliedMigrationCount(sqlite: OpenedDatabase["sqlite"]): number {
  const table = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'",
    )
    .get();

  if (table === undefined) {
    return 0;
  }

  const row = sqlite.prepare("SELECT count(*) AS count FROM __drizzle_migrations").get() as
    | { count: number }
    | undefined;

  return row?.count ?? 0;
}

export function expectedMigrationCount(folder = migrationsDirectory()): number {
  const journalFile = path.join(folder, "meta", "_journal.json");

  try {
    const journal = JSON.parse(readFileSync(journalFile, "utf8")) as { entries?: unknown[] };
    return journal.entries?.length ?? 0;
  } catch {
    return 0;
  }
}

export function quickCheck(sqlite: OpenedDatabase["sqlite"]): boolean {
  return sqlite.pragma("quick_check", { simple: true }) === "ok";
}
