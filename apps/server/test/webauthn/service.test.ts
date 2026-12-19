import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { deriveWebAuthn, type WebAuthnRuntime } from "@larness/shared";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { describe, expect, it } from "vitest";
import { resolveActiveSession } from "../../src/auth/sessions.js";
import { type OpenedDatabase, openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import {
  createAccessOrigin,
  setAccessOriginEnabled,
} from "../../src/db/repositories/access-origins.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createAuthSettings } from "../../src/db/repositories/auth-settings.js";
import { createBrowserSession, revokeSession } from "../../src/db/repositories/browser-sessions.js";
import { getDeviceRequestById } from "../../src/db/repositories/device-requests.js";
import { ensureInstanceId, getMeta } from "../../src/db/repositories/meta.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
import { getChallenge } from "../../src/db/repositories/webauthn-challenges.js";
import { createWebAuthnCredential } from "../../src/db/repositories/webauthn-credentials.js";
import {
  approvePairingRequest,
  createPairingRequest,
  type PairingServiceOptions,
  redeemPairingCode,
} from "../../src/pairing/service.js";
import { sessionEvents } from "../../src/security/session-events.js";
import { instanceSuffix } from "../../src/webauthn/identity.js";
import { deriveEntryWebAuthn } from "../../src/webauthn/rp.js";
import {
  authenticationOptions,
  listDevices,
  registrationOptions,
  revokeDevice,
  verifyAuthentication,
  verifyRegistration,
  type WebAuthnServiceOptions,
} from "../../src/webauthn/service.js";
import { testConfig, withTempDir } from "../helpers.js";
import {
  authenticationResponse,
  createSoftwareAuthenticator,
  registrationResponse,
} from "./authenticator.js";

function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

const ORIGIN = "http://localhost:3210";
const NOW = 1_000;

interface Harness {
  opened: OpenedDatabase;
  options: WebAuthnServiceOptions;
  pairing: PairingServiceOptions;
}

async function setup(dir: string, webAuthnOverride?: WebAuthnRuntime): Promise<Harness> {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);

  const config = testConfig({ server: { port: 3210 } });
  const webAuthn = webAuthnOverride ?? deriveWebAuthn({ port: 3210 });
  const csrfKey = randomBytes(32);

  createAuthSettings(opened.db, { adminHash: "hash", initializedAt: NOW, now: NOW });
  ensureInstanceId(opened.db, NOW);

  return {
    opened,
    options: {
      db: opened.db,
      config,
      webAuthn,
      csrfKey,
      now: () => NOW,
      hostname: () => "MacBook-Pro",
    },
    pairing: {
      db: opened.db,
      config,
      webAuthn,
      csrfKey,
    },
  };
}

async function enroll(harness: Harness): Promise<{ token: string; requestId: string }> {
  const created = createPairingRequest(harness.pairing, {
    clientOrigin: ORIGIN,
    clientLabel: "MacBook",
    userAgent: "test-agent",
    now: NOW,
  });
  const approved = approvePairingRequest(harness.pairing, {
    requestId: created.request.id,
    accessConfirmation: { origin: ORIGIN, accessKind: "localhost", bindingRevision: 0 },
    now: NOW,
  });
  const redeemed = redeemPairingCode(harness.pairing, {
    requestId: created.request.id,
    code: approved.code,
    pollToken: created.pollToken,
    origin: ORIGIN,
    now: NOW,
  });

  if (redeemed.kind !== "enrollment") {
    throw new Error("expected enrollment");
  }

  return { token: redeemed.token, requestId: created.request.id };
}

