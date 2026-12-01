import { mkdir } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { acquireInstanceLock, releaseInstanceLock } from "../../src/bootstrap/lock.js";
import {
  EXIT_FAILURE,
  EXIT_NOT_RUNNING,
  EXIT_OK,
  parseArgs,
  UsageError,
} from "../../src/cli/args.js";
import { runCli } from "../../src/cli/program.js";
import { unlockCommand } from "../../src/cli/unlock.js";
import { openDatabase } from "../../src/db/client.js";
import { newId } from "../../src/db/ids.js";
import { runMigrations } from "../../src/db/migrate.js";
import {
  auditLogs,
  commandExecutions,
  projects,
  resourceLocks,
  resourceOperations,
} from "../../src/db/schema.js";
import { createProject } from "../../src/modules/projects/service.js";
import { withTempDir } from "../helpers.js";

function makeIo(env: NodeJS.ProcessEnv) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    io: {
      env,
      stdout: (text: string) => stdout.push(text),
      stderr: (text: string) => stderr.push(text),
    },
    stdout: () => stdout.join(""),
    stderr: () => stderr.join(""),
  };
}

async function prepareDataDir(dir: string) {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);
  await mkdir(path.join(dir, "project"), { recursive: true });
  const project = await createProject({ db: opened.db }, { rootPath: path.join(dir, "project") });
  const row = opened.db.select().from(projects).where(eq(projects.id, project.id)).get();
  if (row === undefined) throw new Error("project row missing");
  const now = Date.now();
  const lockId = newId("lck");
  opened.db
    .insert(resourceLocks)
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
  opened.db
    .insert(resourceOperations)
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
  opened.db
    .insert(commandExecutions)
    .values({
      id: newId("cmd"),
      operationId,
      sessionId: "ses_1",
      turnId: "turn_old",
      toolCallId: "call_1",
      policySnapshotId: "policy",
      paramsHash: "hash",
      status: "INTERRUPTED",
      processIdentityJson: null,
      createdAt: now,
    })
    .run();
  return { opened, project: row, lockId, operationId };
}

describe("unlock arguments", () => {
  it("parses the documented combinations", () => {
    expect(parseArgs(["unlock"])).toMatchObject({ name: "unlock", force: false, json: false });
    expect(parseArgs(["unlock", "--json"])).toMatchObject({ json: true });
    expect(parseArgs(["unlock", "--force"])).toMatchObject({ force: true, allowLive: false });
    expect(parseArgs(["unlock", "--force", "--allow-live"])).toMatchObject({
      force: true,
      allowLive: true,
    });
  });

  it("rejects --allow-live without --force", () => {
    expect(() => parseArgs(["unlock", "--allow-live"])).toThrow(UsageError);
  });

  it("rejects unknown options for unlock", () => {
    expect(() => parseArgs(["unlock", "--yes"])).toThrow(UsageError);
  });
});

