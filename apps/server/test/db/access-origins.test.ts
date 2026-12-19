import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import {
  AccessOriginError,
  createAccessOrigin,
  getAccessOrigin,
  getEnabledAccessOrigins,
  getOriginBindingState,
  listAccessOrigins,
  normalizeExternalOrigin,
  setAccessOriginEnabled,
} from "../../src/db/repositories/access-origins.js";
import { appendAudit, listRecentAudit } from "../../src/db/repositories/audit.js";
import {
  createBrowserSession,
  getSessionByTokenHash,
  listSessionsByOrigin,
  revokeSessionsByOrigin,
} from "../../src/db/repositories/browser-sessions.js";
import {
  createDeviceRequest,
  expireIncompleteRequestsByOrigin,
  getDeviceRequestById,
} from "../../src/db/repositories/device-requests.js";
import {
  createTrustedDevice,
  revokeTrustedDevice,
} from "../../src/db/repositories/trusted-devices.js";
import {
  createChallenge,
  getChallenge,
  invalidateChallengesByOrigin,
} from "../../src/db/repositories/webauthn-challenges.js";
import {
  createWebAuthnCredential,
  getActiveCredentialByCredentialIdAndRpId,
  getActiveCredentialByDeviceAndRpId,
  listActiveCredentialsByRpId,
  revokeCredential,
} from "../../src/db/repositories/webauthn-credentials.js";
import { immediateTransaction } from "../../src/db/transaction.js";
import { withTempDir } from "../helpers.js";

async function openMigrated(dir: string) {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);
  return opened;
}