describe("WebAuthn registration", () => {
  it("returns registration options bound to the enrollment", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const enrollment = await enroll(harness);
        const result = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
        });

        expect(result.options.rp.id).toBe("localhost");
        expect(result.options.attestation).toBe("none");
        expect(result.options.authenticatorSelection).toMatchObject({
          residentKey: "required",
          userVerification: "required",
        });
        expect(result.options.challenge).toBeTruthy();

        const instanceId = getMeta(harness.opened.db, "instance_id");
        expect(instanceId).not.toBeNull();
        const suffix = instanceSuffix(instanceId ?? "");
        expect(result.options.user.name).toBe(`localhost · macbook-pro · ${suffix}`);
        expect(result.options.user.displayName).toBe(
          `Larness · localhost · MacBook-Pro · ${suffix}`,
        );
        expect(result.options.user.id).toBe(
          isoBase64URL.fromBuffer(
            createHash("sha256")
              .update(instanceId ?? "", "utf8")
              .digest(),
          ),
        );

        const row = harness.opened.sqlite
          .prepare("SELECT type, request_id FROM webauthn_challenges WHERE id = ?")
          .get(result.challengeId) as { type: string; request_id: string };
        expect(row).toEqual({ type: "registration", request_id: enrollment.requestId });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("names passkey users per instance when hostnames match", async () => {
    await withTempDir(async (firstDir) => {
      await withTempDir(async (secondDir) => {
        const first = await setup(firstDir);
        const second = await setup(secondDir);

        try {
          const firstEnrollment = await enroll(first);
          const secondEnrollment = await enroll(second);
          const firstOptions = await registrationOptions(first.options, {
            origin: ORIGIN,
            enrollmentToken: firstEnrollment.token,
          });
          const secondOptions = await registrationOptions(second.options, {
            origin: ORIGIN,
            enrollmentToken: secondEnrollment.token,
          });

          expect(firstOptions.options.user.name).toMatch(/^localhost · macbook-pro · [0-9a-f]{4}$/);
          expect(secondOptions.options.user.name).toMatch(
            /^localhost · macbook-pro · [0-9a-f]{4}$/,
          );
          expect(firstOptions.options.user.name).not.toBe(secondOptions.options.user.name);
          expect(firstOptions.options.user.displayName).not.toBe(
            secondOptions.options.user.displayName,
          );
        } finally {
          first.opened.close();
          second.opened.close();
        }
      });
    });
  });

  it("rejects options without a valid enrollment or canonical origin", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        await expect(
          registrationOptions(harness.options, { origin: ORIGIN, enrollmentToken: "missing" }),
        ).rejects.toMatchObject({ code: "ENROLLMENT_EXPIRED" });

        const enrollment = await enroll(harness);
        await expect(
          registrationOptions(harness.options, {
            origin: "http://127.0.0.1:3210",
            enrollmentToken: enrollment.token,
          }),
        ).rejects.toMatchObject({ code: "ORIGIN_INVALID" });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects options when WebAuthn is not configured", async () => {
    await withTempDir(async (dir) => {
      const webAuthn: WebAuthnRuntime = {
        enabled: false,
        origin: ORIGIN,
        rpId: "localhost",
        rpName: "Larness",
        reason: "remote_http",
      };
      const harness = await setup(dir, webAuthn);

      try {
        await expect(
          registrationOptions(harness.options, { origin: ORIGIN, enrollmentToken: "x" }),
        ).rejects.toMatchObject({ code: "WEBAUTHN_NOT_CONFIGURED" });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("creates a device, credential and session after successful verification", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();

      try {
        const enrollment = await enroll(harness);
        const options = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
        });
        const response = registrationResponse(authenticator, {
          challenge: options.options.challenge,
          origin: ORIGIN,
          rpId: "localhost",
        });

        const session = await verifyRegistration(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
          challengeId: options.challengeId,
          response: response as never,
        });

        expect(session).toMatchObject({ kind: "passkey", backupEligible: true, backupState: true });
        expect(session.deviceId).toMatch(/^dev_/);
        expect(resolveActiveSession(harness.opened.db, session.token, { now: NOW })).not.toBeNull();

        const device = harness.opened.sqlite
          .prepare("SELECT label, revoked_at FROM trusted_devices")
          .get() as { label: string; revoked_at: number | null };
        expect(device).toEqual({ label: "MacBook", revoked_at: null });

        const credential = harness.opened.sqlite
          .prepare(
            "SELECT credential_id, counter, backup_eligible, backup_state, transports_json FROM webauthn_credentials",
          )
          .get() as {
          credential_id: string;
          counter: number;
          backup_eligible: number;
          backup_state: number;
          transports_json: string;
        };
        expect(credential.credential_id).toBeTruthy();
        expect(credential.counter).toBe(0);
        expect(credential.backup_eligible).toBe(1);
        expect(credential.backup_state).toBe(1);
        expect(credential.transports_json).toBe('["internal"]');

        expect(getDeviceRequestById(harness.opened.db, enrollment.requestId)).toMatchObject({
          status: "redeemed",
          enrollmentTokenHash: null,
        });
        expect(listRecentAudit(harness.opened.db, 50).map((row) => row.action)).toContain(
          "auth.passkey.registered",
        );
      } finally {
        harness.opened.close();
      }
    });
  });

  it("fails closed on invalid registration and consumes the challenge", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const enrollment = await enroll(harness);
        const options = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
        });

        await expect(
          verifyRegistration(harness.options, {
            origin: ORIGIN,
            enrollmentToken: enrollment.token,
            challengeId: options.challengeId,
            response: { id: "bogus" } as never,
          }),
        ).rejects.toMatchObject({ code: "PASSKEY_REGISTRATION_FAILED" });

        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get(),
        ).toEqual({ n: 0 });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });

        await expect(
          verifyRegistration(harness.options, {
            origin: ORIGIN,
            enrollmentToken: enrollment.token,
            challengeId: options.challengeId,
            response: { id: "bogus" } as never,
          }),
        ).rejects.toMatchObject({ code: "CHALLENGE_EXPIRED" });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects expired challenges and cross-enrollment challenges", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();

      try {
        const first = await enroll(harness);
        const firstOptions = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: first.token,
        });

        harness.opened.sqlite
          .prepare("UPDATE webauthn_challenges SET expires_at = ? WHERE id = ?")
          .run(0, firstOptions.challengeId);

        await expect(
          verifyRegistration(harness.options, {
            origin: ORIGIN,
            enrollmentToken: first.token,
            challengeId: firstOptions.challengeId,
            response: registrationResponse(authenticator, {
              challenge: firstOptions.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
            }) as never,
          }),
        ).rejects.toMatchObject({ code: "CHALLENGE_EXPIRED" });

        const second = await enroll(harness);
        const secondOptions = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: second.token,
        });

        await expect(
          verifyRegistration(harness.options, {
            origin: ORIGIN,
            enrollmentToken: first.token,
            challengeId: secondOptions.challengeId,
            response: registrationResponse(authenticator, {
              challenge: secondOptions.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
            }) as never,
          }),
        ).rejects.toMatchObject({ code: "PASSKEY_REGISTRATION_FAILED" });

        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get(),
        ).toEqual({ n: 0 });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("allows only one successful registration per enrollment", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();

      try {
        const enrollment = await enroll(harness);
        const first = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
        });
        const second = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
        });

        const attempts = await Promise.allSettled([
          verifyRegistration(harness.options, {
            origin: ORIGIN,
            enrollmentToken: enrollment.token,
            challengeId: first.challengeId,
            response: registrationResponse(authenticator, {
              challenge: first.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
            }) as never,
          }),
          verifyRegistration(harness.options, {
            origin: ORIGIN,
            enrollmentToken: enrollment.token,
            challengeId: second.challengeId,
            response: registrationResponse(authenticator, {
              challenge: second.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
            }) as never,
          }),
        ]);

        expect(attempts.filter((attempt) => attempt.status === "fulfilled")).toHaveLength(1);
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get(),
        ).toEqual({ n: 1 });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 1 });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects duplicate credentials", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();

      try {
        const first = await enroll(harness);
        const firstOptions = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: first.token,
        });
        await verifyRegistration(harness.options, {
          origin: ORIGIN,
          enrollmentToken: first.token,
          challengeId: firstOptions.challengeId,
          response: registrationResponse(authenticator, {
            challenge: firstOptions.options.challenge,
            origin: ORIGIN,
            rpId: "localhost",
          }) as never,
        });

        const second = await enroll(harness);
        const secondOptions = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: second.token,
        });

        await expect(
          verifyRegistration(harness.options, {
            origin: ORIGIN,
            enrollmentToken: second.token,
            challengeId: secondOptions.challengeId,
            response: registrationResponse(authenticator, {
              challenge: secondOptions.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
            }) as never,
          }),
        ).rejects.toMatchObject({ code: "PASSKEY_REGISTRATION_FAILED" });

        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get(),
        ).toEqual({ n: 1 });
      } finally {
        harness.opened.close();
      }
    });
  });
});

