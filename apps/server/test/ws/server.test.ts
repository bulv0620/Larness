import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import { issueSession } from "../../src/auth/sessions.js";
import { startServer } from "../../src/bootstrap/start.js";
import { touchSession } from "../../src/db/repositories/browser-sessions.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
import { createWebAuthnCredential } from "../../src/db/repositories/webauthn-credentials.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createSession } from "../../src/modules/sessions/service.js";
import { publishAgentEvent } from "../../src/ws/publisher.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";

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

interface Connected {
  socket: WebSocket;
  nextMessage(timeoutMs?: number): Promise<Record<string, unknown>>;
  closed: Promise<{ code: number; reason: string }>;
}

function connect(
  port: number,
  options: { cookie?: string; origin?: string } = {},
): Promise<Connected> {
  const socket = new WebSocket(`ws://localhost:${port}/ws`, {
    headers: {
      ...(options.origin === undefined ? {} : { origin: options.origin }),
      ...(options.cookie === undefined ? {} : { cookie: options.cookie }),
    },
  });
  const queue: Record<string, unknown>[] = [];
  const waiters: ((message: Record<string, unknown>) => void)[] = [];

  socket.on("message", (raw) => {
    const message = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
    const waiter = waiters.shift();

    if (waiter !== undefined) {
      waiter(message);
    } else {
      queue.push(message);
    }
  });

  const nextMessage = (timeoutMs = 2_000): Promise<Record<string, unknown>> => {
    const queued = queue.shift();

    if (queued !== undefined) {
      return Promise.resolve(queued);
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("timed out waiting for WS message")),
        timeoutMs,
      );
      waiters.push((message) => {
        clearTimeout(timer);
        resolve(message);
      });
    });
  };

  const closed = new Promise<{ code: number; reason: string }>((resolve) => {
    socket.once("close", (code, reason) => resolve({ code, reason: reason.toString() }));
  });

  return new Promise((resolve, reject) => {
    socket.once("open", () => resolve({ socket, nextMessage, closed }));
    socket.once("error", reject);
    socket.once("unexpected-response", (_request, response) => {
      reject(new Error(`unexpected response ${response.statusCode}`));
    });
  });
}

function upgradeStatus(
  port: number,
  options: { cookie?: string; origin?: string } = {},
): Promise<number> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://localhost:${port}/ws`, {
      headers: {
        ...(options.origin === undefined ? {} : { origin: options.origin }),
        ...(options.cookie === undefined ? {} : { cookie: options.cookie }),
      },
    });

    socket.once("unexpected-response", (_request, response) => {
      const status = response.statusCode ?? 0;
      socket.terminate();
      resolve(status);
    });
    socket.once("open", () => {
      socket.close();
      resolve(101);
    });
    socket.once("error", reject);
  });
}

