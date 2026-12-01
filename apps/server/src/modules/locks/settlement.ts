import { existsSync } from "node:fs";
import BetterSqlite3 from "better-sqlite3";
import { eq } from "drizzle-orm";
import type { Database, DbExecutor } from "../../db/client.js";
import { appendAudit } from "../../db/repositories/audit.js";
import {
  type ResourceOperationRow,
  resourceActions,
  resourceLocks,
  turns,
} from "../../db/schema.js";
import { immediateTransaction } from "../../db/transaction.js";
import { commandByOperation } from "../commands/repository.js";
import { pendingOperations, updateOperation } from "../resources/repository.js";
import { terminalByOperation } from "../terminals/repository.js";
import {
  ACTIVE_TURN_STATUSES,
  type BarrierAudit,
  type BarrierReason,
  classifyBarriers,
  identityPid,
  type LockBarrierInput,
  type OperationBarrierInput,
  type ProcessProbe,
  probePids,
  shouldClearBarrier,
  systemProcessProbe,
} from "./barriers.js";
import { quarantinedRoots } from "./quarantine.js";
import { releaseResourceLockRow } from "./repository.js";

export interface SettlementLogger {
  warn(fields: Record<string, unknown>, message?: string): void;
}

export type SettlementMode = "startup" | "force";

export interface SettlementReport {
  mode: SettlementMode;
  generatedAt: number;
  finalizedOperations: number;
  releasedLocks: number;
  /** Barriers that still block a root after this pass. */
  retained: BarrierAudit;
  quarantinedRoots: string[];
}

export interface BarrierAuditOptions {
  probe?: ProcessProbe;
}

export function lockOwnerIsActive(db: DbExecutor, lock: { executionId: string }): boolean {
  const turn = db.select().from(turns).where(eq(turns.id, lock.executionId)).get();
  return turn !== undefined && ACTIVE_TURN_STATUSES.has(turn.status);
}

function executionPid(db: DbExecutor, operation: ResourceOperationRow): number | null {
  const execution =
    operation.kind === "command.run"
      ? commandByOperation(db, operation.id)
      : operation.kind === "terminal.create"
        ? terminalByOperation(db, operation.id)
        : null;
  return identityPid(execution?.processIdentityJson ?? null);
}

function toOperationInput(db: DbExecutor, operation: ResourceOperationRow): OperationBarrierInput {
  return {
    id: operation.id,
    kind: operation.kind,
    status: operation.status,
    errorCode: operation.errorCode,
    rootRealPath: operation.rootRealPath,
    path: operation.path,
    lockId: operation.lockId,
    fencingToken: operation.fencingToken,
    pid: executionPid(db, operation),
    resultJson: operation.resultJson,
  };
}

function lockInputs(db: DbExecutor): LockBarrierInput[] {
  return db
    .select()
    .from(resourceLocks)
    .all()
    .filter((lock) => lock.expiresAt > 0)
    .map((lock) => ({
      id: lock.id,
      resourceType: lock.resourceType,
      resourceId: lock.resourceId,
      owner: lock.owner,
      executionId: lock.executionId,
      fencingToken: lock.fencingToken,
      rootRealPath: lock.rootRealPath,
      expiresAt: lock.expiresAt,
      ownerTurnActive: lockOwnerIsActive(db, lock),
    }));
}

/** Classify every live barrier, probing only the recorded PIDs. */
export async function collectBarrierAudit(
  db: Database,
  options: BarrierAuditOptions = {},
): Promise<BarrierAudit> {
  const operations = pendingOperations(db).map((operation) => toOperationInput(db, operation));
  const verdicts = await probePids(
    operations.flatMap((operation) => (operation.pid === null ? [] : [operation.pid])),
    options.probe ?? systemProcessProbe,
  );
  return classifyBarriers({ operations, locks: lockInputs(db), verdicts });
}

export interface SettleWriteBarriersOptions extends BarrierAuditOptions {
  db: Database;
  mode: SettlementMode;
  allowLive?: boolean;
  logger?: SettlementLogger;
  now?: () => number;
}

export function reconciledResultJson(
  operation: Pick<OperationBarrierInput, "status" | "errorCode" | "resultJson">,
  reconciledBy: string,
): string {
  let existing: Record<string, unknown> = {};
  if (operation.resultJson !== null) {
    try {
      const parsed: unknown = JSON.parse(operation.resultJson);
      if (typeof parsed === "object" && parsed !== null)
        existing = parsed as Record<string, unknown>;
    } catch {
      existing = {};
    }
  }
  return JSON.stringify({
    ...existing,
    reconciledBy,
    previousStatus: operation.status,
    ...(operation.errorCode === null ? {} : { previousErrorCode: operation.errorCode }),
  });
}

interface ApplyInput {
  db: Database;
  now: number;
  mode: SettlementMode;
  allowLive: boolean;
  audit: BarrierAudit;
}

interface ApplyResult {
  finalized: number;
  released: number;
  retained: BarrierAudit;
}

