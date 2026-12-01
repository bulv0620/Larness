import path from "node:path";
import { inspectInstanceLock } from "../bootstrap/lock.js";
import { openDatabase } from "../db/client.js";
import { barrierReasonLabel, settleWriteBarriers } from "../modules/locks/settlement.js";
import { resolveDataDir } from "../platform/paths.js";
import type { ResourceBarrierItem, ResourceBarrierSummary } from "../status.js";
import { EXIT_FAILURE, EXIT_NOT_RUNNING, EXIT_OK } from "./args.js";
import { readBarrierSummary } from "./status.js";

export interface UnlockIo {
  stdout(text: string): void;
  stderr(text: string): void;
  env: NodeJS.ProcessEnv;
}

export interface UnlockOptions {
  force: boolean;
  allowLive: boolean;
  json: boolean;
}

function databasePath(dataDir: string): string {
  return path.join(dataDir, "larness.db");
}

function describeItem(item: ResourceBarrierItem): string {
  const where = item.rootRealPath ?? "(no root)";
  const pid = item.pid === null ? "" : ` pid=${item.pid}`;
  return `${item.type} ${item.kind} ${item.status}${pid} · ${item.reason} (${barrierReasonLabel(item.reason)}) · ${where}`;
}

function printPreview(io: UnlockIo, summary: ResourceBarrierSummary): void {
  const settleable = summary.items.filter((item) => item.reason === "settleable");
  const retained = summary.items.filter((item) => item.reason !== "settleable");
  if (settleable.length > 0) {
    io.stdout(`[larness] ${settleable.length} barrier(s) can be cleared at the next start\n`);
    for (const item of settleable) io.stdout(`  ${describeItem(item)}\n`);
  }
  if (retained.length > 0) {
    io.stdout(`[larness] ${retained.length} barrier(s) cannot be proven orphaned\n`);
    for (const item of retained) io.stdout(`  ${describeItem(item)}\n`);
    io.stdout(
      "[larness] stop the server, then run `larness unlock --force`; add --allow-live to clear a barrier whose process still runs\n",
    );
  }
  if (settleable.length === 0 && retained.length === 0) {
    io.stdout("[larness] no write barriers\n");
  }
}

function printRetained(io: UnlockIo, items: ResourceBarrierItem[]): void {
  io.stderr(`[larness] ${items.length} barrier(s) kept: their recorded process is still running\n`);
  io.stderr("[larness] re-run with --allow-live to clear them (processes are not killed)\n");
  for (const item of items) io.stderr(`  ${describeItem(item)}\n`);
}

export async function unlockCommand(io: UnlockIo, options: UnlockOptions): Promise<number> {
  const dataDir = resolveDataDir(io.env);
  const summary = await readBarrierSummary(dataDir).catch(() => null);

  if (summary === null) {
    io.stderr(`[larness] no resource tables under ${dataDir}; start the server once first.\n`);
    return EXIT_NOT_RUNNING;
  }

  if (options.force) {
    const lock = await inspectInstanceLock(dataDir);
    if (lock?.alive === true) {
      io.stderr("[larness] the management server is still running; nothing was changed.\n");
      io.stderr("[larness] run `larness stop` first, then retry `larness unlock --force`.\n");
      return EXIT_FAILURE;
    }
  }

  if (!options.force) {
    if (options.json) io.stdout(`${JSON.stringify(summary, null, 2)}\n`);
    else printPreview(io, summary);
    return EXIT_OK;
  }

  const opened = openDatabase(databasePath(dataDir));
  let finalizedOperations = 0;
  let releasedLocks = 0;
  try {
    const report = await settleWriteBarriers({
      db: opened.db,
      mode: "force",
      allowLive: options.allowLive,
    });
    finalizedOperations = report.finalizedOperations;
    releasedLocks = report.releasedLocks;
  } finally {
    opened.close();
  }

  const remaining = await readBarrierSummary(dataDir).catch(() => null);
  const retained = remaining?.items ?? [];
  if (options.json) {
    io.stdout(
      `${JSON.stringify(
        {
          mode: "force",
          allowLive: options.allowLive,
          finalizedOperations,
          releasedLocks,
          retained,
        },
        null,
        2,
      )}\n`,
    );
    return retained.length === 0 ? EXIT_OK : EXIT_FAILURE;
  }
  io.stdout(`[larness] cleared ${finalizedOperations} operation(s) and ${releasedLocks} lock(s)\n`);
  if (retained.length > 0) {
    printRetained(io, retained);
    return EXIT_FAILURE;
  }
  io.stdout("[larness] no write barriers remain\n");
  return EXIT_OK;
}
