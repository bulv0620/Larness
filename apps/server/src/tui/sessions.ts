import type { z } from "zod";
import type { IpcClient } from "../ipc/client.js";
import { IpcClientError } from "../ipc/client.js";
import { shortMarkers } from "./markers.js";
import { disconnected, displayError } from "./page-error.js";
import { OkSchema, SessionsSchema } from "./schemas.js";
import { bodyLines, clipLine } from "./screen.js";
import type { TerminalSession } from "./terminal.js";

type SessionRow = z.infer<typeof SessionsSchema>["sessions"][number];

const time = (value: number | null) =>
  value === null
    ? "从未"
    : `${new Date(value).toLocaleString()} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`;

type View = "list" | "detail" | "confirm";

class SessionsPage {
  private view: View = "list";
  private sessions: SessionRow[] = [];
  private sessionMarkers = new Map<string, string>();
  private credentialMarkers = new Map<string, string>();
  private selectedId: string | null = null;
  private selected = 0;
  private confirmed = false;
  private loading = false;
  private busy = false;
  private generation = 0;
  private error = "";
  private result = "";
  private offset = 0;
  private uncertain = false;
  private needsRefresh = false;
  private keepError = false;

  constructor(
    private readonly terminal: TerminalSession,
    private readonly client: Pick<IpcClient, "request">,
  ) {}

  private get session(): SessionRow | undefined {
    return this.sessions.find((item) => item.id === this.selectedId);
  }

  private sessionMarker(id: string): string {
    return this.sessionMarkers.get(id) ?? id.slice(0, 8);
  }

  private credentialMarker(id: string | null): string | null {
    if (id === null) return null;
    return this.credentialMarkers.get(id) ?? id.slice(0, 8);
  }

  private failure(error: unknown, write = false): string {
    if (disconnected(error)) throw error;
    if (
      write &&
      error instanceof IpcClientError &&
      ["TIMEOUT", "CONNECTION_CLOSED"].includes(error.code)
    ) {
      this.uncertain = true;
      return "结果待确认：请刷新列表确认实际状态，写操作不会自动重试。";
    }
    if (write && error instanceof IpcClientError) {
      if (error.code === "CONFLICT") return "CONFLICT：会话已变化，请刷新核对";
      if (error.code === "NOT_FOUND") return "NOT_FOUND：会话不存在或已结束，请刷新核对";
    }
    return displayError(error);
  }

  private load(keepResult = false, keepError = false): void {
    if (this.loading || this.busy) return;
    this.loading = true;
    const generation = ++this.generation;
    if (!keepResult) this.result = "";
    this.render();
    void this.client
      .request("sessions.list")
      .then((value) => {
        if (generation !== this.generation) return;
        const previousId = this.selectedId;
        this.sessions = SessionsSchema.parse(value).sessions;
        this.sessionMarkers = shortMarkers(this.sessions.map((item) => item.id));
        this.credentialMarkers = shortMarkers(
          this.sessions.flatMap((item) => (item.credentialId === null ? [] : [item.credentialId])),
        );
        const previousIndex =
          previousId === null ? -1 : this.sessions.findIndex((item) => item.id === previousId);
        this.selected =
          previousIndex >= 0
            ? previousIndex
            : Math.max(0, Math.min(this.selected, this.sessions.length - 1));
        this.selectedId = this.sessions[this.selected]?.id ?? null;
        if (!keepError) this.error = "";
        this.uncertain = false;
        if (this.selectedId === null || previousIndex < 0) {
          this.view = "list";
        } else if (this.view === "confirm" && !this.busy) {
          this.view = "detail";
        }
      })
      .catch((error: unknown) => {
        if (generation === this.generation) this.failure(error);
      })
      .finally(() => {
        if (generation === this.generation) {
          this.loading = false;
          this.render();
          this.terminal.notify();
        }
      });
  }

