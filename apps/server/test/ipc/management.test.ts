import { describe, expect, it } from "vitest";
import { startServer } from "../../src/bootstrap/start.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createBrowserSession, revokeSession } from "../../src/db/repositories/browser-sessions.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
import {
  createWebAuthnCredential,
  revokeCredential,
} from "../../src/db/repositories/webauthn-credentials.js";
import { connectIpc } from "../../src/ipc/client.js";
import { sessionEvents } from "../../src/security/session-events.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";

const CHROME_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const FIREFOX_LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0";
const EDGE_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0";

async function setup(dir: string) {
  const port = await getFreePort();
  const running = await startServer({
    env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
    logDestination: createLogSink().stream,
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });
  await client.request("init.apply", { host: "127.0.0.1", port, channel: "stable" });
  return { running, client, port, origin: `http://localhost:${port}` };
}

type SessionList = {
  sessions: Array<{
    id: string;
    deviceId: string | null;
    kind: string;
    origin: string | null;
    browser: string | null;
    system: string | null;
    credentialId: string | null;
    credentialMarker: string | null;
    status: string;
    createdAt: number;
    lastSeenAt: number;
    expiresAt: number;
    revokedAt: number | null;
  }>;
};

function sessionRevokedAt(
  sqlite: { prepare(sql: string): { get(...params: unknown[]): unknown } },
  id: string,
): number | null {
  const row = sqlite.prepare("SELECT revoked_at FROM browser_sessions WHERE id = ?").get(id) as
    | { revoked_at: number | null }
    | undefined;
  return row?.revoked_at ?? null;
}

type DeviceList = {
  devices: Array<{
    id: string;
    label: string;
    createdAt: number;
    lastSeenAt: number | null;
    revokedAt: number | null;
    credentials: Array<{
      id: string;
      marker: string;
      rpId: string | null;
      type: string;
      backupEligible: boolean;
      backupState: boolean;
      createdAt: number;
      lastUsedAt: number | null;
      revokedAt: number | null;
      activeSessionCount: number;
    }>;
  }>;
};

