import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Database } from "../../src/db/client.js";
import { openDatabase } from "../../src/db/client.js";
import { newId } from "../../src/db/ids.js";
import { runMigrations } from "../../src/db/migrate.js";
import {
  auditLogs,
  commandExecutions,
  projects,
  type ResourceOperationRow,
  resourceLocks,
  resourceOperations,
} from "../../src/db/schema.js";
import { ProjectWriteLock } from "../../src/modules/agent/projectWriteLock.js";
import {
  collectBarrierAudit,
  inspectBarriersFile,
  settleWriteBarriers,
} from "../../src/modules/locks/settlement.js";
import { createProject } from "../../src/modules/projects/service.js";
import { withTempDir } from "../helpers.js";

interface ProjectRef {
  id: string;
  realPath: string;
}

async function openWorkspace(dir: string) {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);
  return opened;
}

async function seedProject(db: Database, root: string): Promise<ProjectRef> {
  await mkdir(root, { recursive: true });
  const project = await createProject({ db }, { rootPath: root });
  const row = db.select().from(projects).where(eq(projects.id, project.id)).get();
  if (row === undefined) throw new Error("project row missing");
  return { id: row.id, realPath: row.realPath };
}

function seedLock(
  db: Database,
  project: ProjectRef,
  overrides: Partial<typeof resourceLocks.$inferInsert> = {},
) {
  const id = overrides.id ?? newId("lck");
  const now = Date.now();
  db.insert(resourceLocks)
    .values({
      id,
      resourceType: "project",
      resourceId: project.id,
      owner: "agent",
      executionId: "turn_old",
      fencingToken: 1,
      expiresAt: now + 3_600_000,
      heartbeatAt: now,
      rootRealPath: project.realPath,
      createdAt: now,
      ...overrides,
    })
    .run();
  return id;
}

function seedOperation(
  db: Database,
  project: ProjectRef,
  overrides: Partial<ResourceOperationRow> = {},
): ResourceOperationRow {
  const id = overrides.id ?? newId("rop");
  const now = Date.now();
  const row: ResourceOperationRow = {
    id,
    scopeKey: `project:${project.id}`,
    rootRealPath: project.realPath,
    kind: "command.run",
    status: "RECONCILIATION_REQUIRED",
    paramsHash: "hash",
    idempotencyKey: `key-${id}`,
    clientSessionId: "client",
    path: ".",
    expectedVersion: "",
    targetVersion: "",
    lockId: "",
    fencingToken: 1,
    resultJson: JSON.stringify({ commandId: `cmd_${id}` }),
    errorCode: "RECOVERY_UNCONFIRMED",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
  db.insert(resourceOperations).values(row).run();
  return row;
}

function seedCommandIdentity(db: Database, operationId: string, pid: number) {
  const now = Date.now();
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
}

async function exitedPid(): Promise<number> {
  const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
  const pid = child.pid;
  if (pid === undefined) throw new Error("missing child pid");
  await new Promise<void>((resolve) => child.once("exit", () => resolve()));
  return pid;
}

function spawnForever(): { pid: number; kill: () => void } {
  const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], { stdio: "ignore" });
  const pid = child.pid;
  if (pid === undefined) throw new Error("missing child pid");
  return { pid, kill: () => child.kill("SIGKILL") };
}

function operationRow(db: Database, id: string) {
  return db.select().from(resourceOperations).where(eq(resourceOperations.id, id)).get();
}

function lockRow(db: Database, id: string) {
  return db.select().from(resourceLocks).where(eq(resourceLocks.id, id)).get();
}

function auditActions(db: Database): string[] {
  return db
    .select()
    .from(auditLogs)
    .all()
    .map((row) => row.action);
}

async function canAcquire(db: Database, project: ProjectRef): Promise<boolean> {
  const writer = new ProjectWriteLock({
    db,
    projectId: project.id,
    owner: "probe",
    executionId: "probe",
  });
  const handle = writer.acquire();
  if (handle === null) return false;
  writer.release();
  return true;
}