describe("larness unlock", () => {
  it("previews barriers read-only and never writes", async () => {
    await withTempDir(async (dir) => {
      const { opened, operationId, lockId } = await prepareDataDir(dir);
      try {
        const before = {
          operation: opened.db
            .select()
            .from(resourceOperations)
            .where(eq(resourceOperations.id, operationId))
            .get(),
          lock: opened.db.select().from(resourceLocks).where(eq(resourceLocks.id, lockId)).get(),
          audits: opened.db.select().from(auditLogs).all().length,
        };
        const { io, stdout } = makeIo({ LARNESS_DATA_DIR: dir });

        expect(await unlockCommand(io, { force: false, allowLive: false, json: false })).toBe(
          EXIT_OK,
        );
        expect(stdout()).toContain("cannot be proven orphaned");
        expect(stdout()).toContain("larness unlock --force");
        expect(
          opened.db
            .select()
            .from(resourceOperations)
            .where(eq(resourceOperations.id, operationId))
            .get(),
        ).toEqual(before.operation);
        expect(
          opened.db.select().from(resourceLocks).where(eq(resourceLocks.id, lockId)).get(),
        ).toEqual(before.lock);
        expect(opened.db.select().from(auditLogs).all().length).toBe(before.audits);
      } finally {
        opened.close();
      }
    });
  });

  it("previews the barriers that startup settlement kept", async () => {
    await withTempDir(async (dir) => {
      const { opened } = await prepareDataDir(dir);
      opened.close();
      const { settleWriteBarriers } = await import("../../src/modules/locks/settlement.js");
      const { openDatabase: reopen } = await import("../../src/db/client.js");
      const again = reopen(path.join(dir, "larness.db"));
      try {
        // No identity recorded for a started command: startup keeps it.
        const report = await settleWriteBarriers({ db: again.db, mode: "startup" });
        expect(report.retained.operations[0]?.reason).toBe("process_unknown");
      } finally {
        again.close();
      }
      const { io, stdout } = makeIo({ LARNESS_DATA_DIR: dir });
      expect(await unlockCommand(io, { force: false, allowLive: false, json: true })).toBe(EXIT_OK);
      expect(JSON.parse(stdout())).toMatchObject({ retained: 2, settleable: 0 });
    });
  });

  it("refuses --force while the management server holds the instance lock", async () => {
    await withTempDir(async (dir) => {
      const { opened } = await prepareDataDir(dir);
      opened.close();
      const lock = await acquireInstanceLock(dir, { version: "test", pid: process.pid });
      try {
        const { io, stderr } = makeIo({ LARNESS_DATA_DIR: dir });
        expect(await unlockCommand(io, { force: true, allowLive: false, json: false })).toBe(
          EXIT_FAILURE,
        );
        expect(stderr()).toContain("still running");
        const check = openDatabase(path.join(dir, "larness.db"));
        try {
          expect(
            check.db
              .select()
              .from(resourceOperations)
              .where(eq(resourceOperations.status, "RECONCILIATION_REQUIRED"))
              .all().length,
          ).toBe(1);
        } finally {
          check.close();
        }
      } finally {
        await releaseInstanceLock(lock);
      }
    });
  });

  it("clears barriers with --force once the server is stopped", async () => {
    await withTempDir(async (dir) => {
      const { opened } = await prepareDataDir(dir);
      opened.close();
      const { io, stdout } = makeIo({ LARNESS_DATA_DIR: dir });

      expect(await unlockCommand(io, { force: true, allowLive: false, json: false })).toBe(EXIT_OK);
      expect(stdout()).toContain("cleared 1 operation(s) and 1 lock(s)");
      expect(stdout()).toContain("no write barriers remain");

      const check = openDatabase(path.join(dir, "larness.db"));
      try {
        expect(
          check.db
            .select()
            .from(resourceOperations)
            .all()
            .map((row) => row.status),
        ).toEqual(["FAILED"]);
        expect(
          check.db
            .select()
            .from(resourceLocks)
            .all()
            .map((row) => row.expiresAt),
        ).toEqual([0]);
        expect(
          check.db
            .select()
            .from(auditLogs)
            .all()
            .map((row) => row.action),
        ).toContain("resource.locks.unlocked");
      } finally {
        check.close();
      }

      // Idempotent: a second force run has nothing to do and stays at exit 0.
      const { io: secondIo, stdout: secondOut } = makeIo({ LARNESS_DATA_DIR: dir });
      expect(await unlockCommand(secondIo, { force: true, allowLive: false, json: false })).toBe(
        EXIT_OK,
      );
      expect(secondOut()).toContain("cleared 0 operation(s) and 0 lock(s)");
    });
  });

  it("keeps a live-process barrier unless --allow-live is given", async () => {
    await withTempDir(async (dir) => {
      const { spawn } = await import("node:child_process");
      const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], {
        stdio: "ignore",
      });
      const pid = child.pid;
      if (pid === undefined) throw new Error("missing child pid");
      try {
        const { opened, operationId } = await prepareDataDir(dir);
        opened.db
          .update(commandExecutions)
          .set({ processIdentityJson: JSON.stringify({ pid, instance: "old" }) })
          .where(eq(commandExecutions.operationId, operationId))
          .run();
        opened.close();

        const { io, stderr } = makeIo({ LARNESS_DATA_DIR: dir });
        expect(await unlockCommand(io, { force: true, allowLive: false, json: false })).toBe(
          EXIT_FAILURE,
        );
        expect(stderr()).toContain("--allow-live");

        const { io: liveIo } = makeIo({ LARNESS_DATA_DIR: dir });
        expect(await unlockCommand(liveIo, { force: true, allowLive: true, json: false })).toBe(
          EXIT_OK,
        );
        // The process is never killed by the unlock path.
        expect(() => process.kill(pid, 0)).not.toThrow();
      } finally {
        child.kill("SIGKILL");
      }
    });
  });

  it("returns 3 when the data directory has no resource tables", async () => {
    await withTempDir(async (dir) => {
      const { io, stderr } = makeIo({ LARNESS_DATA_DIR: dir });
      expect(await unlockCommand(io, { force: true, allowLive: false, json: false })).toBe(
        EXIT_NOT_RUNNING,
      );
      expect(stderr()).toContain("start the server once first");
    });
  });
});

describe("CLI dispatch", () => {
  it("routes unlock through runCli and prints help for it", async () => {
    await withTempDir(async (dir) => {
      const { io, stderr } = makeIo({ LARNESS_DATA_DIR: dir });
      const code = await runCli(["unlock"], io);
      expect(code).toBe(EXIT_NOT_RUNNING);
      expect(stderr()).toContain("no resource tables");
      expect(await runCli(["--help"], io)).toBe(EXIT_OK);
    });
  });
});
