import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import {
  ACCESS_BINDING_REVISION_KEY,
  ACCESS_EXTERNAL_ORIGIN_KEY,
  AccessBindingError,
  getAccessBinding,
  setAccessBinding,
} from "../../src/db/repositories/access-binding.js";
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
import { deleteMeta, getMeta, setMeta } from "../../src/db/repositories/meta.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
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

describe("access binding persistence", () => {
  it("starts unbound at revision 0 and persists monotonic replacements", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        expect(getAccessBinding(opened.db)).toEqual({ externalOrigin: null, revision: 0 });

        const first = setAccessBinding(opened.db, {
          externalOrigin: "https://a.example.test",
          expectedRevision: 0,
          now: 10,
        });
        expect(first).toEqual({ externalOrigin: "https://a.example.test", revision: 1 });

        const second = setAccessBinding(opened.db, {
          externalOrigin: "https://b.example.test:8443",
          expectedRevision: 1,
          now: 20,
        });
        expect(second).toEqual({
          externalOrigin: "https://b.example.test:8443",
          revision: 2,
        });
        expect(getAccessBinding(opened.db)).toEqual(second);
      } finally {
        opened.close();
      }

      const reopened = openDatabase(path.join(dir, "larness.db"));
      try {
        expect(getAccessBinding(reopened.db)).toEqual({
          externalOrigin: "https://b.example.test:8443",
          revision: 2,
        });
      } finally {
        reopened.close();
      }
    });
  });

  it("rejects stale revisions with CONFLICT and leaves the binding unchanged", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        setAccessBinding(opened.db, {
          externalOrigin: "https://a.example.test",
          expectedRevision: 0,
          now: 10,
        });

        let error: unknown;
        try {
          setAccessBinding(opened.db, {
            externalOrigin: "https://b.example.test",
            expectedRevision: 0,
            now: 20,
          });
        } catch (caught) {
          error = caught;
        }
        expect(error).toBeInstanceOf(AccessBindingError);
        expect(error).toMatchObject({ code: "CONFLICT" });
        expect(getAccessBinding(opened.db)).toEqual({
          externalOrigin: "https://a.example.test",
          revision: 1,
        });

        expect(() =>
          setAccessBinding(opened.db, {
            externalOrigin: "http://plain.example.test",
            expectedRevision: 1,
          }),
        ).toThrow(/https origin/);
        expect(() =>
          setAccessBinding(opened.db, {
            externalOrigin: "https://a.example.test/path",
            expectedRevision: 1,
          }),
        ).toThrow(/https origin/);
        expect(getAccessBinding(opened.db).revision).toBe(1);
      } finally {
        opened.close();
      }
    });
  });

  it("allows only one of two concurrent binding replacements", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        const results = await Promise.allSettled([
          Promise.resolve().then(() =>
            immediateTransaction(opened.db, (tx) =>
              setAccessBinding(tx, {
                externalOrigin: "https://a.example.test",
                expectedRevision: 0,
                now: 10,
              }),
            ),
          ),
          Promise.resolve().then(() =>
            immediateTransaction(opened.db, (tx) =>
              setAccessBinding(tx, {
                externalOrigin: "https://b.example.test",
                expectedRevision: 0,
                now: 11,
              }),
            ),
          ),
        ]);
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        const rejected = results.find((result) => result.status === "rejected");
        expect(rejected).toMatchObject({ reason: { code: "CONFLICT" } });
        expect(getAccessBinding(opened.db).revision).toBe(1);
      } finally {
        opened.close();
      }
    });
  });

  it("rolls back binding replacement, invalidation and audit together", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        setAccessBinding(opened.db, {
          externalOrigin: "https://a.example.test",
          expectedRevision: 0,
          now: 10,
        });
        const session = createBrowserSession(opened.db, {
          tokenHash: "hash-a",
          kind: "passkey",
          origin: "https://a.example.test",
          createdAt: 1,
          expiresAt: 100_000,
        });
        const request = createDeviceRequest(opened.db, {
          shortCode: "123456",
          pollTokenHash: "poll",
          clientOrigin: "https://a.example.test",
          accessKind: "https",
          bindingRevision: 1,
          createdAt: 1,
          expiresAt: 100_000,
        });

        expect(() =>
          immediateTransaction(opened.db, (tx) => {
            setAccessBinding(tx, {
              externalOrigin: "https://b.example.test",
              expectedRevision: 1,
              now: 20,
            });
            revokeSessionsByOrigin(tx, "https://a.example.test", 20);
            expireIncompleteRequestsByOrigin(tx, "https://a.example.test", 20);
            appendAudit(tx, {
              action: "access.binding.changed",
              decision: "allow",
              details: { from: "https://a.example.test", to: "https://b.example.test" },
              now: 20,
            });
            throw new Error("injected failure");
          }),
        ).toThrow(/injected failure/);

        expect(getAccessBinding(opened.db)).toEqual({
          externalOrigin: "https://a.example.test",
          revision: 1,
        });
        expect(getSessionByTokenHash(opened.db, "hash-a")?.revokedAt).toBeNull();
        expect(getSessionByTokenHash(opened.db, "hash-a")?.id).toBe(session.id);
        expect(getDeviceRequestById(opened.db, request.id)?.status).toBe("pending");
        expect(listRecentAudit(opened.db)).toHaveLength(0);
      } finally {
        opened.close();
      }
    });
  });

  it("fails closed on corrupt binding metadata", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        setMeta(opened.db, ACCESS_BINDING_REVISION_KEY, "not-a-number", 1);
        expect(() => getAccessBinding(opened.db)).toThrow(/corrupt/i);

        setMeta(opened.db, ACCESS_BINDING_REVISION_KEY, "-1", 1);
        expect(() => getAccessBinding(opened.db)).toThrow(/corrupt/i);

        setMeta(opened.db, ACCESS_BINDING_REVISION_KEY, "2", 1);
        setMeta(opened.db, ACCESS_EXTERNAL_ORIGIN_KEY, "http://plain.example.test", 1);
        expect(() => getAccessBinding(opened.db)).toThrow(/corrupt/i);

        setMeta(opened.db, ACCESS_EXTERNAL_ORIGIN_KEY, "https://agent.example.test/path", 1);
        expect(() => getAccessBinding(opened.db)).toThrow(/corrupt/i);
      } finally {
        opened.close();
      }
    });
  });

  it("rejects a bound external origin without a positive revision and never overwrites it", async () => {
    await withTempDir(async (dir) => {
      const opened = await openMigrated(dir);
      try {
        expect(getAccessBinding(opened.db)).toEqual({ externalOrigin: null, revision: 0 });
        const first = setAccessBinding(opened.db, {
          externalOrigin: "https://agent.example.test",
          expectedRevision: 0,
          now: 1,
        });
        expect(first).toEqual({ externalOrigin: "https://agent.example.test", revision: 1 });

        deleteMeta(opened.db, ACCESS_BINDING_REVISION_KEY);
        expect(() => getAccessBinding(opened.db)).toThrow(/corrupt/i);
        expect(() =>
          setAccessBinding(opened.db, {
            externalOrigin: "https://other.example.test",
            expectedRevision: 0,
            now: 2,
          }),
        ).toThrow(/corrupt/i);
        expect(getMeta(opened.db, ACCESS_EXTERNAL_ORIGIN_KEY)).toBe("https://agent.example.test");
        expect(getMeta(opened.db, ACCESS_BINDING_REVISION_KEY)).toBeNull();

        setMeta(opened.db, ACCESS_BINDING_REVISION_KEY, "0", 2);
        expect(() => getAccessBinding(opened.db)).toThrow(/corrupt/i);
        expect(() =>
          setAccessBinding(opened.db, {
            externalOrigin: "https://other.example.test",
            expectedRevision: 0,
            now: 3,
          }),
        ).toThrow(/corrupt/i);
        expect(getMeta(opened.db, ACCESS_EXTERNAL_ORIGIN_KEY)).toBe("https://agent.example.test");
        expect(getMeta(opened.db, ACCESS_BINDING_REVISION_KEY)).toBe("0");

        // An unbound origin with a positive revision remains valid after clearing.
        deleteMeta(opened.db, ACCESS_EXTERNAL_ORIGIN_KEY);
        setMeta(opened.db, ACCESS_BINDING_REVISION_KEY, "2", 4);
        expect(getAccessBinding(opened.db)).toEqual({ externalOrigin: null, revision: 2 });
      } finally {
        opened.close();
      }
    });
  });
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
      } finally {
        opened.close();
      }
    });
  });
});
