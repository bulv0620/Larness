import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import { startServer } from "../../src/bootstrap/start.js";
import { connectIpc } from "../../src/ipc/client.js";
import { RateLimiter } from "../../src/security/rate-limit.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";
import {
  authenticationResponse,
  createSoftwareAuthenticator,
  registrationResponse,
  type SoftwareAuthenticator,
} from "../webauthn/authenticator.js";

const A = "https://a.example.test";
const A2 = "https://a.example.test:8443";
const B = "https://b.example.test";
const C = "https://c.example.test";
const D = "https://d.example.test";

function proxyHeaders(origin: string, extra: Record<string, string> = {}) {
  const url = new URL(origin);
  return {
    host: url.host,
    origin,
    "x-forwarded-proto": "https",
    "x-forwarded-for": "203.0.113.50",
    ...extra,
  };
}

function setCookieHeader(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join("; ") : (value ?? "");
}

function cookieValue(header: string, name: string): string {
  return new RegExp(`${name}=([^;]+)`).exec(header)?.[1] ?? "";
}

interface Context {
  dir: string;
  port: number;
  running: Awaited<ReturnType<typeof startServer>>;
  client: Awaited<ReturnType<typeof connectIpc>>;
  origin: string;
}

class TestRateLimiter extends RateLimiter {
  override consume(key: string, limit: number, windowMs: number, now = Date.now()) {
    return super.consume(key, Math.max(limit, 100_000), windowMs, now);
  }
}

async function startContext(dir: string): Promise<Context> {
  const port = await getFreePort();
  const running = await startServer({
    env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
    logDestination: createLogSink().stream,
    rateLimiter: new TestRateLimiter(),
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });
  await client.request("init.apply", { host: "127.0.0.1", port, channel: "stable" });
  return { dir, port, running, client, origin: `http://localhost:${port}` };
}

