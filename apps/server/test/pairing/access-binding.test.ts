import { randomBytes } from "node:crypto";
import path from "node:path";
import { deriveWebAuthn, type WebAuthnRuntime } from "@larness/shared";
import { describe, expect, it } from "vitest";
import { issueSession, resolveActiveSession } from "../../src/auth/sessions.js";
import { type OpenedDatabase, openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import {
  createAccessOrigin,
  getEnabledAccessOrigins,
  getOriginBindingState,
  listAccessOrigins,
} from "../../src/db/repositories/access-origins.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createAuthSettings } from "../../src/db/repositories/auth-settings.js";
import { createBrowserSession } from "../../src/db/repositories/browser-sessions.js";
import { getDeviceRequestById } from "../../src/db/repositories/device-requests.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
import { createChallenge, getChallenge } from "../../src/db/repositories/webauthn-challenges.js";
import {
  createWebAuthnCredential,
  listActiveCredentialsByRpId,
} from "../../src/db/repositories/webauthn-credentials.js";
import {
  approvePairingRequest,
  createPairingRequest,
  type PairingServiceOptions,
  redeemPairingCode,
} from "../../src/pairing/service.js";
import { sessionEvents } from "../../src/security/session-events.js";
import { deriveEntryWebAuthn } from "../../src/webauthn/rp.js";
import {
  authenticationOptions,
  registrationOptions,
  verifyAuthentication,
  verifyRegistration,
} from "../../src/webauthn/service.js";
import { testConfig, withTempDir } from "../helpers.js";
import {
  authenticationResponse,
  createSoftwareAuthenticator,
  registrationResponse,
} from "../webauthn/authenticator.js";

const LOCAL = "http://localhost:3210";
const LAN = "http://192.168.1.10:3210";
const LOOPBACK = "http://127.0.0.1:3210";
const A = "https://a.example.test";
const B = "https://b.example.test";
const C = "https://c.example.test";

interface Harness {
  opened: OpenedDatabase;
  options: PairingServiceOptions;
}

async function setup(
  dir: string,
  overrides: { webAuthn?: WebAuthnRuntime } = {},
): Promise<Harness> {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);
  const config = testConfig({ server: { port: 3210 } });
  const webAuthn = overrides.webAuthn ?? deriveWebAuthn({ port: 3210 });
  const csrfKey = randomBytes(32);
  createAuthSettings(opened.db, { adminHash: "hash", initializedAt: 1, now: 1 });
  return { opened, options: { db: opened.db, config, webAuthn, csrfKey } };
}

function request(options: PairingServiceOptions, origin: string, now = 1_000) {
  return createPairingRequest(options, {
    clientOrigin: origin,
    clientLabel: "Browser",
    userAgent: "test-agent",
    now,
  });
}

function confirm(
  origin: string,
  accessKind: "lan-http" | "https-candidate" | "https" | "localhost" | "loopback-ip",
  revision: number,
) {
  return { origin, accessKind, bindingRevision: revision };
}

function redeem(
  options: PairingServiceOptions,
  created: ReturnType<typeof request>,
  code: string,
  origin: string,
  now: number,
) {
  return redeemPairingCode(options, {
    requestId: created.request.id,
    code,
    pollToken: created.pollToken,
    origin,
    now,
  });
}

