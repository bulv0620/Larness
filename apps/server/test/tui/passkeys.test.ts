import { PassThrough } from "node:stream";
import type { ReadStream, WriteStream } from "node:tty";
import { describe, expect, it, vi } from "vitest";
import { IpcClientError } from "../../src/ipc/client.js";
import { runPasskeysPage } from "../../src/tui/passkeys.js";
import { TerminalInterrupted, TerminalSession } from "../../src/tui/terminal.js";

function fixture(columns = 100, rows = 30) {
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    isRaw: false,
    setRawMode(raw: boolean) {
      this.isRaw = raw;
      return this;
    },
  });
  const stdout = Object.assign(new PassThrough(), { isTTY: true, columns, rows });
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

const A = "https://a.example.test";

function credential(overrides: Partial<FixtureCredential> = {}): FixtureCredential {
  return {
    id: "cred_aaaa1111-1111-1111-1111-111111111111",
    rpId: A,
    type: "passkey",
    backupEligible: true,
    backupState: false,
    createdAt: Date.parse("2026-12-01T10:00:00.000Z"),
    lastUsedAt: Date.parse("2026-12-19T08:30:00.000Z"),
    revokedAt: null,
    activeSessionCount: 2,
    ...overrides,
  };
}

interface FixtureCredential {
  id: string;
  rpId: string;
  type: string;
  backupEligible: boolean;
  backupState: boolean;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
  activeSessionCount: number;
}

interface FixtureDevice {
  id: string;
  label: string;
  createdAt: number;
  lastSeenAt: number | null;
  revokedAt: number | null;
  credentials: FixtureCredential[];
}

function devicesResponse(): { devices: FixtureDevice[] } {
  return {
    devices: [
      {
        id: "dev_aaaa1111-1111-1111-1111-111111111111",
        label: "MacBook",
        createdAt: Date.parse("2026-12-01T10:00:00.000Z"),
        lastSeenAt: Date.parse("2026-12-19T08:30:00.000Z"),
        revokedAt: null,
        credentials: [credential()],
      },
      {
        id: "dev_bbbb2222-2222-2222-2222-222222222222",
        label: "MacBook",
        createdAt: Date.parse("2026-12-02T10:00:00.000Z"),
        lastSeenAt: null,
        revokedAt: null,
        credentials: [
          credential({
            id: "cred_aaaa2222-2222-2222-2222-222222222222",
            createdAt: Date.parse("2026-12-02T10:00:00.000Z"),
            lastUsedAt: null,
            activeSessionCount: 0,
          }),
        ],
      },
    ],
  };
}

