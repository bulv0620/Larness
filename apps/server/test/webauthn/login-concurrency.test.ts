import { randomBytes } from "node:crypto";
import path from "node:path";
import { deriveWebAuthn, type WebAuthnRuntime } from "@larness/shared";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { describe, expect, it, vi } from "vitest";
import { resolveActiveSession } from "../../src/auth/sessions.js";
import { hashToken } from "../../src/auth/tokens.js";
import { type OpenedDatabase, openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import { createAccessOrigin } from "../../src/db/repositories/access-origins.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createAuthSettings } from "../../src/db/repositories/auth-settings.js";
import { ensureInstanceId } from "../../src/db/repositories/meta.js";
import {
  createTrustedDevice,
  revokeTrustedDevice,
} from "../../src/db/repositories/trusted-devices.js";
import { createWebAuthnCredential } from "../../src/db/repositories/webauthn-credentials.js";
import { setAccessOriginEnabled } from "../../src/security/access-admin.js";
import { deriveEntryWebAuthn } from "../../src/webauthn/rp.js";
import {
  authenticationOptions,
  revokeDevice,
  verifyAuthentication,
  type WebAuthnServiceOptions,
} from "../../src/webauthn/service.js";
import { testConfig, withTempDir } from "../helpers.js";
import {
  authenticationResponse,
  createSoftwareAuthenticator,
  type SoftwareAuthenticator,
} from "./authenticator.js";

const gate = vi.hoisted(() => {
  let active:
    | {
        match: string | undefined;
        signalEntered: () => void;
        signalReleased: () => void;
        entered: Promise<void>;
        released: Promise<void>;
      }
    | undefined;
  return {
    arm(match?: string) {
      let resolveEntered!: () => void;
      let resolveReleased!: () => void;
      const entered = new Promise<void>((resolve) => {
        resolveEntered = resolve;
      });
      const released = new Promise<void>((resolve) => {
        resolveReleased = resolve;
      });
      active = {
        match,
        signalEntered: resolveEntered,
        signalReleased: resolveReleased,
        entered,
        released,
      };
      return {
        entered,
        release() {
          const current = active;
          active = undefined;
          current?.signalReleased();
        },
      };
    },
    async hold(credentialId: string) {
      const current = active;
      if (current === undefined) return;
      if (current.match !== undefined && current.match !== credentialId) return;
      current.signalEntered();
      await current.released;
    },
  };
});

vi.mock("@simplewebauthn/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@simplewebauthn/server")>();
  return {
    ...actual,
    verifyAuthenticationResponse: async (
      options: Parameters<typeof actual.verifyAuthenticationResponse>[0],
    ) => {
      const result = await actual.verifyAuthenticationResponse(options);
      await gate.hold(options.response.id);
      return result;
    },
  };
});

const ORIGIN = "http://localhost:3210";
const A = "https://a.example.test";
const B = "https://b.example.test";
const NOW = 10_000;
const SESSION_TTL_MS = 3_600_000;

interface Harness {
  opened: OpenedDatabase;
  options: WebAuthnServiceOptions;
  webAuthn(origin: string): WebAuthnRuntime;
}

function setup(dir: string): Harness {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);
  createAuthSettings(opened.db, { adminHash: "hash", initializedAt: NOW, now: NOW });
  ensureInstanceId(opened.db, NOW);
  const config = testConfig({ server: { port: 3210 } });
  return {
    opened,
    options: {
      db: opened.db,
      config,
      webAuthn: deriveWebAuthn({ port: 3210 }),
      csrfKey: randomBytes(32),
      now: () => NOW,
      hostname: () => "TestHost",
    },
    webAuthn(origin: string) {
      return origin === ORIGIN
        ? deriveWebAuthn({ port: 3210 })
        : deriveEntryWebAuthn({
            kind: "https",
            origin,
            hostname: new URL(origin).hostname,
          });
    },
  };
}

interface CredentialFixture {
  deviceId: string;
  credentialId: string;
  rawCredentialId: string;
  authenticator: SoftwareAuthenticator;
}

function addCredential(harness: Harness, origin: string): CredentialFixture {
  const authenticator = createSoftwareAuthenticator();
  const device = createTrustedDevice(harness.opened.db, {
    label: "Test device",
    createdAt: NOW,
  });
  const credential = createWebAuthnCredential(harness.opened.db, {
    deviceId: device.id,
    credentialId: isoBase64URL.fromBuffer(Uint8Array.from(authenticator.credentialId)),
    publicKey: isoBase64URL.fromBuffer(Uint8Array.from(authenticator.cosePublicKey)),
    rpId: origin === ORIGIN ? "localhost" : new URL(origin).hostname,
    createdAt: NOW,
  });
  return {
    deviceId: device.id,
    credentialId: credential.id,
    rawCredentialId: credential.credentialId,
    authenticator,
  };
}

