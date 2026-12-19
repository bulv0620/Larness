import { and, desc, eq, isNull } from "drizzle-orm";
import type { DbExecutor } from "../client.js";
import { newId } from "../ids.js";
import { trustedDevices, type WebAuthnCredentialRow, webauthnCredentials } from "../schema.js";

export interface CreateWebAuthnCredentialInput {
  deviceId: string;
  credentialId: string;
  publicKey: string;
  createdAt: number;
  counter?: number;
  transportsJson?: string;
  rpId?: string | null;
  aaguid?: string;
  backupEligible?: boolean;
  backupState?: boolean;
}

export function createWebAuthnCredential(
  db: DbExecutor,
  input: CreateWebAuthnCredentialInput,
): WebAuthnCredentialRow {
  const row: WebAuthnCredentialRow = {
    id: newId("cred"),
    deviceId: input.deviceId,
    credentialId: input.credentialId,
    publicKey: input.publicKey,
    rpId: input.rpId ?? null,
    counter: input.counter ?? 0,
    transportsJson: input.transportsJson ?? "[]",
    aaguid: input.aaguid ?? null,
    backupEligible: input.backupEligible ?? false,
    backupState: input.backupState ?? false,
    createdAt: input.createdAt,
    lastUsedAt: null,
    revokedAt: null,
  };

  db.insert(webauthnCredentials).values(row).run();

  return row;
}

export function getCredentialByCredentialId(
  db: DbExecutor,
  credentialId: string,
): WebAuthnCredentialRow | null {
  return (
    db
      .select()
      .from(webauthnCredentials)
      .where(eq(webauthnCredentials.credentialId, credentialId))
      .get() ?? null
  );
}

/** Looks up a credential by its local internal record id, never the WebAuthn credential id. */
export function getCredentialRecordById(
  db: DbExecutor,
  recordId: string,
): WebAuthnCredentialRow | null {
  return (
    db.select().from(webauthnCredentials).where(eq(webauthnCredentials.id, recordId)).get() ?? null
  );
}

export function listAllCredentials(db: DbExecutor): WebAuthnCredentialRow[] {
  return db.select().from(webauthnCredentials).orderBy(desc(webauthnCredentials.createdAt)).all();
}

function activeCredentialQuery(db: DbExecutor) {
  return db
    .select({ credential: webauthnCredentials })
    .from(webauthnCredentials)
    .innerJoin(trustedDevices, eq(webauthnCredentials.deviceId, trustedDevices.id));
}

const ACTIVE_CREDENTIAL_FILTER = and(
  isNull(webauthnCredentials.revokedAt),
  isNull(trustedDevices.revokedAt),
);

export function listActiveCredentials(db: DbExecutor): WebAuthnCredentialRow[] {
  return activeCredentialQuery(db)
    .where(ACTIVE_CREDENTIAL_FILTER)
    .all()
    .map((row) => row.credential);
}

export function getActiveCredentialByDevice(
  db: DbExecutor,
  deviceId: string,
): WebAuthnCredentialRow | null {
  return (
    activeCredentialQuery(db)
      .where(and(ACTIVE_CREDENTIAL_FILTER, eq(webauthnCredentials.deviceId, deviceId)))
      .orderBy(desc(webauthnCredentials.createdAt))
      .get()?.credential ?? null
  );
}

export function updateCredentialUsage(
  db: DbExecutor,
  id: string,
  input: {
    counter: number;
    lastUsedAt: number;
    backupEligible: boolean;
    backupState: boolean;
  },
): void {
  db.update(webauthnCredentials)
    .set({
      counter: input.counter,
      lastUsedAt: input.lastUsedAt,
      backupEligible: input.backupEligible,
      backupState: input.backupState,
    })
    .where(eq(webauthnCredentials.id, id))
    .run();
}

export function listCredentialsByDevice(db: DbExecutor, deviceId: string): WebAuthnCredentialRow[] {
  return db
    .select()
    .from(webauthnCredentials)
    .where(eq(webauthnCredentials.deviceId, deviceId))
    .all();
}

export function updateCredentialCounter(
  db: DbExecutor,
  id: string,
  counter: number,
  lastUsedAt = Date.now(),
): void {
  db.update(webauthnCredentials)
    .set({ counter, lastUsedAt })
    .where(eq(webauthnCredentials.id, id))
    .run();
}

export function revokeCredential(db: DbExecutor, id: string, now = Date.now()): boolean {
  return (
    db
      .update(webauthnCredentials)
      .set({ revokedAt: now })
      .where(and(eq(webauthnCredentials.id, id), isNull(webauthnCredentials.revokedAt)))
      .run().changes > 0
  );
}

export function listActiveCredentialsByRpId(db: DbExecutor, rpId: string): WebAuthnCredentialRow[] {
  return activeCredentialQuery(db)
    .where(and(ACTIVE_CREDENTIAL_FILTER, eq(webauthnCredentials.rpId, rpId)))
    .all()
    .map((row) => row.credential);
}

export function getActiveCredentialByCredentialIdAndRpId(
  db: DbExecutor,
  credentialId: string,
  rpId: string,
): WebAuthnCredentialRow | null {
  return (
    activeCredentialQuery(db)
      .where(
        and(
          ACTIVE_CREDENTIAL_FILTER,
          eq(webauthnCredentials.credentialId, credentialId),
          eq(webauthnCredentials.rpId, rpId),
        ),
      )
      .get()?.credential ?? null
  );
}

export function getActiveCredentialByDeviceAndRpId(
  db: DbExecutor,
  deviceId: string,
  rpId: string,
): WebAuthnCredentialRow | null {
  return (
    activeCredentialQuery(db)
      .where(
        and(
          ACTIVE_CREDENTIAL_FILTER,
          eq(webauthnCredentials.deviceId, deviceId),
          eq(webauthnCredentials.rpId, rpId),
        ),
      )
      .orderBy(desc(webauthnCredentials.createdAt))
      .get()?.credential ?? null
  );
}