describe("TUI Passkey management", () => {
  it("shows an empty state and distinguishes same-name credentials by marker", async () => {
    const empty = fixture();
    const emptyRun = runPasskeysPage({
      terminal: empty.terminal,
      client: { request: vi.fn(async () => ({ devices: [] })) },
    });
    try {
      await vi.waitFor(() => expect(empty.latest()).toContain("暂无已登记的 Passkey"));
      empty.send("\x1b");
      await emptyRun;
    } finally {
      empty.terminal.close();
    }

    const f = fixture();
    const run = runPasskeysPage({
      terminal: f.terminal,
      client: { request: vi.fn(async () => devicesResponse()) },
    });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("cred_aaaa1"));
      expect(f.latest()).toContain("cred_aaaa2");
      expect(f.latest()).toContain(`${A} · 有效 · 会话 2`);
      expect(f.latest()).toContain(`${A} · 有效 · 会话 0`);
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("refreshes by stable credential id even when order changes", async () => {
    const f = fixture();
    let calls = 0;
    const request = vi.fn(async () => {
      calls += 1;
      const response = devicesResponse();
      if (calls > 1) response.devices.reverse();
      return response;
    });
    const run = runPasskeysPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("cred_aaaa1"));
      f.send("\x1b[B");
      await vi.waitFor(() => expect(f.latest()).toContain("› cred_aaaa2"));
      f.send("r");
      await vi.waitFor(() => expect(calls).toBe(2));
      await vi.waitFor(() => expect(f.latest()).toContain("› cred_aaaa2"));
      expect(f.latest()).toContain("cred_aaaa1");
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("shows details, defaults to cancel, and revokes only the selected credential once", async () => {
    const f = fixture();
    const calls: Array<{ method: string; params: unknown }> = [];
    let revoked = false;
    const request = vi.fn(async (method: string, params?: unknown) => {
      calls.push({ method, params });
      if (method === "devices.list") {
        const response = devicesResponse();
        if (revoked) {
          response.devices[0].revokedAt = 5000;
          response.devices[0].credentials[0].revokedAt = 5000;
          response.devices[0].credentials[0].activeSessionCount = 0;
        }
        return response;
      }
      if (method === "devices.revoke") {
        revoked = true;
        return { ok: true, revokedCredentials: 1, revokedSessions: 2 };
      }
      throw new Error(`unexpected ${method}`);
    });
    const run = runPasskeysPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("cred_aaaa1"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 详情"));
      expect(f.latest()).toContain("凭据标识：cred_aaaa1");
      expect(f.latest()).toContain(`域名：${A}`);
      expect(f.latest()).toContain("状态：有效");
      expect(f.latest()).toContain("注册时间：");
      expect(f.latest()).toContain("最近使用：");
      expect(f.latest()).toContain("有效登录会话数：2");
      expect(f.latest()).toContain("撤销后无法再使用这枚 Passkey 登录");
      expect(f.latest()).toContain("不会从系统密码管理器删除条目");
      expect(f.latest()).not.toContain("最后一枚");

      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("撤销 Passkey 确认"));
      expect(f.latest()).toContain(`目标：${A} · cred_aaaa1`);
      expect(f.latest()).toContain("受影响有效会话：2");
      expect(f.latest()).toContain("› 取消");
      expect(f.latest()).not.toContain("› 确认撤销");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 详情"));
      expect(calls.filter((call) => call.method === "devices.revoke")).toHaveLength(0);

      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("撤销 Passkey 确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() =>
        expect(calls.filter((call) => call.method === "devices.revoke")).toHaveLength(1),
      );
      expect(calls.find((call) => call.method === "devices.revoke")?.params).toEqual({
        deviceId: "dev_aaaa1111-1111-1111-1111-111111111111",
        credentialId: "cred_aaaa1111-1111-1111-1111-111111111111",
      });
      await vi.waitFor(() => expect(f.latest()).toContain("状态：已撤销"));
      expect(f.latest()).toContain("已撤销 Passkey cred_aaaa1");
      expect(f.latest()).toContain("只读");
      f.send("\r");
      await new Promise((done) => setTimeout(done, 20));
      expect(calls.filter((call) => call.method === "devices.revoke")).toHaveLength(1);
      expect(f.latest()).not.toContain("撤销 Passkey 确认");
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 管理"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
      await run.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }
  });

  it("warns when the last active credential is revoked without blocking confirmation", async () => {
    const f = fixture();
    const single = devicesResponse();
    single.devices = [single.devices[0]];
    let revoked = false;
    const calls: Array<{ method: string; params: unknown }> = [];
    const request = vi.fn(async (method: string, params?: unknown) => {
      calls.push({ method, params });
      if (method === "devices.list") {
        if (revoked) {
          single.devices[0].revokedAt = 5000;
          single.devices[0].credentials[0].revokedAt = 5000;
          single.devices[0].credentials[0].activeSessionCount = 0;
        }
        return single;
      }
      revoked = true;
      return { ok: true, revokedCredentials: 1, revokedSessions: 2 };
    });
    const run = runPasskeysPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("cred_aaa"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 详情"));
      expect(f.latest()).toContain("最后一枚");
      expect(f.latest()).toContain("重新申请注册");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("撤销 Passkey 确认"));
      expect(f.latest()).toContain("最后一枚");
      f.send("\x1b[B\r");
      await vi.waitFor(() =>
        expect(calls.filter((call) => call.method === "devices.revoke")).toHaveLength(1),
      );
      await vi.waitFor(() => expect(f.latest()).toContain("已撤销 Passkey"));
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 管理"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("shows revoked credentials read-only", async () => {
    const f = fixture();
    const response = devicesResponse();
    response.devices = [response.devices[0]];
    response.devices[0].revokedAt = 5000;
    response.devices[0].credentials[0].revokedAt = 5000;
    response.devices[0].credentials[0].activeSessionCount = 0;
    const request = vi.fn(async () => response);
    const run = runPasskeysPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("cred_aaa"));
      expect(f.latest()).toContain(`${A} · 已撤销 · 会话 0`);
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 详情"));
      expect(f.latest()).toContain("状态：已撤销");
      expect(f.latest()).toContain("只读");
      f.send("\r");
      await new Promise((done) => setTimeout(done, 20));
      expect(f.latest()).not.toContain("撤销 Passkey 确认");
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 管理"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("treats timeouts as uncertain and refreshes on request", async () => {
    const f = fixture();
    const calls: string[] = [];
    let listCalls = 0;
    const request = vi.fn(async (method: string) => {
      calls.push(method);
      if (method === "devices.list") {
        listCalls += 1;
        const response = devicesResponse();
        if (listCalls > 1) {
          response.devices[0].credentials[0].revokedAt = 5000;
          response.devices[0].credentials[0].activeSessionCount = 0;
        }
        return response;
      }
      if (method === "devices.revoke") throw new IpcClientError("TIMEOUT", "timed out");
      throw new Error(`unexpected ${method}`);
    });
    const run = runPasskeysPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("cred_aaaa1"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 详情"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("撤销 Passkey 确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(f.latest()).toContain("结果待确认"));
      expect(calls.filter((method) => method === "devices.revoke")).toHaveLength(1);
      f.send("\r\r");
      await new Promise((done) => setTimeout(done, 20));
      expect(calls.filter((method) => method === "devices.revoke")).toHaveLength(1);
      f.send("r");
      await vi.waitFor(() => expect(listCalls).toBe(2));
      await vi.waitFor(() => expect(f.latest()).toContain("状态：已撤销"));
      expect(f.latest()).not.toContain("结果待确认");
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 管理"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("handles another panel winning the race without moving the action to the next item", async () => {
    const f = fixture();
    let listCalls = 0;
    const request = vi.fn(async (method: string) => {
      if (method === "devices.list") {
        listCalls += 1;
        const response = devicesResponse();
        if (listCalls > 1) {
          response.devices[0].revokedAt = 5000;
          response.devices[0].credentials[0].revokedAt = 5000;
          response.devices[0].credentials[0].activeSessionCount = 0;
        }
        return response;
      }
      if (method === "devices.revoke") throw new IpcClientError("CONFLICT", "already revoked");
      throw new Error(`unexpected ${method}`);
    });
    const run = runPasskeysPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("cred_aaaa1"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 详情"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("撤销 Passkey 确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(f.latest()).toContain("CONFLICT"));
      await vi.waitFor(() => expect(listCalls).toBe(2));
      await vi.waitFor(() => expect(f.latest()).toContain("状态：已撤销"));
      expect(f.latest()).not.toContain("撤销 Passkey 确认");
      expect(f.latest()).toContain("CONFLICT");
      f.send("\r");
      await new Promise((done) => setTimeout(done, 20));
      expect(f.latest()).not.toContain("撤销 Passkey 确认");
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 管理"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("keeps long details scrollable on narrow terminals", async () => {
    const f = fixture(80, 24);
    const long = `https://${"a".repeat(180)}.example.test`;
    const request = vi.fn(async () => ({
      devices: [
        {
          id: "dev_long",
          label: "MacBook",
          createdAt: 1,
          lastSeenAt: null,
          revokedAt: null,
          credentials: [
            credential({
              id: "cred_long_1234",
              rpId: long,
              createdAt: 1,
              lastUsedAt: null,
            }),
          ],
        },
      ],
    }));
    const run = runPasskeysPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("cred_lon"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 详情"));
      f.send("\x1b[F");
      await vi.waitFor(() => expect(f.latest()).toContain("不会从系统密码管理器删除条目"));
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("Passkey 管理"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });
});
