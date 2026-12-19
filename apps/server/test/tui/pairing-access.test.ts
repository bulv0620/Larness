import { PassThrough } from "node:stream";
import type { ReadStream, WriteStream } from "node:tty";
import { describe, expect, it, vi } from "vitest";
import { formatPairingRequests, type PairingItem, runPairingView } from "../../src/tui/pairing.js";
import { runResourcePage } from "../../src/tui/resource-pages.js";
import { TerminalInterrupted, TerminalSession } from "../../src/tui/terminal.js";

const A = "https://a.example.test";
const B = "https://b.example.test";

function item(overrides: Partial<PairingItem> = {}): PairingItem {
  return {
    requestId: "pair_access",
    shortCode: "123456",
    status: "pending",
    clientLabel: "Test browser",
    clientOrigin: "http://localhost:3210",
    accessKind: "localhost",
    currentExternalOrigin: null,
    bindingRevision: 0,
    userAgent: "fake",
    createdAt: 1,
    expiresAt: Date.now() + 600_000,
    ...overrides,
  };
}

function fixture() {
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    isRaw: false,
    setRawMode(raw: boolean) {
      this.isRaw = raw;
      return this;
    },
  });
  const stdout = Object.assign(new PassThrough(), { isTTY: true, columns: 100, rows: 30 });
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

describe("TUI pairing registration views", () => {
  it("formats pending registration requests with candidate origin impact", () => {
    const candidate = item({
      clientOrigin: B,
      accessKind: "https-candidate",
      currentExternalOrigin: A,
      bindingRevision: 2,
    });
    const formatted = formatPairingRequests([candidate]);
    expect(formatted).toContain("123456");
    expect(formatted).toContain(`当前外部来源: ${A}`);
    expect(formatted).toContain(`新外部来源: ${B}`);
    expect(formatted).toContain("失效");
    expect(formatPairingRequests([])).toContain("无");
  });

  it("approves a registration request with its confirmation payload", async () => {
    const candidate = item({
      clientOrigin: B,
      accessKind: "https-candidate",
      currentExternalOrigin: A,
      bindingRevision: 2,
    });
    const output: string[] = [];
    const approvals: unknown[] = [];
    const answers = ["123456", "a", "y", ""];
    await runPairingView({
      client: {
        request: async (method: string, params?: unknown) => {
          if (method === "pairing.list") return { requests: [candidate] };
          if (method === "pairing.approve") {
            approvals.push(params);
            return { code: "abcde12345", expiresAt: 0 };
          }
          return { ok: true };
        },
      },
      out: (text) => output.push(text),
      ask: async () => answers.shift() ?? "",
    });
    expect(approvals).toEqual([
      {
        requestId: candidate.requestId,
        accessConfirmation: {
          origin: B,
          accessKind: "https-candidate",
          bindingRevision: 2,
        },
      },
    ]);
    expect(output.join("\n")).toContain(`当前外部来源: ${A}`);
    expect(output.join("\n")).toContain(`新外部来源: ${B}`);
    expect(output.join("\n")).toContain("ABCDE-12345");
  });

  it("denies a registration request only after confirmation", async () => {
    const target = item();
    const output: string[] = [];
    let denied = 0;
    const answers = ["123456", "d", "y"];
    await runPairingView({
      client: {
        request: async (method: string) => {
          if (method === "pairing.list") return { requests: [target] };
          if (method === "pairing.deny") {
            denied += 1;
            return { ok: true };
          }
          return { ok: true };
        },
      },
      out: (text) => output.push(text),
      ask: async () => answers.shift() ?? "",
    });
    expect(denied).toBe(1);
    expect(output.join("\n")).toContain("已拒绝注册申请");
  });

  it("does not submit on the removed trust choice or unknown short code", async () => {
    const output: string[] = [];
    const requests: string[] = [];
    const answers = ["123456", "t", ""];
    await runPairingView({
      client: {
        request: async (method: string) => {
          requests.push(method);
          if (method === "pairing.list") return { requests: [item()] };
          return { code: "abcde12345", expiresAt: 0 };
        },
      },
      out: (text) => output.push(text),
      ask: async () => answers.shift() ?? "",
    });
    expect(requests).toEqual(["pairing.list"]);
    expect(output.join("\n")).not.toContain("ABCDE-12345");
  });

  it("requires explicit confirmation on the resource page, defaults to cancel, and sends confirmation payloads", async () => {
    const f = fixture();
    const candidate = item({
      requestId: "pair_candidate",
      clientOrigin: B,
      accessKind: "https-candidate",
      currentExternalOrigin: A,
      bindingRevision: 2,
    });
    const approvals: unknown[] = [];
    const request = vi.fn(async (method: string, params?: unknown) => {
      if (method === "pairing.list") return { requests: [candidate] };
      if (method === "pairing.approve") {
        approvals.push(params);
        return { code: "abcde12345", expiresAt: Date.now() + 300_000 };
      }
      return { ok: true };
    });
    const run = runResourcePage("pairing", { terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("123456"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("配对操作"));
      expect(f.latest()).toContain("› 允许注册");
      expect(f.latest()).not.toContain("始终允许");
      expect(f.latest()).toContain(`当前外部来源: ${A}`);
      expect(f.latest()).toContain(`新外部来源: ${B}`);
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("批准确认"));
      expect(f.latest()).toContain("› 取消");
      expect(f.latest()).toContain(`来源：${B}`);
      expect(f.latest()).toContain("失效");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("配对操作"));
      expect(approvals).toEqual([]);

      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("批准确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(approvals).toHaveLength(1));
      expect(approvals[0]).toEqual({
        requestId: candidate.requestId,
        accessConfirmation: {
          origin: B,
          accessKind: "https-candidate",
          bindingRevision: 2,
        },
      });
      await vi.waitFor(() => expect(f.latest()).toContain("ABCDE-12345"));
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

  it("denies from the resource page only after a confirmed choice", async () => {
    const f = fixture();
    const target = item();
    const calls: Array<{ method: string; params: unknown }> = [];
    const request = vi.fn(async (method: string, params?: unknown) => {
      if (method === "pairing.list")
        return { requests: target.status === "pending" ? [target] : [] };
      calls.push({ method, params });
      if (method === "pairing.deny") return { ok: true };
      return { ok: true };
    });
    const run = runResourcePage("pairing", { terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("123456"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("配对操作"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(f.latest()).toContain("拒绝确认"));
      expect(f.latest()).toContain("› 取消");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("配对操作"));
      expect(calls).toEqual([]);

      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("拒绝确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]).toEqual({
        method: "pairing.deny",
        params: { requestId: target.requestId },
      });
      await vi.waitFor(() => expect(f.latest()).toContain("已拒绝注册申请"));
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
});