describe("WebSocket security", () => {
  it("rejects upgrades without a session or with a non-canonical origin", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);
      const issued = issueSession(started.running.db, {
        now: Date.now(),
        ttlMinutes: 60,
        origin: started.origin,
      });

      try {
        expect(await upgradeStatus(started.port, { origin: started.origin })).toBe(401);

        expect(
          await upgradeStatus(started.port, {
            cookie: `larness_session=${issued.token}`,
            origin: `http://127.0.0.1:${started.port}`,
          }),
        ).toBe(403);
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("sends hello, allows system subscriptions and rejects unknown topics", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);
      const issued = issueSession(started.running.db, {
        now: Date.now(),
        ttlMinutes: 60,
        origin: started.origin,
      });

      try {
        const connected = await connect(started.port, {
          cookie: `larness_session=${issued.token}`,
          origin: started.origin,
        });

        const hello = await connected.nextMessage();
        expect(hello).toMatchObject({
          kind: "hello",
          protocolVersion: 1,
          clientSessionId: issued.session.id,
        });

        connected.socket.send(
          JSON.stringify({
            type: "subscribe",
            subscriptions: [{ topic: "system", resourceId: "system" }],
          }),
        );
        const subscribed = await connected.nextMessage();
        expect(subscribed).toMatchObject({
          kind: "subscribed",
          subscription: { topic: "system", resourceId: "system" },
        });

        connected.socket.send(
          JSON.stringify({
            type: "subscribe",
            subscriptions: [{ topic: "agent", resourceId: "ses_other" }],
          }),
        );
        const forbidden = await connected.nextMessage();
        expect(forbidden).toMatchObject({ kind: "error", code: "FORBIDDEN" });

        connected.socket.close();
        await connected.closed;
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("subscribes to an agent session and receives published events", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);
      const issued = issueSession(started.running.db, {
        now: Date.now(),
        ttlMinutes: 60,
        origin: started.origin,
      });
      const session = await createSession({ db: started.running.db, dataDir: dir }, {});
      const connected = await connect(started.port, {
        cookie: `larness_session=${issued.token}`,
        origin: started.origin,
      });

      try {
        await connected.nextMessage();
        connected.socket.send(
          JSON.stringify({
            type: "subscribe",
            subscriptions: [{ topic: "agent", resourceId: session.id }],
          }),
        );
        expect(await connected.nextMessage()).toMatchObject({
          kind: "subscribed",
          subscription: { topic: "agent", resourceId: session.id },
          currentSequence: 0,
        });

        publishAgentEvent({
          kind: "event",
          eventId: "evt_test",
          protocolVersion: 1,
          topic: "agent",
          streamId: session.id,
          sessionId: session.id,
          sequence: 1,
          timestamp: Date.now(),
          type: "turn.status",
          payload: { turnId: "trn_1", status: "RUNNING" },
        });

        expect(await connected.nextMessage()).toMatchObject({
          kind: "event",
          eventId: "evt_test",
          type: "turn.status",
          sequence: 1,
        });
      } finally {
        connected.socket.close();
        await connected.closed;
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("closes the socket when the session expires while connected", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);
      const issued = issueSession(started.running.db, {
        now: Date.now(),
        ttlMinutes: 60,
        origin: started.origin,
      });

      try {
        const connected = await connect(started.port, {
          cookie: `larness_session=${issued.token}`,
          origin: started.origin,
        });
        await connected.nextMessage();

        touchSession(started.running.db, issued.session.id, Date.now() - 31 * 60_000);
        connected.socket.send(
          JSON.stringify({
            type: "subscribe",
            subscriptions: [{ topic: "system", resourceId: "system" }],
          }),
        );

        await expect(connected.closed).resolves.toMatchObject({
          code: 1008,
          reason: "session expired",
        });
      } finally {
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("closes every socket sharing a revoked session and leaves other sessions usable", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);
      const target = issueSession(started.running.db, {
        now: Date.now(),
        ttlMinutes: 60,
        origin: started.origin,
      });
      const other = issueSession(started.running.db, {
        now: Date.now(),
        ttlMinutes: 60,
        origin: started.origin,
      });
      const targetA = await connect(started.port, {
        cookie: `larness_session=${target.token}`,
        origin: started.origin,
      });
      const targetB = await connect(started.port, {
        cookie: `larness_session=${target.token}`,
        origin: started.origin,
      });
      const survivor = await connect(started.port, {
        cookie: `larness_session=${other.token}`,
        origin: started.origin,
      });

      try {
        await targetA.nextMessage();
        await targetB.nextMessage();
        await survivor.nextMessage();

        const startedAt = Date.now();
        await started.client.request("sessions.revoke", { sessionId: target.session.id });
        const [closedA, closedB] = await Promise.all([targetA.closed, targetB.closed]);
        expect(closedA.code).toBe(1008);
        expect(closedB.code).toBe(1008);
        expect(Date.now() - startedAt).toBeLessThan(1_000);

        survivor.socket.send(
          JSON.stringify({
            type: "subscribe",
            subscriptions: [{ topic: "system", resourceId: "system" }],
          }),
        );
        expect(await survivor.nextMessage()).toMatchObject({ kind: "subscribed" });
        const survivorSession = await started.running.app.inject({
          method: "GET",
          url: "/api/auth/session",
          headers: { cookie: `larness_session=${other.token}` },
        });
        expect(survivorSession.statusCode).toBe(200);
        const revokedSession = await started.running.app.inject({
          method: "GET",
          url: "/api/auth/session",
          headers: { cookie: `larness_session=${target.token}` },
        });
        expect(revokedSession.statusCode).toBe(401);
      } finally {
        survivor.socket.close();
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });

  it("closes sockets for the revoked credential only and keeps other credentials connected", async () => {
    await withTempDir(async (dir) => {
      const started = await startInitialized(dir);
      const now = Date.now();
      const deviceA = createTrustedDevice(started.running.db, { label: "A", createdAt: now });
      const credentialA = createWebAuthnCredential(started.running.db, {
        deviceId: deviceA.id,
        credentialId: "raw-ws-credential-a",
        publicKey: "key-a",
        rpId: "localhost",
        createdAt: now,
      });
      const deviceB = createTrustedDevice(started.running.db, { label: "B", createdAt: now });
      const credentialB = createWebAuthnCredential(started.running.db, {
        deviceId: deviceB.id,
        credentialId: "raw-ws-credential-b",
        publicKey: "key-b",
        rpId: "localhost",
        createdAt: now,
      });
      const issuedA = issueSession(started.running.db, {
        now,
        ttlMinutes: 60,
        deviceId: deviceA.id,
        origin: started.origin,
      });
      const issuedB = issueSession(started.running.db, {
        now,
        ttlMinutes: 60,
        deviceId: deviceB.id,
        origin: started.origin,
      });
      const connectionA = await connect(started.port, {
        cookie: `larness_session=${issuedA.token}`,
        origin: started.origin,
      });
      const connectionB = await connect(started.port, {
        cookie: `larness_session=${issuedB.token}`,
        origin: started.origin,
      });

      try {
        await connectionA.nextMessage();
        await connectionB.nextMessage();

        await expect(
          started.client.request("devices.revoke", {
            deviceId: deviceA.id,
            credentialId: credentialB.id,
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
        connectionA.socket.send(
          JSON.stringify({
            type: "subscribe",
            subscriptions: [{ topic: "system", resourceId: "system" }],
          }),
        );
        expect(await connectionA.nextMessage()).toMatchObject({ kind: "subscribed" });

        await started.client.request("devices.revoke", {
          deviceId: deviceA.id,
          credentialId: credentialA.id,
        });
        const closed = await connectionA.closed;
        expect(closed.code).toBe(1008);

        connectionB.socket.send(
          JSON.stringify({
            type: "subscribe",
            subscriptions: [{ topic: "system", resourceId: "system" }],
          }),
        );
        expect(await connectionB.nextMessage()).toMatchObject({ kind: "subscribed" });
        expect(
          started.running.sqlite
            .prepare("SELECT revoked_at FROM webauthn_credentials WHERE id = ?")
            .get(credentialB.id),
        ).toEqual({ revoked_at: null });
      } finally {
        connectionB.socket.close();
        started.client.close();
        await started.running.shutdown("test");
      }
    });
  });
});
