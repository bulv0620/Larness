import { lstat } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { openDatabase } from "../db/client.js";
import { newId } from "../db/ids.js";
import { appliedMigrationCount, expectedMigrationCount } from "../db/migrate.js";
import { appendAudit } from "../db/repositories/audit.js";
import { LeaseManager } from "../modules/locks/lease.js";
import type { ResourceLockHandle } from "../modules/locks/service.js";
import { inspectGlobalPm2, PM2_VERSION, Pm2Adapter } from "../modules/service-ops/pm2.js";
import { listServiceOpsRows } from "../modules/service-ops/serviceOpsRepository.js";
import { resolveDataDir } from "../platform/paths.js";
import { EXIT_FAILURE, EXIT_NOT_RUNNING, type Pm2Args } from "./args.js";
import type { CliIo } from "./program.js";

function fail(io: CliIo, message: string): number {
  io.stderr(`[larness] ${message}\n`);
  return EXIT_FAILURE;
}

async function targets(pm2: Pm2Adapter, target: string) {
  const apps = await pm2.list();
  if (apps === "unknown") return [];
  return apps
    .filter((app) => target === "all" || String(app.id) === target)
    .sort((a, b) => a.id - b.id);
}

async function control(
  io: CliIo,
  pm2: Pm2Adapter,
  pid: number,
  args: Extract<Pm2Args, [string, string]>,
) {
  const [action, target] = args;
  const apps = await targets(pm2, target);
  if (!apps.length) return fail(io, "No matching PM2 application. Check `larness pm2 list`.");
  const file = path.join(resolveDataDir(io.env), "larness.db");
  if (!(await lstat(file).catch(() => null))?.isFile())
    return fail(io, "Larness database missing. Check LARNESS_DATA_DIR.");
  const opened = openDatabase(file);
  const { db } = opened;
  const leases = new LeaseManager({ db });
  const held: ResourceLockHandle[] = [];
  try {
    const expected = expectedMigrationCount();
    if (!expected || appliedMigrationCount(opened.sqlite) !== expected)
      return fail(io, "Incompatible Larness database. Check your CLI version.");
    const names = new Set(apps.map((app) => app.name));
    const rows = listServiceOpsRows(db).filter((row) => names.has(row.pm2Name));
    const projects = new Set(rows.map((row) => row.projectId));
    const services = new Set(rows.map((row) => row.targetId));
    // Include unassociated PM2 apps and serialize single-ID operations with "all".
    for (const app of apps) services.add(`pm2:${app.id}`);
    const executionId = newId("rop");
    const lock = { owner: `pm2-cli:${process.pid}`, executionId, ttlMs: 60_000 };
    const audit = (stage: string, code?: number) =>
      appendAudit(db, {
        action: `pm2.cli.${stage}`,
        resourceType: "pm2",
        resourceId: target,
        details: { executionId, action, count: apps.length, code },
      });
    audit("requested");
    for (const projectId of [...projects].sort()) {
      const handle = leases.acquireProject({ ...lock, projectId });
      if (!handle) return fail(io, "Project busy. No PM2 command sent.");
      held.push(handle);
    }
    for (const serviceId of [...services].sort()) {
      const handle = leases.acquireService({ ...lock, serviceId });
      if (!handle) return fail(io, "Service busy. No PM2 command sent.");
      held.push(handle);
    }
    if (
      !isDeepStrictEqual(apps, await targets(pm2, target)) ||
      !held.every((handle) => leases.renew(handle, lock.ttlMs))
    ) {
      return fail(io, "PM2 target or lock changed. Check `larness pm2 list`.");
    }
    audit("started");
    const code = await pm2.runConsole(args, pid);
    audit(code === 0 ? "completed" : "failed", code);
    return code;
  } finally {
    try {
      for (const handle of held.reverse()) leases.release(handle);
    } finally {
      opened.close();
    }
  }
}

export async function pm2Command(io: CliIo, args: Pm2Args): Promise<number> {
  try {
    const global = await inspectGlobalPm2({ prefix: io.env.LARNESS_PM2_PREFIX });
    if (global.status !== "ready") {
      const reason = global.status === "missing" ? "missing" : global.reason;
      return fail(
        io,
        `Global pm2@${PM2_VERSION} unavailable (${reason}). Check your Node installation.`,
      );
    }
    const pm2 = new Pm2Adapter(global, resolveDataDir(io.env));
    const pid = await pm2.verifiedDaemonPid();
    if (!pid) {
      io.stderr(`[larness] No verified PM2 daemon at ${pm2.home}. Check LARNESS_DATA_DIR.\n`);
      return EXIT_NOT_RUNNING;
    }
    return args.length === 2 ? await control(io, pm2, pid, args) : await pm2.runConsole(args, pid);
  } catch {
    return fail(
      io,
      "PM2 command could not be confirmed. Check `larness pm2 list` before retrying.",
    );
  }
}
