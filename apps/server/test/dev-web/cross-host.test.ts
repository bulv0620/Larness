import { randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { describe, expect, it } from "vitest";
import WebSocket, { WebSocketServer } from "ws";
import { startServer } from "../../src/bootstrap/start.js";
import { devWebCache } from "../../src/dev-web/control.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";
import {
  httpCall,
  loginOrigin,
  privateIpv4,
  proxyHeaders,
  registerOrigin,
  TestRateLimiter,
} from "../support/cross-host.js";

const A = "https://agent.example.test";

interface HmrConnection {
  socket: WebSocket;
  connected: Promise<Record<string, unknown>>;
  closed: Promise<void>;
}

function connectHmr(
  address: string,
  port: number,
  headers: Record<string, string>,
): Promise<HmrConnection> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(
      `ws://${address}:${port}/_larness/dev/hmr?token=cross-host-token`,
      "vite-hmr",
      { headers },
    );
    const connected = new Promise<Record<string, unknown>>((done, fail) => {
      const timer = setTimeout(() => fail(new Error("missing HMR connected message")), 3_000);
      socket.once("message", (raw) => {
        clearTimeout(timer);
        done(JSON.parse(raw.toString()) as Record<string, unknown>);
      });
    });
    const closed = new Promise<void>((done) => {
      socket.once("close", () => done());
    });
    socket.once("open", () => resolve({ socket, connected, closed }));
    socket.once("error", reject);
    socket.once("unexpected-response", (_request, response) => {
      response.resume();
      reject(new Error(`unexpected HMR response ${response.statusCode}`));
    });
  });
}

function hmrStatus(
  address: string,
  port: number,
  headers: Record<string, string>,
): Promise<number | null> {
  return new Promise((resolve) => {
    const socket = new WebSocket(
      `ws://${address}:${port}/_larness/dev/hmr?token=cross-host-token`,
      "vite-hmr",
      { headers },
    );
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

describe("cross-host development web proxy", () => {
  it("serves the public page and relays HMR with session/origin checks, cleanup and disable invalidation", async () => {
    await withTempDir(async (dir) => {
      const address = privateIpv4();
      if (address === null) return;
      const upstreamPort = await getFreePort();
      let upstreamHeaders: IncomingHttpHeaders = {};
      const upstream = createServer((_req, res) => {
        res.setHeader("content-type", "text/html");
        res.end("<html>cross-host dev shell</html>");
      });
      const wss = new WebSocketServer({
        noServer: true,
        handleProtocols: () => "vite-hmr",
      });
      wss.on("connection", (socket) => {
        socket.send(JSON.stringify({ type: "connected" }));
      });
      upstream.on("upgrade", (req, socket, head) => {
        upstreamHeaders = req.headers;
        wss.handleUpgrade(req, socket, head, (connected) => {
          wss.emit("connection", connected, req);
        });
      });
      await new Promise<void>((resolve) => upstream.listen(upstreamPort, "127.0.0.1", resolve));

      const port = await getFreePort();
      const generation = randomUUID();
      const cache = devWebCache(generation);
      await mkdir(cache, { recursive: true });
      const running = await startServer({
        env: {
          LARNESS_DATA_DIR: dir,
          LARNESS_PORT: String(port),
          LARNESS_HOST: "0.0.0.0",
        },
        devWeb: { generation, host: "127.0.0.1", port: upstreamPort },
        logDestination: createLogSink().stream,
        rateLimiter: new TestRateLimiter(),
        titleSummarizer: false,
      });
      const client = await connectIpc({ dataDir: dir, client: "tui" });
      try {
        await client.request("init.apply", { host: "0.0.0.0", port, channel: "stable" });

        const candidatePage = await httpCall(address, port, {
          path: "/",
          headers: proxyHeaders(A),
        });
        expect(candidatePage.statusCode).toBe(200);
        expect(candidatePage.body).toContain("cross-host dev shell");
        expect(
          await hmrStatus(address, port, {
            ...proxyHeaders(A),
            origin: A,
          }),
        ).toBe(403);
        expect(
          await hmrStatus(address, port, {
            ...proxyHeaders(A),
          }),
        ).toBe(403);
        const plainHmrGet = await httpCall(address, port, {
          path: "/_larness/dev/hmr",
          headers: proxyHeaders(A),
        });
        expect(plainHmrGet.statusCode).toBe(404);

        const registered = await registerOrigin({ address, port, origin: A, client });
        const cookie = `larness_session=${registered.sessionCookie}`;
        const page = await httpCall(address, port, {
          path: "/",
          headers: proxyHeaders(A, { origin: A }),
        });
        expect(page.statusCode).toBe(200);
        expect(page.body).toContain("cross-host dev shell");

        expect(
          await hmrStatus(address, port, {
            ...proxyHeaders(A),
            origin: A,
          }),
        ).toBe(401);
        expect(
          await hmrStatus(address, port, {
            ...proxyHeaders(A),
            origin: "https://other.example.test",
            cookie,
          }),
        ).toBe(403);
        expect(
          await hmrStatus(address, port, {
            ...proxyHeaders(A),
            origin: A,
            cookie,
          }),
        ).toBe(101);
        const hmr = await connectHmr(address, port, {
          ...proxyHeaders(A),
          origin: A,
          cookie,
        });
        expect(await hmr.connected).toEqual({ type: "connected" });
        expect(upstreamHeaders.cookie).toBeUndefined();
        expect(upstreamHeaders["x-forwarded-proto"]).toBeUndefined();
        expect(upstreamHeaders["x-forwarded-for"]).toBeUndefined();

        await client.request("access.setEnabled", {
          origin: A,
          enabled: false,
          bindingRevision: 1,
        });
        await Promise.race([
          hmr.closed,
          new Promise<never>((_resolve, reject) => {
            setTimeout(() => reject(new Error("cross-host HMR stayed open after disable")), 1_500);
          }),
        ]);
        expect(
          await hmrStatus(address, port, {
            ...proxyHeaders(A),
            origin: A,
            cookie,
          }),
        ).toBe(403);

        await client.request("access.setEnabled", {
          origin: A,
          enabled: true,
          bindingRevision: 2,
        });
        expect(
          await hmrStatus(address, port, {
            ...proxyHeaders(A),
            origin: A,
            cookie,
          }),
        ).toBe(401);
        const login = await loginOrigin({
          address,
          port,
          origin: A,
          authenticator: registered.authenticator,
          counter: 1,
        });
        expect(login.verifyResponse.statusCode).toBe(200);
        const reloginHmr = await connectHmr(address, port, {
          ...proxyHeaders(A),
          origin: A,
          cookie: `larness_session=${login.sessionCookie}`,
        });
        expect(await reloginHmr.connected).toEqual({ type: "connected" });
        reloginHmr.socket.close();
        await reloginHmr.closed;
      } finally {
        client.close();
        await running.shutdown("test");
        wss.close();
        upstream.closeAllConnections();
        await new Promise<void>((resolve) => upstream.close(() => resolve()));
        await rm(cache, { recursive: true, force: true });
      }
    });
  }, 30000);
});
