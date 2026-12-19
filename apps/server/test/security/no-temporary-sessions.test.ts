import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import { hashToken } from "../../src/auth/tokens.js";
import { startServer } from "../../src/bootstrap/start.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";
import { createSoftwareAuthenticator, registrationResponse } from "../webauthn/authenticator.js";

function setCookieHeader(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join("; ") : (value ?? "");
}

function cookieValue(header: string, name: string): string {
  return new RegExp(`${name}=([^;]+)`).exec(header)?.[1] ?? "";
}

async function waitForListening(app: Awaited<ReturnType<typeof startServer>>["app"]) {
  await app.ready();
}

function connectWs(
  url: string,
  headers: Record<string, string>,
): Promise<{
  opened: boolean;
  status: number | null;
}> {
  return new Promise((resolve) => {
    const socket = new WebSocket(url, { headers });
    let opened = false;
    socket.once("open", () => {
      opened = true;
      socket.close();
    });
    socket.once("unexpected-response", (_request, response) => {
      response.resume();
      resolve({ opened: false, status: response.statusCode ?? 0 });
    });
    socket.once("error", () => {
      if (!opened) resolve({ opened: false, status: 0 });
    });
    socket.once("close", () => {
      if (opened) resolve({ opened: true, status: 101 });
      else resolve({ opened: false, status: null });
    });
  });
}

