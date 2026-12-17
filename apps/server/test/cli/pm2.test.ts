import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseArgs, UsageError } from "../../src/cli/args.js";
import { runCli } from "../../src/cli/program.js";
import { openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { LeaseManager } from "../../src/modules/locks/lease.js";
import { settleWriteBarriers } from "../../src/modules/locks/settlement.js";
import { PM2_VERSION, Pm2Adapter } from "../../src/modules/service-ops/pm2.js";
import { withTempDir } from "../helpers.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function fixture(dir: string, version = PM2_VERSION) {
  const root = process.platform === "win32" ? dir : path.join(dir, "lib");
  const pkg = path.join(root, "node_modules", "pm2");
  await mkdir(path.join(pkg, "bin"), { recursive: true });
  await writeFile(path.join(pkg, "package.json"), JSON.stringify({ name: "pm2", version }));
  await writeFile(
    path.join(pkg, "bin", "pm2"),
    `
    require("node:fs").writeFileSync("call.json", JSON.stringify({
      args: process.argv.slice(2), home: process.env.PM2_HOME,
      socket: process.env.PM2_DAEMON_RPC_PORT, secret: process.env.LARNESS_TEST_SECRET
    }));
    if (process.argv[2] === "logs") process.exitCode = 7;
  `,
  );
  return {
    env: { LARNESS_DATA_DIR: dir, LARNESS_PM2_PREFIX: dir },
    stdout: vi.fn(),
    stderr: vi.fn(),
  };
}

const app = {
  id: 0,
  name: "api",
  entry: "server.js",
  cwd: "work",
  log: "out",
  interpreter: "node",
  status: "online",
};

describe("local PM2 console", () => {
  it("explains the command without contacting PM2", async () => {
    const io = { env: {}, stdout: vi.fn(), stderr: vi.fn() };
    for (const args of [[], ["pm2"], ["pm2", "--help"]]) {
      expect(await runCli(args, io)).toBe(0);
      expect(io.stdout).toHaveBeenLastCalledWith(expect.stringContaining("larness pm2"));
    }
  });

  it.each([
    "delete all",
    "stop",
    "restart -1",
    "stop 1;ls",
    "restart 0 --update-env",
    "logs --raw",
    "list extra",
  ])("rejects %s", (text) => {
    expect(() => parseArgs(["pm2", ...text.split(" ")])).toThrow(UsageError);
  });

  it("does not install or run an incompatible PM2", () =>
    withTempDir(async (dir) => {
      const io = await fixture(dir, "0.0.1");
      expect(await runCli(["pm2", "list"], io)).toBe(1);
      expect(io.stderr).toHaveBeenCalledWith(expect.stringContaining(PM2_VERSION));
    }));

  it("does not start a missing daemon or fall back to another home", () =>
    withTempDir(async (dir) => {
      const io = await fixture(dir);
      expect(await runCli(["pm2", "list"], io)).toBe(3);
      await expect(readFile(path.join(dir, "call.json"))).rejects.toMatchObject({ code: "ENOENT" });
    }));

  it("rejects a live endpoint belonging to another PM2 home or PID", () =>
    withTempDir(async (dir) => {
      const io = await fixture(dir);
      const pkg = path.join(
        process.platform === "win32" ? dir : path.join(dir, "lib"),
        "node_modules",
        "pm2",
      );
      await mkdir(path.join(dir, "pm2"));
      await mkdir(path.join(pkg, "lib"));
      vi.spyOn(Pm2Adapter.prototype, "daemonPid").mockResolvedValue(42);
      for (const [pid, home] of [
        [42, dir],
        [41, path.join(dir, "pm2")],
        [42, path.join(dir, "pm2")],
      ]) {
        await writeFile(
          path.join(pkg, "lib", "Client.js"),
          `
          module.exports = class {
            launchRPC(cb) { cb(); }
            executeRemote(method, args, cb) {
              cb(null, ${JSON.stringify({ pid, pm2_version: PM2_VERSION, env: { PM2_HOME: home } })});
            }
          };
        `,
        );
        expect(await runCli(["pm2", "list"], io)).toBe(pid === 42 && home !== dir ? 0 : 3);
      }
    }));

  it.each(["startup", "force"] as const)("keeps a live offline PM2 lease during %s", (mode) =>
    withTempDir(async (dir) => {
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db);
        const leases = new LeaseManager({ db: opened.db });
        const handle = leases.acquireService({
          serviceId: "pm2:0",
          owner: `pm2-cli:${process.pid}`,
          executionId: "fixture",
          ttlMs: 60_000,
        });
        expect(handle).not.toBeNull();
        await settleWriteBarriers({ db: opened.db, mode });
        expect(leases.get("service", "pm2:0")).toEqual(handle);
      } finally {
        opened.close();
      }
    }),
  );

  it("runs only the verified entry with the private home and propagates exit codes", () =>
    withTempDir(async (dir) => {
      const io = await fixture(dir);
      vi.spyOn(Pm2Adapter.prototype, "verifiedDaemonPid").mockResolvedValue(42);
      vi.stubEnv("PM2_HOME", dir);
      vi.stubEnv("PM2_DAEMON_RPC_PORT", "outside");
      vi.stubEnv("LARNESS_TEST_SECRET", "fixture");
      for (const action of ["list", "logs", "monit"]) {
        expect(await runCli(["pm2", action], io)).toBe(action === "logs" ? 7 : 0);
        expect(JSON.parse(await readFile(path.join(dir, "call.json"), "utf8"))).toEqual({
          args: [action],
          home: path.join(dir, "pm2"),
        });
      }
    }));

  it("locks, audits and rechecks stop all and restart by id without a server", () =>
    withTempDir(async (dir) => {
      const io = await fixture(dir);
      vi.spyOn(Pm2Adapter.prototype, "verifiedDaemonPid").mockResolvedValue(42);
      const list = vi.spyOn(Pm2Adapter.prototype, "list").mockResolvedValue([app]);
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db);
        const leases = new LeaseManager({ db: opened.db });
        const held = leases.acquireService({
          serviceId: "pm2:0",
          owner: "fixture",
          executionId: "fixture",
          ttlMs: 60000,
        });
        if (!held) throw new Error("failed to lock fixture");
        expect(await runCli(["pm2", "stop", "all"], io)).toBe(1);
        leases.release(held);
        list.mockResolvedValueOnce([app]).mockResolvedValueOnce([{ ...app, name: "changed" }]);
        expect(await runCli(["pm2", "restart", "0"], io)).toBe(1);
        expect(await runCli(["pm2", "stop", "9"], io)).toBe(1);
        await expect(readFile(path.join(dir, "call.json"))).rejects.toMatchObject({
          code: "ENOENT",
        });
        for (const args of [
          ["stop", "all"],
          ["restart", "0"],
        ]) {
          expect(await runCli(["pm2", ...args], io)).toBe(0);
          expect(JSON.parse(await readFile(path.join(dir, "call.json"), "utf8")).args).toEqual(
            args,
          );
          expect(leases.get("service", "pm2:0")).toBeNull();
        }
        expect(
          listRecentAudit(opened.db).filter((row) => row.action === "pm2.cli.completed"),
        ).toHaveLength(2);
      } finally {
        opened.close();
      }
    }));
});
