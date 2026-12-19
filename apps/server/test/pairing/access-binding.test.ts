import { randomBytes } from "node:crypto";
import path from "node:path";
import { deriveWebAuthn, type WebAuthnRuntime } from "@larness/shared";
import { describe, expect, it } from "vitest";
import { issueSession, resolveActiveSession } from "../../src/auth/sessions.js";
import { hashToken } from "../../src/auth/tokens.js";
import { type OpenedDatabase, openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import {
  createAccessOrigin,
  getOriginBindingState,
  listAccessOrigins,
} from "../../src/db/repositories/access-origins.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createAuthSettings } from "../../src/db/repositories/auth-settings.js";
import {
  getDeviceRequestByEnrollmentTokenHash,
  getDeviceRequestById,
} from "../../src/db/repositories/device-requests.js";
import { createChallenge, getChallenge } from "../../src/db/repositories/webauthn-challenges.js";
import { listActiveCredentialsByRpId } from "../../src/db/repositories/webauthn-credentials.js";
import {
  approvePairingRequest,
  createPairingRequest,
  type PairingServiceOptions,
  redeemPairingCode,
} from "../../src/pairing/service.js";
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
  type SoftwareAuthenticator,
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

function entryRuntime(origin: string): WebAuthnRuntime {
  const url = new URL(origin);
  if (url.hostname === "localhost") return deriveWebAuthn({ port: Number(url.port) });
  return deriveEntryWebAuthn({
    kind: "https",
    origin,
    hostname: url.hostname,
  });
}

function serviceOptionsForEnrollment(harness: Harness, enrollmentToken: string) {
  const row = getDeviceRequestByEnrollmentTokenHash(harness.opened.db, hashToken(enrollmentToken));
  const expiresAt = row?.enrollmentExpiresAt ?? 5_000;
  const now = Math.max(1, expiresAt - 60_000);
  return { ...harness.options, now: () => now };
}

async function registerEnrollment(
  harness: Harness,
  origin: string,
  enrollmentToken: string,
  authenticator: SoftwareAuthenticator = createSoftwareAuthenticator(),
) {
  const webAuthn = entryRuntime(origin);
  const webAuthnOptions = serviceOptionsForEnrollment(harness, enrollmentToken);
  const options = await registrationOptions(webAuthnOptions, {
    origin,
    enrollmentToken,
    webAuthn,
  });
  const verified = await verifyRegistration(webAuthnOptions, {
    origin,
    enrollmentToken,
    challengeId: options.challengeId,
    response: registrationResponse(authenticator, {
      challenge: options.options.challenge,
      origin,
      rpId: webAuthn.rpId,
    }) as never,
    webAuthn,
  });
  return { authenticator, options, session: verified };
}

async function registerOrigin(
  harness: Harness,
  origin: string,
  authenticator: SoftwareAuthenticator = createSoftwareAuthenticator(),
  now = 1_000,
) {
  const state = origin === LOCAL ? null : getOriginBindingState(harness.opened.db, origin);
  const accessKind =
    origin === LOCAL
      ? "localhost"
      : state?.registered && state.enabled
        ? "https"
        : "https-candidate";
  const revision = origin === LOCAL ? 0 : (state?.revision ?? 0);
  const created = request(harness.options, origin, now);
  const approved = approvePairingRequest(harness.options, {
    requestId: created.request.id,
    accessConfirmation: confirm(origin, accessKind, revision),
    now: now + 1_000,
  });
  const redeemed = redeem(harness.options, created, approved.code, origin, now + 2_000);
  const registered = await registerEnrollment(harness, origin, redeemed.token, authenticator);
  return { created, approved, redeemed, ...registered };
}

describe("pairing access confirmations and per-origin state", () => {
  it("only registers localhost and non-IP HTTPS entries and issues a session only after registration", async () => {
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
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get(),
        ).toEqual({ n: 0 });

        const registered = await registerEnrollment(harness, LOCAL, redeemed.token);
        expect(registered.session.kind).toBe("passkey");
        expect(listAccessOrigins(harness.opened.db)).toEqual([]);
        expect(
          harness.opened.sqlite
            .prepare(
              "SELECT rp_id, origin FROM webauthn_credentials c JOIN browser_sessions s ON s.device_id = c.device_id",
            )
            .get(),
        ).toEqual({ rp_id: "localhost", origin: LOCAL });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("does not enable a candidate origin until registration verification succeeds", async () => {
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
        expect(() => redeem(harness.options, created, "WRONG00000", B, 3_000)).toThrow(
          expect.objectContaining({ code: "CODE_INVALID" }),
        );
        expect(listAccessOrigins(harness.opened.db)).toEqual([]);

        const redeemed = redeem(harness.options, created, approved.code, B, 3_000);
        expect(redeemed.kind).toBe("enrollment");
        expect(listAccessOrigins(harness.opened.db)).toEqual([]);
        expect(getDeviceRequestById(harness.opened.db, created.request.id)).toMatchObject({
          status: "enrollment_pending",
          bindingRevision: 0,
        });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });

        const registered = await registerEnrollment(harness, B, redeemed.token);
        expect(registered.session.kind).toBe("passkey");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);
        expect(getDeviceRequestById(harness.opened.db, created.request.id)).toMatchObject({
          status: "redeemed",
          bindingRevision: 1,
        });
        expect(
          harness.opened.sqlite
            .prepare("SELECT count(*) AS n FROM browser_sessions WHERE origin = ?")
            .get(B),
        ).toEqual({ n: 1 });

        const audit = listRecentAudit(harness.opened.db, 200);
        expect(audit.map((row) => row.action)).toEqual(
          expect.arrayContaining([
            "pairing.approve_denied",
            "pairing.redeem_failed",
            "access.origin.enabled",
            "auth.passkey.registered",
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

  it("keeps existing origins, sessions, pending requests and credentials when another origin registers", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        const registeredA = await registerOrigin(harness, A);
        const oldSession = registeredA.session;
        const oldChallenge = createChallenge(harness.opened.db, {
          type: "authentication",
          challenge: "challenge-a",
          origin: A,
          createdAt: 1,
          expiresAt: 100_000,
        });
        const oldPending = request(harness.options, A, 4_000);

        const registeredB = await registerOrigin(harness, B, createSoftwareAuthenticator(), 5_000);
        expect(registeredB.session.kind).toBe("passkey");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: true, revision: 1 }),
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);
        expect(getChallenge(harness.opened.db, oldChallenge.id)?.consumedAt).toBeNull();
        expect(getDeviceRequestById(harness.opened.db, oldPending.request.id)?.status).toBe(
          "pending",
        );
        expect(listActiveCredentialsByRpId(harness.opened.db, "a.example.test")).toHaveLength(1);
        expect(oldSession.sessionId).toBeTruthy();
        expect(
          harness.opened.sqlite
            .prepare("SELECT revoked_at FROM browser_sessions WHERE id = ?")
            .get(oldSession.sessionId),
        ).toEqual({ revoked_at: null });
        const legacySession = issueSession(harness.opened.db, {
          deviceId: registeredA.session.deviceId,
          origin: A,
          now: 1,
          ttlMinutes: 1_000,
        });
        expect(
          resolveActiveSession(harness.opened.db, legacySession.token, {
            now: 6_000,
            origin: A,
          }),
        ).not.toBeNull();
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rolls back device, credential, session and origin changes when registration commit fails", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();
      try {
        const created = request(harness.options, C);
        const approved = approvePairingRequest(harness.options, {
          requestId: created.request.id,
          accessConfirmation: confirm(C, "https-candidate", 0),
          now: 2_000,
        });
        const redeemed = redeem(harness.options, created, approved.code, C, 3_000);
        const webAuthnOptions = serviceOptionsForEnrollment(harness, redeemed.token);
        const options = await registrationOptions(webAuthnOptions, {
          origin: C,
          enrollmentToken: redeemed.token,
          webAuthn: entryRuntime(C),
        });
        harness.opened.sqlite.exec(
          "CREATE TRIGGER fail_origin_audit BEFORE INSERT ON audit_logs WHEN NEW.action = 'access.origin.enabled' BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END",
        );
        await expect(
          verifyRegistration(webAuthnOptions, {
            origin: C,
            enrollmentToken: redeemed.token,
            challengeId: options.challengeId,
            response: registrationResponse(authenticator, {
              challenge: options.options.challenge,
              origin: C,
              rpId: "c.example.test",
            }) as never,
            webAuthn: entryRuntime(C),
          }),
        ).rejects.toMatchObject({ code: "PASSKEY_REGISTRATION_FAILED" });
        harness.opened.sqlite.exec("DROP TRIGGER fail_origin_audit");

        expect(listAccessOrigins(harness.opened.db)).toEqual([]);
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM webauthn_credentials").get(),
        ).toEqual({ n: 0 });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get(),
        ).toEqual({ n: 0 });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });
        expect(getDeviceRequestById(harness.opened.db, created.request.id)).toMatchObject({
          status: "enrollment_pending",
        });

        const retryOptions = await registrationOptions(webAuthnOptions, {
          origin: C,
          enrollmentToken: redeemed.token,
          webAuthn: entryRuntime(C),
        });
        const retried = await verifyRegistration(webAuthnOptions, {
          origin: C,
          enrollmentToken: redeemed.token,
          challengeId: retryOptions.challengeId,
          response: registrationResponse(authenticator, {
            challenge: retryOptions.options.challenge,
            origin: C,
            rpId: "c.example.test",
          }) as never,
          webAuthn: entryRuntime(C),
        });
        expect(retried.kind).toBe("passkey");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: C, enabled: true, revision: 1 }),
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

  it("uses each origin hostname as RP ID, scopes credentials by RP and supports registering additional passkeys on an enabled origin", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticatorA = createSoftwareAuthenticator();
      const authenticatorB = createSoftwareAuthenticator();
      const authenticatorA2 = createSoftwareAuthenticator();
      let clock = 3_000;
      const webauthnOptions = { ...harness.options, now: () => clock };
      try {
        const registeredA = await registerOrigin(harness, A, authenticatorA);
        expect(registeredA.options.options.rp.id).toBe("a.example.test");
        expect(getOriginBindingState(harness.opened.db, A)).toEqual({
          registered: true,
          enabled: true,
          revision: 1,
        });
        expect(
          harness.opened.sqlite.prepare("SELECT rp_id FROM webauthn_credentials").get(),
        ).toEqual({ rp_id: "a.example.test" });
        expect(
          harness.opened.sqlite
            .prepare("SELECT origin FROM browser_sessions WHERE id = ?")
            .get(registeredA.session.sessionId),
        ).toEqual({ origin: A });

        const registeredB = await registerOrigin(harness, B, authenticatorB, 4_000);
        expect(registeredB.options.options.rp.id).toBe("b.example.test");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: true, revision: 1 }),
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);

        // Credential from A still authenticates on A after B was added.
        clock = 5_000;
        const authOptions = await authenticationOptions(webauthnOptions, {
          origin: A,
          webAuthn: entryRuntime(A),
        });
        const authResponse = authenticationResponse(authenticatorA, {
          challenge: authOptions.options.challenge,
          origin: A,
          rpId: "a.example.test",
          counter: 1,
        });
        const loggedIn = await verifyAuthentication(webauthnOptions, {
          origin: A,
          challengeId: authOptions.challengeId,
          response: authResponse as never,
          webAuthn: entryRuntime(A),
        });
        expect(loggedIn.kind).toBe("passkey");

        // Additional passkey on enabled origin A uses the existing origin revision and RP scope.
        const secondA = request(harness.options, A, 6_000);
        expect(secondA.request).toMatchObject({ accessKind: "https", bindingRevision: 1 });
        const approvedSecondA = approvePairingRequest(harness.options, {
          requestId: secondA.request.id,
          accessConfirmation: confirm(A, "https", 1),
          now: 7_000,
        });
        const redeemedSecondA = redeem(harness.options, secondA, approvedSecondA.code, A, 8_000);
        const secondOptions = await registrationOptions(webauthnOptions, {
          origin: A,
          enrollmentToken: redeemedSecondA.token,
          webAuthn: entryRuntime(A),
        });
        expect(secondOptions.options.rp.id).toBe("a.example.test");
        expect(secondOptions.options.excludeCredentials?.length).toBe(1);
        const secondVerified = await verifyRegistration(webauthnOptions, {
          origin: A,
          enrollmentToken: redeemedSecondA.token,
          challengeId: secondOptions.challengeId,
          response: registrationResponse(authenticatorA2, {
            challenge: secondOptions.options.challenge,
            origin: A,
            rpId: "a.example.test",
          }) as never,
          webAuthn: entryRuntime(A),
        });
        expect(secondVerified.kind).toBe("passkey");
        expect(listAccessOrigins(harness.opened.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: true, revision: 1 }),
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);
        expect(listActiveCredentialsByRpId(harness.opened.db, "a.example.test")).toHaveLength(2);
        expect(listActiveCredentialsByRpId(harness.opened.db, "b.example.test")).toHaveLength(1);
      } finally {
        harness.opened.close();
      }
    });
  });
});