describe("ACC-11 registration-only pairing and closed temporary access", () => {
  it("approves without a decision, redeems only with the initiating browser token, and issues no session", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const origin = `http://localhost:${port}`;
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
        logDestination: createLogSink().stream,
      });
      const client = await connectIpc({ dataDir: dir, client: "tui" });
      const authenticator = createSoftwareAuthenticator();
      try {
        await client.request("init.apply", { host: "127.0.0.1", port, channel: "stable" });
        await waitForListening(running.app);

        const createdResponse = await running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { origin, "user-agent": "test-agent" },
          payload: { clientLabel: "Browser" },
        });
        expect(createdResponse.statusCode).toBe(201);
        const created = createdResponse.json() as {
          requestId: string;
          shortCode: string;
          pollToken: string;
          expiresAt: number;
        };

        const poll = await running.app.inject({
          method: "GET",
          url: `/api/pairing/requests/${created.requestId}`,
          headers: { origin, "x-pairing-token": created.pollToken },
        });
        expect(poll.statusCode).toBe(200);
        expect(poll.json()).toEqual({
          status: "pending",
          expiresAt: created.expiresAt,
        });
        expect(poll.json()).not.toHaveProperty("decision");

        await expect(
          client.request("pairing.approve", { requestId: created.requestId }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        await expect(
          client.request("pairing.approve", {
            requestId: created.requestId,
            decision: "allow_once",
            accessConfirmation: {
              origin,
              accessKind: "localhost",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        await expect(
          client.request("pairing.approve", {
            requestId: created.requestId,
            decision: "trust",
            accessConfirmation: {
              origin,
              accessKind: "localhost",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        const listed = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<Record<string, unknown>>;
        };
        const item = listed.requests.find((entry) => entry.requestId === created.requestId);
        expect(item).toMatchObject({
          requestId: created.requestId,
          accessKind: "localhost",
          clientOrigin: origin,
          bindingRevision: 0,
        });
        expect(item).not.toHaveProperty("decision");
        expect(item).not.toHaveProperty("trustAvailable");

        const approved = (await client.request("pairing.approve", {
          requestId: created.requestId,
          accessConfirmation: { origin, accessKind: "localhost", bindingRevision: 0 },
        })) as { code: string; expiresAt: number };
        expect(approved.code).toHaveLength(10);

        const noToken = await running.app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin },
          payload: { requestId: created.requestId, code: approved.code },
        });
        expect(noToken.statusCode).toBe(404);
        expect(noToken.headers["set-cookie"]).toBeUndefined();

        const wrongToken = await running.app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin, "x-pairing-token": "wrong-token" },
          payload: { requestId: created.requestId, code: approved.code },
        });
        expect(wrongToken.statusCode).toBe(404);
        expect(wrongToken.headers["set-cookie"]).toBeUndefined();

        const redeem = await running.app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { origin, "x-pairing-token": created.pollToken },
          payload: { requestId: created.requestId, code: approved.code },
        });
        expect(redeem.statusCode).toBe(200);
        expect(redeem.json()).toEqual({
          status: "passkey_required",
          requestId: created.requestId,
          enrollmentExpiresAt: expect.any(Number),
        });
        const redeemCookie = setCookieHeader(redeem.headers["set-cookie"]);
        expect(redeemCookie).toContain("larness_enrollment=");
        expect(redeemCookie).not.toContain("larness_session=");
        expect(running.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get()).toEqual({
          n: 0,
        });

        const enrollment = `larness_enrollment=${cookieValue(redeemCookie, "larness_enrollment")}`;
        const optionsResponse = await running.app.inject({
          method: "POST",
          url: "/api/webauthn/registration/options",
          headers: { origin, cookie: enrollment },
        });
        expect(optionsResponse.statusCode).toBe(200);
        const options = optionsResponse.json() as {
          challengeId: string;
          options: { challenge: string; rp: { id: string } };
        };
        expect(options.options.rp.id).toBe("localhost");
        const verify = await running.app.inject({
          method: "POST",
          url: "/api/webauthn/registration/verify",
          headers: { origin, cookie: enrollment },
          payload: {
            challengeId: options.challengeId,
            response: registrationResponse(authenticator, {
              challenge: options.options.challenge,
              origin,
              rpId: "localhost",
            }),
          },
        });
        expect(verify.statusCode).toBe(201);
        const sessionCookie = setCookieHeader(verify.headers["set-cookie"]);
        expect(sessionCookie).toContain("larness_session=");
        const token = cookieValue(sessionCookie, "larness_session");
        const session = await running.app.inject({
          method: "GET",
          url: "/api/auth/session",
          headers: { cookie: `larness_session=${token}` },
        });
        expect(session.statusCode).toBe(200);
        expect(session.json()).toMatchObject({ kind: "passkey", deviceId: expect.any(String) });
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("rejects legacy once sessions across REST, auth/session and WS", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const origin = `http://localhost:${port}`;
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
        logDestination: createLogSink().stream,
      });
      const client = await connectIpc({ dataDir: dir, client: "tui" });
      try {
        await client.request("init.apply", { host: "127.0.0.1", port, channel: "stable" });
        await waitForListening(running.app);

        const legacyToken = "legacy-temp-session-token";
        running.sqlite
          .prepare(
            "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, created_at, last_seen_at, expires_at) VALUES (?, NULL, ?, 'once', ?, ?, ?, ?)",
          )
          .run(
            "bs_legacy_once",
            hashToken(legacyToken),
            origin,
            Date.now(),
            Date.now(),
            Date.now() + 600_000,
          );
        const cookie = `larness_session=${legacyToken}`;

        const session = await running.app.inject({
          method: "GET",
          url: "/api/auth/session",
          headers: { cookie },
        });
        expect(session.statusCode).toBe(401);
        expect(session.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });

        const projects = await running.app.inject({
          method: "GET",
          url: "/api/projects",
          headers: { cookie },
        });
        expect(projects.statusCode).toBe(401);
        expect(projects.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });

        const ws = await connectWs(`ws://127.0.0.1:${port}/ws`, {
          host: `localhost:${port}`,
          origin,
          cookie,
        });
        expect(ws.opened).toBe(false);

        const audit = JSON.stringify(
          running.sqlite.prepare("SELECT action, details_json FROM audit_logs").all(),
        );
        expect(audit).not.toContain(legacyToken);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("shows notice-only bootstrap and rejects pairing, login and workspace on loopback IP", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
        logDestination: createLogSink().stream,
      });
      const client = await connectIpc({ dataDir: dir, client: "tui" });
      const authenticator = createSoftwareAuthenticator();
      try {
        await client.request("init.apply", { host: "127.0.0.1", port, channel: "stable" });
        await waitForListening(running.app);

        const localOrigin = `http://localhost:${port}`;
        const localCreate = await running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { host: `localhost:${port}`, origin: localOrigin },
          payload: {},
        });
        expect(localCreate.statusCode).toBe(201);
        const first = localCreate.json() as { requestId: string };

        const loopHost = `127.0.0.1:${port}`;
        const loopOrigin = `http://127.0.0.1:${port}`;
        const loopNodes = await running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { host: loopHost, origin: loopOrigin },
          payload: {},
        });
        expect(loopNodes.statusCode).toBe(403);
        expect(loopNodes.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        expect(
          running.sqlite
            .prepare("SELECT count(*) AS n FROM device_requests WHERE client_origin = ?")
            .get(loopOrigin),
        ).toEqual({ n: 0 });

        const loopBootstrap = await running.app.inject({
          method: "GET",
          url: "/api/bootstrap",
          headers: { host: loopHost },
        });
        expect(loopBootstrap.statusCode).toBe(200);
        expect(loopBootstrap.json()).toMatchObject({
          initialized: true,
          auth: {
            authenticated: false,
            pairingEnabled: false,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: loopOrigin,
          },
        });
        expect(loopBootstrap.body).not.toContain("localhost");

        const loopProjects = await running.app.inject({
          method: "GET",
          url: "/api/projects",
          headers: { host: loopHost },
        });
        expect(loopProjects.statusCode).toBe(403);
        expect(loopProjects.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const loopPasskey = await running.app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/options",
          headers: { host: loopHost, origin: loopOrigin },
        });
        expect(loopPasskey.statusCode).toBe(403);

        // Localhost still initializes registration only and does not create a session on redeem.
        const listed = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<{ requestId: string; clientOrigin: string }>;
        };
        expect(listed.requests.map((item) => item.requestId)).toEqual([first.requestId]);

        const approved = (await client.request("pairing.approve", {
          requestId: first.requestId,
          accessConfirmation: {
            origin: localOrigin,
            accessKind: "localhost",
            bindingRevision: 0,
          },
        })) as { code: string };
        const created = localCreate.json() as { pollToken: string };
        const redeem = await running.app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: {
            host: `localhost:${port}`,
            origin: localOrigin,
            "x-pairing-token": created.pollToken,
          },
          payload: { requestId: first.requestId, code: approved.code },
        });
        expect(redeem.statusCode).toBe(200);
        expect(redeem.json()).toMatchObject({ status: "passkey_required" });

        const enrollment = `larness_enrollment=${cookieValue(
          setCookieHeader(redeem.headers["set-cookie"]),
          "larness_enrollment",
        )}`;
        const optionsResponse = await running.app.inject({
          method: "POST",
          url: "/api/webauthn/registration/options",
          headers: { host: `localhost:${port}`, origin: localOrigin, cookie: enrollment },
        });
        const options = optionsResponse.json() as {
          challengeId: string;
          options: { challenge: string };
        };
        const verify = await running.app.inject({
          method: "POST",
          url: "/api/webauthn/registration/verify",
          headers: { host: `localhost:${port}`, origin: localOrigin, cookie: enrollment },
          payload: {
            challengeId: options.challengeId,
            response: registrationResponse(authenticator, {
              challenge: options.options.challenge,
              origin: localOrigin,
              rpId: "localhost",
            }),
          },
        });
        expect(verify.statusCode).toBe(201);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });
});
