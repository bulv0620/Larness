import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { networkInterfaces } from "node:os";
import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import { issueSession } from "../../src/auth/sessions.js";
import { startServer } from "../../src/bootstrap/start.js";
import {
  createAccessOrigin,
  getEnabledAccessOrigins,
  listAccessOrigins,
} from "../../src/db/repositories/access-origins.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
import { createWebAuthnCredential } from "../../src/db/repositories/webauthn-credentials.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";
import { createSoftwareAuthenticator, registrationResponse } from "../webauthn/authenticator.js";

const A = "https://a.example.test";
const B = "https://b.example.test";

interface HttpResult {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
  json<T = unknown>(): T;
}

function request(
  hostname: string,
  port: number,
  options: {
    method?: string;
    path?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {},
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (payload !== undefined) {
      headers["content-type"] = "application/json";
      headers["content-length"] = String(Buffer.byteLength(payload));
    }
    const req = httpRequest(
      {
        hostname,
        port,
        method: options.method ?? "GET",
        path: options.path ?? "/",
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body,
            json: <T = unknown>() => JSON.parse(body) as T,
          });
        });
      },
    );
    req.on("error", reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

function setCookieHeader(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join("; ") : (value ?? "");
}

function cookieValue(header: string, name: string): string {
  return new RegExp(`${name}=([^;]+)`).exec(header)?.[1] ?? "";
}

function proxyHeaders(externalHost: string, extra: Record<string, string> = {}) {
  return {
    host: externalHost,
    "x-forwarded-proto": "https",
    "x-forwarded-for": "203.0.113.50",
    ...extra,
  };
}

async function start(dir: string, envOverrides: Record<string, string> = {}) {
  const port = await getFreePort();
  const running = await startServer({
    env: {
      LARNESS_DATA_DIR: dir,
      LARNESS_PORT: String(port),
      ...envOverrides,
    },
    logDestination: createLogSink().stream,
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });
  await client.request("init.apply", {
    host: envOverrides.LARNESS_HOST ?? "127.0.0.1",
    port,
    channel: "stable",
  });
  return { running, client, port };
}

function connectWs(
  url: string,
  headers: Record<string, string>,
): Promise<{
  socket: WebSocket;
  hello: Promise<Record<string, unknown>>;
  closed: Promise<{ code: number; reason: string }>;
}> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { headers });
    const messages: Record<string, unknown>[] = [];
    socket.on("message", (raw) => {
      messages.push(JSON.parse(raw.toString()) as Record<string, unknown>);
    });
    const closed = new Promise<{ code: number; reason: string }>((done) => {
      socket.once("close", (code, reason) => done({ code, reason: reason.toString() }));
    });
    socket.once("open", () => {
      const hello = (async () => {
        const deadline = Date.now() + 2_000;
        while (Date.now() < deadline) {
          const first = messages.shift();
          if (first !== undefined) return first;
          await new Promise((done) => setTimeout(done, 10));
        }
        throw new Error("missing WS hello");
      })();
      resolve({ socket, hello, closed });
    });
    socket.once("error", reject);
    socket.once("unexpected-response", (_request, response) => {
      response.resume();
      reject(new Error(`unexpected response ${response.statusCode}`));
    });
  });
}

async function wsStatus(url: string, headers: Record<string, string>): Promise<number | null> {
  return new Promise((resolve) => {
    const socket = new WebSocket(url, { headers });
    socket.once("open", () => {
      socket.close();
      resolve(101);
    });
    socket.once("unexpected-response", (_request, response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    socket.once("error", () => resolve(null));
    socket.once("close", () => resolve(null));
  });
}

function privateIpv4(): string | null {
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family !== "IPv4" || entry.internal) continue;
      const [first, second] = entry.address.split(".").map(Number);
      if (
        first === 10 ||
        (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
        (first === 192 && second === 168)
      ) {
        return entry.address;
      }
    }
  }
  return null;
}

