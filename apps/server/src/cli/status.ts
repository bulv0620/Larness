import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectIpc } from "../ipc/client.js";
import { inspectBarriersFile } from "../modules/locks/settlement.js";
import { resolveDataDir } from "../platform/paths.js";
import {
  collectStatus,
  type ResourceBarrierItem,
  type ResourceBarrierSummary,
  type StatusReport,
} from "../status.js";

export interface ReadStatusOptions {
  dataDir?: string;
  env?: NodeJS.ProcessEnv;
}

/**
 * Merges the live IPC snapshot over the local report. A server started before
 * this CLI version does not send the newer fields, so fall back per field
 * instead of formatting an incomplete object.
 */
export function completeStatus(
  remote: Partial<StatusReport>,
  fallback: StatusReport,
): StatusReport {
  const defined = Object.fromEntries(
    Object.entries(remote).filter(([, value]) => value !== undefined),
  ) as Partial<StatusReport>;
  const merged: StatusReport = { ...fallback, ...defined };

  return {
    ...merged,
    warnings: merged.warnings.filter(
      (warning) => !(merged.running && warning === "server is not running"),
    ),
  };
}

/**
 * Barrier classification stays in the CLI: `system.status` must not spawn `ps`
 * on every poll, and the read-only inspector works whether or not the server is
 * running.
 */
export async function readBarrierSummary(dataDir: string): Promise<ResourceBarrierSummary | null> {
  const audit = await inspectBarriersFile(path.join(dataDir, "larness.db"));
  if (audit === null) return null;
  const items: ResourceBarrierItem[] = [
    ...audit.operations.map((operation) => ({
      id: operation.id,
      type: "operation" as const,
      kind: operation.kind,
      status: operation.status,
      reason: operation.reason,
      pid: operation.pid,
      rootRealPath: operation.rootRealPath,
    })),
    ...audit.locks.map((lock) => ({
      id: lock.id,
      type: "lock" as const,
      kind: `${lock.resourceType}:${lock.resourceId}`,
      status: "LOCKED",
      reason: lock.reason,
      pid: null,
      rootRealPath: lock.rootRealPath,
    })),
  ];
  return {
    items,
    retained: items.filter((item) => item.reason !== "settleable").length,
    settleable: items.filter((item) => item.reason === "settleable").length,
  };
}

export async function readStatus(options: ReadStatusOptions = {}): Promise<StatusReport> {
  const dataDir = options.dataDir ?? resolveDataDir(options.env ?? process.env);
  const barriers = await readBarrierSummary(dataDir).catch(() => null);

  const withBarriers = (report: StatusReport): StatusReport =>
    barriers === null ? report : { ...report, resourceBarriers: barriers };

  try {
    const client = await connectIpc({ dataDir, client: "status", timeoutMs: 1_500 });

    try {
      const remote = (await client.request("system.status", {}, 1_500)) as Partial<StatusReport>;
      const local = await collectStatus({
        dataDir,
        ...(options.env === undefined ? {} : { env: options.env }),
      });
      return withBarriers(completeStatus(remote, local));
    } finally {
      client.close();
    }
  } catch {
    const local = await collectStatus({
      dataDir,
      ...(options.env === undefined ? {} : { env: options.env }),
    });
    return withBarriers(local);
  }
}

function isEntryPoint(): boolean {
  const entry = process.argv[1];
  return entry !== undefined && path.resolve(entry) === fileURLToPath(import.meta.url);
}

if (isEntryPoint()) {
  try {
    const status = await readStatus();
    process.stdout.write(`${JSON.stringify(status, null, 2)}\n`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[larness] status failed: ${message}\n`);
    process.exitCode = 1;
  }
}
