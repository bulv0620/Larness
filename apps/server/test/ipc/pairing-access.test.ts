import { describe, expect, it } from "vitest";
import { startServer } from "../../src/bootstrap/start.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createDeviceRequest } from "../../src/db/repositories/device-requests.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";

const B = "https://agent.example.test";
const LAN = "http://192.168.1.10:3210";
const LOOPBACK = "http://127.0.0.1:3210";

async function setup(dir: string) {
  const port = await getFreePort();
  const running = await startServer({
    env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) },
    logDestination: createLogSink().stream,
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });
  await client.request("init.apply", { host: "127.0.0.1", port, channel: "stable" });
  return { running, client, port };
}

function seedRequest(
  running: Awaited<ReturnType<typeof startServer>>,
  input: {
    shortCode: string;
    clientOrigin: string;
    accessKind: "lan-http" | "https-candidate" | "https" | "localhost" | "loopback-ip";
    bindingRevision?: number;
    expiresAt?: number;
  },
) {
  return createDeviceRequest(running.db, {
    shortCode: input.shortCode,
    pollTokenHash: `poll-${input.shortCode}`,
    clientOrigin: input.clientOrigin,
    accessKind: input.accessKind,
    bindingRevision: input.bindingRevision ?? 0,
    createdAt: Date.now(),
    expiresAt: input.expiresAt ?? Date.now() + 600_000,
  });
}

describe("IPC pairing registration approvals", () => {
  it("lists entry metadata and requires matching confirmation, revision and expiry", async () => {
    await withTempDir(async (dir) => {
      const { running, client } = await setup(dir);
      const candidate = seedRequest(running, {
        shortCode: "510001",
        clientOrigin: B,
        accessKind: "https-candidate",
      });
      try {
        const listed = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<Record<string, unknown>>;
        };
        const item = listed.requests.find((request) => request.requestId === candidate.id);
        expect(item).toMatchObject({
          requestId: candidate.id,
          accessKind: "https-candidate",
          currentExternalOrigin: null,
          bindingRevision: 0,
        });
        expect(item).not.toHaveProperty("decision");
        expect(item).not.toHaveProperty("trustAvailable");

        await expect(
          client.request("pairing.approve", {
            requestId: candidate.id,
          }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        await expect(
          client.request("pairing.approve", {
            requestId: candidate.id,
            decision: "allow_once",
            accessConfirmation: {
              origin: B,
              accessKind: "https-candidate",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        await expect(
          client.request("pairing.approve", {
            requestId: candidate.id,
            accessConfirmation: {
              origin: "https://other.example.test",
              accessKind: "https-candidate",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });

        await expect(
          client.request("pairing.approve", {
            requestId: candidate.id,
            accessConfirmation: {
              origin: B,
              accessKind: "localhost",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });

        await expect(
          client.request("pairing.approve", {
            requestId: candidate.id,
            accessConfirmation: {
              origin: B,
              accessKind: "https-candidate",
              bindingRevision: 1,
            },
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });

        const approved = (await client.request("pairing.approve", {
          requestId: candidate.id,
          accessConfirmation: {
            origin: B,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
        })) as { code: string };
        expect(approved.code).toHaveLength(10);

        await expect(
          client.request("pairing.approve", {
            requestId: candidate.id,
            accessConfirmation: {
              origin: B,
              accessKind: "https-candidate",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });

        const expired = seedRequest(running, {
          shortCode: "510002",
          clientOrigin: B,
          accessKind: "https-candidate",
          expiresAt: Date.now() - 1,
        });
        await expect(
          client.request("pairing.approve", {
            requestId: expired.id,
            accessConfirmation: {
              origin: B,
              accessKind: "https-candidate",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });

        const audit = listRecentAudit(running.db, 200);
        const denied = audit.filter((row) => row.action === "pairing.approve_denied");
        expect(denied.length).toBeGreaterThanOrEqual(5);
        expect(denied.every((row) => row.decision === "deny")).toBe(true);
        const serialized = JSON.stringify(audit);
        expect(serialized).not.toContain(approved.code);
        expect(serialized).not.toContain("poll-510001");
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("rejects registration approvals for LAN HTTP and loopback IP rows", async () => {
    await withTempDir(async (dir) => {
      const { running, client } = await setup(dir);
      const lan = seedRequest(running, {
        shortCode: "520001",
        clientOrigin: LAN,
        accessKind: "lan-http",
      });
      const loopback = seedRequest(running, {
        shortCode: "520002",
        clientOrigin: LOOPBACK,
        accessKind: "loopback-ip",
      });
      try {
        const listed = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<{ requestId: string; accessKind: string }>;
        };
        expect(listed.requests.find((request) => request.requestId === lan.id)).toMatchObject({
          accessKind: "lan-http",
        });

        await expect(
          client.request("pairing.approve", {
            requestId: lan.id,
            accessConfirmation: {
              origin: LAN,
              accessKind: "lan-http",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });

        await expect(
          client.request("pairing.approve", {
            requestId: loopback.id,
            accessConfirmation: {
              origin: LOOPBACK,
              accessKind: "loopback-ip",
              bindingRevision: 0,
            },
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("allows only one of concurrent IPC approvals", async () => {
    await withTempDir(async (dir) => {
      const { running, client } = await setup(dir);
      const second = await connectIpc({ dataDir: dir, client: "tui-2" });
      const candidate = seedRequest(running, {
        shortCode: "530001",
        clientOrigin: B,
        accessKind: "https-candidate",
      });
      try {
        const params = {
          requestId: candidate.id,
          accessConfirmation: {
            origin: B,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
        };
        const results = await Promise.allSettled([
          client.request("pairing.approve", params),
          second.request("pairing.approve", params),
        ]);
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        const rejected = results.find((result) => result.status === "rejected");
        expect(rejected).toMatchObject({ reason: { code: "CONFLICT" } });
      } finally {
        second.close();
        client.close();
        await running.shutdown("test");
      }
    });
  });
});
