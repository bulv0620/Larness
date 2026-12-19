import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { csrfKeyPath, verifyCsrfToken } from "../../src/auth/csrf.js";
import { hashToken } from "../../src/auth/tokens.js";
import { startServer } from "../../src/bootstrap/start.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";
import {
  authenticationResponse,
  createSoftwareAuthenticator,
  registrationResponse,
} from "../webauthn/authenticator.js";

interface Started {
  dir: string;
  port: number;
  origin: string;
  running: Awaited<ReturnType<typeof startServer>>;
  client: Awaited<ReturnType<typeof connectIpc>>;
}

async function startInitialized(dir: string): Promise<Started> {
  const port = await getFreePort();
  const origin = `http://localhost:${port}`;
  const running = await startServer({
    env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
    logDestination: createLogSink().stream,
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });

  await client.request("init.apply", {
    host: "127.0.0.1",
    port,
    channel: "stable",
  });

  return { dir, port, origin, running, client };
}

function setCookieHeader(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value.join("; ");
  }

  return value ?? "";
}

function cookieValue(header: string, name: string): string {
  return new RegExp(`${name}=([^;]+)`).exec(header)?.[1] ?? "";
}

describe("pairing REST API", () => {
  it("registers a passkey with enrollment cookies only and no session before verification", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);
      const authenticator = createSoftwareAuthenticator();

      try {
        const createdResponse = await started.running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { origin: started.origin, "user-agent": "test-agent" },
          payload: { clientLabel: "Chrome" },
        });

        expect(createdResponse.statusCode).toBe(201);
        const created = createdResponse.json() as {
          requestId: string;
          shortCode: string;
          pollToken: string;
          expiresAt: number;
        };
        expect(created.shortCode).toMatch(/^\d{6}$/);

        const poll = await started.running.app.inject({
          method: "GET",
          url: `/api/pairing/requests/${created.requestId}`,
          headers: { "x-pairing-token": created.pollToken },
        });
        expect(poll.statusCode).toBe(200);
        expect(poll.json()).toEqual({ status: "pending", expiresAt: created.expiresAt });

        const approved = (await started.client.request("pairing.approve", {
          requestId: created.requestId,
          accessConfirmation: {
            origin: started.origin,
            accessKind: "localhost",
            bindingRevision: 0,
          },
        })) as { code: string; expiresAt: number };

        const approvedPoll = await started.running.app.inject({
          method: "GET",
          url: `/api/pairing/requests/${created.requestId}`,
          headers: { "x-pairing-token": created.pollToken },
        });
        expect(approvedPoll.json()).toEqual({
          status: "approved",
          expiresAt: created.expiresAt,
        });

        const missingToken = await started.running.app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin: started.origin, "user-agent": "test-agent" },
          payload: { requestId: created.requestId, code: approved.code.toLowerCase() },
        });
        expect(missingToken.statusCode).toBe(404);
        expect(missingToken.headers["set-cookie"]).toBeUndefined();

        const redeem = await started.running.app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: {
            origin: started.origin,
            "user-agent": "test-agent",
            "x-pairing-token": created.pollToken,
          },
          payload: { requestId: created.requestId, code: approved.code.toLowerCase() },
        });

        expect(redeem.statusCode).toBe(200);
        expect(redeem.json()).toEqual({
          status: "passkey_required",
          requestId: created.requestId,
          enrollmentExpiresAt: expect.any(Number),
        });

        const cookie = setCookieHeader(redeem.headers["set-cookie"]);
        expect(cookie).toContain("larness_enrollment=");
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toContain("SameSite=Lax");
        expect(cookie).toContain("Path=/api/webauthn/registration");
        expect(cookie).not.toContain("larness_session=");

        const enrollmentToken = cookieValue(cookie, "larness_enrollment");
        expect(enrollmentToken).toBeTruthy();
        const row = started.running.sqlite
          .prepare("SELECT status, enrollment_token_hash, code_hash FROM device_requests")
          .get() as { status: string; enrollment_token_hash: string; code_hash: string | null };

        expect(row.status).toBe("enrollment_pending");
        expect(row.enrollment_token_hash).toBe(hashToken(enrollmentToken));
        expect(row.code_hash).toBeNull();
        expect(
          started.running.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });
        expect(
          started.running.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get(),
        ).toEqual({ n: 0 });

        const enrollmentCookie = `larness_enrollment=${enrollmentToken}`;
        const optionsResponse = await started.running.app.inject({
          method: "POST",
          url: "/api/webauthn/registration/options",
          headers: { origin: started.origin, cookie: enrollmentCookie },
        });
        expect(optionsResponse.statusCode).toBe(200);
        const options = optionsResponse.json() as {
          challengeId: string;
          options: { challenge: string; rp: { id: string } };
        };
        expect(options.options.rp.id).toBe("localhost");

        const verify = await started.running.app.inject({
          method: "POST",
          url: "/api/webauthn/registration/verify",
          headers: { origin: started.origin, cookie: enrollmentCookie },
          payload: {
            challengeId: options.challengeId,
            response: registrationResponse(authenticator, {
              challenge: options.options.challenge,
              origin: started.origin,
              rpId: "localhost",
            }),
          },
        });
        expect(verify.statusCode).toBe(201);
        const verifiedBody = verify.json() as {
          clientSessionId: string;
          csrfToken: string;
          kind: string;
          deviceId: string;
        };
        expect(verifiedBody).toMatchObject({ kind: "passkey", deviceId: expect.any(String) });

        const sessionCookie = setCookieHeader(verify.headers["set-cookie"]);
        expect(sessionCookie).toContain("larness_session=");
        expect(sessionCookie).toContain("HttpOnly");
        expect(sessionCookie).toContain("SameSite=Lax");
        expect(sessionCookie).toContain("Path=/");

        const csrfKey = await readFile(csrfKeyPath(dir));
        expect(verifyCsrfToken(verifiedBody.csrfToken, verifiedBody.clientSessionId, csrfKey)).toBe(
          true,
        );

        const sessionToken = cookieValue(sessionCookie, "larness_session");
        const sessionInfo = await started.running.app.inject({
          method: "GET",
          url: "/api/auth/session",
          headers: { cookie: `larness_session=${sessionToken}` },
        });
        expect(sessionInfo.statusCode).toBe(200);
        expect(sessionInfo.json()).toMatchObject({
          clientSessionId: verifiedBody.clientSessionId,
          kind: "passkey",
          deviceId: verifiedBody.deviceId,
        });

        const reused = await started.running.app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin: started.origin, "x-pairing-token": created.pollToken },
          payload: { requestId: created.requestId, code: approved.code },
        });
        expect(reused.statusCode).toBe(409);
        expect(reused.json()).toMatchObject({ error: { code: "CONFLICT" } });

        const refresh = await started.running.app.inject({
          method: "GET",
          url: "/api/auth/refresh",
        });
        expect(refresh.statusCode).toBe(401);
        expect(refresh.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });

        const loginOptions = await started.running.app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/options",
          headers: { origin: started.origin },
        });
        const authBody = loginOptions.json() as {
          challengeId: string;
          options: { challenge: string };
        };
        const loggedIn = await started.running.app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/verify",
          headers: { origin: started.origin },
          payload: {
            challengeId: authBody.challengeId,
            response: authenticationResponse(authenticator, {
              challenge: authBody.options.challenge,
              origin: started.origin,
              rpId: "localhost",
              counter: 1,
            }),
          },
        });
        expect(loggedIn.statusCode).toBe(200);

        started.running.sqlite.prepare("UPDATE browser_sessions SET expires_at = ?").run(1);
        const expiredSession = await started.running.app.inject({
          method: "GET",
          url: "/api/auth/session",
          headers: { cookie: `larness_session=${sessionToken}` },
        });
        expect(expiredSession.statusCode).toBe(401);
        expect(expiredSession.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("closes loopback IP pairing and rejects the removed decision payload", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);

      try {
        const nonCanonicalOrigin = `http://127.0.0.1:${started.port}`;
        const loopbackHeaders = {
          host: `127.0.0.1:${started.port}`,
          origin: nonCanonicalOrigin,
        };
        const created = await started.running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: loopbackHeaders,
          payload: {},
        });
        expect(created.statusCode).toBe(403);
        expect(created.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        expect(
          started.running.sqlite
            .prepare("SELECT count(*) AS n FROM device_requests WHERE client_origin = ?")
            .get(nonCanonicalOrigin),
        ).toEqual({ n: 0 });

        const bootstrap = await started.running.app.inject({
          method: "GET",
          url: "/api/bootstrap",
          headers: loopbackHeaders,
        });
        expect(bootstrap.json()).toMatchObject({
          auth: {
            pairingEnabled: false,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: nonCanonicalOrigin,
          },
        });

        const canonical = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/pairing/requests",
            headers: { origin: started.origin },
            payload: {},
          })
        ).json() as { requestId: string };

        await expect(
          started.client.request("pairing.approve", {
            requestId: canonical.requestId,
            decision: "allow_once",
            accessConfirmation: {
              origin: started.origin,
              accessKind: "localhost",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("rejects pairing before initialization", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
        logDestination: createLogSink().stream,
      });

      try {
        const response = await running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { origin: `http://localhost:${port}` },
          payload: {},
        });
        expect(response.statusCode).toBe(409);
        expect(response.json()).toMatchObject({ error: { code: "NOT_INITIALIZED" } });
      } finally {
        await running.shutdown("test");
      }
    });
  });

  it("returns CODE_INVALID with remaining attempts without leaking the code", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);

      try {
        const created = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/pairing/requests",
            headers: { origin: started.origin },
            payload: {},
          })
        ).json() as { requestId: string; pollToken: string };

        await started.client.request("pairing.approve", {
          requestId: created.requestId,
          accessConfirmation: {
            origin: started.origin,
            accessKind: "localhost",
            bindingRevision: 0,
          },
        });

        const response = await started.running.app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin: started.origin, "x-pairing-token": created.pollToken },
          payload: { requestId: created.requestId, code: "WRONG00000" },
        });

        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({
          error: { code: "CODE_INVALID", details: { attemptsLeft: 4 } },
        });
        expect(response.body).not.toContain("WRONG00000");
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("keeps requests pending when the TUI never approves", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);

      try {
        const created = (
          await started.running.app.inject({
            method: "POST",
            url: "/api/pairing/requests",
            headers: { origin: started.origin },
            payload: {},
          })
        ).json() as { requestId: string; pollToken: string };

        await new Promise((resolve) => setTimeout(resolve, 50));

        const poll = await started.running.app.inject({
          method: "GET",
          url: `/api/pairing/requests/${created.requestId}`,
          headers: { "x-pairing-token": created.pollToken },
        });
        expect(poll.json()).toMatchObject({ status: "pending" });

        const row = started.running.sqlite
          .prepare("SELECT status FROM device_requests WHERE id = ?")
          .get(created.requestId) as { status: string };
        expect(row.status).toBe("pending");
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });
});
