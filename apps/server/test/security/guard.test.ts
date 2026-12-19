import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { networkInterfaces } from "node:os";
import { describe, expect, it } from "vitest";
import { startServer } from "../../src/bootstrap/start.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { listAllSessions, touchSession } from "../../src/db/repositories/browser-sessions.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, testConfig, withTempDir, writeConfig } from "../helpers.js";
import { createSoftwareAuthenticator, registrationResponse } from "../webauthn/authenticator.js";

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
    path: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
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
        path: options.path,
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

async function startInitialized(dir: string) {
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

  return { running, client, origin, port };
}

async function startRegisteredSession(started: Awaited<ReturnType<typeof startInitialized>>) {
  const created = (
    await started.running.app.inject({
      method: "POST",
      url: "/api/pairing/requests",
      headers: { origin: started.origin },
      payload: {},
    })
  ).json() as { requestId: string; pollToken: string };

  const approved = (await started.client.request("pairing.approve", {
    requestId: created.requestId,
    accessConfirmation: {
      origin: started.origin,
      accessKind: "localhost",
      bindingRevision: 0,
    },
  })) as { code: string };

  const redeem = await started.running.app.inject({
    method: "POST",
    url: "/api/pairing/redeem",
    headers: { origin: started.origin, "x-pairing-token": created.pollToken },
    payload: { requestId: created.requestId, code: approved.code },
  });
  const enrollment = `larness_enrollment=${cookieValue(
    setCookieHeader(redeem.headers["set-cookie"]),
    "larness_enrollment",
  )}`;
  const optionsResponse = await started.running.app.inject({
    method: "POST",
    url: "/api/webauthn/registration/options",
    headers: { origin: started.origin, cookie: enrollment },
  });
  const options = optionsResponse.json() as {
    challengeId: string;
    options: { challenge: string };
  };
  const authenticator = createSoftwareAuthenticator();
  const verify = await started.running.app.inject({
    method: "POST",
    url: "/api/webauthn/registration/verify",
    headers: { origin: started.origin, cookie: enrollment },
    payload: {
      challengeId: options.challengeId,
      response: registrationResponse(authenticator, {
        challenge: options.options.challenge,
        origin: started.origin,
        rpId: "localhost",
      }),
    },
  });
  const cookie = setCookieHeader(verify.headers["set-cookie"]);
  const body = verify.json() as { csrfToken: string; clientSessionId: string };

  return {
    cookie: `larness_session=${cookieValue(cookie, "larness_session")}`,
    csrfToken: body.csrfToken,
    sessionId: body.clientSessionId,
  };
}

