import { randomBytes } from "node:crypto";
import cookie from "@fastify/cookie";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { registerPairingRoutes } from "../../src/api/pairing.js";
import { registerWebAuthnRoutes } from "../../src/api/webauthn.js";
import { startServer } from "../../src/bootstrap/start.js";
import { listAccessOrigins } from "../../src/db/repositories/access-origins.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { registerErrorHandler } from "../../src/errors.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";
import {
  authenticationResponse,
  createSoftwareAuthenticator,
  registrationResponse,
} from "../webauthn/authenticator.js";

const B = "https://b.example.test";
const C = "https://c.example.test";

function setCookieHeader(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join("; ") : (value ?? "");
}

function cookieValue(header: string, name: string): string {
  return new RegExp(`${name}=([^;]+)`).exec(header)?.[1] ?? "";
}

async function setup(dir: string) {
  const port = await getFreePort();
  const running = await startServer({
    env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
    logDestination: createLogSink().stream,
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });
  await client.request("init.apply", { host: "127.0.0.1", port, channel: "stable" });
  const app = Fastify();
  app.register(cookie);
  registerErrorHandler(app);
  const deps = {
    db: running.db,
    config: running.config,
    webAuthn: running.webAuthn,
    csrfKey: randomBytes(32),
  };
  registerPairingRoutes(app, deps);
  registerWebAuthnRoutes(app, deps);
  await app.ready();
  return { running, client, app, port };
}

