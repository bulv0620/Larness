import { PassThrough } from "node:stream";
import type { ReadStream, WriteStream } from "node:tty";
import { describe, expect, it, vi } from "vitest";
import { IpcClientError } from "../../src/ipc/client.js";
import { runSessionsPage } from "../../src/tui/sessions.js";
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

function session(overrides: Record<string, unknown> = {}) {
  return {
    id: "bs_aaaa1111-1111-1111-1111-111111111111",
    deviceId: "dev_aaaa1111-1111-1111-1111-111111111111",
    kind: "passkey",
    origin: A,
    browser: "Chrome 141",
    system: "macOS",
    credentialId: "cred_aaaa1111-1111-1111-1111-111111111111",
    status: "active",
    createdAt: Date.parse("2026-12-19T08:00:00.000Z"),
    lastSeenAt: Date.parse("2026-12-19T08:10:00.000Z"),
    expiresAt: Date.parse("2026-12-19T20:00:00.000Z"),
    revokedAt: null,
    ...overrides,
  };
}

function sessionsResponse() {
  return {
    sessions: [
      session(),
      session({
        id: "bs_aaaa2222-2222-2222-2222-222222222222",
        browser: "Chrome 141",
        system: "macOS",
        createdAt: Date.parse("2026-12-19T09:00:00.000Z"),
        lastSeenAt: Date.parse("2026-12-19T09:05:00.000Z"),
      }),
    ],
  };
}