  private submit(): void {
    const session = this.session;
    if (this.busy || this.uncertain || session === undefined || !this.confirmed) return;
    const generation = ++this.generation;
    this.busy = true;
    this.error = "";
    this.result = "";
    this.terminal.blockInput(true);
    const marker = this.sessionMarker(session.id);
    this.render();
    void this.client
      .request("sessions.revoke", { sessionId: session.id })
      .then((value) => {
        if (generation !== this.generation) return;
        OkSchema.parse(value);
        this.result = `已踢出会话 ${marker}`;
        this.confirmed = false;
        this.view = "list";
        this.needsRefresh = true;
        this.keepError = false;
      })
      .catch((error: unknown) => {
        if (generation !== this.generation) return;
        this.view = "detail";
        this.confirmed = false;
        this.error = this.failure(error, true);
        if (
          error instanceof IpcClientError &&
          (error.code === "CONFLICT" || error.code === "NOT_FOUND")
        ) {
          this.needsRefresh = true;
          this.keepError = true;
        }
      })
      .finally(() => {
        if (generation !== this.generation) return;
        this.busy = false;
        this.terminal.blockInput(false);
        this.offset = 0;
        if (this.needsRefresh) {
          const keep = this.keepError;
          this.needsRefresh = false;
          this.keepError = false;
          this.load(true, keep);
        } else {
          this.render();
          this.terminal.notify();
        }
      });
  }

  private content(): { title: string; body: string[]; footer: string } {
    const credentialText = (id: string | null) => this.credentialMarker(id) ?? "关联凭据未知";
    if (this.view === "list") {
      const labels = this.sessions.map(
        (session) =>
          `${this.sessionMarker(session.id)} · ${session.origin ?? "未知来源"} · ${
            session.browser ?? "未知浏览器"
          } / ${session.system ?? "未知系统"} · ${credentialText(session.credentialId)}`,
      );
      return {
        title: "登录会话管理",
        body: [
          this.loading ? "正在读取…" : `${labels.length} 项`,
          "",
          ...(labels.length
            ? labels.map((label, index) =>
                clipLine(
                  `${this.selected === index ? "›" : " "} ${label}`,
                  this.terminal.columns - 1,
                ),
              )
            : [this.loading ? "" : this.error ? "读取未成功" : "暂无有效登录会话"]),
          "",
          this.error,
          this.result,
        ],
        footer: "↑↓ 选择 · Enter 打开 · r 刷新 · Esc 返回控制面板",
      };
    }
    const session = this.session;
    const marker = session === undefined ? "未找到" : this.sessionMarker(session.id);
    const origin = session?.origin ?? "未知来源";
    if (this.view === "confirm") {
      return {
        title: "踢出会话确认",
        body: [
          "确认踢出此会话？",
          `目标：${origin} · ${marker}`,
          `浏览器/系统：${session?.browser ?? "未知浏览器"} / ${session?.system ?? "未知系统"}`,
          `关联 Passkey：${session === undefined ? "未知" : (this.credentialMarker(session.credentialId) ?? "未知")}`,
          "仅影响所选会话；不会撤销 Passkey 或影响其他会话，之后仍可用原 Passkey 重新登录。",
          "",
          `${this.confirmed ? "  " : "› "}取消`,
          `${this.confirmed ? "› " : "  "}确认踢出`,
          "",
          this.busy ? "正在提交，请等待结果…" : "",
        ],
        footer: this.busy
          ? "写操作已发送，返回不会撤销 · Ctrl+C 停止"
          : "↑↓ 选择 · Enter 确认 · Esc 取消",
      };
    }
    return {
      title: "登录会话详情",
      body: [
        `会话标识：${marker}`,
        `访问来源：${origin}`,
        `浏览器：${session?.browser ?? "未知浏览器"}`,
        `系统：${session?.system ?? "未知系统"}`,
        `关联 Passkey：${
          session === undefined ? "未知" : (this.credentialMarker(session.credentialId) ?? "未知")
        }`,
        `状态：${session === undefined ? "未找到" : "有效"}`,
        `登录时间：${session === undefined ? "未知" : time(session.createdAt)}`,
        `最近活动：${session === undefined ? "未知" : time(session.lastSeenAt)}`,
        `有效期至：${session === undefined ? "未知" : time(session.expiresAt)}`,
        "",
        "仅踢出所选浏览器会话，共用该会话的标签页连接将断开。",
        "不会撤销 Passkey 或影响其他会话；之后仍可用原 Passkey 重新登录。",
        "",
        this.result,
        this.error,
      ],
      footer:
        session === undefined
          ? "r 刷新 · Esc 返回列表"
          : this.uncertain
            ? "结果待确认 · r 刷新核实 · Esc 返回列表"
            : "Enter 踢出此会话 · r 刷新 · Esc 返回列表",
    };
  }

