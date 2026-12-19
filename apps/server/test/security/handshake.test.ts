import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { connect as netConnect } from "node:net";
import { describe, expect, it } from "vitest";
import WebSocket, { WebSocketServer } from "ws";
import { issueSession } from "../../src/auth/sessions.js";
import { startServer } from "../../src/bootstrap/start.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { touchSession } from "../../src/db/repositories/browser-sessions.js";
import { devWebCache } from "../../src/dev-web/control.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";

interface HttpResult {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
  json<T = unknown>(): T;
}

function request(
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
    const headers: Record<string, string> = {
      host: `localhost:${port}`,
      ...(options.headers ?? {}),
    };
    if (payload !== undefined) {
      headers["content-type"] = "application/json";
      headers["content-length"] = String(Buffer.byteLength(payload));
    }
    const req = httpRequest(
      {
        hostname: "127.0.0.1",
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

function rawUpgrade(
  port: number,
  options: { path: string; headers: Record<string, string> },
): Promise<{ status: number; headers: Record<string, string>; body: string }> {
  return new Promise((resolve, reject) => {
    const socket = netConnect({ host: "127.0.0.1", port }, () => {
      const lines = [
        `GET ${options.path} HTTP/1.1`,
        "Connection: Upgrade",
        "Upgrade: websocket",
        "Sec-WebSocket-Version: 13",
        `Sec-WebSocket-Key: ${randomBytes(16).toString("base64")}`,
        ...Object.entries(options.headers).map(([name, value]) => `${name}: ${value}`),
      ];
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
    });
    let received = "";
    let settled = false;
    const timer = setTimeout(() => finish(null), 5_000);
    const finish = (error: Error | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (error !== null) {
        reject(error);
        return;
      }
      const headerEnd = received.indexOf("\r\n\r\n");
      const head = headerEnd === -1 ? received : received.slice(0, headerEnd);
      const status = Number(/^HTTP\/1\.1 (\d+)/.exec(head)?.[1] ?? 0);
      const headers: Record<string, string> = {};
      for (const line of head.split("\r\n").slice(1)) {
        const separator = line.indexOf(":");
        if (separator > 0) {
          headers[line.slice(0, separator).trim().toLowerCase()] = line.slice(separator + 1).trim();
        }
      }
      resolve({
        status,
        headers,
        body: headerEnd === -1 ? "" : received.slice(headerEnd + 4),
      });
    };
    socket.on("data", (chunk: Buffer) => {
      received += chunk.toString("utf8");
      const headerEnd = received.indexOf("\r\n\r\n");
      if (headerEnd === -1) return;
      const head = received.slice(0, headerEnd);
      const status = Number(/^HTTP\/1\.1 (\d+)/.exec(head)?.[1] ?? 0);
      if (status === 101) {
        finish(null);
        return;
      }
      const lengthMatch = /\r\ncontent-length:\s*(\d+)/i.exec(head);
      const length = lengthMatch === null ? 0 : Number(lengthMatch[1]);
      if (
        lengthMatch === null ||
        Buffer.byteLength(received.slice(headerEnd + 4), "utf8") >= length
      ) {
        finish(null);
      }
    });
    socket.on("end", () => finish(null));
    socket.on("close", () => finish(null));
    socket.on("error", (error) => finish(error));
  });
}

function validSession(port: number, running: { db: Parameters<typeof issueSession>[0] }) {
  const origin = `http://localhost:${port}`;
  const issued = issueSession(running.db, {
    kind: "once",
    now: Date.now(),
    ttlMinutes: 60,
    origin,
  });
  return {
    origin,
    issued,
    cookie: `larness_session=${issued.token}`,
  };
}

async function start(dir: string, options: { devWebPort?: number } = {}) {
  const port = await getFreePort();
  const generation = options.devWebPort === undefined ? null : randomUUID();
  const cache = generation === null ? null : devWebCache(generation);
  if (cache !== null) await mkdir(cache, { recursive: true });
  const running = await startServer({
    env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
    logDestination: createLogSink().stream,
    ...(options.devWebPort === undefined || generation === null
      ? {}
      : {
          devWeb: {
            generation,
            host: "127.0.0.1" as const,
            port: options.devWebPort,
          },
        }),
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });
  await client.request("init.apply", {
    host: "127.0.0.1",
    port,
    channel: "stable",
  });
  return { running, client, port, cache };
}

function auditJson(running: { db: Parameters<typeof listRecentAudit>[0] }): string {
  return JSON.stringify(listRecentAudit(running.db, 200));
}

function auditDetails(running: { db: Parameters<typeof listRecentAudit>[0] }) {
  return listRecentAudit(running.db, 200).map((row) => ({
    action: row.action,
    decision: row.decision,
    details: JSON.parse(row.detailsJson) as Record<string, unknown>,
  }));
}

describe("management auth boundaries for upgrades", () => {
  it("keeps guard checks active on ordinary API requests carrying Upgrade headers", async () => {
    await withTempDir(async (dir) => {
      const { running, client, port } = await start(dir);
      try {
        const session = validSession(port, running);
        const expired = issueSession(running.db, {
          kind: "once",
          now: Date.now(),
          ttlMinutes: 60,
          origin: session.origin,
        });
        touchSession(running.db, expired.session.id, Date.now() - 31 * 60_000);

        const unauthenticated = await request(port, {
          path: "/api/projects",
          headers: { upgrade: "websocket", "x-request-id": "api-upgrade-unauth" },
        });
        expect(unauthenticated.status).toBe(401);
        expect(unauthenticated.json()).toMatchObject({
          error: { code: "UNAUTHENTICATED", requestId: "api-upgrade-unauth" },
        });

        const realUpgrade = await rawUpgrade(port, {
          path: "/api/projects",
          headers: {
            host: `localhost:${port}`,
            origin: session.origin,
            "x-request-id": "api-real-upgrade-unauth",
          },
        });
        expect(realUpgrade.status).toBe(401);
        expect(JSON.parse(realUpgrade.body)).toMatchObject({
          error: { code: "UNAUTHENTICATED", requestId: "api-real-upgrade-unauth" },
        });

        const expiredSession = await request(port, {
          path: "/api/projects",
          headers: {
            upgrade: "websocket",
            cookie: `larness_session=${expired.token}`,
            "x-request-id": "api-upgrade-expired",
          },
        });
        expect(expiredSession.status).toBe(401);
        expect(expiredSession.json()).toMatchObject({
          error: { code: "UNAUTHENTICATED", requestId: "api-upgrade-expired" },
        });

        const missingCsrf = await request(port, {
          method: "POST",
          path: "/api/auth/logout",
          headers: {
            origin: session.origin,
            cookie: session.cookie,
            upgrade: "websocket",
            "x-request-id": "api-upgrade-csrf",
          },
          body: {},
        });
        expect(missingCsrf.status).toBe(403);
        expect(missingCsrf.json()).toMatchObject({
          error: { code: "CSRF_INVALID", requestId: "api-upgrade-csrf" },
        });

        const stillLoggedIn = await request(port, {
          path: "/api/auth/session",
          headers: { cookie: session.cookie },
        });
        expect(stillLoggedIn.status).toBe(200);

        const statuses: number[] = [];
        for (let index = 0; index < 11; index += 1) {
          const response = await request(port, {
            method: "POST",
            path: "/api/pairing/requests",
            headers: {
              origin: session.origin,
              upgrade: "websocket",
              ...(index === 10 ? { "x-request-id": "api-upgrade-rate" } : {}),
            },
            body: {},
          });
          statuses.push(response.status);
        }
        expect(statuses.slice(0, 10)).toEqual(Array(10).fill(201));
        expect(statuses[10]).toBe(429);

        const authorized = await request(port, {
          path: "/api/projects",
          headers: {
            cookie: session.cookie,
            upgrade: "websocket",
            "x-request-id": "api-upgrade-ok",
          },
        });
        expect(authorized.status).toBe(200);

        const audits = auditDetails(running);
        const denied = audits.filter((row) => row.action === "security.access_denied");
        expect(denied).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              details: expect.objectContaining({
                code: "UNAUTHENTICATED",
                requestId: "api-upgrade-unauth",
              }),
            }),
            expect.objectContaining({
              details: expect.objectContaining({
                code: "UNAUTHENTICATED",
                requestId: "api-real-upgrade-unauth",
              }),
            }),
            expect.objectContaining({
              details: expect.objectContaining({
                code: "UNAUTHENTICATED",
                requestId: "api-upgrade-expired",
              }),
            }),
            expect.objectContaining({
              details: expect.objectContaining({
                code: "CSRF_INVALID",
                requestId: "api-upgrade-csrf",
              }),
            }),
          ]),
        );
        expect(
          audits.some(
            (row) =>
              row.action === "security.rate_limited" &&
              row.details.requestId === "api-upgrade-rate",
          ),
        ).toBe(true);
        const dump = auditJson(running);
        expect(dump).not.toContain(session.issued.token);
        expect(dump).not.toContain(expired.token);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("audits WebSocket handshake rejections with correlated request ids and no secrets", async () => {
    await withTempDir(async (dir) => {
      const { running, client, port } = await start(dir);
      try {
        const session = validSession(port, running);
        const expired = issueSession(running.db, {
          kind: "once",
          now: Date.now(),
          ttlMinutes: 60,
          origin: session.origin,
        });
        touchSession(running.db, expired.session.id, Date.now() - 31 * 60_000);

        const unauthenticated = await rawUpgrade(port, {
          path: "/ws?token=secret-ws-query",
          headers: {
            host: `localhost:${port}`,
            origin: session.origin,
            cookie: "larness_session=secret-ws-cookie",
            "x-request-id": "ws-unauth-1",
          },
        });
        expect(unauthenticated.status).toBe(401);
        expect(unauthenticated.headers["x-request-id"]).toBe("ws-unauth-1");
        expect(JSON.parse(unauthenticated.body)).toMatchObject({
          error: { code: "UNAUTHENTICATED", requestId: "ws-unauth-1" },
        });

        const wrongOrigin = await rawUpgrade(port, {
          path: "/ws",
          headers: {
            host: `localhost:${port}`,
            origin: `http://127.0.0.1:${port}`,
            cookie: session.cookie,
            "x-request-id": "ws-origin-1",
          },
        });
        expect(wrongOrigin.status).toBe(403);
        expect(JSON.parse(wrongOrigin.body)).toMatchObject({
          error: { code: "ORIGIN_INVALID", requestId: "ws-origin-1" },
        });

        const expiredSession = await rawUpgrade(port, {
          path: "/ws",
          headers: {
            host: `localhost:${port}`,
            origin: session.origin,
            cookie: `larness_session=${expired.token}`,
            "x-request-id": "ws-expired-1",
          },
        });
        expect(expiredSession.status).toBe(401);
        expect(JSON.parse(expiredSession.body)).toMatchObject({
          error: { code: "UNAUTHENTICATED", requestId: "ws-expired-1" },
        });

        const nonUpgrade = await request(port, {
          path: "/ws",
          headers: { "x-request-id": "ws-plain-get" },
        });
        expect(nonUpgrade.status).toBe(404);

        const sockets: WebSocket[] = [];
        try {
          const connected = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
            headers: {
              host: `localhost:${port}`,
              origin: session.origin,
              cookie: session.cookie,
              "x-request-id": "ws-ok-1",
            },
          });
          sockets.push(connected);
          const hello = await new Promise<Record<string, unknown>>((resolve, reject) => {
            connected.once("message", (raw) =>
              resolve(JSON.parse(raw.toString()) as Record<string, unknown>),
            );
            connected.once("error", reject);
          });
          expect(hello).toMatchObject({ kind: "hello", protocolVersion: 1 });
          connected.close();
        } finally {
          for (const socket of sockets) socket.terminate();
        }

        const rows = auditDetails(running).filter((row) => row.action === "security.access_denied");
        for (const [requestId, code] of [
          ["ws-unauth-1", "UNAUTHENTICATED"],
          ["ws-origin-1", "ORIGIN_INVALID"],
          ["ws-expired-1", "UNAUTHENTICATED"],
        ] as const) {
          expect(rows).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                decision: "deny",
                details: expect.objectContaining({ code, requestId }),
              }),
            ]),
          );
        }
        const dump = JSON.stringify(listRecentAudit(running.db, 200));
        for (const secret of [
          session.issued.token,
          expired.token,
          "secret-ws-cookie",
          "secret-ws-query",
        ]) {
          expect(dump).not.toContain(secret);
        }
        const forbidden = rows.flatMap((row) => Object.keys(row.details));
        expect(forbidden).not.toEqual(
          expect.arrayContaining(["cookie", "token", "authorization", "forwarded"]),
        );
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("audits dev HMR handshake rejections and returns 404 for non-upgrade requests", async () => {
    await withTempDir(async (dir) => {
      const upstreamPort = await getFreePort();
      const upstream = new WebSocketServer({
        host: "127.0.0.1",
        port: upstreamPort,
        handleProtocols: () => "vite-hmr",
      });
      await new Promise<void>((resolve) => upstream.once("listening", () => resolve()));
      const started = await start(dir, { devWebPort: upstreamPort });
      try {
        const session = validSession(started.port, started.running);
        const expired = issueSession(started.running.db, {
          kind: "once",
          now: Date.now(),
          ttlMinutes: 60,
          origin: session.origin,
        });
        touchSession(started.running.db, expired.session.id, Date.now() - 31 * 60_000);

        const unauthenticated = await rawUpgrade(started.port, {
          path: "/_larness/dev/hmr?token=secret-hmr-token",
          headers: {
            host: `localhost:${started.port}`,
            origin: session.origin,
            cookie: "larness_session=secret-hmr-cookie",
            "sec-websocket-protocol": "vite-hmr",
            "x-request-id": "hmr-unauth-1",
          },
        });
        expect(unauthenticated.status).toBe(401);
        expect(JSON.parse(unauthenticated.body)).toMatchObject({
          error: { code: "UNAUTHENTICATED", requestId: "hmr-unauth-1" },
        });

        const wrongOrigin = await rawUpgrade(started.port, {
          path: "/_larness/dev/hmr?token=ok",
          headers: {
            host: `localhost:${started.port}`,
            origin: `http://127.0.0.1:${started.port}`,
            cookie: session.cookie,
            "sec-websocket-protocol": "vite-hmr",
            "x-request-id": "hmr-origin-1",
          },
        });
        expect(wrongOrigin.status).toBe(403);
        expect(JSON.parse(wrongOrigin.body)).toMatchObject({
          error: { code: "ORIGIN_INVALID", requestId: "hmr-origin-1" },
        });

        const expiredSession = await rawUpgrade(started.port, {
          path: "/_larness/dev/hmr?token=ok",
          headers: {
            host: `localhost:${started.port}`,
            origin: session.origin,
            cookie: `larness_session=${expired.token}`,
            "sec-websocket-protocol": "vite-hmr",
            "x-request-id": "hmr-expired-1",
          },
        });
        expect(expiredSession.status).toBe(401);
        expect(JSON.parse(expiredSession.body)).toMatchObject({
          error: { code: "UNAUTHENTICATED", requestId: "hmr-expired-1" },
        });

        const nonUpgrade = await request(started.port, {
          path: "/_larness/dev/hmr",
          headers: { "x-request-id": "hmr-plain-get" },
        });
        expect(nonUpgrade.status).toBe(404);

        const fakeUpgrade = await request(started.port, {
          path: "/_larness/dev/hmr?token=plain",
          headers: {
            origin: session.origin,
            upgrade: "websocket",
            "x-request-id": "hmr-fake-upgrade",
          },
        });
        expect(fakeUpgrade.status).toBe(404);

        const connected = new WebSocket(
          `ws://127.0.0.1:${started.port}/_larness/dev/hmr?token=valid-token`,
          "vite-hmr",
          {
            headers: {
              host: `localhost:${started.port}`,
              origin: session.origin,
              cookie: session.cookie,
              "x-request-id": "hmr-ok-1",
            },
          },
        );
        try {
          await new Promise<void>((resolve, reject) => {
            connected.once("open", () => resolve());
            connected.once("error", reject);
          });
          expect(connected.readyState).toBe(WebSocket.OPEN);
        } finally {
          connected.terminate();
        }

        const rows = auditDetails(started.running).filter(
          (row) => row.action === "security.access_denied",
        );
        for (const [requestId, code] of [
          ["hmr-unauth-1", "UNAUTHENTICATED"],
          ["hmr-origin-1", "ORIGIN_INVALID"],
          ["hmr-expired-1", "UNAUTHENTICATED"],
        ] as const) {
          expect(rows).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                decision: "deny",
                details: expect.objectContaining({ code, requestId }),
              }),
            ]),
          );
        }
        expect(
          rows.some(
            (row) =>
              row.details.requestId === "hmr-ok-1" || row.details.requestId === "hmr-fake-upgrade",
          ),
        ).toBe(false);
        const dump = JSON.stringify(listRecentAudit(started.running.db, 200));
        for (const secret of [
          session.issued.token,
          expired.token,
          "secret-hmr-cookie",
          "secret-hmr-token",
          "valid-token",
        ]) {
          expect(dump).not.toContain(secret);
        }
      } finally {
        started.client.close();
        await started.running.shutdown("test");
        await new Promise<void>((resolve) => upstream.close(() => resolve()));
        if (started.cache !== null) await rm(started.cache, { recursive: true, force: true });
      }
    });
  });
});