describe("management request chain", () => {
  it("requires registration on localhost and closes loopback IP pairing, login and workspace access", async () => {
    await withTempDir(async (dir) => {
      const { running, client, port } = await start(dir);
      const authenticator = createSoftwareAuthenticator();
      try {
        const localOrigin = `http://localhost:${port}`;
        const loopOrigin = `http://127.0.0.1:${port}`;
        const headers = { host: `localhost:${port}` };

        const created = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { ...headers, origin: localOrigin },
          body: {},
        });
        expect(created.status).toBe(201);
        const createdBody = created.json<{ requestId: string; pollToken: string }>();

        const approved = (await client.request("pairing.approve", {
          requestId: createdBody.requestId,
          accessConfirmation: {
            origin: localOrigin,
            accessKind: "localhost",
            bindingRevision: 0,
          },
        })) as { code: string };

        const redeem = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers: { ...headers, origin: localOrigin, "x-pairing-token": createdBody.pollToken },
          body: { requestId: createdBody.requestId, code: approved.code },
        });
        expect(redeem.status).toBe(200);
        expect(redeem.json()).toMatchObject({ status: "passkey_required" });
        const enrollmentCookie = `larness_enrollment=${cookieValue(
          setCookieHeader(redeem.headers["set-cookie"]),
          "larness_enrollment",
        )}`;
        const optionsResponse = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/webauthn/registration/options",
          headers: { ...headers, origin: localOrigin, cookie: enrollmentCookie },
        });
        expect(optionsResponse.status).toBe(200);
        const optionsBody = optionsResponse.json<{
          challengeId: string;
          options: { challenge: string };
        }>();
        const verified = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/webauthn/registration/verify",
          headers: { ...headers, origin: localOrigin, cookie: enrollmentCookie },
          body: {
            challengeId: optionsBody.challengeId,
            response: registrationResponse(authenticator, {
              challenge: optionsBody.options.challenge,
              origin: localOrigin,
              rpId: "localhost",
            }),
          },
        });
        expect(verified.status).toBe(201);
        const body = verified.json<{ csrfToken: string }>();
        const sessionCookie = `larness_session=${cookieValue(
          setCookieHeader(verified.headers["set-cookie"]),
          "larness_session",
        )}`;

        const projects = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: { ...headers, cookie: sessionCookie },
        });
        expect(projects.status).toBe(200);

        const wrongPort = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: { ...headers, host: `localhost:${port + 1}`, cookie: sessionCookie },
        });
        expect(wrongPort.status).toBe(403);
        expect(wrongPort.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const crossOrigin = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/auth/logout",
          headers: {
            ...headers,
            origin: loopOrigin,
            cookie: sessionCookie,
            "x-csrf-token": body.csrfToken,
          },
        });
        expect(crossOrigin.status).toBe(403);
        expect(crossOrigin.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const noCsrf = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/auth/logout",
          headers: { ...headers, origin: localOrigin, cookie: sessionCookie },
        });
        expect(noCsrf.status).toBe(403);
        expect(noCsrf.json()).toMatchObject({ error: { code: "CSRF_INVALID" } });

        const logout = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/auth/logout",
          headers: {
            ...headers,
            origin: localOrigin,
            cookie: sessionCookie,
            "x-csrf-token": body.csrfToken,
          },
        });
        expect(logout.status).toBe(204);
        expect(setCookieHeader(logout.headers["set-cookie"])).toContain("larness_session=;");

        const revoked = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: { ...headers, cookie: sessionCookie },
        });
        expect(revoked.status).toBe(401);

        const missingOrigin = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers,
          body: {},
        });
        expect(missingOrigin.status).toBe(403);
        expect(missingOrigin.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        // 127.0.0.1 loopback-ip entry is notice-only.
        const loopHeaders = { host: `127.0.0.1:${port}` };
        const loopCreate = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { ...loopHeaders, origin: loopOrigin },
          body: {},
        });
        expect(loopCreate.status).toBe(403);
        expect(loopCreate.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        expect(
          running.sqlite
            .prepare("SELECT count(*) AS n FROM device_requests WHERE client_origin = ?")
            .get(loopOrigin),
        ).toEqual({ n: 0 });

        const loopBootstrap = await request("127.0.0.1", port, {
          path: "/api/bootstrap",
          headers: loopHeaders,
        });
        expect(loopBootstrap.status).toBe(200);
        expect(loopBootstrap.json()).toMatchObject({
          auth: {
            authenticated: false,
            pairingEnabled: false,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: loopOrigin,
          },
        });
        expect(loopBootstrap.body).not.toContain("localhost");

        const loopProjects = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: { ...loopHeaders, cookie: sessionCookie },
        });
        expect(loopProjects.status).toBe(403);
        expect(loopProjects.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        const loopPasskey = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/webauthn/authentication/options",
          headers: { ...loopHeaders, origin: loopOrigin },
        });
        expect(loopPasskey.status).toBe(403);
        expect(loopPasskey.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const loopWs = await wsStatus(`ws://127.0.0.1:${port}/ws`, {
          ...loopHeaders,
          origin: loopOrigin,
          cookie: sessionCookie,
        });
        expect(loopWs).toBe(403);

        const wrongLoopOrigin = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { ...loopHeaders, origin: localOrigin },
          body: {},
        });
        expect(wrongLoopOrigin.status).toBe(403);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("isolates candidate domains and adds a second origin only after registration without disrupting the old origin", async () => {
    await withTempDir(async (dir) => {
      const { running, client, port } = await start(dir);
      try {
        createAccessOrigin(running.db, { origin: A, now: 1 });
        const deviceA = createTrustedDevice(running.db, { label: "A", createdAt: 1 });
        createWebAuthnCredential(running.db, {
          deviceId: deviceA.id,
          credentialId: "credential-a",
          publicKey: "key",
          rpId: "a.example.test",
          createdAt: 1,
        });
        const deviceLocal = createTrustedDevice(running.db, { label: "Local", createdAt: 1 });
        createWebAuthnCredential(running.db, {
          deviceId: deviceLocal.id,
          credentialId: "credential-local",
          publicKey: "key",
          rpId: "localhost",
          createdAt: 1,
        });

        const bootstrapA = await request("127.0.0.1", port, {
          path: "/api/bootstrap",
          headers: proxyHeaders("a.example.test"),
        });
        expect(bootstrapA.status).toBe(200);
        expect(bootstrapA.json()).toMatchObject({
          auth: {
            authenticated: false,
            passkeyEnabled: true,
            passkeyRegistered: true,
            passkeyOrigin: A,
          },
        });

        const sessionA = issueSession(running.db, {
          deviceId: deviceA.id,
          now: Date.now(),
          ttlMinutes: 60,
          origin: A,
        });
        const cookieA = `larness_session=${sessionA.token}`;

        const bootstrapB = await request("127.0.0.1", port, {
          path: "/api/bootstrap",
          headers: proxyHeaders("b.example.test"),
        });
        expect(bootstrapB.status).toBe(200);
        expect(bootstrapB.json()).toMatchObject({
          auth: {
            authenticated: false,
            pairingEnabled: true,
            passkeyEnabled: false,
            passkeyRegistered: false,
          },
        });
        expect(
          typeof bootstrapB.json<{ auth: { passkeyOrigin: unknown } }>().auth.passkeyOrigin,
        ).toBe("string");
        expect(bootstrapB.body).not.toContain("a.example.test");
        expect(bootstrapB.body).not.toContain("localhost");

        const candidateProjects = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: proxyHeaders("b.example.test", { cookie: cookieA }),
        });
        expect(candidateProjects.status).toBe(403);
        const candidateSession = await request("127.0.0.1", port, {
          path: "/api/auth/session",
          headers: proxyHeaders("b.example.test", { cookie: cookieA }),
        });
        expect(candidateSession.status).toBe(401);
        const candidatePasskey = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/webauthn/authentication/options",
          headers: proxyHeaders("b.example.test", { origin: B }),
        });
        expect(candidatePasskey.status).toBe(403);
        const candidateShell = await request("127.0.0.1", port, {
          path: "/",
          headers: proxyHeaders("b.example.test"),
        });
        expect([200, 404]).toContain(candidateShell.status);
        if (candidateShell.status === 200) {
          expect(candidateShell.headers["content-type"]).toContain("text/html");
        }

        const socketA = await connectWs(`ws://127.0.0.1:${port}/ws`, {
          host: "a.example.test",
          "x-forwarded-proto": "https",
          "x-forwarded-for": "203.0.113.50",
          origin: A,
          cookie: cookieA,
        });
        expect(await socketA.hello).toMatchObject({
          kind: "hello",
          clientSessionId: sessionA.session.id,
        });

        const createdB = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: proxyHeaders("b.example.test", { origin: B }),
          body: { clientLabel: "Browser B" },
        });
        expect(createdB.status).toBe(201);
        const requestB = createdB.json<{ requestId: string; pollToken: string }>();
        const listed = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<Record<string, unknown>>;
        };
        const listedB = listed.requests.find((item) => item.requestId === requestB.requestId);
        expect(listedB).toMatchObject({
          accessKind: "https-candidate",
          bindingRevision: 0,
        });
        expect(listedB).not.toHaveProperty("currentExternalOrigin");
        const approvedB = (await client.request("pairing.approve", {
          requestId: requestB.requestId,
          accessConfirmation: {
            origin: B,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
        })) as { code: string };
        const redeemB = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers: proxyHeaders("b.example.test", {
            origin: B,
            "x-pairing-token": requestB.pollToken,
          }),
          body: { requestId: requestB.requestId, code: approvedB.code },
        });
        expect(redeemB.status).toBe(200);
        expect(redeemB.json()).toMatchObject({ status: "passkey_required" });
        const redeemCookie = setCookieHeader(redeemB.headers["set-cookie"]);
        expect(redeemCookie).toContain("larness_enrollment=");
        expect(redeemCookie).toContain("Secure");
        expect(redeemCookie).not.toContain("larness_session=");
        expect(listAccessOrigins(running.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: true, revision: 1 }),
        ]);
        expect(getEnabledAccessOrigins(running.db)).toEqual([A]);
        expect(socketA.socket.readyState).toBe(WebSocket.OPEN);

        const enrollmentB = `larness_enrollment=${cookieValue(redeemCookie, "larness_enrollment")}`;
        const optionsB = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/webauthn/registration/options",
          headers: proxyHeaders("b.example.test", { origin: B, cookie: enrollmentB }),
        });
        expect(optionsB.status).toBe(200);
        const optionsBBody = optionsB.json<{
          challengeId: string;
          options: { challenge: string; rp: { id: string } };
        }>();
        expect(optionsBBody.options.rp.id).toBe("b.example.test");
        const authenticatorB = createSoftwareAuthenticator();
        const verifiedB = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/webauthn/registration/verify",
          headers: proxyHeaders("b.example.test", { origin: B, cookie: enrollmentB }),
          body: {
            challengeId: optionsBBody.challengeId,
            response: registrationResponse(authenticatorB, {
              challenge: optionsBBody.options.challenge,
              origin: B,
              rpId: "b.example.test",
            }),
          },
        });
        expect(verifiedB.status).toBe(201);
        const sessionBHeader = setCookieHeader(verifiedB.headers["set-cookie"]);
        expect(sessionBHeader).toContain("larness_session=");
        expect(sessionBHeader).toContain("Secure");
        expect(listAccessOrigins(running.db)).toEqual([
          expect.objectContaining({ origin: A, enabled: true, revision: 1 }),
          expect.objectContaining({ origin: B, enabled: true, revision: 1 }),
        ]);
        expect(getEnabledAccessOrigins(running.db)).toEqual([A, B]);

        expect(socketA.socket.readyState).toBe(WebSocket.OPEN);
        const oldASession = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: proxyHeaders("a.example.test", { cookie: cookieA }),
        });
        expect(oldASession.status).toBe(200);
        const bootstrapAAgain = await request("127.0.0.1", port, {
          path: "/api/bootstrap",
          headers: proxyHeaders("a.example.test"),
        });
        expect(bootstrapAAgain.json()).toMatchObject({
          auth: { passkeyEnabled: true, passkeyRegistered: true, passkeyOrigin: A },
        });
        const bootstrapBConfirmed = await request("127.0.0.1", port, {
          path: "/api/bootstrap",
          headers: proxyHeaders("b.example.test"),
        });
        expect(bootstrapBConfirmed.json()).toMatchObject({
          auth: {
            passkeyEnabled: true,
            passkeyRegistered: true,
            passkeyOrigin: B,
          },
        });
        socketA.socket.close();
        await socketA.closed;

        const audit = JSON.stringify(listRecentAudit(running.db, 200));
        expect(audit).toContain("access.origin.enabled");
        expect(audit).not.toContain(sessionA.token);
        expect(audit).not.toContain(approvedB.code);
        expect(audit).not.toContain(requestB.pollToken);
        expect(audit).not.toContain(cookieValue(sessionBHeader, "larness_session"));
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("shows only a notice on direct private LAN HTTP", async () => {
    const lanAddress = privateIpv4();
    if (lanAddress === null) return;
    await withTempDir(async (dir) => {
      const { running, client, port } = await start(dir, { LARNESS_HOST: "0.0.0.0" });
      const origin = `http://${lanAddress}:${port}`;
      const headers = { host: `${lanAddress}:${port}` };
      try {
        const created = await request(lanAddress, port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { ...headers, origin },
          body: { clientLabel: "LAN browser" },
        });
        expect(created.status).toBe(403);
        expect(created.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        expect(running.sqlite.prepare("SELECT count(*) AS n FROM device_requests").get()).toEqual({
          n: 0,
        });

        const bootstrap = await request(lanAddress, port, {
          path: "/api/bootstrap",
          headers,
        });
        expect(bootstrap.status).toBe(200);
        expect(bootstrap.json()).toMatchObject({
          auth: {
            pairingEnabled: false,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: origin,
          },
        });
        expect(bootstrap.body).not.toContain("localhost");

        const projects = await request(lanAddress, port, {
          path: "/api/projects",
          headers,
        });
        expect(projects.status).toBe(403);

        const passkey = await request(lanAddress, port, {
          method: "POST",
          path: "/api/webauthn/authentication/options",
          headers: { ...headers, origin },
        });
        expect(passkey.status).toBe(403);
        expect(passkey.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const ws = await wsStatus(`ws://${lanAddress}:${port}/ws`, { ...headers, origin });
        expect(ws).toBe(403);

        const local = await request("127.0.0.1", port, {
          path: "/api/bootstrap",
          headers: { host: `localhost:${port}` },
        });
        expect(local.status).toBe(200);
        expect(local.json()).toMatchObject({
          auth: { passkeyEnabled: true, passkeyOrigin: `http://localhost:${port}` },
        });
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });
});
