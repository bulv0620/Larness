export interface ShutdownCompletion {
  shutdown: Promise<unknown>;
  disconnect?: () => void;
  exit: (code: number) => void;
  onError?: () => void;
}

/**
 * Finishes the entry process after a graceful shutdown. The shutdown promise
 * only resolves after resources, the instance lock and the logger are done, so
 * exiting here does not wait for third-party handles that may keep the event
 * loop alive.
 */
export async function completeShutdown(options: ShutdownCompletion): Promise<void> {
  try {
    await options.shutdown;
  } catch {
    options.onError?.();
    options.disconnect?.();
    options.exit(1);
    return;
  }

  options.disconnect?.();
  options.exit(0);
}
