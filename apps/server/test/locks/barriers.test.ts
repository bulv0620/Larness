import { spawn } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  classifyBarriers,
  identityPid,
  type LockBarrierInput,
  type OperationBarrierInput,
  type ProbeVerdict,
  probePids,
  shouldClearBarrier,
  systemProcessProbe,
} from "../../src/modules/locks/barriers.js";

function operation(overrides: Partial<OperationBarrierInput> = {}): OperationBarrierInput {
  return {
    id: "rop_1",
    kind: "command.run",
    status: "RECONCILIATION_REQUIRED",
    errorCode: "RECOVERY_UNCONFIRMED",
    rootRealPath: "/tmp/project",
    path: ".",
    lockId: "lck_1",
    fencingToken: 1,
    pid: null,
    resultJson: null,
    ...overrides,
  };
}

function lock(overrides: Partial<LockBarrierInput> = {}): LockBarrierInput {
  return {
    id: "lck_1",
    resourceType: "project",
    resourceId: "prj_1",
    owner: "ses_1",
    executionId: "turn_1",
    fencingToken: 1,
    rootRealPath: "/tmp/project",
    expiresAt: Date.now() + 60_000,
    ownerTurnActive: false,
    ...overrides,
  };
}

const verdicts = new Map<number, ProbeVerdict>([
  [10, "dead"],
  [11, "alive"],
  [12, "unknown"],
]);

describe("classifyBarriers", () => {
  it("settles an operation kind that has no external process", () => {
    const audit = classifyBarriers({
      operations: [operation({ kind: "service.action", pid: null })],
      locks: [],
      verdicts,
    });
    expect(audit.operations[0]?.reason).toBe("settleable");
  });

  it("never settles a pending file operation", () => {
    for (const kind of ["file.save", "file.action"]) {
      const audit = classifyBarriers({
        operations: [operation({ kind, pid: null, status: "WRITING" })],
        locks: [],
        verdicts,
      });
      expect(audit.operations[0]?.reason).toBe("file_uncertain");
    }
  });

  it("settles a PREPARED process operation that never recorded an identity", () => {
    const audit = classifyBarriers({
      operations: [operation({ status: "PREPARED", pid: null })],
      locks: [],
      verdicts,
    });
    expect(audit.operations[0]?.reason).toBe("settleable");
  });

  it("retains a started process operation whose identity was never recorded", () => {
    for (const status of ["WRITING", "RECONCILIATION_REQUIRED"]) {
      const audit = classifyBarriers({
        operations: [operation({ status, pid: null })],
        locks: [],
        verdicts,
      });
      expect(audit.operations[0]?.reason).toBe("process_unknown");
    }
  });

  it("settles a command whose recorded process is gone", () => {
    const audit = classifyBarriers({
      operations: [operation({ pid: 10 })],
      locks: [],
      verdicts,
    });
    expect(audit.operations[0]?.reason).toBe("settleable");
  });

  it("retains a command whose recorded process is alive", () => {
    const audit = classifyBarriers({
      operations: [operation({ pid: 11 })],
      locks: [],
      verdicts,
    });
    expect(audit.operations[0]?.reason).toBe("live_process");
  });

  it("retains a command when the probe could not answer", () => {
    const audit = classifyBarriers({
      operations: [operation({ pid: 12 })],
      locks: [],
      verdicts,
    });
    expect(audit.operations[0]?.reason).toBe("probe_failed");
  });

  it("retains a lock that a retained operation still references", () => {
    const audit = classifyBarriers({
      operations: [operation({ pid: 11, lockId: "lck_1" })],
      locks: [lock({ id: "lck_1" })],
      verdicts,
    });
    expect(audit.locks[0]).toMatchObject({ id: "lck_1", reason: "pending_operation" });
  });

  it("releases the lock of an operation that is settled", () => {
    const audit = classifyBarriers({
      operations: [operation({ pid: 10, lockId: "lck_1" })],
      locks: [lock({ id: "lck_1" })],
      verdicts,
    });
    expect(audit.operations[0]?.reason).toBe("settleable");
    expect(audit.locks[0]?.reason).toBe("settleable");
  });

  it("retains a lock whose owning turn is still active", () => {
    const audit = classifyBarriers({
      operations: [],
      locks: [lock({ ownerTurnActive: true })],
      verdicts,
    });
    expect(audit.locks[0]?.reason).toBe("active_turn");
  });

  it("settles an orphan lock and ignores release tombstones", () => {
    const audit = classifyBarriers({
      operations: [],
      locks: [lock({ id: "lck_live" }), lock({ id: "lck_dead", expiresAt: 0 })],
      verdicts,
    });
    expect(audit.locks.map((row) => row.id)).toEqual(["lck_live"]);
    expect(audit.locks[0]?.reason).toBe("settleable");
  });
});

describe("barrier clearing policy", () => {
  it("startup only clears provable orphans", () => {
    expect(shouldClearBarrier("settleable", "startup", false)).toBe(true);
    expect(shouldClearBarrier("file_uncertain", "startup", true)).toBe(false);
    expect(shouldClearBarrier("live_process", "startup", true)).toBe(false);
    expect(shouldClearBarrier("process_unknown", "startup", true)).toBe(false);
  });

  it("force clears everything except live processes unless allowLive", () => {
    expect(shouldClearBarrier("file_uncertain", "force", false)).toBe(true);
    expect(shouldClearBarrier("process_unknown", "force", false)).toBe(true);
    expect(shouldClearBarrier("live_process", "force", false)).toBe(false);
    expect(shouldClearBarrier("live_process", "force", true)).toBe(true);
  });
});

describe("identityPid", () => {
  it("reads a positive integer pid", () => {
    expect(identityPid('{"pid":4321,"instance":"x"}')).toBe(4321);
  });

  it("treats malformed identities as missing", () => {
    for (const value of [null, undefined, "", "not json", "{}", '{"pid":"4321"}', '{"pid":0}']) {
      expect(identityPid(value)).toBeNull();
    }
  });
});

describe("process probing", () => {
  it("reports this process as alive", async () => {
    expect(await systemProcessProbe(process.pid)).toBe("alive");
  });

  it("reports an exited child as dead", async () => {
    const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
    const pid = child.pid;
    if (pid === undefined) throw new Error("missing child pid");
    await new Promise<void>((resolve) => child.once("exit", () => resolve()));
    expect(await systemProcessProbe(pid)).toBe("dead");
  });

  it("turns a throwing probe into unknown and deduplicates pids", async () => {
    const seen: number[] = [];
    const result = await probePids([7, 7, 8], async (pid) => {
      seen.push(pid);
      if (pid === 8) throw new Error("ps failed");
      return "dead";
    });
    expect(seen).toEqual([7, 8]);
    expect(result.get(7)).toBe("dead");
    expect(result.get(8)).toBe("unknown");
  });
});
