import type { HostMetrics } from "@larness/shared";
import type { FastifyInstance } from "fastify";
import type { Database } from "../db/client.js";
import {
  collectResourceDiagnostics,
  type ResourceDiagnostics,
} from "../modules/resources/recovery.js";
import { type ServerHostInfo, serverHostInfo } from "../modules/system/host.js";
import type { HostMetricsService } from "../modules/system/metrics.js";
import { type StorageReport, storageReport } from "../modules/system/storage.js";

export interface SystemApiDeps {
  metrics: HostMetricsService;
  db: Database;
  dataDir: string;
  host?: () => ServerHostInfo;
  now?: () => number;
}

export function registerSystemRoutes(app: FastifyInstance, deps: SystemApiDeps): void {
  app.get("/api/system/metrics", async (): Promise<HostMetrics> => deps.metrics.sample());

  // Identity of the machine running the Server. Authenticated only: hostnames
  // often carry a person's name, so they never appear on the public surface.
  app.get("/api/system/host", async (): Promise<ServerHostInfo> => (deps.host ?? serverHostInfo)());

  // Read-only volume report (M6 TR-1). Retention is reported as a dry-run only.
  app.get(
    "/api/system/storage",
    async (): Promise<StorageReport> =>
      storageReport(deps.db, {
        dataDir: deps.dataDir,
        ...(deps.now === undefined ? {} : { now: deps.now() }),
      }),
  );

  // Read-only write-barrier diagnostics: pending operations, lock rows and
  // in-process quarantined roots. This is the "why is my project locked" view.
  app.get(
    "/api/system/resource-state",
    async (): Promise<ResourceDiagnostics> =>
      collectResourceDiagnostics(deps.db, deps.now === undefined ? Date.now() : deps.now()),
  );
}