describe("TUI login session management", () => {
  it("shows an empty state and distinguishes same-name sessions", async () => {
    const empty = fixture();
    const emptyRun = runSessionsPage({
      terminal: empty.terminal,
      client: { request: vi.fn(async () => ({ sessions: [] })) },
    });
    try {
      await vi.waitFor(() => expect(empty.latest()).toContain("暂无有效登录会话"));
      empty.send("\x1b");
      await emptyRun;
    } finally {
      empty.terminal.close();
    }

    const f = fixture();
    const run = runSessionsPage({
      terminal: f.terminal,
      client: { request: vi.fn(async () => sessionsResponse()) },
    });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("bs_aaaa1"));
      expect(f.latest()).toContain("bs_aaaa2");
      expect(f.latest()).toContain(`${A} · Chrome 141 / macOS`);
      expect(f.latest()).toContain("cred_aaa");
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("shows unknown historical fields and keeps selection by id on refresh", async () => {
    const f = fixture();
    let calls = 0;
    const request = vi.fn(async () => {
      calls += 1;
      const response = {
        sessions: [
          session({
            id: "bs_aaaa1111-1111-1111-1111-111111111111",
            origin: null,
            browser: null,
            system: null,
            credentialId: null,
          }),
          session({
            id: "bs_aaaa2222-2222-2222-2222-222222222222",
            origin: A,
            browser: "Firefox 142",
            system: "Linux",
          }),
        ],
      };
      if (calls > 1) response.sessions.reverse();
      return response;
    });
    const run = runSessionsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("bs_aaaa1"));
      expect(f.latest()).toContain("未知来源");
      expect(f.latest()).toContain("未知浏览器");
      expect(f.latest()).toContain("关联凭据未知");
      f.send("\x1b[B");
      await vi.waitFor(() => expect(f.latest()).toContain("› bs_aaaa2"));
      f.send("r");
      await vi.waitFor(() => expect(calls).toBe(2));
      await vi.waitFor(() => expect(f.latest()).toContain("› bs_aaaa2"));
      expect(f.latest()).toContain("未知来源");
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("shows details, defaults to cancel, and revokes only the selected session once", async () => {
    const f = fixture();
    const calls: Array<{ method: string; params: unknown }> = [];
    let revoked = false;
    const request = vi.fn(async (method: string, params?: unknown) => {
      calls.push({ method, params });
      if (method === "sessions.list") {
        const response = sessionsResponse();
        if (revoked) response.sessions.shift();
        return response;
      }
      if (method === "sessions.revoke") {
        revoked = true;
        return { ok: true };
      }
      throw new Error(`unexpected ${method}`);
    });
    const run = runSessionsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("bs_aaaa1"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
      expect(f.latest()).toContain("会话标识：bs_aaaa1");
      expect(f.latest()).toContain(`访问来源：${A}`);
      expect(f.latest()).toContain("浏览器：Chrome 141");
      expect(f.latest()).toContain("系统：macOS");
      expect(f.latest()).toContain("关联 Passkey：cred_aaa");
      expect(f.latest()).toContain("状态：有效");
      expect(f.latest()).toContain("登录时间：");
      expect(f.latest()).toContain("最近活动：");
      expect(f.latest()).toContain("有效期至：");
      expect(f.latest()).toContain("仅踢出所选浏览器会话");
      expect(f.latest()).toContain("仍可用原 Passkey 重新登录");

      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("踢出会话确认"));
      expect(f.latest()).toContain(`目标：${A} · bs_aaaa1`);
      expect(f.latest()).toContain("仅影响所选会话");
      expect(f.latest()).toContain("› 取消");
      expect(f.latest()).not.toContain("› 确认踢出");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
      expect(calls.filter((call) => call.method === "sessions.revoke")).toHaveLength(0);

      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("踢出会话确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() =>
        expect(calls.filter((call) => call.method === "sessions.revoke")).toHaveLength(1),
      );
      expect(calls.find((call) => call.method === "sessions.revoke")?.params).toEqual({
        sessionId: "bs_aaaa1111-1111-1111-1111-111111111111",
      });
      await vi.waitFor(() => expect(f.latest()).toContain("已踢出会话 bs_aaaa1"));
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话管理"));
      expect(f.latest()).toContain("bs_aaaa2");
      expect(f.latest()).not.toContain("› bs_aaaa1");
      expect(f.latest()).not.toContain("踢出会话确认");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
      expect(f.latest()).toContain("会话标识：bs_aaaa2");
      expect(f.latest()).not.toContain("踢出会话确认");
      expect(calls.filter((call) => call.method === "sessions.revoke")).toHaveLength(1);
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话管理"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
      await run.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }
  });

  it("treats timeouts as uncertain and refreshes on request", async () => {
    const f = fixture();
    let listCalls = 0;
    const request = vi.fn(async (method: string) => {
      if (method === "sessions.list") {
        listCalls += 1;
        const response = sessionsResponse();
        if (listCalls > 1) response.sessions.shift();
        return response;
      }
      if (method === "sessions.revoke") throw new IpcClientError("TIMEOUT", "timed out");
      throw new Error(`unexpected ${method}`);
    });
    const run = runSessionsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("bs_aaaa1"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("踢出会话确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(f.latest()).toContain("结果待确认"));
      expect(f.latest()).toContain("结果待确认");
      f.send("\r\r");
      await new Promise((done) => setTimeout(done, 20));
      expect(request.mock.calls.filter(([method]) => method === "sessions.revoke")).toHaveLength(1);
      f.send("r");
      await vi.waitFor(() => expect(listCalls).toBe(2));
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话管理"));
      expect(f.latest()).not.toContain("bs_aaaa1");
      expect(f.latest()).toContain("bs_aaaa2");
      expect(f.latest()).not.toContain("结果待确认");
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("handles another panel revoking first without moving the action to the next session", async () => {
    const f = fixture();
    let listCalls = 0;
    const request = vi.fn(async (method: string) => {
      if (method === "sessions.list") {
        listCalls += 1;
        const response = sessionsResponse();
        if (listCalls > 1) response.sessions.shift();
        return response;
      }
      if (method === "sessions.revoke") throw new IpcClientError("NOT_FOUND", "gone");
      throw new Error(`unexpected ${method}`);
    });
    const run = runSessionsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("bs_aaaa1"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("踢出会话确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(f.latest()).toContain("NOT_FOUND"));
      await vi.waitFor(() => expect(listCalls).toBe(2));
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话管理"));
      await vi.waitFor(() => expect(f.latest()).not.toContain("登录会话详情"));
      expect(f.latest()).not.toContain("踢出会话确认");
      expect(f.latest()).toContain("bs_aaaa2");
      expect(f.latest()).toContain("NOT_FOUND");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
      expect(f.latest()).not.toContain("踢出会话确认");
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话管理"));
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
      sessions: [session({ origin: long })],
    }));
    const run = runSessionsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("bs_aaaa1"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
      f.send("\x1b[F");
      await vi.waitFor(() => expect(f.latest()).toContain("仍可用原 Passkey 重新登录"));
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话管理"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });
});