describe("access origins persistence", () => {
  it("starts empty and persists independent per-origin state and revision", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        expect(listAccessOrigins(opened.db)).toEqual([]);
        expect(getEnabledAccessOrigins(opened.db)).toEqual([]);
        expect(getAccessOrigin(opened.db, "https://a.example.test")).toBeNull();
        expect(getOriginBindingState(opened.db, "https://a.example.test")).toEqual({
          registered: false,
          enabled: false,
          revision: 0,
        });

        const a = createAccessOrigin(opened.db, {
          origin: "https://a.example.test",
          now: 10,
        });
        expect(a).toEqual({
          origin: "https://a.example.test",
          enabled: true,
          revision: 1,
          createdAt: 10,
          updatedAt: 10,
        });
        const b = createAccessOrigin(opened.db, {
          origin: "https://b.example.test:8443",
          enabled: false,
          now: 20,
        });
        expect(b).toMatchObject({
          origin: "https://b.example.test:8443",
          enabled: false,
          revision: 1,
        });

        expect(getEnabledAccessOrigins(opened.db)).toEqual(["https://a.example.test"]);
        expect(getOriginBindingState(opened.db, "https://a.example.test")).toEqual({
          registered: true,
          enabled: true,
          revision: 1,
        });

        const disabledA = setAccessOriginEnabled(opened.db, {
          origin: "https://a.example.test",
          enabled: false,
          expectedRevision: 1,
          now: 30,
        });
        expect(disabledA).toMatchObject({ enabled: false, revision: 2, updatedAt: 30 });
        expect(getAccessOrigin(opened.db, "https://b.example.test:8443")?.revision).toBe(1);
        expect(getEnabledAccessOrigins(opened.db)).toEqual([]);

        const reenabledB = setAccessOriginEnabled(opened.db, {
          origin: "https://b.example.test:8443",
          enabled: true,
          expectedRevision: 1,
          now: 40,
        });
        expect(reenabledB.revision).toBe(2);
        expect(getAccessOrigin(opened.db, "https://a.example.test")).toMatchObject({
          enabled: false,
          revision: 2,
        });
        expect(getEnabledAccessOrigins(opened.db)).toEqual(["https://b.example.test:8443"]);
      } finally {
        opened.close();
      }
      const reopened = openDatabase(path.join(dir, "larness.db"));
      try {
        expect(listAccessOrigins(reopened.db)).toHaveLength(2);
      } finally {
        reopened.close();
      }
    });
  });

  it("rejects duplicates, stale revisions and unknown origins without overwriting state", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        createAccessOrigin(opened.db, { origin: "https://a.example.test", now: 10 });
        expect(() =>
          createAccessOrigin(opened.db, { origin: "https://a.example.test", now: 20 }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));

        expect(() =>
          setAccessOriginEnabled(opened.db, {
            origin: "https://a.example.test",
            enabled: false,
            expectedRevision: 0,
            now: 30,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));
        expect(
          setAccessOriginEnabled(opened.db, {
            origin: "https://a.example.test",
            enabled: false,
            expectedRevision: 1,
            now: 31,
          }),
        ).toMatchObject({ enabled: false, revision: 2 });

        expect(() =>
          setAccessOriginEnabled(opened.db, {
            origin: "https://missing.example.test",
            enabled: true,
            expectedRevision: 0,
            now: 40,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));

        expect(() => createAccessOrigin(opened.db, { origin: "http://a.example.test" })).toThrow(
          expect.objectContaining({ code: "VALIDATION_ERROR" }),
        );
        expect(() =>
          createAccessOrigin(opened.db, { origin: "https://a.example.test/path" }),
        ).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR" }));
        expect(() => createAccessOrigin(opened.db, { origin: "https://203.0.113.10" })).toThrow(
          expect.objectContaining({ code: "VALIDATION_ERROR" }),
        );
        expect(() => createAccessOrigin(opened.db, { origin: "https://localhost" })).toThrow(
          expect.objectContaining({ code: "VALIDATION_ERROR" }),
        );
        expect(normalizeExternalOrigin("https://a.example.test")).toBe("https://a.example.test");
        expect(getAccessOrigin(opened.db, "https://a.example.test")).toMatchObject({
          enabled: false,
          revision: 2,
        });
      } finally {
        opened.close();
      }
    });
  });

  it("allows only one of two concurrent first registrations", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        const results = await Promise.allSettled([
          Promise.resolve().then(() =>
            immediateTransaction(opened.db, (tx) =>
              createAccessOrigin(tx, { origin: "https://a.example.test", now: 10 }),
            ),
          ),
          Promise.resolve().then(() =>
            immediateTransaction(opened.db, (tx) =>
              createAccessOrigin(tx, { origin: "https://a.example.test", now: 11 }),
            ),
          ),
        ]);
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        const rejected = results.find((result) => result.status === "rejected");
        expect(rejected).toMatchObject({ reason: { code: "CONFLICT" } });
        expect(listAccessOrigins(opened.db)).toHaveLength(1);
      } finally {
        opened.close();
      }
    });
  });

  it("rolls back origin changes and audit together", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        expect(() =>
          immediateTransaction(opened.db, (tx) => {
            createAccessOrigin(tx, { origin: "https://a.example.test", now: 10 });
            appendAudit(tx, {
              action: "access.origin.changed",
              decision: "allow",
              resourceType: "access_origin",
              resourceId: "https://a.example.test",
              now: 10,
            });
            throw new Error("injected failure");
          }),
        ).toThrow(/injected failure/);
        expect(listAccessOrigins(opened.db)).toEqual([]);
        expect(listRecentAudit(opened.db)).toHaveLength(0);
      } finally {
        opened.close();
      }
    });
  });

  it.each([
    ["zero revision", "UPDATE access_origins SET revision = 0", true],
    ["negative revision", "UPDATE access_origins SET revision = -1", true],
    ["text revision", "UPDATE access_origins SET revision = 'bad'", true],
    ["invalid enabled flag", "UPDATE access_origins SET enabled = 2", true],
    ["invalid origin scheme", "UPDATE access_origins SET origin = 'http://a.example.test'", false],
    ["origin path", "UPDATE access_origins SET origin = 'https://a.example.test/path'", false],
  ])(
    "fails closed on corrupt stored origin rows (%s)",
    async (_label, sql, lookupByOriginalThrows) => {
      await withTempDir(async (dir) => {
        const opened = await openMigrated(dir);
        try {
          createAccessOrigin(opened.db, { origin: "https://a.example.test", now: 10 });
          opened.sqlite.pragma("ignore_check_constraints = ON");
          opened.sqlite.exec(sql);
          opened.sqlite.pragma("ignore_check_constraints = OFF");

          expect(() => listAccessOrigins(opened.db)).toThrow(/corrupt/i);
          expect(() => getEnabledAccessOrigins(opened.db)).toThrow(/corrupt/i);
          expect(() => getOriginBindingState(opened.db, "https://a.example.test")).toThrow(
            AccessOriginError,
          );
          if (lookupByOriginalThrows) {
            expect(() => getAccessOrigin(opened.db, "https://a.example.test")).toThrow(/corrupt/i);
            expect(() =>
              setAccessOriginEnabled(opened.db, {
                origin: "https://a.example.test",
                enabled: false,
                expectedRevision: 1,
                now: 20,
              }),
            ).toThrow(AccessOriginError);
          }
          // Does not rewrite the corrupt row.
          expect(opened.sqlite.prepare("SELECT count(*) AS n FROM access_origins").get()).toEqual({
            n: 1,
          });
        } finally {
          opened.close();
        }
      });
    },
  );
});

