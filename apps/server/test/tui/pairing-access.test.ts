import { PassThrough } from "node:stream";
import type { ReadStream, WriteStream } from "node:tty";
import { describe, expect, it, vi } from "vitest";
import {
  formatPairingRequests,
  PAIRING_PLAINTEXT_WARNING,
  type PairingItem,
  runPairingView,
} from "../../src/tui/pairing.js";
import { runResourcePage } from "../../src/tui/resource-pages.js";
import { TerminalInterrupted, TerminalSession } from "../../src/tui/terminal.js";

const LAN = "http://192.168.1.10:3210";
const A = "https://a.example.test";
const B = "https://b.example.test";

function item(overrides: Partial<PairingItem> = {}): PairingItem {
  return {
    requestId: "pair_access",
    shortCode: "123456",
    status: "pending",
    decision: null,
    clientLabel: "Test browser",
    clientOrigin: LAN,
    accessKind: "lan-http",
    currentExternalOrigin: null,
    bindingRevision: 0,
    userAgent: "fake",
    createdAt: 1,
    expiresAt: Date.now() + 600_000,
    trustAvailable: false,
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

describe("TUI pairing access confirmations", () => {
  it("shows plaintext warning for LAN HTTP and hides trust", async () => {
    const lan = item();
    const formatted = formatPairingRequests([lan]);
    expect(formatted).toContain(PAIRING_PLAINTEXT_WARNING);
    expect(formatted).toContain("不可用（该来源不支持始终允许）");
    expect(formatted).not.toContain("始终允许: 可用");

    const output: string[] = [];
    const approvals: unknown[] = [];
    const answers = ["123456", "a", "y"];
    await runPairingView({
      client: {
        request: async (method: string, params?: unknown) => {
          if (method === "pairing.list") return { requests: [lan] };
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
        requestId: lan.requestId,
        decision: "allow_once",
        accessConfirmation: {
          origin: LAN,
          accessKind: "lan-http",
          bindingRevision: 0,
        },
      },
    ]);
    expect(output.join("\n")).toContain(PAIRING_PLAINTEXT_WARNING);

    const refusedOutput: string[] = [];
    let refusedApprovals = 0;
    await runPairingView({
      client: {
        request: async (method: string) => {
          if (method === "pairing.list") return { requests: [{ ...lan, trustAvailable: true }] };
          refusedApprovals += 1;
          return { ok: true };
        },
      },
      out: (text) => refusedOutput.push(text),
      ask: async () => ["123456", "t"].shift() ?? "",
    });
    expect(refusedApprovals).toBe(0);
    expect(refusedOutput.join("\n")).toContain("不支持始终允许");
  });

  it("shows old and new origin impact and sends candidate confirmation for trust", async () => {
    const candidate = item({
      clientOrigin: B,
      accessKind: "https-candidate",
      currentExternalOrigin: A,
      bindingRevision: 2,
      trustAvailable: true,
    });
    const formatted = formatPairingRequests([candidate]);
    expect(formatted).toContain(`当前外部来源: ${A}`);
    expect(formatted).toContain(`新外部来源: ${B}`);
    expect(formatted).toContain("失效");

    const output: string[] = [];
    const prompts: string[] = [];
    const approvals: unknown[] = [];
    const answers = ["123456", "t", "y", ""];
    const client = {
      request: async (method: string, params?: unknown) => {
        if (method === "pairing.list") return { requests: [candidate] };
        approvals.push(params);
        return { code: "abcde12345", expiresAt: 0 };
      },
    };
    await runPairingView({
      client,
      out: (text) => output.push(text),
      ask: async (message) => {
        prompts.push(message);
        return answers.shift() ?? "";
      },
    });
    expect(approvals).toEqual([
      {
        requestId: candidate.requestId,
        decision: "trust",
        accessConfirmation: {
          origin: B,
          accessKind: "https-candidate",
          bindingRevision: 2,
        },
      },
    ]);
    const text = output.join("\n");
    expect(text).toContain(`当前外部来源: ${A}`);
    expect(text).toContain(`新外部来源: ${B}`);
    expect(prompts).toContain("确认批准该申请？(y/N): ");
  });

  it("requires explicit confirmation on resource pages, defaults to cancel, and sends confirmation payloads", async () => {
    const f = fixture();
    const candidate = item({
      requestId: "pair_candidate",
      clientOrigin: B,
      accessKind: "https-candidate",
      currentExternalOrigin: A,
      bindingRevision: 2,
      trustAvailable: true,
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
        decision: "allow_once",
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

  it("hides trust and shows the warning on LAN HTTP resource pages", async () => {
    const f = fixture();
    const lan = item({ trustAvailable: true });
    const approvals: unknown[] = [];
    const request = vi.fn(async (method: string, params?: unknown) => {
      if (method === "pairing.list") return { requests: [lan] };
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
      expect(f.latest()).toContain(PAIRING_PLAINTEXT_WARNING);
      expect(f.latest()).not.toContain("始终允许");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("批准确认"));
      expect(f.latest()).toContain("› 取消");
      expect(f.latest()).toContain(PAIRING_PLAINTEXT_WARNING);
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(approvals).toHaveLength(1));
      expect(approvals[0]).toEqual({
        requestId: lan.requestId,
        decision: "allow_once",
        accessConfirmation: {
          origin: LAN,
          accessKind: "lan-http",
          bindingRevision: 0,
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
});
