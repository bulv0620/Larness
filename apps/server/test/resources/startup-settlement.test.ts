import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import type { Database } from "../../src/db/client.js";
import { newId } from "../../src/db/ids.js";
import {
  commandExecutions,
  projects,
  resourceLocks,
  resourceOperations,
} from "../../src/db/schema.js";
import { acquireResourceLock } from "../../src/modules/locks/service.js";
import { createProject } from "../../src/modules/projects/service.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";
import { startAuthorizedServer, stopAuthorizedServer } from "../support/server.js";

async function exitedPid(): Promise<number> {
  const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
  const pid = child.pid;
  if (pid === undefined) throw new Error("missing child pid");
  await new Promise<void>((resolve) => child.once("exit", () => resolve()));
  return pid;
}

interface Seeded {
  projectId: string;
  realPath: string;
  lockId: string;
  operationId: string;
}

async function seedBarrier(
  db: Database,
  dataDir: string,
  pid: number,
  name: string,
): Promise<Seeded> {
  const root = path.join(dataDir, "..", name);
  await mkdir(root, { recursive: true });
  const project = await createProject({ db }, { rootPath: root });
  const row = db.select().from(projects).where(eq(projects.id, project.id)).get();
  if (row === undefined) throw new Error("project row missing");
  const now = Date.now();
  const lockId = newId("lck");
  db.insert(resourceLocks)
    .values({
      id: lockId,
      resourceType: "project",
      resourceId: row.id,
      owner: "agent",
      executionId: "turn_old",
      fencingToken: 1,
      expiresAt: now + 3_600_000,
      heartbeatAt: now,
      rootRealPath: row.realPath,
      createdAt: now,
    })
    .run();
  const operationId = newId("rop");
  db.insert(resourceOperations)
    .values({
      id: operationId,
      scopeKey: `project:${row.id}`,
      rootRealPath: row.realPath,
      kind: "command.run",
      status: "RECONCILIATION_REQUIRED",
      paramsHash: "hash",
      idempotencyKey: `key-${operationId}`,
      clientSessionId: "client",
      path: ".",
      expectedVersion: "",
      targetVersion: "",
      lockId,
      fencingToken: 1,
      resultJson: null,
      errorCode: "RECOVERY_UNCONFIRMED",
      createdAt: now,
      updatedAt: now,
    })
    .run();
  db.insert(commandExecutions)
    .values({
      id: newId("cmd"),
      operationId,
      sessionId: "ses_1",
      turnId: "turn_old",
      toolCallId: "call_1",
      policySnapshotId: "policy",
      paramsHash: "hash",
      status: "INTERRUPTED",
      processIdentityJson: JSON.stringify({ pid, instance: "old-instance", launchId: "old" }),
      createdAt: now,
    })
    .run();
  return { projectId: row.id, realPath: row.realPath, lockId, operationId };
}

function resteer(db: Database, seeded: Seeded) {
  return acquireResourceLock(
    { db, now: () => Date.now() + 5_000 },
    {
      resourceType: "project",
      resourceId: seeded.projectId,
      rootRealPath: seeded.realPath,
      owner: "probe",
      executionId: "probe",
      ttlMs: 1_000,
    },
  );
}

it("settles a dead command barrier at startup and leaves the project writable", async () => {
  await withTempDir(async (dir) => {
    const dataDir = path.join(dir, "data");
    const started = await startAuthorizedServer(dataDir);
    const pid = await exitedPid();
    const seeded = await seedBarrier(started.running.db, dataDir, pid, "project-dead");
    expect(resteer(started.running.db, seeded)).toBeNull();
    await stopAuthorizedServer(started);

    const { startServer } = await import("../../src/bootstrap/start.js");
    const restarted = await startServer({
      env: { LARNESS_DATA_DIR: dataDir, LARNESS_PORT: String(await getFreePort()) },
      logDestination: createLogSink().stream,
      turnRunner: false,
      titleSummarizer: false,
    });
    try {
      expect(restarted.settlement).toMatchObject({
        mode: "startup",
        finalizedOperations: 1,
        releasedLocks: 1,
        retained: { operations: [], locks: [] },
      });
      const lock = resteer(restarted.db, seeded);
      expect(lock).not.toBeNull();
      if (lock !== null) {
        restarted.db.delete(resourceLocks).where(eq(resourceLocks.id, lock.id)).run();
      }
    } finally {
      await restarted.shutdown("test");
    }
  });
});

it("keeps a live command barrier at startup and reports the reason", async () => {
  await withTempDir(async (dir) => {
    const dataDir = path.join(dir, "data");
    const started = await startAuthorizedServer(dataDir);
    const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], { stdio: "ignore" });
    const pid = child.pid;
    if (pid === undefined) throw new Error("missing child pid");
    try {
      const seeded = await seedBarrier(started.running.db, dataDir, pid, "project-live");
      await stopAuthorizedServer(started);

      const { startServer } = await import("../../src/bootstrap/start.js");
      const restarted = await startServer({
        env: { LARNESS_DATA_DIR: dataDir, LARNESS_PORT: String(await getFreePort()) },
        logDestination: createLogSink().stream,
        turnRunner: false,
        titleSummarizer: false,
      });
      try {
        expect(restarted.settlement).toMatchObject({
          mode: "startup",
          finalizedOperations: 0,
          releasedLocks: 0,
        });
        expect(restarted.settlement.retained.operations[0]).toMatchObject({
          id: seeded.operationId,
          reason: "live_process",
          pid,
        });
        expect(resteer(restarted.db, seeded)).toBeNull();
      } finally {
        await restarted.shutdown("test");
      }
    } finally {
      child.kill("SIGKILL");
      await stopAuthorizedServer(started).catch(() => undefined);
    }
  });
});
