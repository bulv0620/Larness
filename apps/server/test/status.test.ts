import { chmod, mkdir } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startServer } from "../src/bootstrap/start.js";
import { openDatabase } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { createAccessOrigin } from "../src/db/repositories/access-origins.js";
import { runDoctor } from "../src/doctor.js";
import { ensureDataDirs } from "../src/platform/paths.js";
import { collectStatus } from "../src/status.js";
import { createLogSink, getFreePort, testConfig, withTempDir, writeConfig } from "./helpers.js";

describe("collectStatus", () => {
  it("reports a stopped, uninitialized server with honest placeholders", async () => {
    await withTempDir(async (dir) => {
      const status = await collectStatus({ dataDir: dir, env: {} });

      expect(status.initialized).toBe(false);
      expect(status.running).toBe(false);
      expect(status.pid).toBeNull();
      expect(status.listen).toEqual({ host: "127.0.0.1", port: 3210 });
      expect(status.browserUrl).toBe("http://localhost:3210");
      expect(status.accessOrigins).toEqual([]);
      expect(status.db).toBeNull();
      expect(status.ipc).toBeNull();
      expect(status.sessions).toEqual({ online: 0, pendingPairings: 0 });
      expect(status.webauthn).toMatchObject({
        enabled: true,
        origin: "http://localhost:3210",
        rpId: "localhost",
      });
      expect(status.warnings.length).toBeGreaterThan(0);
    });
  });

  it("separates the listen address, local browser URL and confirmed reverse proxy origin", async () => {
    await withTempDir(async (dir) => {
      await writeConfig(dir, testConfig({ server: { host: "0.0.0.0", port: 4321 } }));
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db);
        createAccessOrigin(opened.db, {
          origin: "https://agent.example.test",
          now: 1,
        });
      } finally {
        opened.close();
      }

      const status = await collectStatus({ dataDir: dir, env: {} });
      expect(status.listen).toEqual({ host: "0.0.0.0", port: 4321 });
      expect(status.browserUrl).toBe("http://localhost:4321");
      expect(status.accessOrigins).toEqual([
        { origin: "https://agent.example.test", enabled: true, bindingRevision: 1 },
      ]);
      expect(status.warnings.join(" ")).not.toContain("corrupt");

      const report = await runDoctor({ dataDir: dir, env: {} });
      expect(report.checks.find((check) => check.id === "browser")).toMatchObject({
        status: "ok",
        detail: "http://localhost:4321",
      });
      expect(report.checks.find((check) => check.id === "proxy")).toMatchObject({
        status: "ok",
      });
      expect(report.checks.find((check) => check.id === "proxy")?.detail).toContain(
        "https://agent.example.test enabled (binding revision 1)",
      );
      const https = report.checks.find((check) => check.id === "https");
      expect(https?.detail).toContain("reverse proxy");
      expect(https?.detail).not.toContain("requires a same-host");
      expect(https?.detail).not.toContain("temporary LAN pairing");
      expect(https?.detail).toContain("not verified by Larness");
      expect(status.warnings.join(" ")).not.toContain("0.0.0.0");
    });
  });

  it("shows the bound LAN address as the local browser address", async () => {
    await withTempDir(async (dir) => {
      await writeConfig(dir, testConfig({ server: { host: "192.168.1.20", port: 4123 } }));
      const status = await collectStatus({ dataDir: dir, env: {} });
      expect(status.listen).toEqual({ host: "192.168.1.20", port: 4123 });
      expect(status.browserUrl).toBe("http://192.168.1.20:4123");
      expect(status.accessOrigins).toEqual([]);
    });
  });

  it("reports corrupt access origin rows fails closed without inventing a domain", async () => {
    await withTempDir(async (dir) => {
      const dbPath = path.join(dir, "larness.db");
      const opened = openDatabase(dbPath);
      try {
        runMigrations(opened.db);
        createAccessOrigin(opened.db, { origin: "https://agent.example.test", now: 1 });
        opened.sqlite.pragma("ignore_check_constraints = ON");
        opened.sqlite.exec("UPDATE access_origins SET revision = 0");
        opened.sqlite.pragma("ignore_check_constraints = OFF");
      } finally {
        opened.close();
      }

      const status = await collectStatus({ dataDir: dir, env: {} });
      expect(status.accessOrigins).toEqual([]);
      expect(status.warnings).toContain("access origin metadata is corrupt");

      const report = await runDoctor({ dataDir: dir, env: {} });
      expect(report.checks.find((check) => check.id === "proxy")).toMatchObject({
        status: "fail",
        detail: "access origin metadata is corrupt",
      });

      const after = openDatabase(dbPath);
      try {
        expect(after.sqlite.prepare("SELECT origin, revision FROM access_origins").all()).toEqual([
          { origin: "https://agent.example.test", revision: 0 },
        ]);
      } finally {
        after.close();
      }
    });
  });

  it.each([
    ["invalid enabled flag", "UPDATE access_origins SET enabled = 2"],
    ["invalid origin scheme", "UPDATE access_origins SET origin = 'http://agent.example.test'"],
    ["invalid origin path", "UPDATE access_origins SET origin = 'https://agent.example.test/path'"],
  ])("rejects corrupt stored origin rows (%s) without changing metadata", async (_label, sql) => {
    await withTempDir(async (dir) => {
      const dbPath = path.join(dir, "larness.db");
      const opened = openDatabase(dbPath);
      try {
        runMigrations(opened.db);
        createAccessOrigin(opened.db, { origin: "https://agent.example.test", now: 1 });
        opened.sqlite.pragma("ignore_check_constraints = ON");
        opened.sqlite.exec(sql);
        opened.sqlite.pragma("ignore_check_constraints = OFF");
      } finally {
        opened.close();
      }

      const status = await collectStatus({ dataDir: dir, env: {} });
      expect(status.accessOrigins).toEqual([]);
      expect(status.warnings).toContain("access origin metadata is corrupt");

      const report = await runDoctor({ dataDir: dir, env: {} });
      expect(report.checks.find((check) => check.id === "proxy")).toMatchObject({
        status: "fail",
        detail: "access origin metadata is corrupt",
      });

      const after = openDatabase(dbPath);
      try {
        expect(
          after.sqlite.prepare("SELECT origin, enabled, revision FROM access_origins").all(),
        ).toEqual([{ origin: expect.any(String), enabled: expect.any(Number), revision: 1 }]);
        expect(after.sqlite.prepare("SELECT count(*) AS n FROM access_origins").get()).toEqual({
          n: 1,
        });
      } finally {
        after.close();
      }
    });
  });

  it("reports running state from the lock file", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const env = { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) };
      const running = await startServer({ env, logDestination: createLogSink().stream });

      try {
        const status = await collectStatus({ dataDir: dir, env });
        expect(status.running).toBe(true);
        expect(status.pid).toBe(process.pid);
        expect(status.uptimeMs).toBeGreaterThanOrEqual(0);
        expect(status.db).toMatchObject({ ok: true, schemaVersion: 41 });
      } finally {
        await running.shutdown("test");
      }
    });
  });
});