function applySettlement(input: ApplyInput): ApplyResult {
  const clears = (reason: BarrierReason) => shouldClearBarrier(reason, input.mode, input.allowLive);
  const operationTargets = input.audit.operations.filter((operation) => clears(operation.reason));
  const retainedOperationIds = new Set(
    input.audit.operations.filter((operation) => !clears(operation.reason)).map((op) => op.id),
  );
  // Force mode runs with the instance stopped, so every remaining lock row is
  // stale by construction. Startup mode only clears provable orphans.
  const lockTargets =
    input.mode === "force" ? input.audit.locks : input.audit.locks.filter((l) => clears(l.reason));
  const retainedLocks = input.audit.locks.filter((lock) => !lockTargets.includes(lock));
  if (operationTargets.length === 0 && lockTargets.length === 0) {
    return {
      finalized: 0,
      released: 0,
      retained: {
        operations: input.audit.operations.filter((op) => !clears(op.reason)),
        locks: retainedLocks,
      },
    };
  }

  const errorCode = input.mode === "force" ? "FORCE_UNLOCKED" : "OUTCOME_UNKNOWN";
  const reconciledBy = input.mode === "force" ? "unlock" : "startup-sweep";
  const releasedOperationIds = new Set<string>();
  // Re-stamping a tombstone is not a release: only rows that still blocked a
  // root count, otherwise a repeated force run would report phantom work.
  const activeLockIds = new Set(input.audit.locks.map((lock) => lock.id));

  return immediateTransaction(input.db, (tx) => {
    let finalized = 0;
    let released = 0;
    for (const operation of operationTargets) {
      updateOperation(tx, operation.id, {
        status: "FAILED",
        errorCode,
        resultJson: reconciledResultJson(operation, reconciledBy),
        updatedAt: input.now,
      });
      if (operation.kind === "git.action") {
        tx.update(resourceActions)
          .set({
            status: "INTERRUPTED",
            endedAt: input.now,
            resultJson: JSON.stringify({ errorCode }),
          })
          .where(eq(resourceActions.operationId, operation.id))
          .run();
      }
      if (
        operation.lockId.length > 0 &&
        activeLockIds.has(operation.lockId) &&
        releaseResourceLockRow(tx, {
          id: operation.lockId,
          fencingToken: operation.fencingToken,
          now: input.now,
        })
      ) {
        released += 1;
        releasedOperationIds.add(operation.lockId);
      }
      finalized += 1;
    }
    for (const lock of lockTargets) {
      // A fencing mismatch on the operation path must not be retried with a
      // token we never owned; the row's own token is the current owner.
      if (releasedOperationIds.has(lock.id)) continue;
      if (
        releaseResourceLockRow(tx, { id: lock.id, fencingToken: lock.fencingToken, now: input.now })
      )
        released += 1;
    }
    appendAudit(tx, {
      action: input.mode === "force" ? "resource.locks.unlocked" : "resource.locks.settled",
      decision: input.mode === "force" ? "allow" : "info",
      resourceType: "lock",
      details: {
        source: input.mode === "force" ? "cli-offline" : "startup",
        allowLive: input.allowLive,
        finalizedOperations: finalized,
        releasedLocks: released,
        retainedOperations: retainedOperationIds.size,
        retainedLocks: retainedLocks.length,
      },
      now: input.now,
    });
    return { finalized, released, retained: { operations: [], locks: retainedLocks } };
  });
}

/**
 * Clear every barrier that can be proven ownerless and report the rest.
 *
 * Run after resource recovery and before serving requests: the instance lock
 * rules out a second management server, but only a process probe can rule out
 * an old child, and only an explicit `force` can override an unknown outcome.
 */
export async function settleWriteBarriers(
  options: SettleWriteBarriersOptions,
): Promise<SettlementReport> {
  const now = options.now?.() ?? Date.now();
  const allowLive = options.allowLive === true;
  const audit = await collectBarrierAudit(options.db, {
    ...(options.probe === undefined ? {} : { probe: options.probe }),
  });
  const applied = applySettlement({
    db: options.db,
    now,
    mode: options.mode,
    allowLive,
    audit,
  });
  const clears = (reason: BarrierReason) => shouldClearBarrier(reason, options.mode, allowLive);
  // applySettlement reports the retained locks it saw; retained operations are
  // recomputed here so the two lists stay consistent for the caller.
  const retained: BarrierAudit = {
    operations: audit.operations.filter((operation) => !clears(operation.reason)),
    locks: applied.retained.locks,
  };
  if (options.mode === "startup" && options.logger) {
    for (const operation of retained.operations) {
      options.logger.warn(
        {
          operationId: operation.id,
          kind: operation.kind,
          status: operation.status,
          reason: operation.reason,
          pid: operation.pid,
          rootRealPath: operation.rootRealPath,
        },
        "write barrier cannot be proven orphaned; keeping it",
      );
    }
    for (const lock of retained.locks) {
      options.logger.warn(
        {
          lockId: lock.id,
          resourceType: lock.resourceType,
          resourceId: lock.resourceId,
          reason: lock.reason,
          executionId: lock.executionId,
        },
        "write barrier cannot be proven orphaned; keeping it",
      );
    }
  }
  return {
    mode: options.mode,
    generatedAt: now,
    finalizedOperations: applied.finalized,
    releasedLocks: applied.released,
    retained,
    quarantinedRoots: quarantinedRoots(),
  };
}