describe("WebAuthn authentication and revocation", () => {
  async function register(harness: Harness) {
    const authenticator = createSoftwareAuthenticator();
    const enrollment = await enroll(harness);
    const options = await registrationOptions(harness.options, {
      origin: ORIGIN,
      enrollmentToken: enrollment.token,
    });
    const session = await verifyRegistration(harness.options, {
      origin: ORIGIN,
      enrollmentToken: enrollment.token,
      challengeId: options.challengeId,
      response: registrationResponse(authenticator, {
        challenge: options.options.challenge,
        origin: ORIGIN,
        rpId: "localhost",
      }) as never,
    });

    return { authenticator, session };
  }

  it("logs in with a discoverable credential and updates the counter", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const { authenticator } = await register(harness);
        const options = await authenticationOptions(harness.options, { origin: ORIGIN });

        expect(options.options.allowCredentials).toEqual([]);
        expect(options.options.userVerification).toBe("required");

        const session = await verifyAuthentication(harness.options, {
          origin: ORIGIN,
          challengeId: options.challengeId,
          response: authenticationResponse(authenticator, {
            challenge: options.options.challenge,
            origin: ORIGIN,
            rpId: "localhost",
            counter: 1,
          }) as never,
        });

        expect(session.kind).toBe("passkey");

        const credential = harness.opened.sqlite
          .prepare("SELECT counter, backup_eligible FROM webauthn_credentials")
          .get() as { counter: number; backup_eligible: number };
        expect(credential.counter).toBe(1);
        expect(credential.backup_eligible).toBe(1);
        expect(listRecentAudit(harness.opened.db, 50).map((row) => row.action)).toContain(
          "auth.passkey.login",
        );
      } finally {
        harness.opened.close();
      }
    });
  });

  it("keeps independent browser sessions and rejects cross-RP, cross-instance and RP-less legacy credentials", async () => {
    await withTempDir(async (firstDir) => {
      await withTempDir(async (secondDir) => {
        const first = await setup(firstDir);
        const second = await setup(secondDir);
        try {
          const { authenticator } = await register(first);
          const firstOptions = await authenticationOptions(first.options, { origin: ORIGIN });
          const firstLogin = await verifyAuthentication(first.options, {
            origin: ORIGIN,
            challengeId: firstOptions.challengeId,
            response: authenticationResponse(authenticator, {
              challenge: firstOptions.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
              counter: 1,
            }) as never,
          });
          const secondOptions = await authenticationOptions(first.options, { origin: ORIGIN });
          const secondLogin = await verifyAuthentication(first.options, {
            origin: ORIGIN,
            challengeId: secondOptions.challengeId,
            response: authenticationResponse(authenticator, {
              challenge: secondOptions.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
              counter: 2,
            }) as never,
          });
          expect(firstLogin.sessionId).not.toBe(secondLogin.sessionId);
          expect(
            resolveActiveSession(first.opened.db, firstLogin.token, { now: NOW + 10 }),
          ).not.toBeNull();
          expect(
            resolveActiveSession(first.opened.db, secondLogin.token, { now: NOW + 10 }),
          ).not.toBeNull();
          revokeSession(first.opened.db, firstLogin.sessionId, NOW + 20);
          expect(
            resolveActiveSession(first.opened.db, firstLogin.token, { now: NOW + 30 }),
          ).toBeNull();
          expect(
            resolveActiveSession(first.opened.db, secondLogin.token, { now: NOW + 30 }),
          ).not.toBeNull();

          // Cross-RP: credential registered for A cannot authenticate on B even with B's RP ID signature.
          const legacyA = createSoftwareAuthenticator();
          await createAccessOrigin(first.opened.db, {
            origin: "https://a.example.test",
            enabled: true,
            now: NOW,
          });
          await createAccessOrigin(first.opened.db, {
            origin: "https://b.example.test",
            enabled: true,
            now: NOW,
          });
          const deviceA = createTrustedDevice(first.opened.db, { label: "A", createdAt: NOW });
          createWebAuthnCredential(first.opened.db, {
            deviceId: deviceA.id,
            credentialId: isoBase64URL.fromBuffer(Uint8Array.from(legacyA.credentialId)),
            publicKey: isoBase64URL.fromBuffer(Uint8Array.from(legacyA.cosePublicKey)),
            rpId: "a.example.test",
            createdAt: NOW,
          });
          const webAuthnB = deriveEntryWebAuthn({
            kind: "https",
            origin: "https://b.example.test",
            hostname: "b.example.test",
          });
          const optionsB = await authenticationOptions(first.options, {
            origin: "https://b.example.test",
            webAuthn: webAuthnB,
          });
          await expect(
            verifyAuthentication(first.options, {
              origin: "https://b.example.test",
              challengeId: optionsB.challengeId,
              response: authenticationResponse(legacyA, {
                challenge: optionsB.options.challenge,
                origin: "https://b.example.test",
                rpId: "b.example.test",
                counter: 1,
              }) as never,
              webAuthn: webAuthnB,
            }),
          ).rejects.toMatchObject({ code: "PASSKEY_AUTH_FAILED" });

          // Historical credential with a verified RP id still logs in on that RP.
          const webAuthnA = deriveEntryWebAuthn({
            kind: "https",
            origin: "https://a.example.test",
            hostname: "a.example.test",
          });
          const optionsA = await authenticationOptions(first.options, {
            origin: "https://a.example.test",
            webAuthn: webAuthnA,
          });
          const loginA = await verifyAuthentication(first.options, {
            origin: "https://a.example.test",
            challengeId: optionsA.challengeId,
            response: authenticationResponse(legacyA, {
              challenge: optionsA.options.challenge,
              origin: "https://a.example.test",
              rpId: "a.example.test",
              counter: 1,
            }) as never,
            webAuthn: webAuthnA,
          });
          expect(loginA.kind).toBe("passkey");

          // Cross-instance: same authenticator has no credential record in another workspace.
          await createAccessOrigin(second.opened.db, {
            origin: "https://a.example.test",
            enabled: true,
            now: NOW,
          });
          const instanceOptions = await authenticationOptions(second.options, {
            origin: "https://a.example.test",
            webAuthn: webAuthnA,
          });
          await expect(
            verifyAuthentication(second.options, {
              origin: "https://a.example.test",
              challengeId: instanceOptions.challengeId,
              response: authenticationResponse(legacyA, {
                challenge: instanceOptions.options.challenge,
                origin: "https://a.example.test",
                rpId: "a.example.test",
                counter: 2,
              }) as never,
              webAuthn: webAuthnA,
            }),
          ).rejects.toMatchObject({ code: "PASSKEY_AUTH_FAILED" });

          // Credential without a verifiable RP id (legacy NULL) is not accepted for any RP.
          const unresolved = createSoftwareAuthenticator();
          const unresolvedDevice = createTrustedDevice(first.opened.db, {
            label: "Unknown",
            createdAt: NOW,
          });
          createWebAuthnCredential(first.opened.db, {
            deviceId: unresolvedDevice.id,
            credentialId: isoBase64URL.fromBuffer(Uint8Array.from(unresolved.credentialId)),
            publicKey: isoBase64URL.fromBuffer(Uint8Array.from(unresolved.cosePublicKey)),
            rpId: null,
            createdAt: NOW,
          });
          const localOptions = await authenticationOptions(first.options, { origin: ORIGIN });
          await expect(
            verifyAuthentication(first.options, {
              origin: ORIGIN,
              challengeId: localOptions.challengeId,
              response: authenticationResponse(unresolved, {
                challenge: localOptions.options.challenge,
                origin: ORIGIN,
                rpId: "localhost",
                counter: 1,
              }) as never,
            }),
          ).rejects.toMatchObject({ code: "PASSKEY_AUTH_FAILED" });
        } finally {
          first.opened.close();
          second.opened.close();
        }
      });
    });
  });

  it("rejects replayed challenges, unknown credentials and non-canonical origins", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const { authenticator } = await register(harness);
        const options = await authenticationOptions(harness.options, { origin: ORIGIN });

        await verifyAuthentication(harness.options, {
          origin: ORIGIN,
          challengeId: options.challengeId,
          response: authenticationResponse(authenticator, {
            challenge: options.options.challenge,
            origin: ORIGIN,
            rpId: "localhost",
            counter: 1,
          }) as never,
        });

        await expect(
          verifyAuthentication(harness.options, {
            origin: ORIGIN,
            challengeId: options.challengeId,
            response: authenticationResponse(authenticator, {
              challenge: options.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
              counter: 2,
            }) as never,
          }),
        ).rejects.toMatchObject({ code: "CHALLENGE_EXPIRED" });

        const fresh = await authenticationOptions(harness.options, { origin: ORIGIN });
        const unknown = createSoftwareAuthenticator();

        await expect(
          verifyAuthentication(harness.options, {
            origin: ORIGIN,
            challengeId: fresh.challengeId,
            response: authenticationResponse(unknown, {
              challenge: fresh.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
              counter: 1,
            }) as never,
          }),
        ).rejects.toMatchObject({ code: "PASSKEY_AUTH_FAILED" });

        await expect(
          authenticationOptions(harness.options, { origin: "http://127.0.0.1:3210" }),
        ).rejects.toMatchObject({ code: "ORIGIN_INVALID" });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("revokes devices, credentials and sessions", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const { authenticator, session } = await register(harness);

        expect(listDevices(harness.options)).toHaveLength(1);
        expect(listDevices(harness.options)[0]?.credentials[0]?.backupEligible).toBe(true);

        const credentialRecord = listDevices(harness.options).find(
          (item) => item.device.id === session.deviceId,
        )?.credentials[0];
        expect(credentialRecord).toBeDefined();
        const result = revokeDevice(harness.options, {
          deviceId: session.deviceId,
          credentialId: credentialRecord?.id ?? "",
        });
        expect(result).toEqual({ revokedCredentials: 1, revokedSessions: 1 });
        expect(resolveActiveSession(harness.opened.db, session.token, { now: NOW })).toBeNull();

        const options = await authenticationOptions(harness.options, { origin: ORIGIN });

        await expect(
          verifyAuthentication(harness.options, {
            origin: ORIGIN,
            challengeId: options.challengeId,
            response: authenticationResponse(authenticator, {
              challenge: options.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
              counter: 2,
            }) as never,
          }),
        ).rejects.toMatchObject({ code: "PASSKEY_AUTH_FAILED" });

        const actions = listRecentAudit(harness.opened.db, 50).map((row) => row.action);
        expect(actions).toContain("device.revoked");

        expect(
          thrownBy(() =>
            revokeDevice(harness.options, {
              deviceId: session.deviceId,
              credentialId: credentialRecord?.id ?? "",
            }),
          ),
        ).toMatchObject({ code: "CONFLICT" });
        expect(
          listRecentAudit(harness.opened.db, 50).filter(
            (row) => row.action === "device.revoke_denied",
          ),
        ).toHaveLength(1);
      } finally {
        harness.opened.close();
      }
    });
  });

  it("counts only active sessions when revoking while still revoking historical rows", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        const { session } = await register(harness);
        const record = listDevices(harness.options).find(
          (item) => item.device.id === session.deviceId,
        )?.credentials[0];
        expect(record).toBeDefined();

        // A session added while the operator was confirming is counted and revoked.
        const lateActive = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-late-active",
          kind: "passkey",
          deviceId: session.deviceId,
          origin: ORIGIN,
          createdAt: NOW,
          expiresAt: NOW + 3_600_000,
        });
        const idle = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-idle",
          kind: "passkey",
          deviceId: session.deviceId,
          origin: ORIGIN,
          createdAt: NOW - 31 * 60_000,
          expiresAt: NOW + 3_600_000,
        });
        const absolutelyExpired = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-expired",
          kind: "passkey",
          deviceId: session.deviceId,
          origin: ORIGIN,
          createdAt: NOW,
          expiresAt: NOW,
        });
        harness.opened.sqlite
          .prepare(
            "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, created_at, last_seen_at, expires_at, revoked_at) VALUES (?, ?, ?, 'once', ?, ?, ?, ?, NULL)",
          )
          .run(
            "bs_once_historical",
            session.deviceId,
            "hash-once",
            ORIGIN,
            NOW,
            NOW,
            NOW + 3_600_000,
          );
        const alreadyRevoked = createBrowserSession(harness.opened.db, {
          tokenHash: "hash-revoked",
          kind: "passkey",
          deviceId: session.deviceId,
          origin: ORIGIN,
          createdAt: NOW,
          expiresAt: NOW + 3_600_000,
        });
        revokeSession(harness.opened.db, alreadyRevoked.id, NOW - 5);

        const result = revokeDevice(harness.options, {
          deviceId: session.deviceId,
          credentialId: record?.id ?? "",
        });
        expect(result).toEqual({ revokedCredentials: 1, revokedSessions: 2 });

        const rows = harness.opened.sqlite
          .prepare("SELECT id, revoked_at FROM browser_sessions")
          .all() as Array<{ id: string; revoked_at: number | null }>;
        const revokedAt = new Map(rows.map((row) => [row.id, row.revoked_at]));
        expect(revokedAt.get(session.sessionId)).toBe(NOW);
        expect(revokedAt.get(lateActive.id)).toBe(NOW);
        expect(revokedAt.get(idle.id)).toBe(NOW);
        expect(revokedAt.get(absolutelyExpired.id)).toBe(NOW);
        expect(revokedAt.get("bs_once_historical")).toBe(NOW);
        expect(revokedAt.get(alreadyRevoked.id)).toBe(NOW - 5);

        const audit = listRecentAudit(harness.opened.db, 50).find(
          (row) => row.action === "device.revoked" && row.decision === "allow",
        );
        expect(audit).toBeDefined();
        expect(JSON.parse(audit?.detailsJson ?? "{}")).toMatchObject({
          credentialRecordId: record?.id,
          revokedCredentials: 1,
          revokedSessions: 2,
        });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("revokes only the selected passkey and its sessions and rejects missing or ambiguous associations", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        const first = await register(harness);
        const second = await register(harness);
        const listed = listDevices(harness.options);
        const firstRecord = listed.find((item) => item.device.id === first.session.deviceId)
          ?.credentials[0];
        const secondRecord = listed.find((item) => item.device.id === second.session.deviceId)
          ?.credentials[0];
        expect(firstRecord).toBeDefined();
        expect(secondRecord).toBeDefined();

        // A second browser session for the selected credential is revoked too.
        const loginOptions = await authenticationOptions(harness.options, { origin: ORIGIN });
        const secondBrowser = await verifyAuthentication(harness.options, {
          origin: ORIGIN,
          challengeId: loginOptions.challengeId,
          response: authenticationResponse(first.authenticator, {
            challenge: loginOptions.options.challenge,
            origin: ORIGIN,
            rpId: "localhost",
            counter: 1,
          }) as never,
        });

        const events: string[] = [];
        const onDevice = (event: { deviceId: string; reason: string }) =>
          events.push(`${event.deviceId}:${event.reason}`);
        sessionEvents.on("device.revoked", onDevice);
        try {
          // Mismatched device/credential pair is rejected without side effects.
          expect(
            thrownBy(() =>
              revokeDevice(harness.options, {
                deviceId: first.session.deviceId,
                credentialId: secondRecord?.id ?? "",
              }),
            ),
          ).toMatchObject({ code: "CONFLICT" });
          expect(events).toEqual([]);
          expect(
            resolveActiveSession(harness.opened.db, first.session.token, { now: NOW }),
          ).not.toBeNull();
          expect(
            resolveActiveSession(harness.opened.db, second.session.token, { now: NOW }),
          ).not.toBeNull();

          // Missing credential record is rejected.
          expect(
            thrownBy(() =>
              revokeDevice(harness.options, {
                deviceId: first.session.deviceId,
                credentialId: "cred_missing",
              }),
            ),
          ).toMatchObject({ code: "NOT_FOUND" });

          // A registration record with more than one credential is ambiguous.
          const ambiguous = createWebAuthnCredential(harness.opened.db, {
            deviceId: first.session.deviceId,
            credentialId: "raw-ambiguous-credential",
            publicKey: "key",
            rpId: "localhost",
            createdAt: NOW,
          });
          expect(
            thrownBy(() =>
              revokeDevice(harness.options, {
                deviceId: first.session.deviceId,
                credentialId: firstRecord?.id ?? "",
              }),
            ),
          ).toMatchObject({ code: "CONFLICT" });
          expect(
            harness.opened.sqlite
              .prepare("SELECT revoked_at FROM webauthn_credentials WHERE id = ?")
              .get(firstRecord?.id),
          ).toEqual({ revoked_at: null });
          expect(
            harness.opened.sqlite
              .prepare("SELECT revoked_at FROM trusted_devices WHERE id = ?")
              .get(first.session.deviceId),
          ).toEqual({ revoked_at: null });
          expect(
            resolveActiveSession(harness.opened.db, first.session.token, { now: NOW }),
          ).not.toBeNull();
          // Remove the intentionally corrupt second credential before the valid revoke.
          harness.opened.sqlite
            .prepare("DELETE FROM webauthn_credentials WHERE id = ?")
            .run(ambiguous.id);

          const result = revokeDevice(harness.options, {
            deviceId: first.session.deviceId,
            credentialId: firstRecord?.id ?? "",
          });
          expect(result).toEqual({ revokedCredentials: 1, revokedSessions: 2 });
          expect(events).toEqual([`${first.session.deviceId}:revoked`]);
          expect(
            resolveActiveSession(harness.opened.db, first.session.token, { now: NOW }),
          ).toBeNull();
          expect(
            resolveActiveSession(harness.opened.db, secondBrowser.token, { now: NOW }),
          ).toBeNull();
          expect(
            resolveActiveSession(harness.opened.db, second.session.token, { now: NOW }),
          ).not.toBeNull();

          // The other credential can still authenticate normally.
          const otherOptions = await authenticationOptions(harness.options, { origin: ORIGIN });
          const otherLogin = await verifyAuthentication(harness.options, {
            origin: ORIGIN,
            challengeId: otherOptions.challengeId,
            response: authenticationResponse(second.authenticator, {
              challenge: otherOptions.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
              counter: 1,
            }) as never,
          });
          expect(otherLogin.kind).toBe("passkey");

          const audit = listRecentAudit(harness.opened.db, 100);
          const revoked = audit.filter((row) => row.action === "device.revoked");
          expect(revoked).toHaveLength(1);
          expect(revoked[0]).toMatchObject({ decision: "allow" });
          expect(audit.filter((row) => row.action === "device.revoke_denied")).toHaveLength(3);
          const serialized = JSON.stringify(audit);
          expect(serialized).not.toContain(
            isoBase64URL.fromBuffer(Uint8Array.from(first.authenticator.credentialId)),
          );
          expect(serialized).not.toContain(
            isoBase64URL.fromBuffer(Uint8Array.from(second.authenticator.credentialId)),
          );
          expect(serialized).not.toContain(first.session.token);
          expect(serialized).not.toContain(secondBrowser.token);
        } finally {
          sessionEvents.off("device.revoked", onDevice);
        }
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rolls back credentials, device and sessions when revocation audit fails, then succeeds", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        const { session } = await register(harness);
        const record = listDevices(harness.options).find(
          (item) => item.device.id === session.deviceId,
        )?.credentials[0];
        expect(record).toBeDefined();

        harness.opened.sqlite.exec(
          "CREATE TRIGGER fail_device_revoke_audit BEFORE INSERT ON audit_logs WHEN NEW.action = 'device.revoked' AND NEW.decision = 'allow' BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END;",
        );
        let emitted = 0;
        const listener = () => {
          emitted += 1;
        };
        sessionEvents.on("device.revoked", listener);
        try {
          expect(() =>
            revokeDevice(harness.options, {
              deviceId: session.deviceId,
              credentialId: record?.id ?? "",
            }),
          ).toThrow();
          expect(emitted).toBe(0);
          expect(
            resolveActiveSession(harness.opened.db, session.token, { now: NOW }),
          ).not.toBeNull();
          expect(
            harness.opened.sqlite
              .prepare("SELECT revoked_at FROM webauthn_credentials WHERE id = ?")
              .get(record?.id),
          ).toEqual({ revoked_at: null });
          expect(
            harness.opened.sqlite
              .prepare("SELECT revoked_at FROM trusted_devices WHERE id = ?")
              .get(session.deviceId),
          ).toEqual({ revoked_at: null });
        } finally {
          sessionEvents.off("device.revoked", listener);
          harness.opened.sqlite.exec("DROP TRIGGER IF EXISTS fail_device_revoke_audit");
        }

        const result = revokeDevice(harness.options, {
          deviceId: session.deviceId,
          credentialId: record?.id ?? "",
        });
        expect(result).toEqual({ revokedCredentials: 1, revokedSessions: 1 });
        expect(resolveActiveSession(harness.opened.db, session.token, { now: NOW })).toBeNull();
      } finally {
        harness.opened.close();
      }
    });
  });

  it("records the browser and address of the actual login that issued each session", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      try {
        const authenticator = createSoftwareAuthenticator();
        const enrollment = await enroll(harness);
        const options = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
        });
        const registered = await verifyRegistration(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
          challengeId: options.challengeId,
          response: registrationResponse(authenticator, {
            challenge: options.options.challenge,
            origin: ORIGIN,
            rpId: "localhost",
          }) as never,
          ip: "198.51.100.1",
          userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Registration/1",
        });
        expect(
          harness.opened.sqlite
            .prepare("SELECT ip, user_agent FROM browser_sessions WHERE id = ?")
            .get(registered.sessionId),
        ).toEqual({
          ip: "198.51.100.1",
          user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Registration/1",
        });

        const authOptions = await authenticationOptions(harness.options, { origin: ORIGIN });
        const login = await verifyAuthentication(harness.options, {
          origin: ORIGIN,
          challengeId: authOptions.challengeId,
          response: authenticationResponse(authenticator, {
            challenge: authOptions.options.challenge,
            origin: ORIGIN,
            rpId: "localhost",
            counter: 1,
          }) as never,
          ip: "203.0.113.9",
          userAgent:
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36",
        });
        expect(
          harness.opened.sqlite
            .prepare("SELECT ip, user_agent FROM browser_sessions WHERE id = ?")
            .get(login.sessionId),
        ).toEqual({
          ip: "203.0.113.9",
          user_agent:
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36",
        });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("allows a zero or decreasing counter but audits the anomaly", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const { authenticator } = await register(harness);
        harness.opened.sqlite.prepare("UPDATE webauthn_credentials SET counter = 5").run();

        const options = await authenticationOptions(harness.options, { origin: ORIGIN });
        const session = await verifyAuthentication(harness.options, {
          origin: ORIGIN,
          challengeId: options.challengeId,
          response: authenticationResponse(authenticator, {
            challenge: options.options.challenge,
            origin: ORIGIN,
            rpId: "localhost",
            counter: 1,
          }) as never,
        });

        expect(session.kind).toBe("passkey");
        expect(listRecentAudit(harness.opened.db, 50).map((row) => row.action)).toContain(
          "auth.passkey.counter_anomaly",
        );
      } finally {
        harness.opened.close();
      }
    });
  });
});