function addSession(harness: Harness, deviceId: string, origin: string): string {
  const token = createSessionToken();
  harness.opened.sqlite
    .prepare(
      "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, created_at, last_seen_at, expires_at, revoked_at) VALUES (?, ?, ?, 'passkey', ?, ?, ?, ?, NULL)",
    )
    .run(`bs_test_${deviceId}`, deviceId, hashToken(token), origin, NOW, NOW, NOW + SESSION_TTL_MS);
  return token;
}

let tokenCounter = 0;
function createSessionToken(): string {
  tokenCounter += 1;
  return `existing-session-${tokenCounter}`;
}

async function beginLogin(
  harness: Harness,
  origin: string,
  fixture: CredentialFixture,
  counter = 1,
): Promise<ReturnType<typeof verifyAuthentication>> {
  const webAuthn = harness.webAuthn(origin);
  const options = await authenticationOptions(harness.options, { origin, webAuthn });
  return verifyAuthentication(harness.options, {
    origin,
    challengeId: options.challengeId,
    response: authenticationResponse(fixture.authenticator, {
      challenge: options.options.challenge,
      origin,
      rpId: webAuthn.rpId,
      counter,
    }) as never,
    webAuthn,
  });
}

function auditActionsFor(harness: Harness, deviceId: string): string[] {
  return listRecentAudit(harness.opened.db, 200)
    .filter((row) => row.resourceId === deviceId)
    .map((row) => `${row.action}:${row.decision}`);
}

function hasFailedLoginAudit(harness: Harness): boolean {
  return listRecentAudit(harness.opened.db, 200).some(
    (row) => row.action === "auth.passkey.login_failed" && row.decision === "deny",
  );
}

function credentialState(harness: Harness, credentialId: string) {
  return harness.opened.sqlite
    .prepare("SELECT counter, last_used_at, revoked_at FROM webauthn_credentials WHERE id = ?")
    .get(credentialId) as {
    counter: number;
    last_used_at: number | null;
    revoked_at: number | null;
  };
}

function deviceState(harness: Harness, deviceId: string) {
  return harness.opened.sqlite
    .prepare("SELECT last_seen_at, revoked_at FROM trusted_devices WHERE id = ?")
    .get(deviceId) as { last_seen_at: number | null; revoked_at: number | null };
}

function sessionCount(harness: Harness): number {
  return (
    harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get() as {
      n: number;
    }
  ).n;
}