export function retainedCount(audit: BarrierAudit): number {
  return audit.operations.length + audit.locks.length;
}

export function barrierReasonLabel(reason: BarrierReason): string {
  switch (reason) {
    case "settleable":
      return "ownerless; can be cleared";
    case "file_uncertain":
      return "file outcome unknown; verify the file first";
    case "live_process":
      return "recorded process is still running";
    case "process_unknown":
      return "started, but no process identity was recorded";
    case "probe_failed":
      return "process probe failed; retry later";
    case "pending_operation":
      return "a retained operation still references this lock";
    case "active_turn":
      return "the owning turn is still active";
  }
}

interface OperationRowShape {
  id: string;
  kind: string;
  status: string;
  errorCode: string | null;
  rootRealPath: string;
  path: string;
  lockId: string;
  fencingToken: number;
  resultJson: string | null;
  commandIdentity: string | null;
  terminalIdentity: string | null;
}

interface LockRowShape {
  id: string;
  resourceType: string;
  resourceId: string;
  owner: string;
  executionId: string;
  fencingToken: number;
  rootRealPath: string | null;
  expiresAt: number;
  turnStatus: string | null;
}

function readOnlyDatabase(file: string): BetterSqlite3.Database {
  return new BetterSqlite3(file, { readonly: true, fileMustExist: true, timeout: 2_000 });
}

function hasTable(sqlite: BetterSqlite3.Database, name: string): boolean {
  return (
    sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !==
    undefined
  );
}

function inspectRows(
  sqlite: BetterSqlite3.Database,
): { operations: OperationBarrierInput[]; locks: LockBarrierInput[] } | null {
  if (!hasTable(sqlite, "resource_operations") || !hasTable(sqlite, "resource_locks")) return null;
  const hasCommands = hasTable(sqlite, "command_executions");
  const hasTerminals = hasTable(sqlite, "terminals");
  const hasTurns = hasTable(sqlite, "turns");
  const operations = sqlite
    .prepare(
      `SELECT o.id, o.kind, o.status, o.error_code AS errorCode, o.root_real_path AS rootRealPath,
              o.path, o.lock_id AS lockId, o.fencing_token AS fencingToken,
              o.result_json AS resultJson,
              ${
                hasCommands
                  ? "(SELECT process_identity_json FROM command_executions WHERE operation_id = o.id)"
                  : "NULL"
              } AS commandIdentity,
              ${
                hasTerminals
                  ? "(SELECT process_identity_json FROM terminals WHERE operation_id = o.id)"
                  : "NULL"
              } AS terminalIdentity
         FROM resource_operations o
        WHERE o.status IN ('PREPARED', 'WRITING', 'RECONCILIATION_REQUIRED')
        ORDER BY o.created_at`,
    )
    .all() as OperationRowShape[];
  const locks = sqlite
    .prepare(
      `SELECT l.id, l.resource_type AS resourceType, l.resource_id AS resourceId, l.owner,
              l.execution_id AS executionId, l.fencing_token AS fencingToken,
              l.root_real_path AS rootRealPath, l.expires_at AS expiresAt,
              ${hasTurns ? "(SELECT status FROM turns WHERE id = l.execution_id)" : "NULL"} AS turnStatus
         FROM resource_locks l
        WHERE l.expires_at > 0
        ORDER BY l.created_at`,
    )
    .all() as LockRowShape[];
  return {
    operations: operations.map((row) => ({
      id: row.id,
      kind: row.kind,
      status: row.status,
      errorCode: row.errorCode,
      rootRealPath: row.rootRealPath,
      path: row.path,
      lockId: row.lockId,
      fencingToken: row.fencingToken,
      pid: identityPid(
        row.kind === "command.run"
          ? row.commandIdentity
          : row.kind === "terminal.create"
            ? row.terminalIdentity
            : null,
      ),
      resultJson: row.resultJson,
    })),
    locks: locks.map((row) => ({
      id: row.id,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      owner: row.owner,
      executionId: row.executionId,
      fencingToken: row.fencingToken,
      rootRealPath: row.rootRealPath,
      expiresAt: row.expiresAt,
      ownerTurnActive: row.turnStatus !== null && ACTIVE_TURN_STATUSES.has(row.turnStatus),
    })),
  };
}

/**
 * Read-only view for `larness status`, `doctor` and `unlock`. Safe while a
 * server is running: no write, no migration, no lock acquisition.
 */
export async function inspectBarriersFile(
  file: string,
  options: { probe?: ProcessProbe } = {},
): Promise<BarrierAudit | null> {
  if (!existsSync(file)) return null;
  const sqlite = readOnlyDatabase(file);
  try {
    const rows = inspectRows(sqlite);
    if (rows === null) return null;
    const verdicts = await probePids(
      rows.operations.flatMap((operation) => (operation.pid === null ? [] : [operation.pid])),
      options.probe ?? systemProcessProbe,
    );
    return classifyBarriers({ ...rows, verdicts });
  } finally {
    sqlite.close();
  }
}