describe("runDoctor", () => {
  it.each([
    ["20.19.3", "fail"],
    ["22.21.1", "fail"],
    ["22.22.0", "ok"],
    ["22.23.4", "ok"],
    ["23.11.1", "fail"],
    ["24.22.2", "ok"],
    ["26.0.0", "ok"],
  ])("reports support for Node.js %s as %s", async (version, status) => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const originalVersion = process.versions.node;
      Object.defineProperty(process.versions, "node", { value: version });
      try {
        const report = await runDoctor({ dataDir: dir, env: { LARNESS_PORT: String(port) } });
        expect(report.checks.find((check) => check.id === "node")?.status).toBe(status);
      } finally {
        Object.defineProperty(process.versions, "node", { value: originalVersion });
      }
    });
  });

  it("returns the required checks for a healthy data directory", async () => {
    await withTempDir(async (dir) => {
      const root = path.join(dir, "data");
      await ensureDataDirs(root);
      await chmod(root, 0o700);
      const port = await getFreePort();

      const report = await runDoctor({
        dataDir: root,
        env: { LARNESS_DATA_DIR: root, LARNESS_PORT: String(port) },
      });

      const ids = report.checks.map((check) => check.id);
      expect(ids).toEqual(
        expect.arrayContaining([
          "node",
          "data-dir",
          "data-dir-permissions",
          "config",
          "browser",
          "proxy",
          "port",
          "database",
          "migrations",
          "clock",
          "webauthn",
          "https",
        ]),
      );
      expect(report.checks.some((check) => check.status === "fail")).toBe(false);
    });
  });

  it("reports database and migration health after the first start", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const env = { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) };
      const running = await startServer({ env, logDestination: createLogSink().stream });

      try {
        const report = await runDoctor({ dataDir: dir, env });
        expect(report.checks.find((check) => check.id === "database")?.status).toBe("ok");
        expect(report.checks.find((check) => check.id === "migrations")?.status).toBe("ok");
      } finally {
        await running.shutdown("test");
      }
    });
  });

  it("fails the config check when config.json is invalid", async () => {
    await withTempDir(async (dir) => {
      await mkdir(path.join(dir, "data"), { recursive: true, mode: 0o700 });
      await writeConfig(path.join(dir, "data"), { server: { port: 70000 } });

      const report = await runDoctor({
        dataDir: path.join(dir, "data"),
        env: { LARNESS_PORT: String(await getFreePort()) },
      });

      expect(report.checks.find((check) => check.id === "config")?.status).toBe("fail");
    });
  });

  it("fails the port check when the port is taken and no server is running", async () => {
    await withTempDir(async (dir) => {
      const root = path.join(dir, "data");
      await ensureDataDirs(root);
      const port = await getFreePort();
      const blocker = await import("node:net").then(({ createServer }) => createServer());
      await new Promise<void>((resolve) => blocker.listen(port, "127.0.0.1", resolve));

      try {
        const report = await runDoctor({
          dataDir: root,
          env: { LARNESS_DATA_DIR: root, LARNESS_PORT: String(port) },
        });

        expect(report.checks.find((check) => check.id === "port")?.status).toBe("fail");
      } finally {
        await new Promise<void>((resolve, reject) =>
          blocker.close((error) => (error ? reject(error) : resolve())),
        );
      }
    });
  });
});
