import { isIpHostname, isOriginUrl } from "@larness/shared";
import { asc, eq, sql } from "drizzle-orm";
import type { DbExecutor } from "../client.js";
import { accessOrigins } from "../schema.js";

export type AccessOriginErrorCode = "CONFLICT" | "VALIDATION_ERROR" | "CORRUPT";

export class AccessOriginError extends Error {
  readonly code: AccessOriginErrorCode;

  constructor(code: AccessOriginErrorCode, message: string) {
    super(message);
    this.name = "AccessOriginError";
    this.code = code;
  }
}

export interface AccessOrigin {
  origin: string;
  enabled: boolean;
  revision: number;
  createdAt: number;
  updatedAt: number;
}

export interface CreateAccessOriginInput {
  origin: string;
  enabled?: boolean;
  now?: number;
}

export interface SetAccessOriginEnabledInput {
  origin: string;
  enabled: boolean;
  expectedRevision: number;
  now?: number;
}

export interface OriginBindingState {
  registered: boolean;
  enabled: boolean;
  revision: number;
}

/** Canonical external HTTPS domain origin: lowercase host, no path, port or credentials. */
export function normalizeExternalOrigin(origin: string): string {
  if (typeof origin !== "string" || !isOriginUrl(origin)) {
    throw new AccessOriginError(
      "VALIDATION_ERROR",
      "external origin must be an https origin without path, query or credentials",
    );
  }
  const url = new URL(origin);
  if (
    url.protocol !== "https:" ||
    url.origin !== origin ||
    url.username !== "" ||
    url.password !== "" ||
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new AccessOriginError(
      "VALIDATION_ERROR",
      "external origin must be an https origin without path, query or credentials",
    );
  }
  if (url.hostname === "localhost" || isIpHostname(url.hostname)) {
    throw new AccessOriginError("VALIDATION_ERROR", "external origin must be an HTTPS domain");
  }
  return url.origin;
}

interface RawOriginRow {
  origin: unknown;
  enabled: unknown;
  revision: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}

function validateStoredRow(row: RawOriginRow): AccessOrigin {
  const corrupt = () => new AccessOriginError("CORRUPT", "access origin metadata is corrupt");
  if (typeof row.origin !== "string") throw corrupt();
  try {
    const normalized = normalizeExternalOrigin(row.origin);
    if (normalized !== row.origin) throw corrupt();
  } catch (error) {
    if (error instanceof AccessOriginError && error.code === "CORRUPT") throw error;
    throw corrupt();
  }
  if (row.enabled !== 0 && row.enabled !== 1) throw corrupt();
  if (
    typeof row.revision !== "number" ||
    !Number.isSafeInteger(row.revision) ||
    row.revision <= 0 ||
    row.revision >= Number.MAX_SAFE_INTEGER
  ) {
    throw corrupt();
  }
  if (typeof row.createdAt !== "number" || typeof row.updatedAt !== "number") throw corrupt();
  return {
    origin: row.origin,
    enabled: row.enabled === 1,
    revision: row.revision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const rawRowSelection = {
  origin: accessOrigins.origin,
  enabled: sql<unknown>`${accessOrigins.enabled}`,
  revision: sql<unknown>`${accessOrigins.revision}`,
  createdAt: sql<unknown>`${accessOrigins.createdAt}`,
  updatedAt: sql<unknown>`${accessOrigins.updatedAt}`,
};

export function listAccessOrigins(db: DbExecutor): AccessOrigin[] {
  const rows = db
    .select(rawRowSelection)
    .from(accessOrigins)
    .orderBy(asc(accessOrigins.origin))
    .all() as RawOriginRow[];
  return rows.map(validateStoredRow);
}

export function getAccessOrigin(db: DbExecutor, origin: string): AccessOrigin | null {
  const normalized = normalizeExternalOrigin(origin);
  return listAccessOrigins(db).find((row) => row.origin === normalized) ?? null;
}

export function getOriginBindingState(db: DbExecutor, origin: string): OriginBindingState {
  const row = getAccessOrigin(db, origin);
  return {
    registered: row !== null,
    enabled: row?.enabled ?? false,
    revision: row?.revision ?? 0,
  };
}

export function getEnabledAccessOrigins(db: DbExecutor): string[] {
  return listAccessOrigins(db)
    .filter((row) => row.enabled)
    .map((row) => row.origin);
}

export function createAccessOrigin(db: DbExecutor, input: CreateAccessOriginInput): AccessOrigin {
  const origin = normalizeExternalOrigin(input.origin);
  // Validate existing storage first so corrupt rows fail closed before a write.
  listAccessOrigins(db);
  const now = input.now ?? Date.now();
  const enabled = input.enabled ?? true;
  const row: AccessOrigin = {
    origin,
    enabled,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
  try {
    db.insert(accessOrigins)
      .values({
        origin: row.origin,
        enabled: row.enabled,
        revision: row.revision,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })
      .run();
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? "";
    if (code.includes("CONSTRAINT")) {
      throw new AccessOriginError("CONFLICT", "access origin is already registered");
    }
    throw error;
  }
  return row;
}

export function setAccessOriginEnabled(
  db: DbExecutor,
  input: SetAccessOriginEnabledInput,
): AccessOrigin {
  const origin = normalizeExternalOrigin(input.origin);
  if (
    typeof input.expectedRevision !== "number" ||
    !Number.isSafeInteger(input.expectedRevision) ||
    input.expectedRevision < 0
  ) {
    throw new AccessOriginError(
      "VALIDATION_ERROR",
      "expectedRevision must be a non-negative integer",
    );
  }
  const current = getAccessOrigin(db, origin);
  if (current === null) {
    throw new AccessOriginError("CONFLICT", "access origin is not registered");
  }
  if (current.revision !== input.expectedRevision) {
    throw new AccessOriginError("CONFLICT", "access origin revision conflict");
  }
  if (current.revision >= Number.MAX_SAFE_INTEGER - 1) {
    throw new AccessOriginError("CORRUPT", "access origin revision overflow");
  }
  const now = input.now ?? Date.now();
  const next: AccessOrigin = {
    ...current,
    enabled: input.enabled,
    revision: current.revision + 1,
    updatedAt: now,
  };
  db.update(accessOrigins)
    .set({ enabled: next.enabled, revision: next.revision, updatedAt: now })
    .where(eq(accessOrigins.origin, origin))
    .run();
  return next;
}