describe("WebAuthn origin and RP ownership", () => {
  async function registerHarness(harness: Harness) {
    const authenticator = createSoftwareAuthenticator();
    const enrollment = await enroll(harness);
    const options = await registrationOptions(harness.options, {
      origin: ORIGIN,
      enrollmentToken: enrollment.token,
    });
    const session = await verifyRegistration(harness.options, {
      origin: ORIGIN,
      enrollmentToken: enrollment.token,
      challengeId: options.challengeId,
      response: registrationResponse(authenticator, {
        challenge: options.options.challenge,
        origin: ORIGIN,
        rpId: "localhost",
      }) as never,
    });
    return { authenticator, session };
  }

  it("stores challenge/session source origin and credential RP id", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();
      try {
        const enrollment = await enroll(harness);
        const options = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
        });
        expect(getChallengeOrigin(harness.opened.db, options.challengeId)).toBe(ORIGIN);

        const response = registrationResponse(authenticator, {
          challenge: options.options.challenge,
          origin: ORIGIN,
          rpId: "localhost",
        });
        const session = await verifyRegistration(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
          challengeId: options.challengeId,
          response: response as never,
        });
        const credential = harness.opened.sqlite
          .prepare("SELECT rp_id FROM webauthn_credentials")
          .get() as { rp_id: string | null };
        expect(credential.rp_id).toBe("localhost");
        const sessionRow = harness.opened.sqlite
          .prepare("SELECT origin FROM browser_sessions")
          .get() as { origin: string | null };
        expect(sessionRow.origin).toBe(ORIGIN);
        expect(session.kind).toBe("passkey");
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects a credential bound to a different RP and a challenge from another origin", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();
      try {
        const { session } = await registerHarness(harness);
        harness.opened.sqlite
          .prepare("UPDATE webauthn_credentials SET rp_id = ?")
          .run("other.example.test");
        const authOptions = await authenticationOptions(harness.options, { origin: ORIGIN });
        await expect(
          verifyAuthentication(harness.options, {
            origin: ORIGIN,
            challengeId: authOptions.challengeId,
            response: authenticationResponse(authenticator, {
              challenge: authOptions.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
              counter: 2,
            }) as never,
          }),
        ).rejects.toMatchObject({ code: "PASSKEY_AUTH_FAILED" });
        expect(session.kind).toBe("passkey");

        const enrollment = await enroll(harness);
        const regOptions = await registrationOptions(harness.options, {
          origin: ORIGIN,
          enrollmentToken: enrollment.token,
        });
        harness.opened.sqlite
          .prepare("UPDATE webauthn_challenges SET origin = ? WHERE id = ?")
          .run("https://other.example.test", regOptions.challengeId);
        await expect(
          verifyRegistration(harness.options, {
            origin: ORIGIN,
            enrollmentToken: enrollment.token,
            challengeId: regOptions.challengeId,
            response: registrationResponse(authenticator, {
              challenge: regOptions.options.challenge,
              origin: ORIGIN,
              rpId: "localhost",
            }) as never,
          }),
        ).rejects.toMatchObject({ code: "CHALLENGE_EXPIRED" });
      } finally {
        harness.opened.close();
      }
    });
  });
});

