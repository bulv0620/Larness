import { isOriginUrl } from "@larness/shared";
import type { DbExecutor } from "../client.js";
import { deleteMeta, getMeta, setMeta } from "./meta.js";

export const ACCESS_EXTERNAL_ORIGIN_KEY = "access_external_origin";
export const ACCESS_BINDING_REVISION_KEY = "access_binding_revision";

export type AccessBindingErrorCode = "CONFLICT" | "VALIDATION_ERROR" | "CORRUPT";

export class AccessBindingError extends Error {
  readonly code: AccessBindingErrorCode;

  constructor(code: AccessBindingErrorCode, message: string) {
    super(message);
    this.name = "AccessBindingError";
    this.code = code;
  }
}

export interface AccessBinding {
  externalOrigin: string | null;
  revision: number;
}

export interface SetAccessBindingInput {
  externalOrigin: string | null;
  expectedRevision: number;
  now?: number;
}

function normalizeExternalOrigin(origin: string | null): string | null {
  if (origin === null) return null;
  if (!isOriginUrl(origin)) {
    throw new AccessBindingError(
      "VALIDATION_ERROR",
      "external origin must be an https origin without path, query or credentials",
    );
  }
  const url = new URL(origin);
  if (url.protocol !== "https:" || url.origin !== origin) {
    throw new AccessBindingError(
      "VALIDATION_ERROR",
      "external origin must be an https origin without path, query or credentials",
    );
  }
  return url.origin;
}

export function getAccessBinding(db: DbExecutor): AccessBinding {
  const rawRevision = getMeta(db, ACCESS_BINDING_REVISION_KEY);
  let revision = 0;
  if (rawRevision !== null) {
    if (!/^(0|[1-9][0-9]*)$/.test(rawRevision)) {
      throw new AccessBindingError("CORRUPT", "access binding revision metadata is corrupt");
    }
    revision = Number(rawRevision);
    if (!Number.isSafeInteger(revision)) {
      throw new AccessBindingError("CORRUPT", "access binding revision metadata is corrupt");
    }
  }

  const rawOrigin = getMeta(db, ACCESS_EXTERNAL_ORIGIN_KEY);
  let externalOrigin: string | null = null;
  if (rawOrigin !== null) {
    try {
      externalOrigin = normalizeExternalOrigin(rawOrigin);
    } catch {
      throw new AccessBindingError("CORRUPT", "access binding origin metadata is corrupt");
    }
    if (externalOrigin === null) {
      throw new AccessBindingError("CORRUPT", "access binding origin metadata is corrupt");
    }
    if (revision === 0) {
      throw new AccessBindingError("CORRUPT", "access binding revision metadata is corrupt");
    }
  }

  return { externalOrigin, revision };
}

export function setAccessBinding(db: DbExecutor, input: SetAccessBindingInput): AccessBinding {
  const normalized = normalizeExternalOrigin(input.externalOrigin);
  if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) {
    throw new AccessBindingError(
      "VALIDATION_ERROR",
      "expectedRevision must be a non-negative integer",
    );
  }

  const current = getAccessBinding(db);
  if (current.revision !== input.expectedRevision) {
    throw new AccessBindingError("CONFLICT", "access binding revision conflict");
  }
  if (current.revision >= Number.MAX_SAFE_INTEGER) {
    throw new AccessBindingError("CORRUPT", "access binding revision overflow");
  }

  const nextRevision = current.revision + 1;
  const now = input.now ?? Date.now();
  if (normalized === null) {
    deleteMeta(db, ACCESS_EXTERNAL_ORIGIN_KEY);
  } else {
    setMeta(db, ACCESS_EXTERNAL_ORIGIN_KEY, normalized, now);
  }
  setMeta(db, ACCESS_BINDING_REVISION_KEY, String(nextRevision), now);
  return { externalOrigin: normalized, revision: nextRevision };
}
