import { completeShutdown } from "./bootstrap/entry.js";
import { type RunningServer, startServer } from "./bootstrap/start.js";
import { receiveDevWebTarget } from "./dev-web/managed.js";

function finishShutdown(running: RunningServer, reason: string): Promise<void> {
  return completeShutdown({
    shutdown: running.shutdown(reason),
    disconnect: () => {
      if (process.connected) process.disconnect();
    },
    exit: (code) => process.exit(code),
    onError: () => console.error("[larness] shutdown failed"),
  });
}

async function main(): Promise<void> {
  const managedDev = process.argv.includes("--managed-dev-web");
  let running: RunningServer | null = null;
  let stopping: string | null = null;
  const abort = new AbortController();
  const stop = (signal: string) => {
    // Keep the handlers installed while shutdown is in progress. A second
    // SIGTERM (for example from a supervisor that kills after the connection
    // drops) must not fall back to the default action and abort the graceful
    // drain before the instance lock is released.
    if (stopping !== null) return;
    stopping = signal;
    abort.abort();
    if (running) void finishShutdown(running, signal);
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));
  // Windows has no graceful SIGTERM. The managed TUI asks this process to stop
  // over its IPC channel so locks, IPC endpoints and SQLite close cleanly.
  process.on("message", (message: unknown) => {
    if (typeof message === "object" && message !== null && "type" in message) {
      if ((message as { type?: unknown }).type === "larness.shutdown") stop("TUI shutdown");
    }
  });
  if (managedDev) process.once("disconnect", () => stop("parent disconnected"));
  const target = managedDev ? await receiveDevWebTarget(25_000, abort.signal) : undefined;
  abort.signal.throwIfAborted();
  running = await startServer(target ? { devWeb: target } : {});
  if (stopping) {
    await finishShutdown(running, stopping);
    return;
  }
  if (target) process.send?.({ type: "dev-web.attached", generation: target.generation });
}

try {
  await main();
} catch (error) {
  console.error(
    `[larness] failed to start: ${error instanceof Error ? error.message : "startup failed"}`,
  );
  process.exitCode = 1;
  if (process.connected) process.disconnect();
}
