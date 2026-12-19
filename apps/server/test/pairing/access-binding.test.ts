import { randomBytes } from "node:crypto";
import path from "node:path";
import { deriveWebAuthn, type WebAuthnRuntime } from "@larness/shared";
import { describe, expect, it } from "vitest";
import { resolveActiveSession } from "../../src/auth/sessions.js";
import { type OpenedDatabase, openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import {
  ACCESS_BINDING_REVISION_KEY,
  ACCESS_EXTERNAL_ORIGIN_KEY,
  getAccessBinding,
  setAccessBinding,
} from "../../src/db/repositories/access-binding.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createAuthSettings } from "../../src/db/repositories/auth-settings.js";
import { createBrowserSession } from "../../src/db/repositories/browser-sessions.js";
import { getDeviceRequestById } from "../../src/db/repositories/device-requests.js";
import { deleteMeta, setMeta } from "../../src/db/repositories/meta.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
import { createChallenge, getChallenge } from "../../src/db/repositories/webauthn-challenges.js";
import {
  createWebAuthnCredential,
  listActiveCredentialsByRpId,
} from "../../src/db/repositories/webauthn-credentials.js";
import {
  approvePairingRequest,
  createPairingRequest,
  isPairingTrustAvailable,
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
  accessKind: "lan-http" | "https-candidate" | "https",
  revision: number,
) {
  return { origin, accessKind, bindingRevision: revision };
}

describe("pairing access confirmations and binding changes", () => {
  it("requires matching access confirmation for LAN HTTP and hides trust", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        const created = request(harness.options, LAN);
        expect(created.request).toMatchObject({
          clientOrigin: LAN,
          accessKind: "lan-http",
          bindingRevision: 0,
        });

        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            decision: "allow_once",
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "ORIGIN_INVALID" }));

        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            decision: "allow_once",
            accessConfirmation: confirm(LAN, "https-candidate", 0),
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "ORIGIN_INVALID" }));

        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            decision: "allow_once",
            accessConfirmation: confirm(LAN, "lan-http", 1),
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));

        const approved = approvePairingRequest(harness.options, {
          requestId: created.request.id,
          decision: "allow_once",
          accessConfirmation: confirm(LAN, "lan-http", 0),
          now: 2_000,
        });
        expect(approved.code).toHaveLength(10);

        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: request(harness.options, LAN).request.id,
            decision: "trust",
            accessConfirmation: confirm(LAN, "lan-http", 0),
            now: 3_000,
          }),
        ).toThrow(expect.objectContaining({ code: "ORIGIN_INVALID" }));

        const second = request(harness.options, LAN);
        expect(
          isPairingTrustAvailable(
            harness.options,
            second.request,
            getAccessBinding(harness.opened.db),
          ),
        ).toBe(false);

        const redeemed = redeemPairingCode(harness.options, {
          requestId: created.request.id,
          code: approved.code,
          origin: LAN,
          now: 3_000,
        });
        expect(redeemed.kind).toBe("session");
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: null, revision: 0 });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("does not change binding on candidate approval or failed redemption, and binds on successful redemption", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        const created = request(harness.options, B);
        expect(created.request).toMatchObject({
          clientOrigin: B,
          accessKind: "https-candidate",
          bindingRevision: 0,
        });
        expect(
          isPairingTrustAvailable(
            harness.options,
            created.request,
            getAccessBinding(harness.opened.db),
          ),
        ).toBe(true);

        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            decision: "allow_once",
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "ORIGIN_INVALID" }));
        expect(() =>
          approvePairingRequest(harness.options, {
            requestId: created.request.id,
            decision: "allow_once",
            accessConfirmation: confirm(B, "https-candidate", 1),
            now: 2_000,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));

        const approved = approvePairingRequest(harness.options, {
          requestId: created.request.id,
          decision: "allow_once",
          accessConfirmation: confirm(B, "https-candidate", 0),
          now: 2_000,
        });
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: null, revision: 0 });
        expect(getDeviceRequestById(harness.opened.db, created.request.id)?.status).toBe(
          "approved",
        );

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: created.request.id,
            code: approved.code,
            origin: A,
            now: 3_000,
          }),
        ).toThrow(expect.objectContaining({ code: "ORIGIN_INVALID" }));
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: null, revision: 0 });

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: created.request.id,
            code: "WRONG00000",
            origin: B,
            now: 3_000,
          }),
        ).toThrow(expect.objectContaining({ code: "CODE_INVALID" }));
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: null, revision: 0 });

        const redeemed = redeemPairingCode(harness.options, {
          requestId: created.request.id,
          code: approved.code,
          origin: B,
          now: 3_000,
        });
        expect(redeemed.kind).toBe("session");
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: B, revision: 1 });
        expect(getDeviceRequestById(harness.opened.db, created.request.id)).toMatchObject({
          status: "redeemed",
          bindingRevision: 1,
        });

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

  it("rebinding invalidates old origin sessions, pairings and challenges but preserves credentials and avoids revival", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        setAccessBinding(harness.opened.db, {
          externalOrigin: A,
          expectedRevision: 0,
          now: 10,
        });

        const device = createTrustedDevice(harness.opened.db, { label: "A device", createdAt: 1 });
        createWebAuthnCredential(harness.opened.db, {
          deviceId: device.id,
          credentialId: "credential-a",
          publicKey: "key-a",
          rpId: "a.example.test",
          createdAt: 1,
        });

        const oldSession = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-a-session",
          kind: "passkey",
          origin: A,
          createdAt: 1,
          expiresAt: 100_000,
          deviceId: device.id,
        });
        const oldChallenge = createChallenge(harness.opened.db, {
          type: "authentication",
          challenge: "challenge-a",
          origin: A,
          createdAt: 1,
          expiresAt: 100_000,
        });
        const oldPending = request(harness.options, A, 1_500);
        expect(oldPending.request.accessKind).toBe("https");

        const revokedEvents: string[] = [];
        const listener = (event: { sessionId: string; reason: string }) => {
          revokedEvents.push(`${event.sessionId}:${event.reason}`);
        };
        sessionEvents.on("session.revoked", listener);

        try {
          const candidateB = request(harness.options, B, 1_000);
          const approved = approvePairingRequest(harness.options, {
            requestId: candidateB.request.id,
            decision: "allow_once",
            accessConfirmation: confirm(B, "https-candidate", 1),
            now: 2_000,
          });
          expect(revokedEvents).toEqual([]);
          const redeemed = redeemPairingCode(harness.options, {
            requestId: candidateB.request.id,
            code: approved.code,
            origin: B,
            now: 3_000,
          });
          expect(redeemed.kind).toBe("session");
          expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: B, revision: 2 });
          expect(revokedEvents).toEqual([`${oldSession.id}:binding_changed`]);
          expect(
            resolveActiveSession(harness.opened.db, "hash-a-session", { now: 3_001 }),
          ).toBeNull();
          expect(getChallenge(harness.opened.db, oldChallenge.id)?.consumedAt).toBe(3_000);
          expect(getDeviceRequestById(harness.opened.db, oldPending.request.id)?.status).toBe(
            "expired",
          );
          expect(listActiveCredentialsByRpId(harness.opened.db, "a.example.test")).toHaveLength(1);

          const sessionB = (redeemed as { clientSessionId: string }).clientSessionId;
          expect(
            harness.opened.sqlite
              .prepare("SELECT origin FROM browser_sessions WHERE id = ?")
              .get(sessionB),
          ).toEqual({ origin: B });

          // Re-confirm A: B sessions are revoked, A credential remains and old A session stays revoked.
          const candidateA = request(harness.options, A, 4_000);
          expect(candidateA.request.accessKind).toBe("https-candidate");
          const approvedA = approvePairingRequest(harness.options, {
            requestId: candidateA.request.id,
            decision: "allow_once",
            accessConfirmation: confirm(A, "https-candidate", 2),
            now: 5_000,
          });
          const redeemedA = redeemPairingCode(harness.options, {
            requestId: candidateA.request.id,
            code: approvedA.code,
            origin: A,
            now: 6_000,
          });
          expect(redeemedA.kind).toBe("session");
          expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: A, revision: 3 });
          expect(revokedEvents).toContain(`${sessionB}:binding_changed`);
          expect(
            resolveActiveSession(harness.opened.db, "hash-a-session", { now: 6_001 }),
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

  it("allows at most one concurrent candidate binding and rolls back failures atomically", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        setAccessBinding(harness.opened.db, {
          externalOrigin: A,
          expectedRevision: 0,
          now: 10,
        });
        const oldSession = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-a",
          kind: "once",
          origin: A,
          createdAt: 1,
          expiresAt: 100_000,
        });

        const requestB = request(harness.options, B, 1_000);
        const requestC = request(harness.options, C, 1_000);
        const approvedB = approvePairingRequest(harness.options, {
          requestId: requestB.request.id,
          decision: "allow_once",
          accessConfirmation: confirm(B, "https-candidate", 1),
          now: 2_000,
        });
        const approvedC = approvePairingRequest(harness.options, {
          requestId: requestC.request.id,
          decision: "allow_once",
          accessConfirmation: confirm(C, "https-candidate", 1),
          now: 2_000,
        });

        const first = redeemPairingCode(harness.options, {
          requestId: requestB.request.id,
          code: approvedB.code,
          origin: B,
          now: 3_000,
        });
        expect(first.kind).toBe("session");
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: B, revision: 2 });

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: requestC.request.id,
            code: approvedC.code,
            origin: C,
            now: 3_001,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: B, revision: 2 });
        expect(getDeviceRequestById(harness.opened.db, requestC.request.id)?.status).toBe(
          "approved",
        );

        // Roll back binding + invalidation + redemption when the audit write fails.
        const requestD = request(harness.options, C, 3_500);
        const approvedD = approvePairingRequest(harness.options, {
          requestId: requestD.request.id,
          decision: "allow_once",
          accessConfirmation: confirm(C, "https-candidate", 2),
          now: 3_600,
        });
        // A fresh A-binding session should survive a failed C redemption.
        const sessionB = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-b",
          kind: "once",
          origin: B,
          createdAt: 3_700,
          expiresAt: 100_000,
        });
        harness.opened.sqlite.exec(
          "CREATE TRIGGER fail_binding_audit BEFORE INSERT ON audit_logs WHEN NEW.action = 'access.binding.changed' BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END",
        );
        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: requestD.request.id,
            code: approvedD.code,
            origin: C,
            now: 4_000,
          }),
        ).toThrow();
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: B, revision: 2 });
        expect(
          harness.opened.sqlite
            .prepare("SELECT revoked_at FROM browser_sessions WHERE id = ?")
            .get(sessionB.id),
        ).toEqual({ revoked_at: null });
        expect(getDeviceRequestById(harness.opened.db, requestD.request.id)?.status).toBe(
          "approved",
        );
        expect(
          harness.opened.sqlite
            .prepare("SELECT count(*) AS n FROM browser_sessions WHERE origin = ?")
            .get(C),
        ).toEqual({ n: 0 });
        harness.opened.sqlite.exec("DROP TRIGGER fail_binding_audit");

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: requestC.request.id,
            code: approvedC.code,
            origin: C,
            now: 4_100,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));
        expect(oldSession.id).toBeTruthy();
      } finally {
        harness.opened.close();
      }
    });
  });

  it("fails closed when binding metadata is corrupt", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        setMeta(harness.opened.db, ACCESS_BINDING_REVISION_KEY, "bad", 1);
        expect(() => request(harness.options, LOCAL)).toThrow(/corrupt/i);

        deleteMeta(harness.opened.db, ACCESS_BINDING_REVISION_KEY);
        setMeta(harness.opened.db, ACCESS_EXTERNAL_ORIGIN_KEY, A, 2);
        expect(() => request(harness.options, LOCAL)).toThrow(/corrupt/i);

        setMeta(harness.opened.db, ACCESS_BINDING_REVISION_KEY, "0", 2);
        expect(() => request(harness.options, LOCAL)).toThrow(/corrupt/i);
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
          decision: "trust",
          accessConfirmation: confirm(A, "https-candidate", 0),
          now: 2_000,
        });
        const redeemed = redeemPairingCode(harness.options, {
          requestId: created.request.id,
          code: approved.code,
          origin: A,
          now: 3_000,
        });
        expect(redeemed.kind).toBe("enrollment");
        if (redeemed.kind !== "enrollment") throw new Error("expected enrollment");
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: A, revision: 1 });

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

        // Old credential remains usable for RP A after switching away and back.
        const candidateB = request(harness.options, B);
        const approvedB = approvePairingRequest(harness.options, {
          requestId: candidateB.request.id,
          decision: "allow_once",
          accessConfirmation: confirm(B, "https-candidate", 1),
          now: 4_000,
        });
        redeemPairingCode(harness.options, {
          requestId: candidateB.request.id,
          code: approvedB.code,
          origin: B,
          now: 5_000,
        });
        expect(getAccessBinding(harness.opened.db)).toEqual({ externalOrigin: B, revision: 2 });
        expect(listActiveCredentialsByRpId(harness.opened.db, "a.example.test")).toHaveLength(1);

        const candidateA = request(harness.options, A);
        const approvedA = approvePairingRequest(harness.options, {
          requestId: candidateA.request.id,
          decision: "allow_once",
          accessConfirmation: confirm(A, "https-candidate", 2),
          now: 6_000,
        });
        redeemPairingCode(harness.options, {
          requestId: candidateA.request.id,
          code: approvedA.code,
          origin: A,
          now: 7_000,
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
