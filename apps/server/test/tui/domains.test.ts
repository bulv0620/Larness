import { PassThrough } from "node:stream";
import type { ReadStream, WriteStream } from "node:tty";
import { stripVTControlCharacters } from "node:util";
import { describe, expect, it, vi } from "vitest";
import { IpcClientError } from "../../src/ipc/client.js";
import { formatDomains, runDomainsPage } from "../../src/tui/domains.js";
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
    resize(nextColumns: number, nextRows: number) {
      stdout.columns = nextColumns;
      stdout.rows = nextRows;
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
const B = "https://b.example.test";

function longOriginsResponse(reverse = false) {
  const numbers = Array.from({ length: 25 }, (_, index) => index + 1);
  if (reverse) numbers.reverse();
  return {
    origins: numbers.map((number) => {
      const code = String(number).padStart(3, "0");
      return {
        origin: `https://w${code}.example.test`,
        enabled: true,
        bindingRevision: 1,
      };
    }),
  };
}

describe("TUI access domain management", () => {
  it("formats empty, enabled and disabled domains with revisions", () => {
    expect(formatDomains([])).toContain("无已登记的外部域名");
    const text = formatDomains([
      { origin: A, enabled: true, bindingRevision: 1 },
      { origin: B, enabled: false, bindingRevision: 2 },
    ]);
    expect(text).toContain(`${A} · 已启用 · 版本 1`);
    expect(text).toContain(`${B} · 已停用 · 版本 2`);
  });

  it("shows default-cancel confirmation and re-enables a domain with its version", async () => {
    const f = fixture();
    const calls: Array<{ method: string; params: unknown }> = [];
    let b = { origin: B, enabled: false, bindingRevision: 2 };
    const request = vi.fn(async (method: string, params?: unknown) => {
      calls.push({ method, params });
      if (method === "access.list") {
        return {
          origins: [{ origin: A, enabled: true, bindingRevision: 1 }, b],
        };
      }
      if (method === "access.setEnabled") {
        b = { origin: B, enabled: true, bindingRevision: 3 };
        return b;
      }
      throw new Error(`unexpected ${method}`);
    });
    const run = runDomainsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain(B));
      expect(f.latest()).toContain(`${A} · 已启用 · 版本 1`);
      expect(f.latest()).toContain(`${B} · 已停用 · 版本 2`);

      f.send("\x1b[B");
      await vi.waitFor(() => expect(f.latest()).toContain(`› ${B}`));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("域名详情"));
      expect(f.latest()).toContain(`域名：${B}`);
      expect(f.latest()).toContain("状态：已停用");
      expect(f.latest()).toContain("版本：2");
      expect(f.latest()).toContain("重新启用");
      expect(f.latest()).toContain("不会改变其他已登记域名或本机 localhost");

      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("启用域名确认"));
      expect(f.latest()).toContain("› 取消");
      expect(f.latest()).not.toContain("› 确认启用");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("域名详情"));
      expect(calls.filter((call) => call.method === "access.setEnabled")).toHaveLength(0);

      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("启用域名确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() =>
        expect(calls.filter((call) => call.method === "access.setEnabled")).toHaveLength(1),
      );
      expect(calls.find((call) => call.method === "access.setEnabled")?.params).toEqual({
        origin: B,
        enabled: true,
        bindingRevision: 2,
      });
      await vi.waitFor(() => expect(f.latest()).toContain(`已启用 ${B}`));
      await vi.waitFor(() => expect(f.latest()).toContain("版本：3"));
      expect(f.latest()).toContain("状态：已启用");
      expect(calls.filter((call) => call.method === "access.list").length).toBeGreaterThanOrEqual(
        2,
      );

      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("访问域名"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
      await run.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }
  });

  it("keeps the selected domain visible in long lists at 80x24 and 100x30", async () => {
    for (const [columns, rows, steps] of [
      [80, 24, 20],
      [100, 30, 24],
    ] as const) {
      const f = fixture(columns, rows);
      let calls = 0;
      const releases: Array<() => void> = [];
      const request = vi.fn(() => {
        calls += 1;
        const response = longOriginsResponse(calls === 2);
        if (calls === 2 || calls === 3) {
          return new Promise((resolve) => {
            releases.push(() => resolve(response));
          });
        }
        return Promise.resolve(response);
      });
      const run = runDomainsPage({ terminal: f.terminal, client: { request } });
      try {
        await vi.waitFor(() => expect(f.latest()).toContain("25 项"));
        expect(selectedLines(f.latest())).toEqual([
          "› https://w001.example.test · 已启用 · 版本 1",
        ]);

        for (let index = 2; index <= steps + 1; index += 1) {
          f.send("\x1b[B");
          const code = String(index).padStart(3, "0");
          await vi.waitFor(() => expect(f.latest()).toContain(`› https://w${code}.example.test`));
          expect(selectedLines(f.latest())).toHaveLength(1);
        }
        const target = String(steps + 1).padStart(3, "0");
        expect(f.latest()).toContain(`› https://w${target}.example.test · 已启用`);

        for (let index = steps + 2; index <= 25; index += 1) {
          f.send("\x1b[B");
          const code = String(index).padStart(3, "0");
          await vi.waitFor(() => expect(f.latest()).toContain(`› https://w${code}.example.test`));
        }
        f.send("\x1b[B");
        await vi.waitFor(() =>
          expect(selectedLines(f.latest())).toEqual([
            expect.stringContaining("› https://w025.example.test ·"),
          ]),
        );
        f.send("\r");
        await vi.waitFor(() => expect(f.latest()).toContain("域名详情"));
        expect(f.latest()).toContain("域名：https://w025.example.test");
        expect(selectedLines(f.latest())).toHaveLength(0);
        f.send("\x1b");
        await vi.waitFor(() => expect(calls).toBe(2));
        await vi.waitFor(() => expect(releases).toHaveLength(1));
        releases.shift()?.();
        await vi.waitFor(() => expect(selectedLineIndex(f.latest())).toBeLessThanOrEqual(4));
        expect(selectedLines(f.latest())).toEqual([
          expect.stringContaining("› https://w025.example.test ·"),
        ]);
        expect(screenLines(f.latest())[(selectedLineIndex(f.latest()) ?? 0) + 1]).toContain(
          "https://w024.example.test · 已启用",
        );

        f.send("r");
        await vi.waitFor(() => expect(calls).toBe(3));
        await vi.waitFor(() => expect(releases).toHaveLength(1));
        releases.shift()?.();
        await vi.waitFor(() =>
          expect(selectedLineIndex(f.latest())).toBeGreaterThanOrEqual(rows - 4),
        );
        expect(selectedLines(f.latest())).toEqual([
          expect.stringContaining("› https://w025.example.test ·"),
        ]);
        expect(screenLines(f.latest())[(selectedLineIndex(f.latest()) ?? 0) - 1]).toContain(
          "https://w024.example.test · 已启用",
        );

        f.send("\r");
        await vi.waitFor(() => expect(f.latest()).toContain("域名详情"));
        f.send("\r");
        await vi.waitFor(() => expect(f.latest()).toContain("停用域名确认"));
        expect(selectedLines(f.latest())).toEqual(["› 取消"]);
        f.send("\r");
        await vi.waitFor(() => expect(f.latest()).toContain("域名详情"));
        f.send("\x1b");
        await vi.waitFor(() => expect(f.latest()).toContain("Larness · 访问域名"));

        f.resize(columns === 80 ? 100 : 80, columns === 80 ? 30 : 24);
        await vi.waitFor(() =>
          expect(selectedLines(f.latest())).toEqual([
            expect.stringContaining("› https://w025.example.test ·"),
          ]),
        );
        f.resize(columns, rows);
        await vi.waitFor(() =>
          expect(selectedLines(f.latest())).toEqual([
            expect.stringContaining("› https://w025.example.test ·"),
          ]),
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

  it("disables an enabled domain only after explicit confirmation and shows the impact", async () => {
    const f = fixture();
    const calls: Array<{ method: string; params: unknown }> = [];
    let state = { origin: A, enabled: true, bindingRevision: 1 };
    const request = vi.fn(async (method: string, params?: unknown) => {
      calls.push({ method, params });
      if (method === "access.list") return { origins: [state] };
      if (method === "access.setEnabled") {
        state = { origin: A, enabled: false, bindingRevision: 2 };
        return state;
      }
      throw new Error(`unexpected ${method}`);
    });
    const run = runDomainsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain(A));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("域名详情"));
      expect(f.latest()).toContain("状态：已启用");
      expect(f.latest()).toContain("现有会话与连接立即失效");
      expect(f.latest()).toContain("Passkey 凭据保留");
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("停用域名确认"));
      expect(f.latest()).toContain("› 取消");
      f.send("\x1b[B\r");
      await vi.waitFor(() =>
        expect(calls.find((call) => call.method === "access.setEnabled")?.params).toEqual({
          origin: A,
          enabled: false,
          bindingRevision: 1,
        }),
      );
      await vi.waitFor(() => expect(f.latest()).toContain(`已停用 ${A}`));
      await vi.waitFor(() => expect(f.latest()).toContain("状态：已停用"));
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("访问域名"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
      await run.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }
  });

  it("refreshes on conflict and treats timeouts as uncertain without automatic retry", async () => {
    const f = fixture();
    let listCalls = 0;
    let setEnabledCalls = 0;
    const request = vi.fn(async (method: string) => {
      if (method === "access.list") {
        listCalls += 1;
        return {
          origins: [
            {
              origin: A,
              enabled: listCalls === 1,
              bindingRevision: listCalls === 1 ? 1 : 2,
            },
          ],
        };
      }
      if (method === "access.setEnabled") {
        setEnabledCalls += 1;
        throw new IpcClientError("CONFLICT", "revision conflict");
      }
      throw new Error(`unexpected ${method}`);
    });
    const run = runDomainsPage({ terminal: f.terminal, client: { request } });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain(A));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("域名详情"));
      f.send("\r");
      await vi.waitFor(() => expect(f.latest()).toContain("停用域名确认"));
      f.send("\x1b[B\r");
      await vi.waitFor(() => expect(f.latest()).toContain("状态已变化，请刷新列表核对后重试"));
      await vi.waitFor(() => expect(listCalls).toBe(2));
      await vi.waitFor(() => expect(f.latest()).toContain("状态：已停用"));
      expect(f.latest()).toContain("版本：2");
      expect(setEnabledCalls).toBe(1);
      f.send("\x1b");
      await vi.waitFor(() => expect(f.latest()).toContain("访问域名"));
      f.send("\x1b");
      await run;
    } finally {
      f.terminal.close();
      await run.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }

    const timeoutFixture = fixture();
    let timeoutListCalls = 0;
    let timeoutWrites = 0;
    const timeoutRequest = vi.fn(async (method: string) => {
      if (method === "access.list") {
        timeoutListCalls += 1;
        return {
          origins: [
            {
              origin: A,
              enabled: timeoutListCalls === 1,
              bindingRevision: timeoutListCalls === 1 ? 1 : 2,
            },
          ],
        };
      }
      if (method === "access.setEnabled") {
        timeoutWrites += 1;
        throw new IpcClientError("TIMEOUT", "timed out");
      }
      throw new Error(`unexpected ${method}`);
    });
    const timeoutRun = runDomainsPage({
      terminal: timeoutFixture.terminal,
      client: { request: timeoutRequest },
    });
    try {
      await vi.waitFor(() => expect(timeoutFixture.latest()).toContain(A));
      timeoutFixture.send("\r");
      await vi.waitFor(() => expect(timeoutFixture.latest()).toContain("域名详情"));
      timeoutFixture.send("\r");
      await vi.waitFor(() => expect(timeoutFixture.latest()).toContain("停用域名确认"));
      timeoutFixture.send("\x1b[B\r");
      await vi.waitFor(() => expect(timeoutFixture.latest()).toContain("结果待确认"));
      expect(timeoutWrites).toBe(1);
      timeoutFixture.send("\r");
      await new Promise((done) => setTimeout(done, 20));
      expect(timeoutWrites).toBe(1);
      timeoutFixture.send("r");
      await vi.waitFor(() => expect(timeoutListCalls).toBe(2));
      await vi.waitFor(() => expect(timeoutFixture.latest()).toContain("状态：已停用"));
      expect(timeoutFixture.latest()).not.toContain("结果待确认");
      timeoutFixture.send("\x1b");
      await vi.waitFor(() => expect(timeoutFixture.latest()).toContain("访问域名"));
      timeoutFixture.send("\x1b");
      await timeoutRun;
    } finally {
      timeoutFixture.terminal.close();
      await timeoutRun.catch((error: unknown) => {
        if (!(error instanceof TerminalInterrupted)) throw error;
      });
    }
  });

  it("handles an empty domain list", async () => {
    const f = fixture();
    const run = runDomainsPage({
      terminal: f.terminal,
      client: { request: async () => ({ origins: [] }) },
    });
    try {
      await vi.waitFor(() => expect(f.latest()).toContain("暂无已登记的外部域名"));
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