describe("IPC passkey and browser session management", () => {
  it("lists active sessions consistently with overview and revokes only the selected session", async () => {
    await withTempDir(async (dir) => {
      const { running, client, origin } = await setup(dir);
      try {
        const now = Date.now();
        const deviceA = createTrustedDevice(running.db, { label: "MacBook", createdAt: now });
        const credentialA = createWebAuthnCredential(running.db, {
          deviceId: deviceA.id,
          credentialId: "raw-secret-credential-a",
          publicKey: "sealed-key-a",
          rpId: "localhost",
          createdAt: now,
        });
        const deviceB = createTrustedDevice(running.db, { label: "MacBook", createdAt: now });
        const credentialB = createWebAuthnCredential(running.db, {
          deviceId: deviceB.id,
          credentialId: "raw-secret-credential-b",
          publicKey: "sealed-key-b",
          rpId: "localhost",
          createdAt: now,
        });

        const sessionA1 = createBrowserSession(running.db, {
          tokenHash: "hash-a1",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          ip: "198.51.100.1",
          userAgent: CHROME_MAC,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        const sessionA2 = createBrowserSession(running.db, {
          tokenHash: "hash-a2",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          ip: "198.51.100.2",
          userAgent: FIREFOX_LINUX,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        const sessionB1 = createBrowserSession(running.db, {
          tokenHash: "hash-b1",
          kind: "passkey",
          deviceId: deviceB.id,
          origin,
          ip: "198.51.100.3",
          userAgent: EDGE_WINDOWS,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        const legacyUnknown = createBrowserSession(running.db, {
          tokenHash: "hash-legacy-unknown",
          kind: "passkey",
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        const expired = createBrowserSession(running.db, {
          tokenHash: "hash-expired",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          userAgent: CHROME_MAC,
          createdAt: now,
          expiresAt: now - 1,
        });
        const idle = createBrowserSession(running.db, {
          tokenHash: "hash-idle",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          userAgent: CHROME_MAC,
          createdAt: now - 31 * 60_000,
          expiresAt: now + 3_600_000,
        });
        const revoked = createBrowserSession(running.db, {
          tokenHash: "hash-revoked",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          userAgent: CHROME_MAC,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        revokeSession(running.db, revoked.id, now);
        running.sqlite
          .prepare(
            "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, 'once', ?, ?, ?, ?)",
          )
          .run("bs_once_test", deviceA.id, "hash-once", origin, now, now, now + 3_600_000);
        const legacyOnce = { id: "bs_once_test" };

        const devices = (await client.request("devices.list")) as DeviceList;
        const listedA = devices.devices.find((item) => item.id === deviceA.id);
        const listedB = devices.devices.find((item) => item.id === deviceB.id);
        expect(listedA?.credentials[0]).toMatchObject({
          id: credentialA.id,
          rpId: "localhost",
          type: "passkey",
          activeSessionCount: 2,
          revokedAt: null,
        });
        expect(listedB?.credentials[0]).toMatchObject({
          id: credentialB.id,
          rpId: "localhost",
          activeSessionCount: 1,
        });

        const sessions = (await client.request("sessions.list")) as SessionList;
        expect(sessions.sessions).toHaveLength(4);
        expect(sessions.sessions.map((item) => item.id).sort()).toEqual(
          [sessionA1.id, sessionA2.id, sessionB1.id, legacyUnknown.id].sort(),
        );
        expect(sessions.sessions.find((item) => item.id === sessionA1.id)).toMatchObject({
          id: sessionA1.id,
          deviceId: deviceA.id,
          kind: "passkey",
          origin,
          browser: "Chrome 141",
          system: "macOS",
          credentialId: credentialA.id,
          status: "active",
          revokedAt: null,
        });
        expect(sessions.sessions.find((item) => item.id === sessionA2.id)).toMatchObject({
          browser: "Firefox 142",
          system: "Linux",
          credentialId: credentialA.id,
          status: "active",
        });
        expect(sessions.sessions.find((item) => item.id === sessionB1.id)).toMatchObject({
          browser: "Edge 141",
          system: "Windows 10/11",
          credentialId: credentialB.id,
          status: "active",
        });
        expect(sessions.sessions.find((item) => item.id === legacyUnknown.id)).toMatchObject({
          origin: null,
          browser: null,
          system: null,
          credentialId: null,
          credentialMarker: null,
          status: "active",
        });
        const listedIds = sessions.sessions.map((item) => item.id);
        expect(listedIds).not.toContain(expired.id);
        expect(listedIds).not.toContain(idle.id);
        expect(listedIds).not.toContain(revoked.id);
        expect(listedIds).not.toContain(legacyOnce.id);
        expect(JSON.stringify({ devices, sessions })).not.toContain("raw-secret-credential");
        expect(JSON.stringify({ devices, sessions })).not.toContain("hash-a1");

        const status = (await client.request("system.status")) as {
          sessions: { online: number };
        };
        expect(status.sessions.online).toBe(4);

        await expect(
          client.request("sessions.revoke", { sessionId: sessionA1.id, deviceId: deviceA.id }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
        expect(await client.request("sessions.revoke", { sessionId: sessionA1.id })).toEqual({
          ok: true,
        });
        expect(sessionRevokedAt(running.sqlite, sessionA1.id)).not.toBeNull();
        expect(sessionRevokedAt(running.sqlite, sessionA2.id)).toBeNull();
        expect(sessionRevokedAt(running.sqlite, sessionB1.id)).toBeNull();

        await expect(
          client.request("sessions.revoke", { sessionId: sessionA1.id }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(
          client.request("sessions.revoke", { sessionId: expired.id }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(
          client.request("sessions.revoke", { sessionId: idle.id }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
        await expect(
          client.request("sessions.revoke", { sessionId: legacyOnce.id }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });

        const after = (await client.request("sessions.list")) as SessionList;
        expect(after.sessions.map((item) => item.id).sort()).toEqual(
          [sessionA2.id, sessionB1.id, legacyUnknown.id].sort(),
        );
        const afterStatus = (await client.request("system.status")) as {
          sessions: { online: number };
        };
        expect(afterStatus.sessions.online).toBe(3);
        const afterDevices = (await client.request("devices.list")) as DeviceList;
        expect(
          afterDevices.devices.find((item) => item.id === deviceA.id)?.credentials[0]
            ?.activeSessionCount,
        ).toBe(1);

        const audit = listRecentAudit(running.db, 100);
        const allowed = audit.filter((row) => row.action === "session.revoked");
        expect(allowed).toHaveLength(1);
        expect(allowed[0]).toMatchObject({
          decision: "allow",
          resourceType: "session",
          resourceId: sessionA1.id,
        });
        expect(audit.filter((row) => row.action === "session.revoke_denied")).toHaveLength(4);
        const serialized = JSON.stringify(audit);
        expect(serialized).not.toContain("raw-secret-credential");
        expect(serialized).not.toContain("hash-a1");
        expect(serialized).not.toContain(sessionA1.tokenHash ?? "hash-a1");
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("uses consistent credential markers across passkey and session listings", async () => {
    await withTempDir(async (dir) => {
      const { running, client, origin } = await setup(dir);
      try {
        const now = Date.now();
        const deviceA = createTrustedDevice(running.db, { label: "MacBook", createdAt: now });
        const credentialA = createWebAuthnCredential(running.db, {
          deviceId: deviceA.id,
          credentialId: "raw-marker-credential-a",
          publicKey: "key-marker-a",
          rpId: "localhost",
          createdAt: now,
        });
        const deviceB = createTrustedDevice(running.db, { label: "MacBook", createdAt: now });
        const credentialB = createWebAuthnCredential(running.db, {
          deviceId: deviceB.id,
          credentialId: "raw-marker-credential-b",
          publicKey: "key-marker-b",
          rpId: "localhost",
          createdAt: now,
        });
        const deviceC = createTrustedDevice(running.db, { label: "MacBook", createdAt: now });
        const credentialC = createWebAuthnCredential(running.db, {
          deviceId: deviceC.id,
          credentialId: "raw-marker-credential-c",
          publicKey: "key-marker-c",
          rpId: "localhost",
          createdAt: now,
        });
        running.sqlite
          .prepare("UPDATE webauthn_credentials SET id = ? WHERE id = ?")
          .run("cred_aaaa1", credentialA.id);
        running.sqlite
          .prepare("UPDATE webauthn_credentials SET id = ? WHERE id = ?")
          .run("cred_aaaa2", credentialB.id);
        running.sqlite
          .prepare("UPDATE webauthn_credentials SET id = ? WHERE id = ?")
          .run("cred_aaaa3", credentialC.id);
        revokeCredential(running.db, "cred_aaaa3", now);

        // Only the first credential has an active session. Both pages still need to
        // show the same collision-expanded marker computed over all credentials.
        const sessionA = createBrowserSession(running.db, {
          tokenHash: "hash-marker-a",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          userAgent: CHROME_MAC,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });

        const devices = (await client.request("devices.list")) as DeviceList;
        const markers = new Map(
          devices.devices.flatMap((device) =>
            device.credentials.map((credential) => [credential.id, credential.marker] as const),
          ),
        );
        expect(markers.get("cred_aaaa1")).toBe("cred_aaaa1");
        expect(markers.get("cred_aaaa2")).toBe("cred_aaaa2");
        expect(markers.get("cred_aaaa3")).toBe("cred_aaaa3");

        const sessions = (await client.request("sessions.list")) as SessionList;
        expect(sessions.sessions).toHaveLength(1);
        expect(sessions.sessions[0]).toMatchObject({
          id: sessionA.id,
          credentialId: "cred_aaaa1",
          credentialMarker: "cred_aaaa1",
        });
        expect(JSON.stringify({ devices, sessions })).not.toContain("raw-marker-credential");
        expect(JSON.stringify({ devices, sessions })).not.toContain("key-marker");
        expect(JSON.stringify({ devices, sessions })).not.toContain("hash-marker");
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("revokes only the selected passkey and rejects ambiguous or stale device targets", async () => {
    await withTempDir(async (dir) => {
      const { running, client, origin } = await setup(dir);
      try {
        const now = Date.now();
        const deviceA = createTrustedDevice(running.db, { label: "MacBook", createdAt: now });
        const credentialA = createWebAuthnCredential(running.db, {
          deviceId: deviceA.id,
          credentialId: "raw-device-a-credential",
          publicKey: "key-a",
          rpId: "localhost",
          createdAt: now,
        });
        const deviceB = createTrustedDevice(running.db, { label: "MacBook", createdAt: now });
        const credentialB = createWebAuthnCredential(running.db, {
          deviceId: deviceB.id,
          credentialId: "raw-device-b-credential",
          publicKey: "key-b",
          rpId: "localhost",
          createdAt: now,
        });
        const sessionA1 = createBrowserSession(running.db, {
          tokenHash: "token-a1",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          userAgent: CHROME_MAC,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        const sessionA2 = createBrowserSession(running.db, {
          tokenHash: "token-a2",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          userAgent: FIREFOX_LINUX,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        const sessionB = createBrowserSession(running.db, {
          tokenHash: "token-b1",
          kind: "passkey",
          deviceId: deviceB.id,
          origin,
          userAgent: EDGE_WINDOWS,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });

        await expect(
          client.request("devices.revoke", { deviceId: deviceA.id }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
        await expect(
          client.request("devices.revoke", {
            deviceId: deviceA.id,
            credentialId: credentialB.id,
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        expect(sessionRevokedAt(running.sqlite, sessionA1.id)).toBeNull();
        expect(sessionRevokedAt(running.sqlite, sessionB.id)).toBeNull();
        expect(
          listRecentAudit(running.db, 100).filter((row) => row.action === "device.revoked"),
        ).toHaveLength(0);

        // A registration record with multiple credentials cannot be safely attributed.
        const ambiguousDevice = createTrustedDevice(running.db, {
          label: "Ambiguous",
          createdAt: now,
        });
        const ambiguousA = createWebAuthnCredential(running.db, {
          deviceId: ambiguousDevice.id,
          credentialId: "raw-ambiguous-a",
          publicKey: "key-amb-a",
          rpId: "localhost",
          createdAt: now,
        });
        createWebAuthnCredential(running.db, {
          deviceId: ambiguousDevice.id,
          credentialId: "raw-ambiguous-b",
          publicKey: "key-amb-b",
          rpId: "localhost",
          createdAt: now,
        });
        const ambiguousSession = createBrowserSession(running.db, {
          tokenHash: "token-ambiguous",
          kind: "passkey",
          deviceId: ambiguousDevice.id,
          origin,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        await expect(
          client.request("devices.revoke", {
            deviceId: ambiguousDevice.id,
            credentialId: ambiguousA.id,
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        expect(sessionRevokedAt(running.sqlite, ambiguousSession.id)).toBeNull();
        expect((await client.request("devices.list")) as DeviceList).toMatchObject({
          devices: expect.any(Array),
        });

        // A session added while the operator was confirming is still covered by the revoke.
        const lateSession = createBrowserSession(running.db, {
          tokenHash: "token-late",
          kind: "passkey",
          deviceId: deviceA.id,
          origin,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });

        const revoked = await client.request("devices.revoke", {
          deviceId: deviceA.id,
          credentialId: credentialA.id,
        });
        expect(revoked).toEqual({ ok: true, revokedCredentials: 1, revokedSessions: 3 });
        expect(sessionRevokedAt(running.sqlite, sessionA1.id)).not.toBeNull();
        expect(sessionRevokedAt(running.sqlite, sessionA2.id)).not.toBeNull();
        expect(sessionRevokedAt(running.sqlite, lateSession.id)).not.toBeNull();
        expect(sessionRevokedAt(running.sqlite, sessionB.id)).toBeNull();
        expect(sessionRevokedAt(running.sqlite, ambiguousSession.id)).toBeNull();

        const sessions = (await client.request("sessions.list")) as SessionList;
        expect(sessions.sessions.map((item) => item.id).sort()).toEqual(
          [sessionB.id, ambiguousSession.id].sort(),
        );
        expect(
          sessions.sessions.find((item) => item.id === ambiguousSession.id)?.credentialId,
        ).toBeNull();
        expect(
          sessions.sessions.find((item) => item.id === ambiguousSession.id)?.credentialMarker,
        ).toBeNull();
        const devices = (await client.request("devices.list")) as DeviceList;
        expect(
          devices.devices.find((item) => item.id === deviceA.id)?.credentials[0],
        ).toMatchObject({ revokedAt: expect.any(Number), activeSessionCount: 0 });
        expect(
          devices.devices.find((item) => item.id === deviceB.id)?.credentials[0],
        ).toMatchObject({ revokedAt: null, activeSessionCount: 1 });

        await expect(
          client.request("devices.revoke", {
            deviceId: deviceA.id,
            credentialId: credentialA.id,
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        await expect(
          client.request("devices.revoke", {
            deviceId: deviceA.id,
            credentialId: "cred_missing",
          }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });

        const audit = listRecentAudit(running.db, 100);
        const allowed = audit.filter(
          (row) => row.action === "device.revoked" && row.decision === "allow",
        );
        expect(allowed).toHaveLength(1);
        expect(allowed[0]).toMatchObject({ resourceType: "device", resourceId: deviceA.id });
        expect(
          audit.filter((row) => row.action === "device.revoke_denied").length,
        ).toBeGreaterThanOrEqual(4);
        const serialized = JSON.stringify(audit);
        expect(serialized).not.toContain("raw-device-a-credential");
        expect(serialized).not.toContain("raw-device-b-credential");
        expect(serialized).not.toContain("raw-ambiguous");
        expect(serialized).not.toContain("token-a1");
        expect(serialized).not.toContain("token-b1");
        expect(serialized).not.toContain("sealed-key");
        expect(JSON.stringify(devices)).not.toContain("raw-device");
        expect(JSON.stringify(devices)).not.toContain("sealed-key");
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("rolls back session revocation and event emission when audit fails", async () => {
    await withTempDir(async (dir) => {
      const { running, client, origin } = await setup(dir);
      const emitted: Array<{ sessionId: string; reason: string }> = [];
      const listener = (event: { sessionId: string; reason: string }) => emitted.push(event);
      try {
        const now = Date.now();
        const session = createBrowserSession(running.db, {
          tokenHash: "rollback-token",
          kind: "passkey",
          origin,
          userAgent: CHROME_MAC,
          createdAt: now,
          expiresAt: now + 3_600_000,
        });
        sessionEvents.on("session.revoked", listener);
        running.sqlite.exec(
          "CREATE TRIGGER fail_session_revoke_audit BEFORE INSERT ON audit_logs WHEN NEW.action = 'session.revoked' AND NEW.decision = 'allow' BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END;",
        );
        try {
          await expect(
            client.request("sessions.revoke", { sessionId: session.id }),
          ).rejects.toMatchObject({ code: "INTERNAL" });
          expect(emitted).toEqual([]);
          expect(sessionRevokedAt(running.sqlite, session.id)).toBeNull();
          const listed = (await client.request("sessions.list")) as SessionList;
          expect(listed.sessions.map((item) => item.id)).toContain(session.id);
        } finally {
          running.sqlite.exec("DROP TRIGGER IF EXISTS fail_session_revoke_audit");
        }

        await expect(client.request("sessions.revoke", { sessionId: session.id })).resolves.toEqual(
          { ok: true },
        );
        expect(emitted).toEqual([{ sessionId: session.id, reason: "tui" }]);
        expect(sessionRevokedAt(running.sqlite, session.id)).not.toBeNull();
        expect(
          listRecentAudit(running.db, 100).filter(
            (row) => row.action === "session.revoked" && row.decision === "allow",
          ),
        ).toHaveLength(1);
      } finally {
        sessionEvents.off("session.revoked", listener);
        client.close();
        await running.shutdown("test");
      }
    });
  });
});
