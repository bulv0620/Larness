import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { networkInterfaces } from "node:os";
import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import { issueSession } from "../../src/auth/sessions.js";
import { startServer } from "../../src/bootstrap/start.js";
import { getAccessBinding, setAccessBinding } from "../../src/db/repositories/access-binding.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
import { createWebAuthnCredential } from "../../src/db/repositories/webauthn-credentials.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";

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
      reject(new Error(`unexpected response ${response.statusCode}`));
    });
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
  it("supports localhost and 127.0.0.1 entries with exact Origin, CSRF, session and WS rules", async () => {
    await withTempDir(async (dir) => {
      const { running, client, port } = await start(dir);
      try {
        const localOrigin = `http://localhost:${port}`;
        const loopOrigin = `http://127.0.0.1:${port}`;

        const created = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { host: `localhost:${port}`, origin: localOrigin },
          body: {},
        });
        expect(created.status).toBe(201);
        const requestId = created.json<{ requestId: string }>().requestId;
        const approved = (await client.request("pairing.approve", {
          requestId,
          decision: "allow_once",
        })) as { code: string };
        const redeem = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers: { host: `localhost:${port}`, origin: localOrigin },
          body: { requestId, code: approved.code },
        });
        expect(redeem.status).toBe(200);
        const body = redeem.json<{ csrfToken: string }>();
        const sessionCookie = `larness_session=${cookieValue(
          setCookieHeader(redeem.headers["set-cookie"]),
          "larness_session",
        )}`;

        const projects = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: { host: `localhost:${port}`, cookie: sessionCookie },
        });
        expect(projects.status).toBe(200);

        const wrongPort = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: { host: `localhost:${port + 1}`, cookie: sessionCookie },
        });
        expect(wrongPort.status).toBe(403);
        expect(wrongPort.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const crossOrigin = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/auth/logout",
          headers: {
            host: `localhost:${port}`,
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
          headers: { host: `localhost:${port}`, origin: localOrigin, cookie: sessionCookie },
        });
        expect(noCsrf.status).toBe(403);
        expect(noCsrf.json()).toMatchObject({ error: { code: "CSRF_INVALID" } });

        const logout = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/auth/logout",
          headers: {
            host: `localhost:${port}`,
            origin: localOrigin,
            cookie: sessionCookie,
            "x-csrf-token": body.csrfToken,
          },
        });
        expect(logout.status).toBe(204);
        expect(setCookieHeader(logout.headers["set-cookie"])).toContain("larness_session=;");

        const revoked = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: { host: `localhost:${port}`, cookie: sessionCookie },
        });
        expect(revoked.status).toBe(401);

        const missingOrigin = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { host: `localhost:${port}` },
          body: {},
        });
        expect(missingOrigin.status).toBe(403);
        expect(missingOrigin.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        // 127.0.0.1 loopback-ip entry: temporary pairing, no passkey, REST + WS work.
        const loopCreate = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { host: `127.0.0.1:${port}`, origin: loopOrigin },
          body: {},
        });
        expect(loopCreate.status).toBe(201);
        const loopId = loopCreate.json<{ requestId: string }>().requestId;
        const loopList = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<{ requestId: string; trustAvailable: boolean; accessKind: string }>;
        };
        expect(loopList.requests.find((entry) => entry.requestId === loopId)).toMatchObject({
          accessKind: "loopback-ip",
          trustAvailable: false,
        });
        const loopApproved = (await client.request("pairing.approve", {
          requestId: loopId,
          decision: "allow_once",
        })) as { code: string };
        const loopRedeem = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers: { host: `127.0.0.1:${port}`, origin: loopOrigin },
          body: { requestId: loopId, code: loopApproved.code },
        });
        expect(loopRedeem.status).toBe(200);
        const loopCookie = `larness_session=${cookieValue(
          setCookieHeader(loopRedeem.headers["set-cookie"]),
          "larness_session",
        )}`;

        const loopProjects = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: { host: `127.0.0.1:${port}`, cookie: loopCookie },
        });
        expect(loopProjects.status).toBe(200);
        const loopBootstrap = await request("127.0.0.1", port, {
          path: "/api/bootstrap",
          headers: { host: `127.0.0.1:${port}` },
        });
        expect(loopBootstrap.json()).toMatchObject({
          auth: {
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: loopOrigin,
          },
        });
        const loopPasskey = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/webauthn/authentication/options",
          headers: { host: `127.0.0.1:${port}`, origin: loopOrigin },
        });
        expect(loopPasskey.status).toBe(403);
        expect(loopPasskey.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const ws = await connectWs(`ws://127.0.0.1:${port}/ws`, {
          origin: loopOrigin,
          cookie: loopCookie,
        });
        expect(await ws.hello).toMatchObject({ kind: "hello", protocolVersion: 1 });
        ws.socket.close();
        await ws.closed;

        const wrongLoopOrigin = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { host: `127.0.0.1:${port}`, origin: localOrigin },
          body: {},
        });
        expect(wrongLoopOrigin.status).toBe(403);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("isolates candidate domains, binds on redemption, invalidates old sessions and closes old WS after commit", async () => {
    await withTempDir(async (dir) => {
      const { running, client, port } = await start(dir);
      try {
        setAccessBinding(running.db, { externalOrigin: A, expectedRevision: 0, now: 1 });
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
          kind: "once",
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
        expect(candidateShell.status).toBe(200);
        expect(candidateShell.headers["content-type"]).toContain("text/html");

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
        const requestB = createdB.json<{ requestId: string }>();
        const listed = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<{
            requestId: string;
            accessKind: string;
            currentExternalOrigin: string | null;
            bindingRevision: number;
          }>;
        };
        expect(listed.requests.find((item) => item.requestId === requestB.requestId)).toMatchObject(
          {
            accessKind: "https-candidate",
            currentExternalOrigin: A,
            bindingRevision: 1,
          },
        );
        const approvedB = (await client.request("pairing.approve", {
          requestId: requestB.requestId,
          decision: "allow_once",
          accessConfirmation: {
            origin: B,
            accessKind: "https-candidate",
            bindingRevision: 1,
          },
        })) as { code: string };
        const redeemB = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers: proxyHeaders("b.example.test", { origin: B }),
          body: { requestId: requestB.requestId, code: approvedB.code },
        });
        expect(redeemB.status).toBe(200);
        const redeemCookie = setCookieHeader(redeemB.headers["set-cookie"]);
        expect(redeemCookie).toContain("Secure");
        const cookieB = `larness_session=${cookieValue(redeemCookie, "larness_session")}`;
        expect(getAccessBinding(running.db)).toEqual({ externalOrigin: B, revision: 2 });

        const closedA = await socketA.closed;
        expect(closedA.code).toBe(1008);
        expect(closedA.reason).toContain("binding_changed");

        const projectsB = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: proxyHeaders("b.example.test", { cookie: cookieB }),
        });
        expect(projectsB.status).toBe(200);

        const createdA = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: proxyHeaders("a.example.test", { origin: A }),
          body: {},
        });
        expect(createdA.status).toBe(201);
        const requestA = createdA.json<{ requestId: string }>();
        const approvedA = (await client.request("pairing.approve", {
          requestId: requestA.requestId,
          decision: "allow_once",
          accessConfirmation: {
            origin: A,
            accessKind: "https-candidate",
            bindingRevision: 2,
          },
        })) as { code: string };
        const redeemA = await request("127.0.0.1", port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers: proxyHeaders("a.example.test", { origin: A }),
          body: { requestId: requestA.requestId, code: approvedA.code },
        });
        expect(redeemA.status).toBe(200);
        expect(getAccessBinding(running.db)).toEqual({ externalOrigin: A, revision: 3 });

        const oldASession = await request("127.0.0.1", port, {
          path: "/api/projects",
          headers: proxyHeaders("a.example.test", { cookie: cookieA }),
        });
        expect(oldASession.status).toBe(401);

        const bootstrapAAgain = await request("127.0.0.1", port, {
          path: "/api/bootstrap",
          headers: proxyHeaders("a.example.test"),
        });
        expect(bootstrapAAgain.json()).toMatchObject({
          auth: { passkeyEnabled: true, passkeyRegistered: true, passkeyOrigin: A },
        });

        const audit = JSON.stringify(listRecentAudit(running.db, 200));
        expect(audit).toContain("access.binding.changed");
        expect(audit).not.toContain(sessionA.token);
        expect(audit).not.toContain(cookieValue(redeemCookie, "larness_session"));
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("accepts direct private LAN HTTP pairing and rejects persistent trust", async () => {
    const lanAddress = privateIpv4();
    if (lanAddress === null) return;
    await withTempDir(async (dir) => {
      const { running, client, port } = await start(dir, { LARNESS_HOST: "0.0.0.0" });
      const origin = `http://${lanAddress}:${port}`;
      const headers = { host: `${lanAddress}:${port}`, origin };
      try {
        const created = await request(lanAddress, port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers,
          body: { clientLabel: "LAN browser" },
        });
        expect(created.status).toBe(201);
        const requestId = created.json<{ requestId: string }>().requestId;
        const listed = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<{ requestId: string; accessKind: string; trustAvailable: boolean }>;
        };
        expect(listed.requests.find((item) => item.requestId === requestId)).toMatchObject({
          accessKind: "lan-http",
          trustAvailable: false,
        });

        await expect(
          client.request("pairing.approve", {
            requestId,
            decision: "allow_once",
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
        await expect(
          client.request("pairing.approve", {
            requestId,
            decision: "trust",
            accessConfirmation: {
              origin,
              accessKind: "lan-http",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });

        const approved = (await client.request("pairing.approve", {
          requestId,
          decision: "allow_once",
          accessConfirmation: {
            origin,
            accessKind: "lan-http",
            bindingRevision: 0,
          },
        })) as { code: string };
        const redeem = await request(lanAddress, port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers,
          body: { requestId, code: approved.code },
        });
        expect(redeem.status).toBe(200);
        const cookieHeader = setCookieHeader(redeem.headers["set-cookie"]);
        expect(cookieHeader).not.toContain("Secure");
        const cookie = `larness_session=${cookieValue(cookieHeader, "larness_session")}`;

        const projects = await request(lanAddress, port, {
          path: "/api/projects",
          headers: { host: `${lanAddress}:${port}`, cookie },
        });
        expect(projects.status).toBe(200);
        const bootstrap = await request(lanAddress, port, {
          path: "/api/bootstrap",
          headers: { host: `${lanAddress}:${port}` },
        });
        expect(bootstrap.json()).toMatchObject({
          auth: {
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: origin,
          },
        });
        const passkey = await request(lanAddress, port, {
          method: "POST",
          path: "/api/webauthn/authentication/options",
          headers,
        });
        expect(passkey.status).toBe(403);

        const ws = await connectWs(`ws://${lanAddress}:${port}/ws`, {
          origin,
          cookie,
        });
        expect(await ws.hello).toMatchObject({ kind: "hello" });
        ws.socket.close();
        await ws.closed;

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
