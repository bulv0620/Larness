import { groupAlive, processAlive } from "@larness/resources";

/**
 * A write barrier is a durable fact that keeps `rootHasWriter` true for a root:
 * an unfinished `resource_operations` row or a non-tombstone `resource_locks`
 * row. Recovery may only clear a barrier when it can *prove* no writer owns it;
 * this module owns that proof rule so startup settlement, diagnostics and
 * `larness unlock` cannot drift apart.
 */
export type BarrierReason =
  | "settleable"
  | "file_uncertain"
  | "live_process"
  | "process_unknown"
  | "probe_failed"
  | "pending_operation"
  | "active_turn";

/** The only operation kinds that record an external process identity. */
const PROCESS_OPERATION_KINDS = new Set(["command.run", "terminal.create"]);

/** File operations carry disk side effects that a PID probe cannot prove. */
const FILE_OPERATION_KINDS = new Set(["file.save", "file.action"]);

export const ACTIVE_TURN_STATUSES: ReadonlySet<string> = new Set([
  "QUEUED",
  "PREPARING",
  "RUNNING",
  "WAITING_APPROVAL",
  "WAITING_INPUT",
  "CANCELLING",
]);

export interface OperationBarrierInput {
  id: string;
  kind: string;
  status: string;
  errorCode: string | null;
  rootRealPath: string;
  path: string;
  lockId: string;
  fencingToken: number;
  /** Recorded child PID, or null when the execution never recorded one. */
  pid: number | null;
  /** Carried through settlement so the reconcile trail keeps prior fields. */
  resultJson: string | null;
}

export interface LockBarrierInput {
  id: string;
  resourceType: string;
  resourceId: string;
  owner: string;
  executionId: string;
  fencingToken: number;
  rootRealPath: string | null;
  expiresAt: number;
  ownerTurnActive: boolean;
}

export interface OperationBarrier extends OperationBarrierInput {
  reason: BarrierReason;
}

export interface LockBarrier extends LockBarrierInput {
  reason: BarrierReason;
}

export interface BarrierAudit {
  operations: OperationBarrier[];
  locks: LockBarrier[];
}

export type ProbeVerdict = "alive" | "dead" | "unknown";

export type ProcessProbe = (pid: number) => Promise<ProbeVerdict>;

export function isFileOperationKind(kind: string): boolean {
  return FILE_OPERATION_KINDS.has(kind);
}

/**
 * Reads the `pid` field of a command / terminal process identity. Anything
 * malformed is treated as "no identity", which only makes the barrier more
 * likely to be retained.
 */
export function identityPid(json: string | null | undefined): number | null {
  if (json === null || json === undefined || json.length === 0) return null;
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value !== "object" || value === null || !("pid" in value)) return null;
    const pid = (value as { pid?: unknown }).pid;
    return typeof pid === "number" && Number.isSafeInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

/**
 * Default probe. Alive-by-PID is authoritative; a POSIX process group is also
 * checked so a dead leader with live children still counts as a writer.
 * A failed snapshot is "unknown", never "dead".
 */
export const systemProcessProbe: ProcessProbe = async (pid) => {
  if (processAlive(pid)) return "alive";
  if (process.platform === "win32") return "dead";
  try {
    return (await groupAlive(pid)) ? "alive" : "dead";
  } catch {
    return "unknown";
  }
};

export async function probePids(
  pids: Iterable<number>,
  probe: ProcessProbe = systemProcessProbe,
): Promise<Map<number, ProbeVerdict>> {
  const unique = [...new Set(pids)];
  const verdicts = new Map<number, ProbeVerdict>();
  for (const pid of unique) {
    try {
      verdicts.set(pid, await probe(pid));
    } catch {
      verdicts.set(pid, "unknown");
    }
  }
  return verdicts;
}

function classifyOperation(
  operation: OperationBarrierInput,
  verdicts: ReadonlyMap<number, ProbeVerdict>,
): BarrierReason {
  if (isFileOperationKind(operation.kind)) return "file_uncertain";
  if (!PROCESS_OPERATION_KINDS.has(operation.kind)) return "settleable";
  if (operation.pid === null) {
    // PREPARED without an identity never spawned anything; every later status
    // means the spawn or the process end was never recorded.
    return operation.status === "PREPARED" ? "settleable" : "process_unknown";
  }
  switch (verdicts.get(operation.pid) ?? "unknown") {
    case "dead":
      return "settleable";
    case "alive":
      return "live_process";
    default:
      return "probe_failed";
  }
}

export function classifyBarriers(input: {
  operations: OperationBarrierInput[];
  locks: LockBarrierInput[];
  verdicts: ReadonlyMap<number, ProbeVerdict>;
}): BarrierAudit {
  const operations = input.operations.map((operation) => ({
    ...operation,
    reason: classifyOperation(operation, input.verdicts),
  }));
  const retainedLockIds = new Set(
    operations
      .filter((operation) => operation.reason !== "settleable" && operation.lockId.length > 0)
      .map((operation) => operation.lockId),
  );
  // `expires_at = 0` is the release tombstone: it no longer blocks anything.
  const locks = input.locks
    .filter((lock) => lock.expiresAt > 0)
    .map((lock) => {
      if (retainedLockIds.has(lock.id)) return { ...lock, reason: "pending_operation" as const };
      if (lock.ownerTurnActive) return { ...lock, reason: "active_turn" as const };
      // A local PM2 command may still own its lease while the server is stopped.
      const cli = /^pm2-cli:(\d+)$/.exec(lock.owner);
      if (cli && processAlive(Number(cli[1]))) return { ...lock, reason: "live_process" as const };
      return { ...lock, reason: "settleable" as const };
    });
  return { operations, locks };
}

/** Every barrier that still blocks a root after a settle pass. */
export function retainedBarriers(audit: BarrierAudit): BarrierAudit {
  return {
    operations: audit.operations.filter((operation) => operation.reason !== "settleable"),
    locks: audit.locks.filter((lock) => lock.reason !== "settleable"),
  };
}

/**
 * `startup` only clears provable orphans. `force` is an explicit local
 * override: it clears everything except live processes unless `allowLive`.
 */
export function shouldClearBarrier(
  reason: BarrierReason,
  mode: "startup" | "force",
  allowLive: boolean,
): boolean {
  if (mode === "startup") return reason === "settleable";
  if (reason === "live_process") return allowLive;
  return true;
}
