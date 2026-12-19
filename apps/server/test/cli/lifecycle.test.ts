import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { inspectInstanceLock, isProcessAlive, lockFilePath } from "../../src/bootstrap/lock.js";
import { startServer } from "../../src/bootstrap/start.js";
import {
  type LifecycleIo,
  restartCommand,
  startCommand,
  stopCommand,
  tuiCommand,
} from "../../src/cli/lifecycle.js";
import { ipcTokenPath } from "../../src/ipc/address.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";

const fixture = fileURLToPath(new URL("../fixtures/daemon-server.mjs", import.meta.url));
const lingeringFixture = fileURLToPath(
  new URL("../fixtures/lingering-daemon.mjs", import.meta.url),
);

function makeIo(env: NodeJS.ProcessEnv) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const io: LifecycleIo = {
    env,
    stdout: (text) => stdout.push(text),
    stderr: (text) => stderr.push(text),
  };
  return { io, stdout: () => stdout.join(""), stderr: () => stderr.join("") };
}

async function waitFor(check: () => Promise<boolean>, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error("condition not met");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

async function stopFixture(dataDir: string): Promise<void> {
  const lock = await inspectInstanceLock(dataDir);
  const pid = lock?.record?.pid;
  if (pid !== undefined && isProcessAlive(pid)) {
    process.kill(pid, "SIGTERM");
    await waitFor(async () => !isProcessAlive(pid));
  }
}

async function prepareRoot(
  dir: string,
  source = fixture,
): Promise<{ root: string; webDist: string }> {
  const root = path.join(dir, "server-root");
  const webDist = path.join(dir, "web-dist");
  await mkdir(path.join(root, "dist"), { recursive: true });
  await mkdir(webDist, { recursive: true });
  await writeFile(path.join(root, "package.json"), '{"type":"module"}\n');
  await writeFile(path.join(root, "dist", "index.js"), await readFile(source, "utf8"));
  await writeFile(path.join(webDist, "index.html"), "<html></html>");
  return { root, webDist };
}

describe("start command", () => {
  const running: string[] = [];

  afterEach(async () => {
    for (const dir of running.splice(0)) await stopFixture(dir);
  });

  it("spawns a detached server and becomes idempotent", async () => {
    await withTempDir(async (dir) => {
      const { root, webDist } = await prepareRoot(dir);
      const port = await getFreePort();
      const env = { LARNESS_DATA_DIR: path.join(dir, "data"), LARNESS_PORT: String(port) };
      const io = makeIo(env);

      running.push(env.LARNESS_DATA_DIR);
      try {
        const first = await startCommand(io.io, { root, webDist, readyTimeoutMs: 5_000 });
        expect(first).toBe(0);
        expect(io.stdout()).toContain("server started");
        expect(io.stdout()).toContain(`listen 127.0.0.1:${port}`);
        expect(io.stdout()).toContain(`browser http://localhost:${port}`);
        expect(io.stdout()).toContain("access origins unavailable");
        expect(io.stdout()).toContain("daemon.log");

        const lock = await inspectInstanceLock(env.LARNESS_DATA_DIR);
        expect(lock?.alive).toBe(true);
        expect(lock?.record).toMatchObject({ mode: "background" });

        const secondIo = makeIo(env);
        const second = await startCommand(secondIo.io, { root, webDist, readyTimeoutMs: 5_000 });
        expect(second).toBe(0);
        expect(secondIo.stdout()).toContain("already running");
        expect(secondIo.stdout()).toContain(`listen 127.0.0.1:${port}`);
        expect(secondIo.stdout()).toContain(`browser http://localhost:${port}`);
        expect(secondIo.stdout()).toContain("access origins unavailable");
      } finally {
        // Stop the daemon before the temp dir is removed: Windows cannot delete a live
        // process working directory, so the cleanup would block until the test times out.
        await stopFixture(env.LARNESS_DATA_DIR);
      }
    });
  });

  it("refuses to start without a built server", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const io = makeIo({
        LARNESS_DATA_DIR: path.join(dir, "data"),
        LARNESS_PORT: String(port),
      });
      expect(await startCommand(io.io, { root: path.join(dir, "empty") })).toBe(1);
      expect(io.stderr()).toContain("pnpm build");
    });
  });
});

