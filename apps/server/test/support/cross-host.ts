import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { networkInterfaces } from "node:os";
import WebSocket from "ws";
import type { IpcClient } from "../../src/ipc/client.js";
import { RateLimiter } from "../../src/security/rate-limit.js";
import {
  authenticationResponse,
  createSoftwareAuthenticator,
  registrationResponse,
  type SoftwareAuthenticator,
} from "../webauthn/authenticator.js";

export function privateIpv4(): string | null {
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

export class TestRateLimiter extends RateLimiter {
  override consume(key: string, limit: number, windowMs: number, now = Date.now()) {
    return super.consume(key, Math.max(limit, 100_000), windowMs, now);
  }
}

export interface HttpResult {
  statusCode: number;
  headers: IncomingHttpHeaders;
  body: string;
  json<T = unknown>(): T;
}

export function httpCall(
  hostname: string,
  port: number,
  options: {
    method?: string;
    path: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<HttpResult> {
  const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (payload !== undefined) {
    headers["content-type"] = "application/json";
    headers["content-length"] = String(Buffer.byteLength(payload));
  }
  return new Promise((resolve, reject) => {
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

export function proxyHeaders(origin: string, extra: Record<string, string> = {}) {
  const url = new URL(origin);
  return {
    host: url.host,
    origin,
    "x-forwarded-proto": "https",
    "x-forwarded-for": "203.0.113.50",
    ...extra,
  };
}

export function entryHeaders(origin: string, extra: Record<string, string> = {}) {
  const url = new URL(origin);
  if (url.protocol === "https:") return proxyHeaders(origin, extra);
  return { host: url.host, origin, ...extra };
}

export function setCookieHeader(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join("; ") : (value ?? "");
}

export function cookieValue(header: string, name: string): string {
  return new RegExp(`${name}=([^;]+)`).exec(header)?.[1] ?? "";
}

export interface RegisteredOrigin {
  authenticator: SoftwareAuthenticator;
  request: { requestId: string; pollToken: string };
  code: string;
  enrollmentCookie: string;
  redeemResponse: HttpResult;
  optionsResponse: HttpResult;
  verifyResponse: HttpResult;
  sessionCookie: string;
  csrfToken: string;
  deviceId: string;
  clientSessionId: string;
}

export async function registerOrigin(input: {
  address: string;
  port: number;
  origin: string;
  client: Pick<IpcClient, "request">;
  authenticator?: SoftwareAuthenticator;
  clientLabel?: string;
  afterRedeem?: (redeem: HttpResult) => Promise<void> | void;
}): Promise<RegisteredOrigin> {
  const { address, port, origin, client } = input;
  const authenticator = input.authenticator ?? createSoftwareAuthenticator();
  const created = await httpCall(address, port, {
    method: "POST",
    path: "/api/pairing/requests",
    headers: entryHeaders(origin),
    body: { clientLabel: input.clientLabel ?? "Cross-host browser" },
  });
  if (created.statusCode !== 201) {
    throw new Error(`pairing request failed: ${created.statusCode} ${created.body}`);
  }
  const request = created.json() as { requestId: string; pollToken: string };
  const state = (await client.request("access.list")) as {
    origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
  };
  const existing = state.origins.find((item) => item.origin === origin);
  const localhost = origin.startsWith("http://localhost");
  const accessKind = localhost ? "localhost" : existing?.enabled ? "https" : "https-candidate";
  const bindingRevision = localhost ? 0 : (existing?.bindingRevision ?? 0);
  const approved = (await client.request("pairing.approve", {
    requestId: request.requestId,
    accessConfirmation: { origin, accessKind, bindingRevision },
  })) as { code: string };
  const redeemResponse = await httpCall(address, port, {
    method: "POST",
    path: "/api/pairing/redeem",
    headers: entryHeaders(origin, { "x-pairing-token": request.pollToken }),
    body: { requestId: request.requestId, code: approved.code },
  });
  const redeemCookieHeader = setCookieHeader(redeemResponse.headers["set-cookie"]);
  const enrollmentCookie = `larness_enrollment=${cookieValue(
    redeemCookieHeader,
    "larness_enrollment",
  )}`;
  await input.afterRedeem?.(redeemResponse);
  const optionsResponse = await httpCall(address, port, {
    method: "POST",
    path: "/api/webauthn/registration/options",
    headers: entryHeaders(origin, { cookie: enrollmentCookie }),
  });
  const optionsBody = optionsResponse.json() as {
    challengeId: string;
    options: { challenge: string; rp: { id: string } };
  };
  const verifyResponse = await httpCall(address, port, {
    method: "POST",
    path: "/api/webauthn/registration/verify",
    headers: entryHeaders(origin, { cookie: enrollmentCookie }),
    body: {
      challengeId: optionsBody.challengeId,
      response: registrationResponse(authenticator, {
        challenge: optionsBody.options.challenge,
        origin,
        rpId: optionsBody.options.rp.id,
      }),
    },
  });
  const sessionCookieHeader = setCookieHeader(verifyResponse.headers["set-cookie"]);
  const body = verifyResponse.json() as {
    csrfToken: string;
    deviceId: string;
    clientSessionId: string;
  };
  return {
    authenticator,
    request,
    code: approved.code,
    enrollmentCookie,
    redeemResponse,
    optionsResponse,
    verifyResponse,
    sessionCookie: cookieValue(sessionCookieHeader, "larness_session"),
    csrfToken: body.csrfToken,
    deviceId: body.deviceId,
    clientSessionId: body.clientSessionId,
  };
}

export async function loginOrigin(input: {
  address: string;
  port: number;
  origin: string;
  authenticator: SoftwareAuthenticator;
  counter?: number;
}): Promise<{
  optionsResponse: HttpResult;
  verifyResponse: HttpResult;
  sessionCookie: string;
  sessionId: string;
}> {
  const { address, port, origin, authenticator } = input;
  const optionsResponse = await httpCall(address, port, {
    method: "POST",
    path: "/api/webauthn/authentication/options",
    headers: entryHeaders(origin),
  });
  if (optionsResponse.statusCode !== 200) {
    return {
      optionsResponse,
      verifyResponse: optionsResponse,
      sessionCookie: "",
      sessionId: "",
    };
  }
  const optionsBody = optionsResponse.json() as {
    challengeId: string;
    options: { challenge: string };
  };
  const verifyResponse = await httpCall(address, port, {
    method: "POST",
    path: "/api/webauthn/authentication/verify",
    headers: entryHeaders(origin),
    body: {
      challengeId: optionsBody.challengeId,
      response: authenticationResponse(authenticator, {
        challenge: optionsBody.options.challenge,
        origin,
        rpId: new URL(origin).hostname,
        counter: input.counter ?? 1,
      }),
    },
  });
  const body = verifyResponse.json() as { clientSessionId?: string };
  return {
    optionsResponse,
    verifyResponse,
    sessionCookie: cookieValue(
      setCookieHeader(verifyResponse.headers["set-cookie"]),
      "larness_session",
    ),
    sessionId: body.clientSessionId ?? "",
  };
}

export function connectWs(
  address: string,
  port: number,
  path: string,
  headers: Record<string, string>,
): Promise<{
  socket: WebSocket;
  hello: Promise<Record<string, unknown>>;
  closed: Promise<{ code: number; reason: string }>;
}> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://${address}:${port}${path}`, { headers });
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

export function wsStatus(
  address: string,
  port: number,
  path: string,
  headers: Record<string, string>,
): Promise<number | null> {
  return new Promise((resolve) => {
    const socket = new WebSocket(`ws://${address}:${port}${path}`, { headers });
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
