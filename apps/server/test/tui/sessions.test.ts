import { PassThrough } from "node:stream";
import type { ReadStream, WriteStream } from "node:tty";
import { stripVTControlCharacters } from "node:util";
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
    resize(columns: number, rows: number) {
      stdout.columns = columns;
      stdout.rows = rows;
      stdout.emit("resize");
    },
    latest: () => output.split("\x1b[2J").at(-1) ?? "",
  };
}

function screenLines(latest: string): string[] {
  return stripVTControlCharacters(latest)
    .split(/\r?\n/)
    .map((line) => line.trimEnd());
}

function selectedLines(latest: string): string[] {
  return screenLines(latest).filter((line) => line.startsWith("› "));
}

function selectedLineIndex(latest: string): number {
  return screenLines(latest).findIndex((line) => line.startsWith("› "));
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
    credentialMarker: "cred_aaaa1",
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

function longSessionsResponse(reverse = false) {
  const numbers = Array.from({ length: 25 }, (_, index) => index + 1);
  if (reverse) numbers.reverse();
  return {
    sessions: numbers.map((number) => {
      const code = String(number).padStart(3, "0");
      const sessionCode = String(number).padStart(5, "0");
      return session({
        id: `bs_${sessionCode}`,
        deviceId: `dev_${code}`,
        origin: `https://w${code}.example.test`,
        browser: "Chrome 141",
        system: "macOS",
        credentialId: `cred_${code}_00000000-0000-0000-0000-000000000000`,
        credentialMarker: `cred_${code}`,
        createdAt: Date.parse("2026-12-19T08:00:00.000Z"),
        lastSeenAt: Date.parse("2026-12-19T08:10:00.000Z"),
      });
    }),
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
      expect(f.latest()).toContain("cred_aaaa1");
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
    }
  });

  it("uses the server-provided credential marker without re-shortening an active subset", async () => {
    const f = fixture();
    const request = vi.fn(async () => ({
      sessions: [
        session({
          credentialId: "cred_aaaa1",
          credentialMarker: "cred_aaaa1",
        }),
      ],
    }));
    const run = runSessionsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("bs_aaaa1"));
      const labels = screenLines(f.latest()).filter((line) => line.includes("Chrome 141 / macOS"));
      expect(labels).toHaveLength(1);
      expect(labels[0]).toMatch(/· cred_aaaa1$/);
      expect(labels[0]).not.toMatch(/· cred_aaa$/);
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
      expect(f.latest()).toContain("关联 Passkey：cred_aaaa1");
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("Larness · 登录会话管理"));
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
            credentialMarker: null,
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
      expect(f.latest()).toContain("关联 Passkey：cred_aaaa1");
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

  it("keeps the selected session visible in long lists at 80x24 and 100x30", async () => {
    for (const [columns, rows, steps] of [
      [80, 24, 20],
      [100, 30, 24],
    ] as const) {
      const f = fixture(columns, rows);
      let calls = 0;
      const releases: Array<() => void> = [];
      const request = vi.fn(() => {
        calls += 1;
        const response = longSessionsResponse(calls === 2);
        if (calls === 2 || calls === 3) {
          return new Promise((resolve) => {
            releases.push(() => resolve(response));
          });
        }
        return Promise.resolve(response);
      });
      const run = runSessionsPage({ terminal: f.terminal, client: { request } });
      try {
        await vi.waitFor(() => expect(f.latest()).toContain("25 项"));
        expect(selectedLines(f.latest())).toEqual([
          "› bs_00001 · https://w001.example.test · Chrome 141 / macOS · cred_001",
        ]);

        for (let index = 2; index <= steps + 1; index += 1) {
          f.send("\x1b[B");
          const code = String(index).padStart(5, "0");
          await vi.waitFor(() => expect(f.latest()).toContain(`› bs_${code} ·`));
          expect(selectedLines(f.latest())).toHaveLength(1);
        }
        const target = String(steps + 1).padStart(3, "0");
        expect(f.latest()).toContain(
          `› bs_${String(steps + 1).padStart(5, "0")} · https://w${target}.example.test`,
        );

        for (let index = steps + 2; index <= 25; index += 1) {
          f.send("\x1b[B");
          const code = String(index).padStart(5, "0");
          await vi.waitFor(() => expect(f.latest()).toContain(`› bs_${code} ·`));
        }
        f.send("\x1b[B");
        await vi.waitFor(() =>
          expect(selectedLines(f.latest())).toEqual([expect.stringContaining("› bs_00025 ·")]),
        );
        f.send("\r");
        await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
        expect(f.latest()).toContain("会话标识：bs_00025");
        expect(f.latest()).toContain("访问来源：https://w025.example.test");
        expect(selectedLines(f.latest())).toHaveLength(0);
        f.send("\x1b");
        await vi.waitFor(() => expect(calls).toBe(2));
        await vi.waitFor(() => expect(releases).toHaveLength(1));
        releases.shift()?.();
        await vi.waitFor(() => expect(selectedLineIndex(f.latest())).toBeLessThanOrEqual(4));
        expect(selectedLines(f.latest())).toEqual([expect.stringContaining("› bs_00025 ·")]);
        expect(screenLines(f.latest())[(selectedLineIndex(f.latest()) ?? 0) + 1]).toContain(
          "bs_00024 · https://w024.example.test",
        );

        f.send("r");
        await vi.waitFor(() => expect(calls).toBe(3));
        await vi.waitFor(() => expect(releases).toHaveLength(1));
        releases.shift()?.();
        await vi.waitFor(() =>
          expect(selectedLineIndex(f.latest())).toBeGreaterThanOrEqual(rows - 4),
        );
        expect(selectedLines(f.latest())).toEqual([expect.stringContaining("› bs_00025 ·")]);
        expect(screenLines(f.latest())[(selectedLineIndex(f.latest()) ?? 0) - 1]).toContain(
          "bs_00024 · https://w024.example.test",
        );

        f.send("\r");
        await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
        f.send("\r");
        await vi.waitFor(() => expect(f.latest()).toContain("踢出会话确认"));
        expect(selectedLines(f.latest())).toEqual(["› 取消"]);
        f.send("\r");
        await vi.waitFor(() => expect(f.latest()).toContain("登录会话详情"));
        f.send("\x1b");
        await vi.waitFor(() => expect(f.latest()).toContain("Larness · 登录会话管理"));

        f.resize(columns === 80 ? 100 : 80, columns === 80 ? 30 : 24);
        await vi.waitFor(() =>
          expect(selectedLines(f.latest())).toEqual([expect.stringContaining("› bs_00025 ·")]),
        );
        f.resize(columns, rows);
        await vi.waitFor(() =>
          expect(selectedLines(f.latest())).toEqual([expect.stringContaining("› bs_00025 ·")]),
        );

        f.send("\x1b");
        await run;
      } finally {
        f.terminal.close();
        await run.catch((error: unknown) => {
          if (!(error instanceof TerminalInterrupted)) throw error;
        });
      }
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