function inject(
  ctx: Context,
  method: string,
  url: string,
  origin: string,
  options: { headers?: Record<string, string>; body?: unknown; host?: string } = {},
) {
  const urlObj = new URL(origin);
  const headers: Record<string, string> =
    urlObj.protocol === "https:"
      ? proxyHeaders(origin, options.headers)
      : {
          host: options.host ?? urlObj.host,
          origin,
          ...options.headers,
        };
  const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
  if (payload !== undefined) {
    headers["content-type"] = "application/json";
    headers["content-length"] = String(Buffer.byteLength(payload));
  }
  return new Promise<{
    statusCode: number;
    headers: IncomingHttpHeaders;
    body: string;
    json<T = unknown>(): T;
  }>((resolve, reject) => {
    const req = httpRequest(
      {
        hostname: "127.0.0.1",
        port: ctx.port,
        method,
        path: url,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");
          resolve({
            statusCode: res.statusCode ?? 0,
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

async function accessList(ctx: Context) {
  return (await ctx.client.request("access.list")) as {
    origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
  };
}

async function createRegistrationRequest(ctx: Context, origin: string) {
  const created = await inject(ctx, "POST", "/api/pairing/requests", origin, { body: {} });
  expect(created.statusCode).toBe(201);
  return created.json() as { requestId: string; pollToken: string };
}

async function approveRegistration(
  ctx: Context,
  requestId: string,
  origin: string,
  accessKind: "https" | "https-candidate" | "localhost",
  bindingRevision: number,
) {
  const approved = (await ctx.client.request("pairing.approve", {
    requestId,
    accessConfirmation: { origin, accessKind, bindingRevision },
  })) as { code: string };
  return approved.code;
}

async function redeemRegistration(
  ctx: Context,
  request: { requestId: string; pollToken: string },
  code: string,
  origin: string,
) {
  const redeemed = await inject(ctx, "POST", "/api/pairing/redeem", origin, {
    headers: { "x-pairing-token": request.pollToken },
    body: { requestId: request.requestId, code },
  });
  expect(redeemed.statusCode).toBe(200);
  expect(redeemed.json()).toMatchObject({ status: "passkey_required" });
  const cookie = setCookieHeader(redeemed.headers["set-cookie"]);
  expect(cookie).toContain("larness_enrollment=");
  expect(cookie).not.toContain("larness_session=");
  return `larness_enrollment=${cookieValue(cookie, "larness_enrollment")}`;
}

async function registrationOptions(ctx: Context, origin: string, enrollmentCookie: string) {
  const response = await inject(ctx, "POST", "/api/webauthn/registration/options", origin, {
    headers: { cookie: enrollmentCookie },
  });
  return response;
}

async function verifyRegistration(
  ctx: Context,
  origin: string,
  enrollmentCookie: string,
  authenticator: SoftwareAuthenticator,
  options: { challengeId: string; options: { challenge: string } },
) {
  return inject(ctx, "POST", "/api/webauthn/registration/verify", origin, {
    headers: { cookie: enrollmentCookie },
    body: {
      challengeId: options.challengeId,
      response: registrationResponse(authenticator, {
        challenge: options.options.challenge,
        origin,
        rpId: new URL(origin).hostname,
      }),
    },
  });
}

async function login(
  ctx: Context,
  origin: string,
  authenticator: SoftwareAuthenticator,
  counter = 1,
) {
  const optionsResponse = await inject(ctx, "POST", "/api/webauthn/authentication/options", origin);
  expect(optionsResponse.statusCode).toBe(200);
  const options = optionsResponse.json() as {
    challengeId: string;
    options: { challenge: string };
  };
  const verified = await inject(ctx, "POST", "/api/webauthn/authentication/verify", origin, {
    body: {
      challengeId: options.challengeId,
      response: authenticationResponse(authenticator, {
        challenge: options.options.challenge,
        origin,
        rpId: new URL(origin).hostname,
        counter,
      }),
    },
  });
  const cookie = setCookieHeader(verified.headers["set-cookie"]);
  return {
    statusCode: verified.statusCode,
    sessionCookie: verified.statusCode === 200 ? cookieValue(cookie, "larness_session") : "",
  };
}

async function registerOrigin(
  ctx: Context,
  origin: string,
  authenticator: SoftwareAuthenticator = createSoftwareAuthenticator(),
) {
  const isLocalhost = origin.startsWith("http://localhost");
  const state = isLocalhost
    ? undefined
    : (await accessList(ctx)).origins.find((item) => item.origin === origin);
  const accessKind = isLocalhost ? "localhost" : state === undefined ? "https-candidate" : "https";
  const bindingRevision = isLocalhost ? 0 : (state?.bindingRevision ?? 0);
  const request = await createRegistrationRequest(ctx, origin);
  const code = await approveRegistration(
    ctx,
    request.requestId,
    origin,
    accessKind,
    bindingRevision,
  );
  const enrollmentCookie = await redeemRegistration(ctx, request, code, origin);
  const optionsResponse = await registrationOptions(ctx, origin, enrollmentCookie);
  expect(optionsResponse.statusCode).toBe(200);
  const options = optionsResponse.json() as {
    challengeId: string;
    options: { challenge: string; rp: { id: string } };
  };
  expect(options.options.rp.id).toBe(new URL(origin).hostname);
  const verified = await verifyRegistration(ctx, origin, enrollmentCookie, authenticator, options);
  expect(verified.statusCode).toBe(201);
  const body = verified.json() as { deviceId: string; clientSessionId: string };
  const cookie = setCookieHeader(verified.headers["set-cookie"]);
  expect(cookie).toContain("larness_session=");
  return {
    authenticator,
    request,
    code,
    enrollmentCookie,
    options,
    verifyResponse: verified,
    deviceId: body.deviceId,
    sessionId: body.clientSessionId,
    sessionCookie: cookieValue(cookie, "larness_session"),
  };
}

function connectWs(
  ctx: Context,
  origin: string,
  cookie: string,
): Promise<{
  socket: WebSocket;
  hello: Promise<Record<string, unknown>>;
  closed: Promise<{ code: number; reason: string }>;
}> {
  return new Promise((resolve, reject) => {
    const url = new URL(origin);
    const headers =
      url.protocol === "https:"
        ? proxyHeaders(origin, { cookie: `larness_session=${cookie}` })
        : { host: url.host, origin, cookie: `larness_session=${cookie}` };
    const socket = new WebSocket(`ws://127.0.0.1:${ctx.port}/ws`, { headers });
    const messages: Record<string, unknown>[] = [];
    socket.on("message", (raw) => {
      messages.push(JSON.parse(raw.toString()) as Record<string, unknown>);
    });
    const closed = new Promise<{ code: number; reason: string }>((done) => {
      socket.once("close", (code, reason) => done({ code, reason: reason.toString() }));
    });
    socket.once("open", () => {
      const hello = (async () => {
        const deadline = Date.now() + 3_000;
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

async function wsStatus(ctx: Context, origin: string, cookie: string): Promise<number | null> {
  return new Promise((resolve) => {
    const socket = new WebSocket(`ws://127.0.0.1:${ctx.port}/ws`, {
      headers:
        new URL(origin).protocol === "https:"
          ? proxyHeaders(origin, { cookie: `larness_session=${cookie}` })
          : { host: new URL(origin).host, origin, cookie: `larness_session=${cookie}` },
    });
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

describe("ACC-13 per-origin registration and access admin", () => {
  it("registers independent HTTPS origins, shares RP scope without auto-trusting ports and commits only one concurrent first registration", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startContext(dir);
      try {
        const authA = createSoftwareAuthenticator();
        const bootstrapCandidate = await inject(ctx, "GET", "/api/bootstrap", A);
        expect(bootstrapCandidate.json()).toMatchObject({
          auth: {
            pairingEnabled: true,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: A,
          },
        });
        const candidateAuth = await inject(ctx, "POST", "/api/webauthn/authentication/options", A);
        expect(candidateAuth.statusCode).toBe(403);

        const requestA = await createRegistrationRequest(ctx, A);
        const codeA = await approveRegistration(ctx, requestA.requestId, A, "https-candidate", 0);
        const enrollmentA = await redeemRegistration(ctx, requestA, codeA, A);
        expect((await accessList(ctx)).origins).toEqual([]);
        expect(
          ctx.running.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });

        const optionsA = await registrationOptions(ctx, A, enrollmentA);
        expect(optionsA.statusCode).toBe(200);
        const optionsABody = optionsA.json() as {
          challengeId: string;
          options: { challenge: string; rp: { id: string }; excludeCredentials: unknown[] };
        };
        expect(optionsABody.options.rp.id).toBe("a.example.test");
        expect(optionsABody.options.excludeCredentials).toEqual([]);
        const verifiedA = await verifyRegistration(ctx, A, enrollmentA, authA, optionsABody);
        expect(verifiedA.statusCode).toBe(201);
        const verifiedABody = verifiedA.json() as { deviceId: string; kind: string };
        expect(verifiedABody.kind).toBe("passkey");
        expect(setCookieHeader(verifiedA.headers["set-cookie"])).toContain("Secure");
        const sessionA = cookieValue(
          setCookieHeader(verifiedA.headers["set-cookie"]),
          "larness_session",
        );
        expect((await accessList(ctx)).origins).toEqual([
          { origin: A, enabled: true, bindingRevision: 1 },
        ]);
        expect((await inject(ctx, "GET", "/api/bootstrap", A)).json()).toMatchObject({
          auth: { passkeyEnabled: true, passkeyRegistered: true, pairingEnabled: true },
        });
        expect(
          (
            await inject(ctx, "GET", "/api/auth/session", A, {
              headers: { cookie: `larness_session=${sessionA}` },
            })
          ).statusCode,
        ).toBe(200);

        // B registers independently; A stays enabled and connected.
        const wsA = await connectWs(ctx, A, sessionA);
        expect(await wsA.hello).toMatchObject({ kind: "hello" });
        const authB = createSoftwareAuthenticator();
        const registeredB = await registerOrigin(ctx, B, authB);
        expect((await accessList(ctx)).origins).toEqual([
          { origin: A, enabled: true, bindingRevision: 1 },
          { origin: B, enabled: true, bindingRevision: 1 },
        ]);
        expect(
          (
            await inject(ctx, "GET", "/api/projects", A, {
              headers: { cookie: `larness_session=${sessionA}` },
            })
          ).statusCode,
        ).toBe(200);
        expect(wsA.socket.readyState).toBe(WebSocket.OPEN);
        wsA.socket.close();
        await wsA.closed;
        expect(registeredB.sessionCookie).toBeTruthy();

        // Same hostname on another port shares the RP scope but needs separate approval.
        const candidateA2 = await inject(ctx, "GET", "/api/bootstrap", A2);
        expect(candidateA2.json()).toMatchObject({
          auth: { pairingEnabled: true, passkeyEnabled: false, passkeyRegistered: false },
        });
        const authA2Candidate = await inject(
          ctx,
          "POST",
          "/api/webauthn/authentication/options",
          A2,
        );
        expect(authA2Candidate.statusCode).toBe(403);
        const authA2 = createSoftwareAuthenticator();
        const requestA2 = await createRegistrationRequest(ctx, A2);
        const codeA2 = await approveRegistration(
          ctx,
          requestA2.requestId,
          A2,
          "https-candidate",
          0,
        );
        const enrollmentA2 = await redeemRegistration(ctx, requestA2, codeA2, A2);
        const optionsA2 = await registrationOptions(ctx, A2, enrollmentA2);
        const optionsA2Body = optionsA2.json() as {
          challengeId: string;
          options: { challenge: string; rp: { id: string }; excludeCredentials: unknown[] };
        };
        expect(optionsA2Body.options.rp.id).toBe("a.example.test");
        expect(optionsA2Body.options.excludeCredentials.length).toBeGreaterThanOrEqual(1);
        const verifiedA2 = await verifyRegistration(ctx, A2, enrollmentA2, authA2, optionsA2Body);
        expect(verifiedA2.statusCode).toBe(201);
        const listAfterA2 = (await accessList(ctx)).origins;
        expect(listAfterA2).toEqual([
          { origin: A, enabled: true, bindingRevision: 1 },
          { origin: A2, enabled: true, bindingRevision: 1 },
          { origin: B, enabled: true, bindingRevision: 1 },
        ]);

        // Existing credential for RP a.example.test can authenticate on the newly approved port origin.
        const loginA2 = await login(ctx, A2, authA);
        expect(loginA2.statusCode).toBe(200);

        // Concurrent first registration for the same new origin commits once.
        const requestC1 = await createRegistrationRequest(ctx, C);
        const requestC2 = await createRegistrationRequest(ctx, C);
        const codeC1 = await approveRegistration(ctx, requestC1.requestId, C, "https-candidate", 0);
        const codeC2 = await approveRegistration(ctx, requestC2.requestId, C, "https-candidate", 0);
        const enrollmentC1 = await redeemRegistration(ctx, requestC1, codeC1, C);
        const enrollmentC2 = await redeemRegistration(ctx, requestC2, codeC2, C);
        const optionsC1 = (await registrationOptions(ctx, C, enrollmentC1)).json() as {
          challengeId: string;
          options: { challenge: string };
        };
        const optionsC2 = (await registrationOptions(ctx, C, enrollmentC2)).json() as {
          challengeId: string;
          options: { challenge: string };
        };
        const authC1 = createSoftwareAuthenticator();
        const authC2 = createSoftwareAuthenticator();
        const [resultC1, resultC2] = await Promise.all([
          verifyRegistration(ctx, C, enrollmentC1, authC1, optionsC1),
          verifyRegistration(ctx, C, enrollmentC2, authC2, optionsC2),
        ]);
        const statuses = [resultC1.statusCode, resultC2.statusCode].sort((a, b) => a - b);
        expect(statuses).toEqual([201, 410]);
        const rejected = resultC1.statusCode === 410 ? resultC1 : resultC2;
        expect(rejected.json()).toMatchObject({ error: { code: "ENROLLMENT_EXPIRED" } });
        expect(
          ctx.running.sqlite
            .prepare(
              "SELECT count(*) AS n FROM webauthn_credentials WHERE rp_id = 'c.example.test'",
            )
            .get(),
        ).toEqual({ n: 1 });
        expect(
          ctx.running.sqlite
            .prepare(
              "SELECT count(*) AS n FROM trusted_devices WHERE created_by_request_id IN (?, ?)",
            )
            .get(requestC1.requestId, requestC2.requestId),
        ).toEqual({ n: 1 });
        expect(
          ctx.running.sqlite
            .prepare("SELECT origin, enabled, revision FROM access_origins WHERE origin = ?")
            .get(C),
        ).toEqual({ origin: C, enabled: 1, revision: 1 });
        expect((await accessList(ctx)).origins.filter((item) => item.origin === C)).toHaveLength(1);
      } finally {
        ctx.client.close();
        await ctx.running.shutdown("test");
      }
    });
  });

  it("disables an origin, revokes its sessions and connections, blocks new access and re-enables without reviving old sessions", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startContext(dir);
      try {
        const authA = createSoftwareAuthenticator();
        const registeredA = await registerOrigin(ctx, A, authA);
        const authB = createSoftwareAuthenticator();
        const registeredB = await registerOrigin(ctx, B, authB);
        const authLocal = createSoftwareAuthenticator();
        const registeredLocal = await registerOrigin(ctx, ctx.origin, authLocal);

        const wsA = await connectWs(ctx, A, registeredA.sessionCookie);
        const wsB = await connectWs(ctx, B, registeredB.sessionCookie);
        expect(await wsA.hello).toMatchObject({ kind: "hello" });
        expect(await wsB.hello).toMatchObject({ kind: "hello" });

        // Second passkey enrollment on A is in flight when A is disabled.
        const pendingRequest = await createRegistrationRequest(ctx, A);
        const pendingCode = await approveRegistration(ctx, pendingRequest.requestId, A, "https", 1);
        const pendingEnrollment = await redeemRegistration(ctx, pendingRequest, pendingCode, A);
        const pendingOptions = await registrationOptions(ctx, A, pendingEnrollment);
        expect(pendingOptions.statusCode).toBe(200);
        const pendingOptionsBody = pendingOptions.json() as {
          challengeId: string;
          options: { challenge: string };
        };

        const disabled = await ctx.client.request("access.setEnabled", {
          origin: A,
          enabled: false,
          bindingRevision: 1,
        });
        expect(disabled).toEqual({ origin: A, enabled: false, bindingRevision: 2 });
        expect((await accessList(ctx)).origins).toEqual([
          { origin: A, enabled: false, bindingRevision: 2 },
          { origin: B, enabled: true, bindingRevision: 1 },
        ]);

        const closedA = await Promise.race([
          wsA.closed,
          new Promise<never>((_resolve, reject) => {
            setTimeout(() => reject(new Error("A connection stayed open")), 1_500);
          }),
        ]);
        expect(closedA.code).toBe(1008);
        expect(closedA.reason).toContain("origin_disabled");
        expect(wsB.socket.readyState).toBe(WebSocket.OPEN);

        const bootstrapA = await inject(ctx, "GET", "/api/bootstrap", A);
        expect(bootstrapA.json()).toMatchObject({
          initialized: true,
          auth: {
            authenticated: false,
            pairingEnabled: false,
            passkeyEnabled: false,
            passkeyRegistered: false,
          },
        });
        expect(bootstrapA.body).not.toContain(B);
        expect(bootstrapA.body).not.toContain("localhost");

        expect(
          (await inject(ctx, "POST", "/api/pairing/requests", A, { body: {} })).statusCode,
        ).toBe(403);
        expect(
          (await inject(ctx, "POST", "/api/webauthn/authentication/options", A)).statusCode,
        ).toBe(403);
        expect((await registrationOptions(ctx, A, pendingEnrollment)).statusCode).toBe(403);
        expect(
          (
            await inject(ctx, "GET", "/api/projects", A, {
              headers: { cookie: `larness_session=${registeredA.sessionCookie}` },
            })
          ).statusCode,
        ).toBe(403);
        expect(
          (
            await inject(ctx, "GET", "/api/auth/session", A, {
              headers: { cookie: `larness_session=${registeredA.sessionCookie}` },
            })
          ).statusCode,
        ).toBe(401);
        expect(await wsStatus(ctx, A, registeredA.sessionCookie)).toBe(403);

        expect(
          ctx.running.sqlite
            .prepare(
              "SELECT status, code_hash, enrollment_token_hash FROM device_requests WHERE id = ?",
            )
            .get(pendingRequest.requestId),
        ).toEqual({ status: "expired", code_hash: null, enrollment_token_hash: null });
        expect(
          ctx.running.sqlite
            .prepare("SELECT consumed_at FROM webauthn_challenges WHERE id = ?")
            .get(pendingOptionsBody.challengeId),
        ).toMatchObject({ consumed_at: expect.any(Number) });

        // Other origins and localhost remain usable.
        expect(
          (
            await inject(ctx, "GET", "/api/projects", B, {
              headers: { cookie: `larness_session=${registeredB.sessionCookie}` },
            })
          ).statusCode,
        ).toBe(200);
        expect(
          (
            await inject(ctx, "GET", "/api/projects", ctx.origin, {
              headers: { cookie: `larness_session=${registeredLocal.sessionCookie}` },
            })
          ).statusCode,
        ).toBe(200);
        expect(wsB.socket.readyState).toBe(WebSocket.OPEN);
        wsB.socket.close();
        await wsB.closed;

        const reenabled = await ctx.client.request("access.setEnabled", {
          origin: A,
          enabled: true,
          bindingRevision: 2,
        });
        expect(reenabled).toEqual({ origin: A, enabled: true, bindingRevision: 3 });
        expect(
          (
            await inject(ctx, "GET", "/api/auth/session", A, {
              headers: { cookie: `larness_session=${registeredA.sessionCookie}` },
            })
          ).statusCode,
        ).toBe(401);
        expect(
          (
            await inject(ctx, "GET", "/api/projects", A, {
              headers: { cookie: `larness_session=${registeredA.sessionCookie}` },
            })
          ).statusCode,
        ).toBe(401);
        expect((await registrationOptions(ctx, A, pendingEnrollment)).statusCode).toBe(410);
        expect(
          ctx.running.sqlite
            .prepare(
              "SELECT count(*) AS n FROM webauthn_credentials WHERE rp_id = 'a.example.test'",
            )
            .get(),
        ).toEqual({ n: 1 });

        const relogin = await login(ctx, A, authA, 2);
        expect(relogin.statusCode).toBe(200);
        const wsAgain = await connectWs(ctx, A, relogin.sessionCookie);
        expect(await wsAgain.hello).toMatchObject({ kind: "hello" });
        wsAgain.socket.close();
        await wsAgain.closed;

        const audit = JSON.stringify(
          ctx.running.sqlite.prepare("SELECT action, details_json FROM audit_logs").all(),
        );
        expect(audit).toContain("access.origin.disabled");
        expect(audit).toContain("access.origin.enabled");
        expect(audit).not.toContain(registeredA.sessionCookie);
        expect(audit).not.toContain(registeredB.sessionCookie);
        expect(audit).not.toContain(pendingCode);
        expect(audit).not.toContain(pendingRequest.pollToken);
      } finally {
        ctx.client.close();
        await ctx.running.shutdown("test");
      }
    });
  });

  it("rejects disabled-origin registration races and rolls back failed registration transactions", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startContext(dir);
      try {
        const authA = createSoftwareAuthenticator();
        const registeredA = await registerOrigin(ctx, A, authA);

        // Disable while an options challenge already exists; verify must fail with no partial writes.
        const requestA = await createRegistrationRequest(ctx, A);
        const codeA = await approveRegistration(ctx, requestA.requestId, A, "https", 1);
        const enrollmentA = await redeemRegistration(ctx, requestA, codeA, A);
        const optionsA = await registrationOptions(ctx, A, enrollmentA);
        const optionsABody = optionsA.json() as {
          challengeId: string;
          options: { challenge: string };
        };
        await ctx.client.request("access.setEnabled", {
          origin: A,
          enabled: false,
          bindingRevision: 1,
        });
        const racedAuth = createSoftwareAuthenticator();
        const racedVerify = await verifyRegistration(ctx, A, enrollmentA, racedAuth, optionsABody);
        expect(racedVerify.statusCode).toBe(403);
        expect(
          ctx.running.sqlite
            .prepare(
              "SELECT count(*) AS n FROM webauthn_credentials WHERE rp_id = 'a.example.test'",
            )
            .get(),
        ).toEqual({ n: 1 });
        expect(
          ctx.running.sqlite
            .prepare("SELECT count(*) AS n FROM browser_sessions WHERE origin = ?")
            .get(A),
        ).toEqual({ n: 1 });
        expect((await accessList(ctx)).origins).toEqual([
          { origin: A, enabled: false, bindingRevision: 2 },
        ]);

        // Roll back first-registration writes when audit persistence fails, then retry.
        const authD = createSoftwareAuthenticator();
        const requestD = await createRegistrationRequest(ctx, D);
        const codeD = await approveRegistration(ctx, requestD.requestId, D, "https-candidate", 0);
        const enrollmentD = await redeemRegistration(ctx, requestD, codeD, D);
        const optionsD = (await registrationOptions(ctx, D, enrollmentD)).json() as {
          challengeId: string;
          options: { challenge: string };
        };
        ctx.running.sqlite.exec(
          "CREATE TRIGGER fail_origin_audit BEFORE INSERT ON audit_logs WHEN NEW.action = 'access.origin.enabled' BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END",
        );
        const failed = await verifyRegistration(ctx, D, enrollmentD, authD, optionsD);
        expect(failed.statusCode).toBe(400);
        expect(failed.json()).toMatchObject({
          error: { code: "PASSKEY_REGISTRATION_FAILED" },
        });
        ctx.running.sqlite.exec("DROP TRIGGER fail_origin_audit");
        expect((await accessList(ctx)).origins).toEqual([
          { origin: A, enabled: false, bindingRevision: 2 },
        ]);
        expect(
          ctx.running.sqlite
            .prepare(
              "SELECT count(*) AS n FROM webauthn_credentials WHERE rp_id = 'd.example.test'",
            )
            .get(),
        ).toEqual({ n: 0 });
        expect(
          ctx.running.sqlite
            .prepare("SELECT count(*) AS n FROM trusted_devices WHERE created_by_request_id = ?")
            .get(requestD.requestId),
        ).toEqual({ n: 0 });
        expect(
          ctx.running.sqlite
            .prepare("SELECT count(*) AS n FROM browser_sessions WHERE origin = ?")
            .get(D),
        ).toEqual({ n: 0 });
        expect(
          ctx.running.sqlite
            .prepare("SELECT status, enrollment_token_hash FROM device_requests WHERE id = ?")
            .get(requestD.requestId),
        ).toMatchObject({ status: "enrollment_pending" });

        const retryOptions = (await registrationOptions(ctx, D, enrollmentD)).json() as {
          challengeId: string;
          options: { challenge: string };
        };
        const retried = await verifyRegistration(ctx, D, enrollmentD, authD, retryOptions);
        expect(retried.statusCode).toBe(201);
        expect((await accessList(ctx)).origins).toEqual([
          { origin: A, enabled: false, bindingRevision: 2 },
          { origin: D, enabled: true, bindingRevision: 1 },
        ]);
        expect(registeredA.deviceId).toBeTruthy();
      } finally {
        ctx.client.close();
        await ctx.running.shutdown("test");
      }
    });
  });

  it("validates access.list / access.setEnabled arguments, conflicts and concurrency", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startContext(dir);
      try {
        await registerOrigin(ctx, A);
        await registerOrigin(ctx, B);
        expect((await accessList(ctx)).origins).toEqual([
          { origin: A, enabled: true, bindingRevision: 1 },
          { origin: B, enabled: true, bindingRevision: 1 },
        ]);

        await expect(ctx.client.request("access.list", { unexpected: true })).rejects.toMatchObject(
          { code: "VALIDATION_ERROR" },
        );
        await expect(
          ctx.client.request("access.setEnabled", {
            origin: "http://a.example.test",
            enabled: false,
            bindingRevision: 1,
          }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
        await expect(
          ctx.client.request("access.setEnabled", {
            origin: "https://203.0.113.10",
            enabled: false,
            bindingRevision: 1,
          }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
        await expect(
          ctx.client.request("access.setEnabled", {
            origin: C,
            enabled: false,
            bindingRevision: 0,
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        await expect(
          ctx.client.request("access.setEnabled", {
            origin: A,
            enabled: false,
            bindingRevision: 0,
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        await expect(
          ctx.client.request("access.setEnabled", {
            origin: A,
            enabled: false,
            bindingRevision: 1,
            extra: true,
          }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        const results = await Promise.allSettled([
          ctx.client.request("access.setEnabled", {
            origin: A,
            enabled: false,
            bindingRevision: 1,
          }),
          ctx.client.request("access.setEnabled", {
            origin: A,
            enabled: false,
            bindingRevision: 1,
          }),
        ]);
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        const rejected = results.find((result) => result.status === "rejected");
        expect(rejected).toMatchObject({ reason: { code: "CONFLICT" } });
        expect((await accessList(ctx)).origins).toEqual([
          { origin: A, enabled: false, bindingRevision: 2 },
          { origin: B, enabled: true, bindingRevision: 1 },
        ]);
        const audit = JSON.stringify(
          ctx.running.sqlite.prepare("SELECT action, decision, details_json FROM audit_logs").all(),
        );
        expect(audit).toContain("access.origin.denied");
        expect(audit).toContain("access.origin.disabled");
      } finally {
        ctx.client.close();
        await ctx.running.shutdown("test");
      }
    });
  });
});
