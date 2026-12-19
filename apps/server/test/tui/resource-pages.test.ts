import { PassThrough } from "node:stream";
import type { ReadStream, WriteStream } from "node:tty";
import { describe, expect, it, vi } from "vitest";
import { IpcClientError } from "../../src/ipc/client.js";
import { runPairingPage } from "../../src/tui/resource-pages.js";
import { TerminalInterrupted, TerminalSession } from "../../src/tui/terminal.js";

function fixture() {
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    isRaw: false,
    setRawMode(raw: boolean) {
      this.isRaw = raw;
      return this;
    },
  });
  const stdout = Object.assign(new PassThrough(), { isTTY: true, columns: 80, rows: 24 });
  let output = "";
  stdout.on("data", (chunk) => {
    output += String(chunk);
  });
  const terminal = new TerminalSession({
    input: stdin as unknown as ReadStream,
    output: stdout as unknown as WriteStream,
    term: "xterm",
  });
  terminal.open();
  return {
    terminal,
    send: (key: string) => stdin.write(key),
    latest: () => output.split("\x1b[2J").at(-1) ?? "",
  };
}
const pair = {
  requestId: "pair_test",
  shortCode: "123456",
  status: "pending",
  clientLabel: "Test browser",
  clientOrigin: "http://localhost:3210",
  accessKind: "localhost",
  bindingRevision: 0,
  userAgent: "fake",
  createdAt: 1,
  expiresAt: Date.now() + 600_000,
};

describe("resource pages", () => {
  it("keeps actions reachable with a long origin and permits reading the context", async () => {
    const f = fixture();
    const request = vi.fn(async () => ({
      requests: [{ ...pair, clientOrigin: `https://example.test/${"long".repeat(500)}` }],
    }));
    const run = runPairingPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("123456"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("› 允许注册"));
      f.send("\x1b[H");
      await vi.waitFor(() => expect(f.latest()).toContain("https://example.test/"));
      f.send("\x1b[B");
      await vi.waitFor(() => expect(f.latest()).toContain("› 拒绝"));
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("待审批配对"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
      await run.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }
  });

  it("keeps the one-time code in its own page and never repeats a submitted approval", async () => {
    const f = fixture();
    let approved = false;
    let complete: (value: unknown) => void = () => undefined;
    const request = vi.fn(async (method: string) => {
      if (method === "pairing.list") return { requests: approved ? [] : [pair] };
      return new Promise((resolve) => {
        complete = resolve;
      });
    });
    const run = runPairingPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("123456"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("配对操作"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("批准确认"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("配对操作"));
      expect(request.mock.calls.filter(([m]) => m === "pairing.approve")).toHaveLength(0);
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("批准确认"));
      f.send("\x1b[B\r\r\r\x1b");
      await vi.waitFor(() =>
        expect(request).toHaveBeenCalledWith("pairing.approve", {
          requestId: pair.requestId,
          accessConfirmation: {
            origin: pair.clientOrigin,
            accessKind: pair.accessKind,
            bindingRevision: pair.bindingRevision,
          },
        }),
      );
      approved = true;
      complete({ code: "ABCDE12345", expiresAt: Date.now() + 300_000 });
      await vi.waitFor(() => expect(f.latest()).toContain("ABCDE-12345"));
      expect(f.latest()).not.toContain("Larness · 控制面板");
      expect(request.mock.calls.filter(([m]) => m === "pairing.approve")).toHaveLength(1);
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("待审批配对"));
      expect(f.latest()).not.toContain("ABCDE-12345");
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
      await run.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }
  });

  it("shows an uncertain write outcome on timeout and only reads state on refresh", async () => {
    const f = fixture();
    const request = vi.fn(async (method: string) => {
      if (method === "pairing.list") return { requests: [pair] };
      throw new IpcClientError("TIMEOUT", "secret exception detail");
    });
    const run = runPairingPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("123456"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("配对操作"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("批准确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(f.latest()).toContain("结果待确认"));
      expect(f.latest()).not.toContain("secret exception");
      f.send("r");
      await vi.waitFor(() =>
        expect(request.mock.calls.filter(([m]) => m === "pairing.list")).toHaveLength(2),
      );
      expect(request.mock.calls.filter(([m]) => m === "pairing.approve")).toHaveLength(1);
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
      await run.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }
  });

  it("allows leaving a pending read and ignores its late response", async () => {
    const f = fixture();
    let resolve: (value: unknown) => void = () => undefined;
    const run = runPairingPage({
      terminal: f.terminal,
      client: {
        request: () =>
          new Promise((done) => {
            resolve = done;
          }),
      },
    });
    f.send("\x1b");
    await run;
    f.terminal.render({ title: "控制面板", body: [], footer: "q 退出" });
    resolve({ requests: [pair] });
    await new Promise((done) => setImmediate(done));
    expect(f.latest()).toContain("控制面板");
    expect(f.latest()).not.toContain("123456");
    f.terminal.close();
  });
});