describe("security guard", () => {
  it("fails closed before initialization and allows only public endpoints", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const origin = `http://localhost:${port}`;
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
        logDestination: createLogSink().stream,
      });

      try {
        const projects = await running.app.inject({ method: "GET", url: "/api/projects" });
        expect(projects.statusCode).toBe(409);
        expect(projects.json()).toMatchObject({ error: { code: "NOT_INITIALIZED" } });

        const init = await running.app.inject({
          method: "POST",
          url: "/api/init",
          headers: { origin },
          payload: {},
        });
        expect(init.statusCode).toBe(404);

        const pairing = await running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { origin },
          payload: {},
        });
        expect(pairing.statusCode).toBe(409);
        expect(pairing.json()).toMatchObject({ error: { code: "NOT_INITIALIZED" } });

        const bootstrap = await running.app.inject({ method: "GET", url: "/api/bootstrap" });
        expect(bootstrap.statusCode).toBe(200);
        expect(bootstrap.json()).toMatchObject({
          initialized: false,
          auth: {
            authenticated: false,
            pairingEnabled: false,
            passkeyEnabled: false,
            passkeyRegistered: false,
          },
        });

        const health = await running.app.inject({ method: "GET", url: "/api/health" });
        expect(health.headers["x-content-type-options"]).toBe("nosniff");
        expect(health.headers["referrer-policy"]).toBe("no-referrer");
        expect(health.headers["x-frame-options"]).toBe("DENY");
        expect(health.headers["content-security-policy"]).toContain("default-src 'none'");
      } finally {
        await running.shutdown("test");
      }
    });
  });

  it("rejects remote plaintext when HTTPS is required and allows loopback", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
        logDestination: createLogSink().stream,
      });

      try {
        const remote = await running.app.inject({
          method: "GET",
          url: "/api/bootstrap",
          remoteAddress: "203.0.113.10",
        });
        expect(remote.statusCode).toBe(403);
        expect(remote.json()).toMatchObject({ error: { code: "HTTPS_REQUIRED" } });

        const local = await running.app.inject({
          method: "GET",
          url: "/api/bootstrap",
          remoteAddress: "127.0.0.1",
        });
        expect(local.statusCode).toBe(200);
      } finally {
        await running.shutdown("test");
      }
    });
  });

  it("does not trust forwarded headers to turn a remote plaintext request into loopback or HTTPS", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      await writeConfig(dir, testConfig({ server: { port } }));
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
        logDestination: createLogSink().stream,
      });

      try {
        const forged = await running.app.inject({
          method: "GET",
          url: "/api/bootstrap",
          remoteAddress: "203.0.113.10",
          headers: {
            "x-forwarded-for": "127.0.0.1",
            "x-forwarded-proto": "https",
            "x-forwarded-host": `localhost:${port}`,
          },
        });
        expect(forged.statusCode).toBe(403);
        expect(forged.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
      } finally {
        await running.shutdown("test");
      }
    });
  });

  it("accepts cross-host forwarded requests and shares per-address rate limits across claimed addresses", async () => {
    const lanAddress = privateIpv4();
    if (lanAddress === null) return;
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const running = await startServer({
        env: {
          LARNESS_DATA_DIR: dir,
          LARNESS_PORT: String(port),
          LARNESS_HOST: "0.0.0.0",
        },
        logDestination: createLogSink().stream,
      });
      const client = await connectIpc({ dataDir: dir, client: "tui" });
      try {
        await client.request("init.apply", {
          host: "0.0.0.0",
          port,
          channel: "stable",
        });

        const bootstrap = await request(lanAddress, port, {
          path: "/api/bootstrap",
          headers: {
            host: "agent.example.test",
            "x-forwarded-proto": "https",
            "x-forwarded-for": "127.0.0.1",
          },
        });
        expect(bootstrap.status).toBe(200);
        expect(bootstrap.json()).toMatchObject({
          initialized: true,
          auth: {
            authenticated: false,
            pairingEnabled: true,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: "https://agent.example.test",
          },
        });

        for (let index = 0; index < 10; index += 1) {
          const created = await request(lanAddress, port, {
            method: "POST",
            path: "/api/pairing/requests",
            headers: {
              host: "agent.example.test",
              origin: "https://agent.example.test",
              "x-forwarded-proto": "https",
              "x-forwarded-for": `203.0.113.${10 + index}`,
            },
            body: {},
          });
          expect(created.status).toBe(201);
        }

        const limited = await request(lanAddress, port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: {
            host: "agent.example.test",
            origin: "https://agent.example.test",
            "x-forwarded-proto": "https",
            "x-forwarded-for": "198.51.100.200",
          },
          body: {},
        });
        expect(limited.status).toBe(429);
        expect(limited.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });

        const denied = await request(lanAddress, port, {
          path: "/api/bootstrap",
          headers: {
            host: "agent.example.test",
            "x-forwarded-proto": "https",
            "x-forwarded-for": "203.0.113.7, 10.0.0.1",
            cookie: "larness_session=secret-cookie-value",
            "x-request-id": "proxy-invalid-headers",
          },
        });
        expect(denied.status).toBe(403);
        expect(denied.json()).toMatchObject({
          error: { code: "ORIGIN_INVALID", requestId: "proxy-invalid-headers" },
        });

        const auditRows = listRecentAudit(running.db, 200);
        expect(auditRows).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              action: "security.rate_limited",
              decision: "deny",
            }),
            expect.objectContaining({
              action: "security.access_denied",
              decision: "deny",
              detailsJson: expect.stringContaining('"reason":"forwarded_headers_invalid"'),
            }),
          ]),
        );
        const serialized = JSON.stringify(auditRows);
        expect(serialized).not.toContain("secret-cookie-value");
        expect(serialized).not.toContain("203.0.113.7");
        expect(serialized).not.toContain("10.0.0.1");
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("fails closed when private LAN or proxy entries lack raw socket source details", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port), LARNESS_HOST: "0.0.0.0" },
        logDestination: createLogSink().stream,
      });

      try {
        const lan = await running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          remoteAddress: "192.168.1.50",
          headers: {
            host: `192.168.1.10:${port}`,
            origin: `http://192.168.1.10:${port}`,
          },
          payload: {},
        });
        expect(lan.statusCode).toBe(403);
        expect(lan.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const candidate = await running.app.inject({
          method: "GET",
          url: "/api/bootstrap",
          headers: {
            host: "agent.example.test",
            "x-forwarded-proto": "https",
            "x-forwarded-for": "203.0.113.50",
          },
        });
        expect(candidate.statusCode).toBe(403);
        expect(candidate.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
      } finally {
        await running.shutdown("test");
      }
    });
  });

  it("updates last activity only for non-polling requests", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);

      try {
        const session = await startRegisteredSession(started);
        const stale = Date.now() - 29 * 60_000;
        touchSession(started.running.db, session.sessionId, stale);

        const sessionPoll = await started.running.app.inject({
          method: "GET",
          url: "/api/auth/session",
          headers: { cookie: session.cookie },
        });
        expect(sessionPoll.statusCode).toBe(200);

        const afterPoll = listAllSessions(started.running.db).find(
          (row) => row.id === session.sessionId,
        );
        expect(afterPoll?.lastSeenAt).toBe(stale);

        const business = await started.running.app.inject({
          method: "GET",
          url: "/api/projects",
          headers: { cookie: session.cookie },
        });
        expect(business.statusCode).toBe(200);

        const afterBusiness = listAllSessions(started.running.db).find(
          (row) => row.id === session.sessionId,
        );
        expect(afterBusiness?.lastSeenAt).toBeGreaterThan(stale);
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("requires a session for protected APIs and hides unknown routes behind auth", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);

      try {
        const unauthenticated = await started.running.app.inject({
          method: "GET",
          url: "/api/projects",
        });
        expect(unauthenticated.statusCode).toBe(401);
        expect(unauthenticated.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });

        const session = await startRegisteredSession(started);
        const authenticated = await started.running.app.inject({
          method: "GET",
          url: "/api/projects",
          headers: { cookie: session.cookie },
        });
        expect(authenticated.statusCode).toBe(200);

        const bootstrap = await started.running.app.inject({
          method: "GET",
          url: "/api/bootstrap",
          headers: { cookie: session.cookie },
        });
        expect(bootstrap.json()).toMatchObject({
          initialized: true,
          auth: { authenticated: true, pairingEnabled: true, passkeyEnabled: true },
        });

        const badHost = await started.running.app.inject({
          method: "GET",
          url: "/api/bootstrap",
          headers: { host: "evil.example.com" },
        });
        expect(badHost.statusCode).toBe(403);
        expect(badHost.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("enforces Origin and CSRF on logout and clears the cookie", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);

      try {
        const session = await startRegisteredSession(started);

        const noOrigin = await started.running.app.inject({
          method: "POST",
          url: "/api/auth/logout",
          headers: { cookie: session.cookie },
        });
        expect(noOrigin.statusCode).toBe(403);
        expect(noOrigin.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const noCsrf = await started.running.app.inject({
          method: "POST",
          url: "/api/auth/logout",
          headers: { cookie: session.cookie, origin: started.origin },
        });
        expect(noCsrf.statusCode).toBe(403);
        expect(noCsrf.json()).toMatchObject({ error: { code: "CSRF_INVALID" } });

        const wrongOrigin = await started.running.app.inject({
          method: "POST",
          url: "/api/auth/logout",
          headers: {
            cookie: session.cookie,
            origin: "https://evil.example.com",
            "x-csrf-token": session.csrfToken,
          },
        });
        expect(wrongOrigin.statusCode).toBe(403);
        expect(wrongOrigin.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const logout = await started.running.app.inject({
          method: "POST",
          url: "/api/auth/logout",
          headers: {
            cookie: session.cookie,
            origin: started.origin,
            "x-csrf-token": session.csrfToken,
          },
        });
        expect(logout.statusCode).toBe(204);
        expect(setCookieHeader(logout.headers["set-cookie"])).toContain("larness_session=;");

        const afterLogout = await started.running.app.inject({
          method: "GET",
          url: "/api/auth/session",
          headers: { cookie: session.cookie },
        });
        expect(afterLogout.statusCode).toBe(401);
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("rate limits pairing requests per IP and audits the decision", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);

      try {
        const statuses: number[] = [];

        for (let index = 0; index < 11; index += 1) {
          const response = await started.running.app.inject({
            method: "POST",
            url: "/api/pairing/requests",
            headers: { origin: started.origin },
            payload: {},
          });
          statuses.push(response.statusCode);
        }

        expect(statuses.slice(0, 10).every((status) => status === 201)).toBe(true);
        expect(statuses[10]).toBe(429);

        const limited = await started.running.app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { origin: started.origin },
          payload: {},
        });
        expect(limited.statusCode).toBe(429);
        expect(limited.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });

        const audit = started.running.sqlite
          .prepare("SELECT action FROM audit_logs WHERE action = 'security.rate_limited'")
          .all() as { action: string }[];
        expect(audit.length).toBeGreaterThanOrEqual(1);
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("rate limits WebAuthn options per IP", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);

      try {
        for (let index = 0; index < 10; index += 1) {
          const response = await started.running.app.inject({
            method: "POST",
            url: "/api/webauthn/authentication/options",
            headers: { origin: started.origin },
          });
          expect(response.statusCode).toBe(200);
        }

        const limited = await started.running.app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/options",
          headers: { origin: started.origin },
        });
        expect(limited.statusCode).toBe(429);
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });
});