function getChallengeOrigin(db: Parameters<typeof getChallenge>[0], id: string): string | null {
  return getChallenge(db, id)?.origin ?? null;
}

describe("origin state during registration verification", () => {
  it("rejects enrollment when the origin was enabled concurrently or disabled after options", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);
      const authenticator = createSoftwareAuthenticator();
      try {
        const candidateOrigin = "https://a.example.test";
        const created = createPairingRequest(harness.pairing, {
          clientOrigin: candidateOrigin,
          clientLabel: "A",
          userAgent: "test-agent",
          now: NOW,
        });
        expect(created.request.accessKind).toBe("https-candidate");
        const approved = approvePairingRequest(harness.pairing, {
          requestId: created.request.id,
          accessConfirmation: {
            origin: candidateOrigin,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
          now: NOW,
        });
        const redeemed = redeemPairingCode(harness.pairing, {
          requestId: created.request.id,
          code: approved.code,
          pollToken: created.pollToken,
          origin: candidateOrigin,
          now: NOW,
        });
        if (redeemed.kind !== "enrollment") throw new Error("expected enrollment");
        const entryA = deriveEntryWebAuthn({
          kind: "https",
          origin: candidateOrigin,
          hostname: "a.example.test",
        });
        const optionsA = await registrationOptions(harness.options, {
          origin: candidateOrigin,
          enrollmentToken: redeemed.token,
          webAuthn: entryA,
        });
        createAccessOrigin(harness.opened.db, {
          origin: candidateOrigin,
          enabled: true,
          now: NOW + 1,
        });
        await expect(
          verifyRegistration(harness.options, {
            origin: candidateOrigin,
            enrollmentToken: redeemed.token,
            challengeId: optionsA.challengeId,
            response: registrationResponse(authenticator, {
              challenge: optionsA.options.challenge,
              origin: candidateOrigin,
              rpId: "a.example.test",
            }) as never,
            webAuthn: entryA,
          }),
        ).rejects.toMatchObject({ code: "ENROLLMENT_EXPIRED" });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM webauthn_credentials").get(),
        ).toEqual({ n: 0 });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get(),
        ).toEqual({ n: 0 });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });
        expect(getDeviceRequestById(harness.opened.db, created.request.id)?.status).toBe(
          "enrollment_pending",
        );

        const enabledOrigin = "https://b.example.test";
        createAccessOrigin(harness.opened.db, {
          origin: enabledOrigin,
          enabled: true,
          now: NOW + 2,
        });
        const createdB = createPairingRequest(harness.pairing, {
          clientOrigin: enabledOrigin,
          clientLabel: "B",
          userAgent: "test-agent",
          now: NOW,
        });
        expect(createdB.request).toMatchObject({ accessKind: "https", bindingRevision: 1 });
        const approvedB = approvePairingRequest(harness.pairing, {
          requestId: createdB.request.id,
          accessConfirmation: {
            origin: enabledOrigin,
            accessKind: "https",
            bindingRevision: 1,
          },
          now: NOW,
        });
        const redeemedB = redeemPairingCode(harness.pairing, {
          requestId: createdB.request.id,
          code: approvedB.code,
          pollToken: createdB.pollToken,
          origin: enabledOrigin,
          now: NOW,
        });
        if (redeemedB.kind !== "enrollment") throw new Error("expected enrollment");
        const entryB = deriveEntryWebAuthn({
          kind: "https",
          origin: enabledOrigin,
          hostname: "b.example.test",
        });
        const optionsB = await registrationOptions(harness.options, {
          origin: enabledOrigin,
          enrollmentToken: redeemedB.token,
          webAuthn: entryB,
        });
        setAccessOriginEnabled(harness.opened.db, {
          origin: enabledOrigin,
          enabled: false,
          expectedRevision: 1,
          now: NOW + 3,
        });
        await expect(
          verifyRegistration(harness.options, {
            origin: enabledOrigin,
            enrollmentToken: redeemedB.token,
            challengeId: optionsB.challengeId,
            response: registrationResponse(authenticator, {
              challenge: optionsB.options.challenge,
              origin: enabledOrigin,
              rpId: "b.example.test",
            }) as never,
            webAuthn: entryB,
          }),
        ).rejects.toMatchObject({ code: "ENROLLMENT_EXPIRED" });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM webauthn_credentials").get(),
        ).toEqual({ n: 0 });
        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });
      } finally {
        harness.opened.close();
      }
    });
  });
});