describe("entry-scoped authorization data", () => {
  it("stores access kind and binding revision on pairing requests", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        const request = createDeviceRequest(opened.db, {
          shortCode: "654321",
          pollTokenHash: "poll",
          clientOrigin: "http://192.168.1.10:3210",
          accessKind: "lan-http",
          bindingRevision: 3,
          createdAt: 1,
          expiresAt: 100,
        });
        expect(request).toMatchObject({ accessKind: "lan-http", bindingRevision: 3 });
        expect(getDeviceRequestById(opened.db, request.id)).toMatchObject({
          accessKind: "lan-http",
          bindingRevision: 3,
        });
      } finally {
        opened.close();
      }
    });
  });

  it("isolates sessions and challenges by origin and revokes old origin only", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        const a = createBrowserSession(opened.db, {
          tokenHash: "hash-a",
          kind: "passkey",
          origin: "https://a.example.test",
          createdAt: 1,
          expiresAt: 100,
        });
        const b = createBrowserSession(opened.db, {
          tokenHash: "hash-b",
          kind: "passkey",
          origin: "https://b.example.test",
          createdAt: 1,
          expiresAt: 100,
        });
        const local = createBrowserSession(opened.db, {
          tokenHash: "hash-local",
          kind: "passkey",
          origin: "http://localhost:3210",
          createdAt: 1,
          expiresAt: 100,
        });
        expect(a.origin).toBe("https://a.example.test");
        expect(
          listSessionsByOrigin(opened.db, "https://a.example.test").map((row) => row.id),
        ).toEqual([a.id]);

        expect(revokeSessionsByOrigin(opened.db, "https://a.example.test", 50)).toBe(1);
        expect(getSessionByTokenHash(opened.db, "hash-a")?.revokedAt).toBe(50);
        expect(getSessionByTokenHash(opened.db, "hash-b")?.revokedAt).toBeNull();
        expect(getSessionByTokenHash(opened.db, "hash-local")?.revokedAt).toBeNull();
        expect(b.id).toBeTruthy();
        expect(local.id).toBeTruthy();

        const challengeA = createChallenge(opened.db, {
          type: "authentication",
          challenge: "chal-a",
          origin: "https://a.example.test",
          createdAt: 1,
          expiresAt: 100,
        });
        const challengeB = createChallenge(opened.db, {
          type: "authentication",
          challenge: "chal-b",
          origin: "https://b.example.test",
          createdAt: 1,
          expiresAt: 100,
        });
        expect(challengeA.origin).toBe("https://a.example.test");
        expect(invalidateChallengesByOrigin(opened.db, "https://a.example.test", 60)).toBe(1);
        expect(getChallenge(opened.db, challengeA.id)?.consumedAt).toBe(60);
        expect(getChallenge(opened.db, challengeB.id)?.consumedAt).toBeNull();
      } finally {
        opened.close();
      }
    });
  });

  it("expires only incomplete requests of the replaced origin", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        const pending = createDeviceRequest(opened.db, {
          shortCode: "111111",
          pollTokenHash: "p1",
          clientOrigin: "https://a.example.test",
          accessKind: "https",
          bindingRevision: 1,
          status: "pending",
          createdAt: 1,
          expiresAt: 1000,
        });
        const approved = createDeviceRequest(opened.db, {
          shortCode: "222222",
          pollTokenHash: "p2",
          clientOrigin: "https://a.example.test",
          accessKind: "https",
          bindingRevision: 1,
          status: "approved",
          createdAt: 1,
          expiresAt: 1000,
        });
        const enrolling = createDeviceRequest(opened.db, {
          shortCode: "333333",
          pollTokenHash: "p3",
          clientOrigin: "https://a.example.test",
          accessKind: "https",
          bindingRevision: 1,
          status: "enrollment_pending",
          createdAt: 1,
          expiresAt: 1000,
        });
        const other = createDeviceRequest(opened.db, {
          shortCode: "444444",
          pollTokenHash: "p4",
          clientOrigin: "https://b.example.test",
          accessKind: "https",
          bindingRevision: 1,
          createdAt: 1,
          expiresAt: 1000,
        });
        opened.sqlite
          .prepare(
            "UPDATE device_requests SET code_hash = ?, code_expires_at = ?, enrollment_token_hash = ?, enrollment_expires_at = ? WHERE id IN (?, ?, ?)",
          )
          .run("code", 500, "enroll", 500, pending.id, approved.id, enrolling.id);

        expect(expireIncompleteRequestsByOrigin(opened.db, "https://a.example.test", 70)).toBe(3);
        for (const id of [pending.id, approved.id, enrolling.id]) {
          expect(getDeviceRequestById(opened.db, id)).toMatchObject({
            status: "expired",
            codeHash: null,
            codeExpiresAt: null,
            enrollmentTokenHash: null,
            enrollmentExpiresAt: null,
          });
        }
        expect(getDeviceRequestById(opened.db, other.id)?.status).toBe("pending");
      } finally {
        opened.close();
      }
    });
  });

  it("scopes credentials to their RP id and keeps uncertain legacy records", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        const deviceA = createTrustedDevice(opened.db, { label: "A", createdAt: 1 });
        const deviceB = createTrustedDevice(opened.db, { label: "B", createdAt: 1 });
        const credA = createWebAuthnCredential(opened.db, {
          deviceId: deviceA.id,
          credentialId: "credential-a",
          publicKey: "key",
          rpId: "a.example.test",
          createdAt: 1,
        });
        const credARevoked = createWebAuthnCredential(opened.db, {
          deviceId: deviceA.id,
          credentialId: "credential-a-revoked",
          publicKey: "key",
          rpId: "a.example.test",
          createdAt: 2,
        });
        revokeCredential(opened.db, credARevoked.id, 3);
        createWebAuthnCredential(opened.db, {
          deviceId: deviceB.id,
          credentialId: "credential-b",
          publicKey: "key",
          rpId: "b.example.test",
          createdAt: 1,
        });
        const legacy = createWebAuthnCredential(opened.db, {
          deviceId: deviceB.id,
          credentialId: "credential-legacy",
          publicKey: "key",
          rpId: null,
          createdAt: 1,
        });
        const revokedDevice = createTrustedDevice(opened.db, { label: "Revoked", createdAt: 1 });
        revokeTrustedDevice(opened.db, revokedDevice.id, 5);
        const revokedDeviceCredential = createWebAuthnCredential(opened.db, {
          deviceId: revokedDevice.id,
          credentialId: "credential-revoked-device",
          publicKey: "key",
          rpId: "a.example.test",
          createdAt: 1,
        });

        expect(legacy.rpId).toBeNull();
        expect(
          listActiveCredentialsByRpId(opened.db, "a.example.test").map((row) => row.id),
        ).toEqual([credA.id]);
        expect(
          getActiveCredentialByCredentialIdAndRpId(opened.db, "credential-a", "a.example.test")?.id,
        ).toBe(credA.id);
        expect(
          getActiveCredentialByCredentialIdAndRpId(opened.db, "credential-a", "b.example.test"),
        ).toBeNull();
        expect(
          getActiveCredentialByCredentialIdAndRpId(
            opened.db,
            "credential-legacy",
            "a.example.test",
          ),
        ).toBeNull();
        expect(
          getActiveCredentialByDeviceAndRpId(opened.db, deviceA.id, "a.example.test")?.id,
        ).toBe(credA.id);
        expect(
          getActiveCredentialByDeviceAndRpId(opened.db, deviceA.id, "b.example.test"),
        ).toBeNull();
        expect(
          listActiveCredentialsByRpId(opened.db, "a.example.test").some(
            (row) => row.id === revokedDeviceCredential.id,
          ),
        ).toBe(false);
        expect(
          getActiveCredentialByCredentialIdAndRpId(
            opened.db,
            "credential-revoked-device",
            "a.example.test",
          ),
        ).toBeNull();
        expect(
          getActiveCredentialByDeviceAndRpId(opened.db, revokedDevice.id, "a.example.test"),
        ).toBeNull();
      } finally {
        opened.close();
      }
    });
  });
});