describe("write barrier settlement", () => {
  it("finalizes a dead command at startup and unblocks the project root", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      try {
        const project = await seedProject(opened.db, path.join(dir, "project"));
        const lockId = seedLock(opened.db, project);
        const pid = await exitedPid();
        const operation = seedOperation(opened.db, project, { lockId });
        seedCommandIdentity(opened.db, operation.id, pid);

        expect(await canAcquire(opened.db, project)).toBe(false);

        const report = await settleWriteBarriers({ db: opened.db, mode: "startup" });

        expect(report).toMatchObject({
          mode: "startup",
          finalizedOperations: 1,
          releasedLocks: 1,
          retained: { operations: [], locks: [] },
        });
        expect(operationRow(opened.db, operation.id)).toMatchObject({
          status: "FAILED",
          errorCode: "OUTCOME_UNKNOWN",
        });
        expect(JSON.parse(operationRow(opened.db, operation.id)?.resultJson ?? "{}")).toMatchObject(
          {
            commandId: `cmd_${operation.id}`,
            reconciledBy: "startup-sweep",
            previousStatus: "RECONCILIATION_REQUIRED",
            previousErrorCode: "RECOVERY_UNCONFIRMED",
          },
        );
        expect(lockRow(opened.db, lockId)?.expiresAt ?? 1).toBeLessThanOrEqual(0);
        expect(await canAcquire(opened.db, project)).toBe(true);
        expect(auditActions(opened.db)).toContain("resource.locks.settled");
      } finally {
        opened.close();
      }
    });
  });

  it("keeps a live process barrier, reports it, and only force+allowLive clears it", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      const child = spawnForever();
      try {
        const project = await seedProject(opened.db, path.join(dir, "project"));
        const lockId = seedLock(opened.db, project);
        const operation = seedOperation(opened.db, project, { lockId });
        seedCommandIdentity(opened.db, operation.id, child.pid);

        const startup = await settleWriteBarriers({ db: opened.db, mode: "startup" });
        expect(startup).toMatchObject({ finalizedOperations: 0, releasedLocks: 0 });
        expect(startup.retained.operations[0]).toMatchObject({
          id: operation.id,
          reason: "live_process",
          pid: child.pid,
        });
        expect(operationRow(opened.db, operation.id)).toMatchObject({
          status: "RECONCILIATION_REQUIRED",
        });
        expect((lockRow(opened.db, lockId)?.expiresAt ?? 0) as number).toBeGreaterThan(0);

        const forced = await settleWriteBarriers({ db: opened.db, mode: "force" });
        // Force mode releases every stale lock row; the live operation itself
        // stays a barrier until `--allow-live` is explicit.
        expect(forced).toMatchObject({ finalizedOperations: 0, releasedLocks: 1 });
        expect(forced.retained.operations[0]?.reason).toBe("live_process");

        const overridden = await settleWriteBarriers({
          db: opened.db,
          mode: "force",
          allowLive: true,
        });
        expect(overridden).toMatchObject({ finalizedOperations: 1, releasedLocks: 0 });
        expect(operationRow(opened.db, operation.id)).toMatchObject({
          status: "FAILED",
          errorCode: "FORCE_UNLOCKED",
        });
        expect(lockRow(opened.db, lockId)?.expiresAt).toBe(0);
        // Clearing the barrier never kills the recorded process.
        expect(() => process.kill(child.pid, 0)).not.toThrow();
        expect(auditActions(opened.db)).toContain("resource.locks.unlocked");
      } finally {
        child.kill();
        opened.close();
      }
    });
  });

  it("never finalizes an uncertain file operation at startup", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      try {
        const project = await seedProject(opened.db, path.join(dir, "project"));
        const lockId = seedLock(opened.db, project);
        const operation = seedOperation(opened.db, project, {
          kind: "file.save",
          status: "PREPARED",
          errorCode: null,
          lockId,
        });

        const startup = await settleWriteBarriers({ db: opened.db, mode: "startup" });
        expect(startup).toMatchObject({ finalizedOperations: 0, releasedLocks: 0 });
        expect(startup.retained.operations[0]?.reason).toBe("file_uncertain");
        expect(operationRow(opened.db, operation.id)).toMatchObject({ status: "PREPARED" });
        expect((lockRow(opened.db, lockId)?.expiresAt ?? 0) as number).toBeGreaterThan(0);
        expect(await canAcquire(opened.db, project)).toBe(false);

        const forced = await settleWriteBarriers({ db: opened.db, mode: "force" });
        expect(forced).toMatchObject({ finalizedOperations: 1, releasedLocks: 1 });
        expect(operationRow(opened.db, operation.id)).toMatchObject({
          status: "FAILED",
          errorCode: "FORCE_UNLOCKED",
        });
        expect(await canAcquire(opened.db, project)).toBe(true);
      } finally {
        opened.close();
      }
    });
  });

  it("does not report a release when the fencing token moved on", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      try {
        const project = await seedProject(opened.db, path.join(dir, "project"));
        // The lock row is now owned by a newer fence (token 2) and is retained
        // because an uncertain file operation still references it.
        const lockId = seedLock(opened.db, project, { fencingToken: 2 });
        seedOperation(opened.db, project, {
          kind: "file.save",
          status: "WRITING",
          errorCode: null,
          lockId,
        });
        const stale = seedOperation(opened.db, project, {
          kind: "service.action",
          lockId,
          fencingToken: 1,
        });

        const report = await settleWriteBarriers({ db: opened.db, mode: "startup" });

        expect(report.finalizedOperations).toBe(1);
        expect(report.releasedLocks).toBe(0);
        expect(operationRow(opened.db, stale.id)).toMatchObject({ status: "FAILED" });
        expect(report.retained.locks.map((row) => row.id)).toContain(lockId);
        expect((lockRow(opened.db, lockId)?.expiresAt ?? 0) as number).toBeGreaterThan(0);
      } finally {
        opened.close();
      }
    });
  });

  it("is idempotent and writes no audit when there is nothing to clear", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      try {
        const project = await seedProject(opened.db, path.join(dir, "project"));
        const lockId = seedLock(opened.db, project);
        const pid = await exitedPid();
        const operation = seedOperation(opened.db, project, { lockId });
        seedCommandIdentity(opened.db, operation.id, pid);

        const first = await settleWriteBarriers({ db: opened.db, mode: "startup" });
        expect(first).toMatchObject({ finalizedOperations: 1, releasedLocks: 1 });
        const settledAudits = auditActions(opened.db).filter(
          (action) => action === "resource.locks.settled",
        ).length;

        const second = await settleWriteBarriers({ db: opened.db, mode: "startup" });
        expect(second).toMatchObject({ finalizedOperations: 0, releasedLocks: 0 });
        expect(
          auditActions(opened.db).filter((action) => action === "resource.locks.settled").length,
        ).toBe(settledAudits);
        expect((await collectBarrierAudit(opened.db)).operations).toEqual([]);
      } finally {
        opened.close();
      }
    });
  });

  it("reports the same barriers from the read-only inspector", async () => {
    await withTempDir(async (dir) => {
      const opened = await openWorkspace(dir);
      const child = spawnForever();
      try {
        const project = await seedProject(opened.db, path.join(dir, "project"));
        const lockId = seedLock(opened.db, project);
        const operation = seedOperation(opened.db, project, { lockId });
        seedCommandIdentity(opened.db, operation.id, child.pid);

        const audit = await inspectBarriersFile(opened.path);
        expect(audit?.operations[0]).toMatchObject({ id: operation.id, reason: "live_process" });
        expect(audit?.locks[0]).toMatchObject({ id: lockId, reason: "pending_operation" });
        expect(await inspectBarriersFile(path.join(dir, "missing", "larness.db"))).toBeNull();
      } finally {
        child.kill();
        opened.close();
      }
    });
  });
});