describe("pairing access confirmations and per-origin versions", () => {
  it("only registers localhost and non-IP HTTPS entries without temporary sessions", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        expect(() => request(harness.options, LOOPBACK)).toThrow(
          expect.objectContaining({ code: "ORIGIN_INVALID" }),
        );
        expect(() => request(harness.options, LAN)).toThrow(
          expect.objectContaining({ code: "ORIGIN_INVALID" }),
        );
        expect(() => request(harness.options, "https://203.0.113.10")).toThrow(
          expect.objectContaining({ code: "ORIGIN_INVALID" }),
        );

        const created = request(harness.options, LOCAL);
        expect(created.request).toMatchObject({
          clientOrigin: LOCAL,
          accessKind: "localhost",
          bindingRevision: 0,
        });

        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            accessConfirmation: confirm(LOCAL, "https", 0),
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "ORIGIN_INVALID" }));

        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            accessConfirmation: confirm(LOCAL, "localhost", 1),
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));

        const approved = approvePairingRequest(harness.options, {
          requestId: created.request.id,
          accessConfirmation: confirm(LOCAL, "localhost", 0),
          now: 2_000,
        });
        expect(approved.code).toHaveLength(10);

        const redeemed = redeem(harness.options, created, approved.code, LOCAL, 3_000);
        expect(redeemed.kind).toBe("enrollment");
        expect(listAccessOrigins(harness.opened.db)).toEqual([]);
        expect(getEnabledAccessOrigins(harness.opened.db)).toEqual([]);
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("does not change origins on candidate approval or failed redemption, and registers the candidate origin on successful redemption", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        const created = request(harness.options, B);
        expect(created.request).toMatchObject({
          clientOrigin: B,
          accessKind: "https-candidate",
          bindingRevision: 0,
        });

        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            accessConfirmation: confirm(B, "https", 0),
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "ORIGIN_INVALID" }));
        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            accessConfirmation: confirm(B, "https-candidate", 1),
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));

        const approved = approvePairingRequest(harness.options, {
          requestId: created.request.id,
          accessConfirmation: confirm(B, "https-candidate", 0),
          now: 2_000,
        });
        expect(listAccessOrigins(harness.opened.db)).toEqual([]);
        expect(getDeviceRequestById(harness.opened.db, created.request.id)?.status).toBe(
          "approved",
        );

        expect(() => redeem(harness.options, created, approved.code, A, 3_000)).toThrow(
          expect.objectContaining({ code: "ORIGIN_INVALID" }),
        );
        expect(listAccessOrigins(harness.opened.db)).toEqual([]);

        expect(() => redeem(harness.options, created, "WRONG00000", B, 3_000)).toThrow(
          expect.objectContaining({ code: "CODE_INVALID" }),
        );
        expect(listAccessOrigins(harness.opened.db)).toEqual([]);

        const redeemed = redeem(harness.options, created, approved.code, B, 3_000);
        expect(redeemed.kind).toBe("enrollment");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);
        expect(getDeviceRequestById(harness.opened.db, created.request.id)).toMatchObject({
          status: "enrollment_pending",
          bindingRevision: 1,
        });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });

        const audit = listRecentAudit(harness.opened.db, 200);
        expect(audit.map((row) => row.action)).toEqual(
          expect.arrayContaining([
            "pairing.approve_denied",
            "pairing.redeem_failed",
            "access.binding.changed",
          ]),
        );
        const details = audit.map((row) => row.detailsJson).join(" ");
        expect(details).not.toContain(approved.code);
        expect(details).not.toContain("WRONG00000");
      } finally {
        harness.opened.close();
      }
    });
  });

  it("replaces the single active external origin with independent per-origin revisions while preserving credentials", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        await createAccessOrigin(harness.opened.db, { origin: A, now: 10 });

        const device = createTrustedDevice(harness.opened.db, { label: "A device", createdAt: 1 });
        createWebAuthnCredential(harness.opened.db, {
          deviceId: device.id,
          credentialId: "credential-a",
          publicKey: "key-a",
          rpId: "a.example.test",
          createdAt: 1,
        });

        const oldSession = issueSession(harness.opened.db, {
          deviceId: device.id,
          origin: A,
          now: 1,
          ttlMinutes: 1_000,
        });
        const oldChallenge = createChallenge(harness.opened.db, {
          type: "authentication",
          challenge: "challenge-a",
          origin: A,
          createdAt: 1,
          expiresAt: 100_000,
        });
        const oldPending = request(harness.options, A, 1_500);
        expect(oldPending.request).toMatchObject({ accessKind: "https", bindingRevision: 1 });

        const revokedEvents: string[] = [];
        const listener = (event: { sessionId: string; reason: string }) => {
          revokedEvents.push(`${event.sessionId}:${event.reason}`);
        };
        sessionEvents.on("session.revoked", listener);

        try {
          const candidateB = request(harness.options, B, 1_000);
          const approved = approvePairingRequest(harness.options, {
            requestId: candidateB.request.id,
            accessConfirmation: confirm(B, "https-candidate", 0),
            now: 2_000,
          });
          expect(revokedEvents).toEqual([]);
          const redeemed = redeem(harness.options, candidateB, approved.code, B, 3_000);
          expect(redeemed.kind).toBe("enrollment");
          expect(listAccessOrigins(harness.opened.db)).toEqual([
            expect.objectContaining({ origin: A, enabled: false, revision: 2 }),
            expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
          ]);
          expect(revokedEvents).toEqual([`${oldSession.session.id}:binding_changed`]);
          expect(
            resolveActiveSession(harness.opened.db, oldSession.token, { now: 3_001 }),
          ).toBeNull();
          expect(getChallenge(harness.opened.db, oldChallenge.id)?.consumedAt).toBe(3_000);
          expect(getDeviceRequestById(harness.opened.db, oldPending.request.id)?.status).toBe(
            "expired",
          );
          expect(listActiveCredentialsByRpId(harness.opened.db, "a.example.test")).toHaveLength(1);

          const sessionB = issueSession(harness.opened.db, {
            deviceId: device.id,
            origin: B,
            now: 3_500,
            ttlMinutes: 1_000,
          });
          const candidateA = request(harness.options, A, 4_000);
          expect(candidateA.request).toMatchObject({
            accessKind: "https-candidate",
            bindingRevision: 2,
          });
          const approvedA = approvePairingRequest(harness.options, {
            requestId: candidateA.request.id,
            accessConfirmation: confirm(A, "https-candidate", 2),
            now: 5_000,
          });
          const redeemedA = redeem(harness.options, candidateA, approvedA.code, A, 6_000);
          expect(redeemedA.kind).toBe("enrollment");
          expect(listAccessOrigins(harness.opened.db)).toEqual([
            expect.objectContaining({ origin: A, enabled: true, revision: 3 }),
            expect.objectContaining({ origin: B, enabled: false, revision: 2 }),
          ]);
          expect(revokedEvents).toContain(`${sessionB.session.id}:binding_changed`);
          expect(
            resolveActiveSession(harness.opened.db, sessionB.token, { now: 6_001 }),
          ).toBeNull();
          expect(
            resolveActiveSession(harness.opened.db, oldSession.token, { now: 6_001 }),
          ).toBeNull();
          expect(listActiveCredentialsByRpId(harness.opened.db, "a.example.test")).toHaveLength(1);
        } finally {
          sessionEvents.off("session.revoked", listener);
        }
      } finally {
        harness.opened.close();
      }
    });
  });

  it("keeps per-origin requests independent and rolls back failed origin replacement atomically", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        await createAccessOrigin(harness.opened.db, { origin: A, now: 10 });
        const oldSession = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-a",
          kind: "passkey",
          origin: A,
          createdAt: 1,
          expiresAt: 100_000,
        });
        expect(oldSession.origin).toBe(A);

        const requestB = request(harness.options, B, 1_000);
        const requestC = request(harness.options, C, 1_000);
        const approvedB = approvePairingRequest(harness.options, {
          requestId: requestB.request.id,
          accessConfirmation: confirm(B, "https-candidate", 0),
          now: 2_000,
        });
        const approvedC = approvePairingRequest(harness.options, {
          requestId: requestC.request.id,
          accessConfirmation: confirm(C, "https-candidate", 0),
          now: 2_000,
        });

        const first = redeem(harness.options, requestB, approvedB.code, B, 3_000);
        expect(first.kind).toBe("enrollment");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: false, revision: 2 }),
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);

        // C's own origin revision is independent from B's change.
        const second = redeem(harness.options, requestC, approvedC.code, C, 3_001);
        expect(second.kind).toBe("enrollment");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: false, revision: 2 }),
          expect.objectContaining({ origin: B, enabled: false, revision: 2 }),
          expect.objectContaining({ origin: C, enabled: true, revision: 1 }),
        ]);

        // Roll back origin changes + invalidation + enrollment when the audit write fails.
        const requestD = request(harness.options, B, 3_500);
        expect(requestD.request.bindingRevision).toBe(2);
        const approvedD = approvePairingRequest(harness.options, {
          requestId: requestD.request.id,
          accessConfirmation: confirm(B, "https-candidate", 2),
          now: 3_600,
        });
        const sessionC = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-c",
          kind: "passkey",
          origin: C,
          createdAt: 3_700,
          expiresAt: 100_000,
        });
        harness.opened.sqlite.exec(
          "CREATE TRIGGER fail_binding_audit BEFORE INSERT ON audit_logs WHEN NEW.action = 'access.binding.changed' BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END",
        );
        expect(() => redeem(harness.options, requestD, approvedD.code, B, 4_000)).toThrow();
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: false, revision: 2 }),
          expect.objectContaining({ origin: B, enabled: false, revision: 2 }),
          expect.objectContaining({ origin: C, enabled: true, revision: 1 }),
        ]);
        expect(
          harness.opened.sqlite
            .prepare("SELECT revoked_at FROM browser_sessions WHERE id = ?")
            .get(sessionC.id),
        ).toEqual({ revoked_at: null });
        expect(getDeviceRequestById(harness.opened.db, requestD.request.id)?.status).toBe(
          "approved",
        );
        expect(
          harness.opened.sqlite
            .prepare("SELECT count(*) AS n FROM browser_sessions WHERE origin = ?")
            .get(B),
        ).toEqual({ n: 0 });
        harness.opened.sqlite.exec("DROP TRIGGER fail_binding_audit");

        const retry = redeem(harness.options, requestD, approvedD.code, B, 4_100);
        expect(retry.kind).toBe("enrollment");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: false, revision: 2 }),
          expect.objectContaining({ origin: B, enabled: true, revision: 3 }),
          expect.objectContaining({ origin: C, enabled: false, revision: 2 }),
        ]);
      } finally {
        harness.opened.close();
      }
    });
  });

  it("fails closed when stored origin metadata is corrupt", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        await createAccessOrigin(harness.opened.db, { origin: A, now: 10 });
        harness.opened.sqlite.pragma("ignore_check_constraints = ON");
        harness.opened.sqlite.exec("UPDATE access_origins SET revision = 0");
        harness.opened.sqlite.pragma("ignore_check_constraints = OFF");
        expect(() => request(harness.options, LOCAL)).toThrow(/corrupt/i);
        expect(() => getOriginBindingState(harness.opened.db, A)).toThrow(/corrupt/i);
        expect(() => listAccessOrigins(harness.opened.db)).toThrow(/corrupt/i);
      } finally {
        harness.opened.close();
      }
    });
  });

  it("uses the confirmed external origin for WebAuthn RP ID and preserves credentials across rebinding", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();
      let clock = 3_000;
      const webauthnOptions = { ...harness.options, now: () => clock };
      try {
        const created = request(harness.options, A);
        const approved = approvePairingRequest(harness.options, {
          requestId: created.request.id,
          accessConfirmation: confirm(A, "https-candidate", 0),
          now: 2_000,
        });
        const redeemed = redeem(harness.options, created, approved.code, A, 3_000);
        expect(redeemed.kind).toBe("enrollment");
        expect(getOriginBindingState(harness.opened.db, A)).toEqual({
          registered: true,
          enabled: true,
          revision: 1,
        });

        const entryWebAuthn = deriveEntryWebAuthn({
          kind: "https",
          origin: A,
          hostname: "a.example.test",
        });
        expect(entryWebAuthn).toMatchObject({
          enabled: true,
          origin: A,
          rpId: "a.example.test",
        });

        const options = await registrationOptions(webauthnOptions, {
          origin: A,
          enrollmentToken: redeemed.token,
          webAuthn: entryWebAuthn,
        });
        expect(options.options.rp.id).toBe("a.example.test");
        const response = registrationResponse(authenticator, {
          challenge: options.options.challenge,
          origin: A,
          rpId: "a.example.test",
        });
        const session = await verifyRegistration(webauthnOptions, {
          origin: A,
          enrollmentToken: redeemed.token,
          challengeId: options.challengeId,
          response: response as never,
          webAuthn: entryWebAuthn,
        });
        expect(session.kind).toBe("passkey");
        expect(
          harness.opened.sqlite.prepare("SELECT rp_id FROM webauthn_credentials").get(),
        ).toEqual({ rp_id: "a.example.test" });
        expect(
          harness.opened.sqlite
            .prepare("SELECT origin FROM browser_sessions WHERE id = ?")
            .get(session.sessionId),
        ).toEqual({ origin: A });

        const candidateB = request(harness.options, B);
        const approvedB = approvePairingRequest(harness.options, {
          requestId: candidateB.request.id,
          accessConfirmation: confirm(B, "https-candidate", 0),
          now: 4_000,
        });
        redeem(harness.options, candidateB, approvedB.code, B, 5_000);
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: false, revision: 2 }),
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);
        expect(listActiveCredentialsByRpId(harness.opened.db, "a.example.test")).toHaveLength(1);

        const candidateA = request(harness.options, A);
        expect(candidateA.request).toMatchObject({
          accessKind: "https-candidate",
          bindingRevision: 2,
        });
        const approvedA = approvePairingRequest(harness.options, {
          requestId: candidateA.request.id,
          accessConfirmation: confirm(A, "https-candidate", 2),
          now: 6_000,
        });
        redeem(harness.options, candidateA, approvedA.code, A, 7_000);
        expect(getOriginBindingState(harness.opened.db, A)).toEqual({
          registered: true,
          enabled: true,
          revision: 3,
        });
        clock = 7_000;
        const authOptions = await authenticationOptions(webauthnOptions, {
          origin: A,
          webAuthn: entryWebAuthn,
        });
        const authResponse = authenticationResponse(authenticator, {
          challenge: authOptions.options.challenge,
          origin: A,
          rpId: "a.example.test",
          counter: 2,
        });
        const loggedIn = await verifyAuthentication(webauthnOptions, {
          origin: A,
          challengeId: authOptions.challengeId,
          response: authResponse as never,
          webAuthn: entryWebAuthn,
        });
        expect(loggedIn.kind).toBe("passkey");
      } finally {
        harness.opened.close();
      }
    });
  });
});
