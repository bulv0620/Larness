import { describe, expect, it } from "vitest";
import { withTempDir } from "../helpers.js";
import { startAuthorizedServer, stopAuthorizedServer } from "../support/server.js";

describe("GET /api/system/metrics", () => {
  it("returns the server host resource usage to an authenticated session", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(dir);

      try {
        const anonymous = await started.running.app.inject({
          method: "GET",
          url: "/api/system/metrics",
        });
        expect(anonymous.statusCode).toBe(401);

        const response = await started.running.app.inject({
          method: "GET",
          url: "/api/system/metrics",
          headers: { cookie: started.cookie },
        });

        expect(response.statusCode).toBe(200);
        expect(response.headers["cache-control"]).toBe("no-store");
        const metrics = response.json() as Record<string, unknown>;
        expect(Object.keys(metrics).sort()).toEqual([
          "cpuPercent",
          "diskTotalBytes",
          "diskUsedBytes",
          "memoryTotalBytes",
          "memoryUsedBytes",
          "sampledAt",
        ]);
        expect(metrics.cpuPercent).toBeGreaterThanOrEqual(0);
        expect(metrics.cpuPercent).toBeLessThanOrEqual(100);
        expect(metrics.memoryTotalBytes).toBeGreaterThan(0);
        expect(metrics.memoryUsedBytes).toBeGreaterThanOrEqual(0);
        expect(metrics.diskTotalBytes).toBeGreaterThan(0);
        expect(metrics.diskUsedBytes).toBeGreaterThanOrEqual(0);
        expect(metrics.sampledAt).toEqual(expect.any(Number));
        expect(response.body).not.toContain(dir);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });
});

describe("GET /api/system/host", () => {
  it("returns the server host identity only to an authenticated session", async () => {
    await withTempDir(async (dir) => {
      const started = await startAuthorizedServer(dir);

      try {
        const anonymous = await started.running.app.inject({
          method: "GET",
          url: "/api/system/host",
        });
        expect(anonymous.statusCode).toBe(401);
        expect(anonymous.json()).not.toHaveProperty("hostname");

        const response = await started.running.app.inject({
          method: "GET",
          url: "/api/system/host",
          headers: { cookie: started.cookie },
        });

        expect(response.statusCode).toBe(200);
        expect(response.headers["cache-control"]).toBe("no-store");
        const host = response.json() as Record<string, unknown>;
        expect(Object.keys(host).sort()).toEqual(["arch", "hostname", "platform"]);
        expect(typeof host.hostname).toBe("string");
        expect(host.hostname).not.toBe("");
        expect((host.hostname as string).length).toBeLessThanOrEqual(64);
        expect(["macos", "windows", "linux", "other"]).toContain(host.platform);
        expect(typeof host.arch).toBe("string");
        expect(host.arch).not.toBe("");
        expect(response.body).not.toContain(dir);
      } finally {
        await stopAuthorizedServer(started);
      }
    });
  });
});