describe("stop command", () => {
  it("stops a real server over IPC and releases the lock", async () => {
    await withTempDir(async (dir) => {
      const port = await getFreePort();
      const env = { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port) };
      const server = await startServer({ env, logDestination: createLogSink().stream });

      try {
        const io = makeIo(env);
        expect(await stopCommand(io.io)).toBe(0);
        expect(io.stdout()).toContain("management server stopped");
        expect(io.stdout()).toContain("PM2 services");
        expect(io.stdout()).toContain("larness pm2 list");
        expect(await inspectInstanceLock(dir)).toBeNull();
        await expect(readFile(ipcTokenPath(dir), "utf8")).rejects.toThrow();
      } finally {
        await server.shutdown("test").catch(() => undefined);
      }
    });
  });

  it("waits for the released process to exit before reporting success", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        lockFilePath(dir),
        `${JSON.stringify({ pid: process.pid, startedAt: Date.now(), version: "test" })}\n`,
        { mode: 0o600 },
      );
      const io = makeIo({ LARNESS_DATA_DIR: dir });
      let aliveChecks = 0;

      const result = await stopCommand(io.io, {
        requestShutdown: async () => {
          await rm(lockFilePath(dir), { force: true });
          return true;
        },
        isAlive: () => {
          aliveChecks += 1;
          return aliveChecks < 3;
        },
        selfPid: -1,
        stopTimeoutMs: 2_000,
      });

      expect(result).toBe(0);
      expect(io.stdout()).toContain("management server stopped");
      expect(aliveChecks).toBeGreaterThanOrEqual(3);
    });
  });

  it("force-terminates a process that outlives the graceful exit", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        lockFilePath(dir),
        `${JSON.stringify({ pid: process.pid, startedAt: Date.now(), version: "test" })}\n`,
        { mode: 0o600 },
      );
      const io = makeIo({ LARNESS_DATA_DIR: dir });
      let alive = true;
      const terminate = vi.fn(() => {
        alive = false;
      });

      const result = await stopCommand(io.io, {
        requestShutdown: async () => {
          await rm(lockFilePath(dir), { force: true });
          return true;
        },
        isAlive: () => alive,
        terminate,
        selfPid: -1,
        stopTimeoutMs: 500,
        exitGraceMs: 50,
        killTimeoutMs: 500,
      });

      expect(result).toBe(0);
      expect(terminate).toHaveBeenCalledWith(process.pid);
      expect(io.stdout()).toContain("management server stopped");
      expect(io.stderr()).toContain(`pid ${process.pid}`);
      expect(io.stderr()).toContain("terminated");
    });
  });

  it("fails when the process survives forced termination", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        lockFilePath(dir),
        `${JSON.stringify({ pid: process.pid, startedAt: Date.now(), version: "test" })}\n`,
        { mode: 0o600 },
      );
      const io = makeIo({ LARNESS_DATA_DIR: dir });
      const terminate = vi.fn();

      const result = await stopCommand(io.io, {
        requestShutdown: async () => {
          await rm(lockFilePath(dir), { force: true });
          return true;
        },
        isAlive: () => true,
        terminate,
        selfPid: -1,
        stopTimeoutMs: 500,
        exitGraceMs: 50,
        killTimeoutMs: 100,
      });

      expect(result).toBe(1);
      expect(terminate).toHaveBeenCalledWith(process.pid);
      expect(io.stdout()).not.toContain("management server stopped");
      expect(io.stderr()).toContain(String(process.pid));
      expect(io.stderr()).toContain("still running after forced termination");
    });
  });

  it("does not force-terminate while the lock is still held", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        lockFilePath(dir),
        `${JSON.stringify({ pid: process.pid, startedAt: Date.now(), version: "test" })}\n`,
        { mode: 0o600 },
      );
      const io = makeIo({ LARNESS_DATA_DIR: dir });
      const terminate = vi.fn();

      const result = await stopCommand(io.io, {
        requestShutdown: async () => true,
        isAlive: () => true,
        terminate,
        selfPid: -1,
        stopTimeoutMs: 100,
      });

      expect(result).toBe(1);
      expect(terminate).not.toHaveBeenCalled();
      expect(io.stderr()).toContain("did not stop within");
    });
  });

  it("force-terminates a real server that releases the lock but keeps running", async () => {
    await withTempDir(async (dir) => {
      const { root, webDist } = await prepareRoot(dir, lingeringFixture);
      const port = await getFreePort();
      const dataDir = path.join(dir, "data");
      const env = { LARNESS_DATA_DIR: dataDir, LARNESS_PORT: String(port) };
      let pid: number | undefined;

      try {
        const startIo = makeIo(env);
        expect(await startCommand(startIo.io, { root, webDist, readyTimeoutMs: 5_000 })).toBe(0);

        const lock = await inspectInstanceLock(dataDir);
        pid = lock?.record?.pid;
        expect(typeof pid).toBe("number");

        const io = makeIo(env);
        const result = await stopCommand(io.io, {
          stopTimeoutMs: 5_000,
          exitGraceMs: 100,
          killTimeoutMs: 2_000,
        });

        expect(result).toBe(0);
        expect(io.stdout()).toContain("management server stopped");
        expect(io.stderr()).toContain(`pid ${pid}`);
        expect(io.stderr()).toContain("terminated");
        await waitFor(async () => pid === undefined || !isProcessAlive(pid));

        // Windows cannot rename a directory that is another process's CWD.
        const renamed = `${root}-renamed`;
        await rename(root, renamed);
        await rename(renamed, root);
      } finally {
        const lingeringPid = pid;
        if (lingeringPid !== undefined && isProcessAlive(lingeringPid)) {
          process.kill(lingeringPid, "SIGKILL");
          await waitFor(async () => !isProcessAlive(lingeringPid)).catch(() => undefined);
        }
      }
    });
  });

  it("is idempotent when nothing is running", async () => {
    await withTempDir(async (dir) => {
      const io = makeIo({ LARNESS_DATA_DIR: dir });
      expect(await stopCommand(io.io)).toBe(0);
      expect(io.stdout()).toContain("not running");
    });
  });

  it("treats a stale lock as not running", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        lockFilePath(dir),
        `${JSON.stringify({ pid: 2_147_483_647, startedAt: 1, version: "dead" })}\n`,
        { mode: 0o600 },
      );
      const io = makeIo({ LARNESS_DATA_DIR: dir });
      expect(await stopCommand(io.io)).toBe(0);
      expect(io.stdout()).toContain("stale lock");
    });
  });

  it("refuses to guess when IPC is unreachable and leaves the lock", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        lockFilePath(dir),
        `${JSON.stringify({ pid: process.pid, startedAt: Date.now(), version: "test" })}\n`,
        { mode: 0o600 },
      );
      const io = makeIo({ LARNESS_DATA_DIR: dir });
      expect(await stopCommand(io.io)).toBe(1);
      expect(io.stderr()).toContain("IPC endpoint is unreachable");
      expect(await inspectInstanceLock(dir)).not.toBeNull();
    });
  });
});

describe("restart and tui guards", () => {
  it("refuses to restart a foreground dev instance", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        lockFilePath(dir),
        `${JSON.stringify({
          pid: process.pid,
          startedAt: Date.now(),
          version: "test",
          mode: "foreground",
          dev: true,
        })}\n`,
        { mode: 0o600 },
      );
      const io = makeIo({ LARNESS_DATA_DIR: dir });
      expect(await restartCommand(io.io)).toBe(1);
      expect(io.stderr()).toContain("pnpm dev");
    });
  });

  it("requires a TTY for the TUI", async () => {
    const io = makeIo({});
    expect(await tuiCommand(io.io)).toBe(1);
    expect(io.stderr()).toContain("interactive terminal");
  });
});