describe("pairing API entry binding", () => {
  it("enables a candidate origin only after Passkey registration while keeping existing origins and sessions", async () => {
    await withTempDir(async (dir) => {
      const { running, client, app } = await setup(dir);
      const authenticatorB = createSoftwareAuthenticator();
      const authenticatorC = createSoftwareAuthenticator();
      try {
        const createdB = await app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { origin: B, "user-agent": "browser-b" },
          payload: { clientLabel: "Browser B" },
        });
        expect(createdB.statusCode).toBe(201);
        const requestB = createdB.json() as { requestId: string; pollToken: string };
        expect(
          running.sqlite
            .prepare(
              "SELECT access_kind, binding_revision, client_origin FROM device_requests WHERE id = ?",
            )
            .get(requestB.requestId),
        ).toEqual({ access_kind: "https-candidate", binding_revision: 0, client_origin: B });

        const pollMissingToken = await app.inject({
          method: "GET",
          url: `/api/pairing/requests/${requestB.requestId}`,
        });
        expect(pollMissingToken.statusCode).toBe(404);
        const pollWrongOrigin = await app.inject({
          method: "GET",
          url: `/api/pairing/requests/${requestB.requestId}`,
          headers: { "x-pairing-token": requestB.pollToken, origin: C },
        });
        expect(pollWrongOrigin.statusCode).toBe(404);

        const listed = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<Record<string, unknown>>;
        };
        const listedB = listed.requests.find((item) => item.requestId === requestB.requestId);
        expect(listedB).toMatchObject({
          accessKind: "https-candidate",
          clientOrigin: B,
          bindingRevision: 0,
        });
        expect(listedB).not.toHaveProperty("decision");
        expect(listedB).not.toHaveProperty("trustAvailable");
        expect(listedB).not.toHaveProperty("currentExternalOrigin");

        await expect(
          client.request("pairing.approve", { requestId: requestB.requestId }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        const approvedB = (await client.request("pairing.approve", {
          requestId: requestB.requestId,
          accessConfirmation: {
            origin: B,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
        })) as { code: string };
        expect(listAccessOrigins(running.db)).toEqual([]);

        const redeemNoToken = await app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin: B },
          payload: { requestId: requestB.requestId, code: approvedB.code },
        });
        expect(redeemNoToken.statusCode).toBe(404);
        expect(listAccessOrigins(running.db)).toEqual([]);

        const wrongOrigin = await app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin: C, "x-pairing-token": requestB.pollToken },
          payload: { requestId: requestB.requestId, code: approvedB.code },
        });
        expect(wrongOrigin.statusCode).toBe(403);
        expect(wrongOrigin.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        expect(listAccessOrigins(running.db)).toEqual([]);

        const wrongCode = await app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin: B, "x-pairing-token": requestB.pollToken },
          payload: { requestId: requestB.requestId, code: "WRONG00000" },
        });
        expect(wrongCode.statusCode).toBe(400);
        expect(listAccessOrigins(running.db)).toEqual([]);

        const redeemB = await app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: {
            origin: B,
            "user-agent": "browser-b",
            "x-pairing-token": requestB.pollToken,
          },
          payload: { requestId: requestB.requestId, code: approvedB.code },
        });
        expect(redeemB.statusCode).toBe(200);
        expect(redeemB.json()).toMatchObject({ status: "passkey_required" });
        const enrollmentHeaderB = setCookieHeader(redeemB.headers["set-cookie"]);
        expect(enrollmentHeaderB).toContain("larness_enrollment=");
        expect(enrollmentHeaderB).toContain("HttpOnly");
        expect(enrollmentHeaderB).toContain("Secure");
        expect(enrollmentHeaderB).not.toContain("larness_session=");
        expect(listAccessOrigins(running.db)).toEqual([]);
        expect(running.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get()).toEqual({
          n: 0,
        });

        const enrollmentCookieB = `larness_enrollment=${cookieValue(enrollmentHeaderB, "larness_enrollment")}`;
        const optionsB = await app.inject({
          method: "POST",
          url: "/api/webauthn/registration/options",
          headers: { origin: B, cookie: enrollmentCookieB },
        });
        expect(optionsB.statusCode).toBe(200);
        const optionsBBody = optionsB.json() as {
          challengeId: string;
          options: { challenge: string; rp: { id: string } };
        };
        expect(optionsBBody.options.rp.id).toBe("b.example.test");
        const verifiedB = await app.inject({
          method: "POST",
          url: "/api/webauthn/registration/verify",
          headers: { origin: B, cookie: enrollmentCookieB },
          payload: {
            challengeId: optionsBBody.challengeId,
            response: registrationResponse(authenticatorB, {
              challenge: optionsBBody.options.challenge,
              origin: B,
              rpId: "b.example.test",
            }),
          },
        });
        expect(verifiedB.statusCode).toBe(201);
        const registrationHeaderB = setCookieHeader(verifiedB.headers["set-cookie"]);
        expect(registrationHeaderB).toContain("larness_session=");
        expect(registrationHeaderB).toContain("Secure");
        const sessionBToken = cookieValue(registrationHeaderB, "larness_session");
        expect(listAccessOrigins(running.db)).toEqual([
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);
        expect(running.sqlite.prepare("SELECT rp_id FROM webauthn_credentials").all()).toEqual([
          { rp_id: "b.example.test" },
        ]);

        const sessionBBody = verifiedB.json() as { clientSessionId: string };
        expect(
          running.sqlite
            .prepare("SELECT revoked_at FROM browser_sessions WHERE id = ?")
            .get(sessionBBody.clientSessionId),
        ).toEqual({ revoked_at: null });

        // A second origin C registers independently; B stays enabled and its session stays valid.
        const createdC = await app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { origin: C },
          payload: { clientLabel: "Browser C" },
        });
        expect(createdC.statusCode).toBe(201);
        const requestC = createdC.json() as { requestId: string; pollToken: string };
        const approvedC = (await client.request("pairing.approve", {
          requestId: requestC.requestId,
          accessConfirmation: {
            origin: C,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
        })) as { code: string };
        const redeemC = await app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin: C, "x-pairing-token": requestC.pollToken },
          payload: { requestId: requestC.requestId, code: approvedC.code },
        });
        expect(redeemC.statusCode).toBe(200);
        const enrollmentHeaderC = setCookieHeader(redeemC.headers["set-cookie"]);
        expect(enrollmentHeaderC).toContain("Secure");
        expect(enrollmentHeaderC).not.toContain("larness_session=");
        const optionsC = await app.inject({
          method: "POST",
          url: "/api/webauthn/registration/options",
          headers: {
            origin: C,
            cookie: `larness_enrollment=${cookieValue(enrollmentHeaderC, "larness_enrollment")}`,
          },
        });
        const optionsCBody = optionsC.json() as {
          challengeId: string;
          options: { challenge: string; rp: { id: string } };
        };
        expect(optionsCBody.options.rp.id).toBe("c.example.test");
        const verifiedC = await app.inject({
          method: "POST",
          url: "/api/webauthn/registration/verify",
          headers: {
            origin: C,
            cookie: `larness_enrollment=${cookieValue(enrollmentHeaderC, "larness_enrollment")}`,
          },
          payload: {
            challengeId: optionsCBody.challengeId,
            response: registrationResponse(authenticatorC, {
              challenge: optionsCBody.options.challenge,
              origin: C,
              rpId: "c.example.test",
            }),
          },
        });
        expect(verifiedC.statusCode).toBe(201);
        expect(listAccessOrigins(running.db)).toEqual([
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
          expect.objectContaining({ origin: C, enabled: true, revision: 1 }),
        ]);
        expect(
          running.sqlite
            .prepare("SELECT revoked_at FROM browser_sessions WHERE id = ?")
            .get(sessionBBody.clientSessionId),
        ).toEqual({ revoked_at: null });

        const loginOptionsC = await app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/options",
          headers: { origin: C },
        });
        const loginOptionsCBody = loginOptionsC.json() as {
          challengeId: string;
          options: { challenge: string };
        };
        const loginC = await app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/verify",
          headers: { origin: C },
          payload: {
            challengeId: loginOptionsCBody.challengeId,
            response: authenticationResponse(authenticatorC, {
              challenge: loginOptionsCBody.options.challenge,
              origin: C,
              rpId: "c.example.test",
              counter: 1,
            }),
          },
        });
        expect(loginC.statusCode).toBe(200);
        expect(setCookieHeader(loginC.headers["set-cookie"])).toContain("Secure");
        const loginBOptions = await app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/options",
          headers: { origin: B },
        });
        expect(loginBOptions.statusCode).toBe(200);

        const audit = listRecentAudit(running.db, 200);
        expect(audit.map((row) => row.action)).toEqual(
          expect.arrayContaining(["access.origin.enabled", "pairing.redeem_failed"]),
        );
        const serialized = JSON.stringify(audit);
        expect(serialized).not.toContain(approvedB.code);
        expect(serialized).not.toContain(approvedC.code);
        expect(serialized).not.toContain("WRONG00000");
        expect(serialized).not.toContain(requestB.pollToken);
        expect(serialized).not.toContain(requestC.pollToken);
        expect(serialized).not.toContain(sessionBToken);
      } finally {
        await app.close();
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("rejects missing Origin and mismatched listening port on local origins", async () => {
    await withTempDir(async (dir) => {
      const { running, client, app, port } = await setup(dir);
      try {
        const missing = await app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          payload: {},
        });
        expect(missing.statusCode).toBe(403);
        expect(missing.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const wrongPort = await app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { origin: `http://localhost:${port + 1}` },
          payload: {},
        });
        expect(wrongPort.statusCode).toBe(403);
        expect(wrongPort.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
      } finally {
        await app.close();
        client.close();
        await running.shutdown("test");
      }
    });
  });
});
