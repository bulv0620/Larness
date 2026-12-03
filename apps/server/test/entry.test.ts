import { describe, expect, it, vi } from "vitest";
import { completeShutdown } from "../src/bootstrap/entry.js";

describe("completeShutdown", () => {
  it("disconnects and exits 0 after shutdown resolves", async () => {
    const order: string[] = [];
    const exit = vi.fn((code: number) => order.push(`exit:${code}`));
    const disconnect = vi.fn(() => order.push("disconnect"));

    await completeShutdown({
      shutdown: Promise.resolve(),
      disconnect,
      exit,
      onError: vi.fn(),
    });

    expect(exit).toHaveBeenCalledWith(0);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["disconnect", "exit:0"]);
  });

  it("disconnects and exits 1 when shutdown rejects", async () => {
    const exit = vi.fn();
    const disconnect = vi.fn();
    const onError = vi.fn();

    await completeShutdown({
      shutdown: Promise.reject(new Error("close failed")),
      disconnect,
      exit,
      onError,
    });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
  });
});