describe("login verification against concurrent source and credential changes", () => {
  it("rejects a login when the source is disabled while verification is in flight", async () => {
    await withTempDir(async (dir) => {
      const harness = setup(dir);
      try {
        await createAccessOrigin(harness.opened.db, { origin: A, enabled: true, now: NOW });
        const fixture = addCredential(harness, A);
        const armed = gate.arm(fixture.rawCredentialId);
        const pending = beginLogin(harness, A, fixture);
        await armed.entered;

        setAccessOriginEnabled(harness.opened.db, {
          origin: A,
          enabled: false,
          expectedRevision: 1,
          now: NOW + 1,
        });
        const before = sessionCount(harness);
        armed.release();
        await expect(pending).rejects.toMatchObject({ code: "ORIGIN_INVALID" });

        expect(sessionCount(harness)).toBe(before);
        expect(credentialState(harness, fixture.credentialId)).toEqual({
          counter: 0,
          last_used_at: null,
          revoked_at: null,
        });
        expect(deviceState(harness, fixture.deviceId)).toEqual({
          last_seen_at: null,
          revoked_at: null,
        });
        const actions = auditActionsFor(harness, fixture.deviceId);
        expect(actions).not.toContain("auth.passkey.login:allow");
        expect(hasFailedLoginAudit(harness)).toBe(true);
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects a login disabled then re-enabled before commit and leaves other domains working", async () => {
    await withTempDir(async (dir) => {
      const harness = setup(dir);
      try {
        await createAccessOrigin(harness.opened.db, { origin: A, enabled: true, now: NOW });
        await createAccessOrigin(harness.opened.db, { origin: B, enabled: true, now: NOW });
        const fixtureA = addCredential(harness, A);
        const fixtureB = addCredential(harness, B);
        const oldSessionA = addSession(harness, fixtureA.deviceId, A);
        expect(
          resolveActiveSession(harness.opened.db, oldSessionA, { now: NOW + 1 }),
        ).not.toBeNull();

        const armed = gate.arm(fixtureA.rawCredentialId);
        const pendingA = beginLogin(harness, A, fixtureA, 1);
        await armed.entered;

        setAccessOriginEnabled(harness.opened.db, {
          origin: A,
          enabled: false,
          expectedRevision: 1,
          now: NOW + 1,
        });
        expect(resolveActiveSession(harness.opened.db, oldSessionA, { now: NOW + 1 })).toBeNull();
        setAccessOriginEnabled(harness.opened.db, {
          origin: A,
          enabled: true,
          expectedRevision: 2,
          now: NOW + 2,
        });
        expect(resolveActiveSession(harness.opened.db, oldSessionA, { now: NOW + 3 })).toBeNull();

        // Domain B completes a normal login while A's request is still suspended.
        const loginB = await beginLogin(harness, B, fixtureB, 1);
        expect(
          resolveActiveSession(harness.opened.db, loginB.token, { now: NOW + 3 }),
        ).not.toBeNull();
        const beforeRelease = sessionCount(harness);

        armed.release();
        await expect(pendingA).rejects.toMatchObject({ code: "ORIGIN_INVALID" });
        expect(sessionCount(harness)).toBe(beforeRelease);
        expect(auditActionsFor(harness, fixtureA.deviceId)).not.toContain(
          "auth.passkey.login:allow",
        );
        expect(credentialState(harness, fixtureA.credentialId)).toEqual({
          counter: 0,
          last_used_at: null,
          revoked_at: null,
        });
        expect(deviceState(harness, fixtureA.deviceId)).toEqual({
          last_seen_at: null,
          revoked_at: null,
        });
        expect(
          resolveActiveSession(harness.opened.db, loginB.token, { now: NOW + 4 }),
        ).not.toBeNull();
        expect(resolveActiveSession(harness.opened.db, oldSessionA, { now: NOW + 4 })).toBeNull();
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects a login when the credential is revoked before commit", async () => {
    await withTempDir(async (dir) => {
      const harness = setup(dir);
      try {
        await createAccessOrigin(harness.opened.db, { origin: A, enabled: true, now: NOW });
        const fixture = addCredential(harness, A);
        const oldSession = addSession(harness, fixture.deviceId, A);
        const armed = gate.arm(fixture.rawCredentialId);
        const pending = beginLogin(harness, A, fixture, 1);
        await armed.entered;

        const revoked = revokeDevice(harness.options, {
          deviceId: fixture.deviceId,
          credentialId: fixture.credentialId,
        });
        expect(revoked).toEqual({ revokedCredentials: 1, revokedSessions: 1 });
        const beforeRelease = sessionCount(harness);
        const revokedState = credentialState(harness, fixture.credentialId);

        armed.release();
        await expect(pending).rejects.toMatchObject({ code: "PASSKEY_AUTH_FAILED" });

        expect(sessionCount(harness)).toBe(beforeRelease);
        expect(credentialState(harness, fixture.credentialId)).toEqual(revokedState);
        expect(deviceState(harness, fixture.deviceId)).toMatchObject({
          revoked_at: NOW,
        });
        expect(resolveActiveSession(harness.opened.db, oldSession, { now: NOW + 1 })).toBeNull();
        const actions = auditActionsFor(harness, fixture.deviceId);
        expect(actions).not.toContain("auth.passkey.login:allow");
        expect(hasFailedLoginAudit(harness)).toBe(true);
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects a login when the registration record is revoked before commit", async () => {
    await withTempDir(async (dir) => {
      const harness = setup(dir);
      try {
        await createAccessOrigin(harness.opened.db, { origin: A, enabled: true, now: NOW });
        const fixture = addCredential(harness, A);
        const armed = gate.arm(fixture.rawCredentialId);
        const pending = beginLogin(harness, A, fixture, 1);
        await armed.entered;

        revokeTrustedDevice(harness.opened.db, fixture.deviceId, NOW + 1);
        const before = sessionCount(harness);
        armed.release();
        await expect(pending).rejects.toMatchObject({ code: "PASSKEY_AUTH_FAILED" });
        expect(sessionCount(harness)).toBe(before);
        expect(credentialState(harness, fixture.credentialId)).toEqual({
          counter: 0,
          last_used_at: null,
          revoked_at: null,
        });
        expect(auditActionsFor(harness, fixture.deviceId)).not.toContain(
          "auth.passkey.login:allow",
        );
        expect(hasFailedLoginAudit(harness)).toBe(true);
      } finally {
        harness.opened.close();
      }
    });
  });

  it("revokes a newly issued session when revocation happens after login commits", async () => {
    await withTempDir(async (dir) => {
      const harness = setup(dir);
      try {
        await createAccessOrigin(harness.opened.db, { origin: A, enabled: true, now: NOW });
        const fixture = addCredential(harness, A);
        const login = await beginLogin(harness, A, fixture, 1);
        expect(
          resolveActiveSession(harness.opened.db, login.token, { now: NOW + 1 }),
        ).not.toBeNull();
        expect(auditActionsFor(harness, fixture.deviceId)).toContain("auth.passkey.login:allow");
        expect(credentialState(harness, fixture.credentialId)).toEqual({
          counter: 1,
          last_used_at: NOW,
          revoked_at: null,
        });

        const revoked = revokeDevice(harness.options, {
          deviceId: fixture.deviceId,
          credentialId: fixture.credentialId,
        });
        expect(revoked).toEqual({ revokedCredentials: 1, revokedSessions: 1 });
        expect(resolveActiveSession(harness.opened.db, login.token, { now: NOW + 1 })).toBeNull();
        expect(credentialState(harness, fixture.credentialId).revoked_at).toBe(NOW);
        expect(deviceState(harness, fixture.deviceId).revoked_at).toBe(NOW);
      } finally {
        harness.opened.close();
      }
    });
  });
});