  private render(revealAction = true): void {
    const frame = this.content();
    const lines = bodyLines(frame.body, this.terminal.columns);
    if (revealAction && (this.view === "list" || this.view === "confirm")) {
      const selectedLine = lines.findIndex((line) => line.startsWith("› "));
      if (selectedLine >= 0 && this.terminal.bodyHeight > 0) {
        if (selectedLine < this.offset) this.offset = selectedLine;
        else if (selectedLine >= this.offset + this.terminal.bodyHeight) {
          this.offset = selectedLine - this.terminal.bodyHeight + 1;
        }
      }
    }
    this.offset = Math.max(
      0,
      Math.min(this.offset, Math.max(0, lines.length - this.terminal.bodyHeight)),
    );
    this.terminal.render({ ...frame, offset: this.offset });
  }

  async run(): Promise<void> {
    this.load();
    try {
      for (;;) {
        const key = await this.terminal.nextKey();
        if (key.name === "update") {
          if (!this.busy) this.render();
          continue;
        }
        if (this.busy) continue;
        if (key.name === "escape") {
          if (this.view === "list") return;
          ++this.generation;
          this.loading = false;
          this.offset = 0;
          this.result = "";
          this.view = this.view === "confirm" ? "detail" : "list";
          if (this.view === "list") this.load();
          this.render();
          continue;
        }
        if (key.name === "r" && this.view !== "confirm") {
          this.load();
          continue;
        }
        if (this.loading) continue;
        if (this.view === "list") {
          if (key.name === "up" || key.name === "down") {
            const delta = key.name === "up" ? -1 : 1;
            this.selected = Math.max(0, Math.min(this.sessions.length - 1, this.selected + delta));
            this.selectedId = this.sessions[this.selected]?.id ?? null;
            this.render();
          } else if (key.name === "return" && this.selectedId !== null) {
            this.view = "detail";
            this.offset = 0;
            this.result = "";
            this.error = "";
            this.render();
          }
        } else if (this.view === "detail") {
          if (["up", "down", "pageup", "pagedown", "home", "end"].includes(key.name)) {
            this.offset =
              key.name === "home"
                ? 0
                : key.name === "end"
                  ? Number.MAX_SAFE_INTEGER
                  : this.offset +
                    (key.name.includes("up") ? -1 : 1) *
                      (key.name.startsWith("page") ? this.terminal.bodyHeight : 1);
            this.render(false);
          } else if (key.name === "return" && this.session !== undefined && !this.uncertain) {
            this.view = "confirm";
            this.confirmed = false;
            this.result = "";
            this.error = "";
            this.offset = 0;
            this.render();
          }
        } else if (this.view === "confirm") {
          if (key.name === "up" || key.name === "down") {
            this.confirmed = !this.confirmed;
            this.render();
          } else if (key.name === "return") {
            if (this.confirmed) {
              this.submit();
            } else {
              this.view = "detail";
              this.render();
            }
          }
        }
      }
    } finally {
      ++this.generation;
      this.sessions = [];
      this.terminal.blockInput(false);
      this.terminal.render({ title: "返回", body: [], footer: "Ctrl+C 停止服务" });
    }
  }
}

export function runSessionsPage(deps: {
  terminal: TerminalSession;
  client: Pick<IpcClient, "request">;
}): Promise<void> {
  return new SessionsPage(deps.terminal, deps.client).run();
}
