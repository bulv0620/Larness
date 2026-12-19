import type { z } from "zod";
import type { IpcClient } from "../ipc/client.js";
import { IpcClientError } from "../ipc/client.js";
import { formatPairingCode } from "../pairing/code.js";
import { disconnected, displayError } from "./page-error.js";
import { pairingAccessConfirmation, pairingAccessNotice } from "./pairing.js";
import { OkSchema, PairCodeSchema, PairingListSchema } from "./schemas.js";
import { bodyLines, clipLine } from "./screen.js";
import type { TerminalSession } from "./terminal.js";

type Pair = z.infer<typeof PairingListSchema>["requests"][number];
type View = "list" | "actions" | "confirm" | "code";
const time = (value: number | null) =>
  value === null
    ? "从未"
    : `${new Date(value).toLocaleString()} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`;

class PairingPage {
  private view: View = "list";
  private pairs: Pair[] = [];
  private selectedId: string | null = null;
  private selected = 0;
  private action = 0;
  private confirmed = false;
  private loading = false;
  private busy = false;
  private generation = 0;
  private error = "";
  private result = "";
  private offset = 0;
  private code: z.infer<typeof PairCodeSchema> | null = null;
  private fatal: unknown;
  private uncertain = false;
  private pairHandled = false;

  constructor(
    private readonly terminal: TerminalSession,
    private readonly client: Pick<IpcClient, "request">,
  ) {}

  private get pair(): Pair | undefined {
    return this.pairs.find((item) => item.requestId === this.selectedId);
  }

  private choices(): string[] {
    if (this.uncertain || this.pairHandled) return ["返回列表"];
    return ["允许注册", "拒绝", "返回"];
  }

  private failure(error: unknown, write = false): void {
    if (disconnected(error)) {
      this.fatal = error;
      return;
    }
    const uncertain =
      write &&
      error instanceof IpcClientError &&
      ["TIMEOUT", "CONNECTION_CLOSED"].includes(error.code);
    if (uncertain) {
      this.uncertain = true;
      this.action = 0;
    }
    this.error = uncertain
      ? "结果待确认：请刷新列表确认实际状态，写操作不会自动重试。配对码未收到时，请在浏览器重新申请。"
      : displayError(error);
  }

  private load(): void {
    if (this.loading || this.busy) return;
    this.loading = true;
    const generation = ++this.generation;
    this.render();
    void this.client
      .request("pairing.list", { status: "pending" })
      .then((value) => {
        if (generation !== this.generation) return;
        this.pairs = PairingListSchema.parse(value).requests;
        const ids = this.pairs.map((item) => item.requestId);
        const previous = this.selectedId === null ? -1 : ids.indexOf(this.selectedId);
        this.selected =
          previous >= 0 ? previous : Math.max(0, Math.min(this.selected, ids.length - 1));
        this.selectedId = ids[this.selected] ?? null;
        this.error = "";
        this.uncertain = false;
        if (!this.selectedId) this.view = "list";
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
    if (this.busy || this.uncertain || this.pairHandled) return;
    const pair = this.pair;
    if (!pair) return;
    let method: string;
    let params: unknown;
    let denial = false;
    if (this.action === 1) {
      method = "pairing.deny";
      params = { requestId: pair.requestId };
      denial = true;
    } else {
      const confirmation = pairingAccessConfirmation(pair);
      if (confirmation === undefined) {
        this.error = "该申请缺少来源信息，无法批准";
        this.view = "actions";
        return;
      }
      method = "pairing.approve";
      params = { requestId: pair.requestId, accessConfirmation: confirmation };
    }
    this.busy = true;
    this.error = "";
    this.confirmed = false;
    this.terminal.blockInput(true);
    const generation = ++this.generation;
    this.render();
    void this.client
      .request(method, params)
      .then((value) => {
        if (generation !== this.generation) return;
        if (denial) {
          OkSchema.parse(value);
          this.result = "已拒绝注册申请";
          this.pairHandled = true;
          this.action = 0;
          this.view = "actions";
        } else {
          this.code = PairCodeSchema.parse(value);
          this.view = "code";
        }
      })
      .catch((error: unknown) => {
        if (generation !== this.generation) return;
        this.failure(error, true);
        this.view = "actions";
      })
      .finally(() => {
        if (generation === this.generation) {
          this.busy = false;
          this.terminal.blockInput(false);
          this.offset = 0;
          this.render();
          this.terminal.notify();
        }
      });
  }

  private content(): { title: string; body: string[]; footer: string } {
    if (this.view === "code" && this.code) {
      return {
        title: "配对码",
        body: [
          "",
          `    ${formatPairingCode(this.code.code)}`,
          "",
          `申请：${this.pair?.shortCode ?? ""} · 允许注册`,
          `到期：${time(this.code.expiresAt)}`,
          "仅显示本次，不会延长有效期。",
        ],
        footer: "Enter 返回控制面板 · Esc 返回配对列表 · Ctrl+C 停止",
      };
    }
    if (this.view === "list") {
      const labels = this.pairs.map(
        (item) =>
          `${item.shortCode} · ${item.clientLabel ?? "未知客户端"} · ${item.clientOrigin ?? "未知来源"}`,
      );
      return {
        title: "待审批配对",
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
            : [this.loading ? "" : this.error ? "读取未成功" : "暂无记录"]),
          "",
          this.error,
        ],
        footer: "↑↓ 选择 · Enter 打开 · r 刷新 · Esc 返回控制面板",
      };
    }
    if (this.view === "confirm") {
      return {
        title: this.action === 1 ? "拒绝确认" : "批准确认",
        body: [
          `确认${this.choices()[this.action] ?? "允许注册"}申请 ${this.pair?.shortCode ?? ""}？`,
          ...(this.pair !== undefined
            ? [`来源：${this.pair.clientOrigin ?? "未知"}`, ...pairingAccessNotice(this.pair)]
            : []),
          "",
          `${this.confirmed ? "  " : "› "}取消`,
          `${this.confirmed ? "› " : "  "}确认`,
          "",
          this.busy ? "正在提交，请等待结果…" : "",
        ],
        footer: this.busy
          ? "写操作已发送，返回不会撤销 · Ctrl+C 停止"
          : "↑↓ 选择 · Enter 确认 · Esc 取消",
      };
    }
    const pair = this.pair;
    return {
      title: "配对操作",
      body: [
        `申请：${pair?.shortCode ?? ""}`,
        `来源：${pair?.clientOrigin ?? "未知"}`,
        ...(pair ? [`入口：${pair.accessKind}`, ...pairingAccessNotice(pair)] : []),
        `客户端：${pair?.clientLabel ?? "未知"}`,
        `UA：${clipLine(pair?.userAgent ?? "未知", 140)}`,
        `申请时间：${time(pair?.createdAt ?? 0)}`,
        "",
        ...this.choices().map((choice, index) => `${this.action === index ? "›" : " "} ${choice}`),
        "",
        this.result,
        this.error,
      ],
      footer: "↑↓选择 Enter打开 · PgUp/Dn Home/End 阅读 · r刷新 Esc返回",
    };
  }

  private render(revealAction = true): void {
    const frame = this.content();
    if (this.view === "actions" && revealAction) {
      const selectedLine = frame.body.findIndex((line) => line.startsWith("› "));
      if (selectedLine >= 0) {
        const row = bodyLines(frame.body.slice(0, selectedLine), this.terminal.columns).length;
        if (row < this.offset) this.offset = row;
        else if (row >= this.offset + this.terminal.bodyHeight)
          this.offset = row - this.terminal.bodyHeight + 1;
      }
    }
    const length = bodyLines(frame.body, this.terminal.columns).length;
    this.offset = Math.max(0, Math.min(this.offset, length - this.terminal.bodyHeight));
    this.terminal.render({ ...frame, offset: this.offset });
  }

  async run(): Promise<void> {
    this.load();
    try {
      for (;;) {
        const key = await this.terminal.nextKey();
        if (this.fatal !== undefined) throw this.fatal;
        if (key.name === "update" || this.busy) continue;
        if (key.name === "escape") {
          if (this.view === "list") return;
          ++this.generation;
          this.loading = false;
          this.code = null;
          this.offset = 0;
          if (this.view === "confirm") this.view = "actions";
          else {
            this.view = "list";
            this.result = "";
            this.load();
          }
          this.render();
          continue;
        }
        if (key.name === "r" && this.view !== "code" && this.view !== "confirm") {
          if (this.view === "actions") this.view = "list";
          this.load();
          continue;
        }
        if (this.loading) continue;
        if (this.view === "code") {
          if (key.name === "return") return;
          continue;
        }
        if (this.view === "list" && ["up", "down"].includes(key.name)) {
          const ids = this.pairs.map((item) => item.requestId);
          this.selected = Math.max(
            0,
            Math.min(ids.length - 1, this.selected + (key.name === "up" ? -1 : 1)),
          );
          this.selectedId = ids[this.selected] ?? null;
          const row = this.selected + 2;
          if (row < this.offset) this.offset = row;
          else if (row >= this.offset + this.terminal.bodyHeight)
            this.offset = row - this.terminal.bodyHeight + 1;
        } else if (this.view === "actions" && ["up", "down"].includes(key.name))
          this.action = Math.max(
            0,
            Math.min(this.choices().length - 1, this.action + (key.name === "up" ? -1 : 1)),
          );
        else if (this.view === "confirm" && ["up", "down"].includes(key.name))
          this.confirmed = !this.confirmed;
        else if (
          this.view === "actions" &&
          ["up", "down", "pageup", "pagedown", "home", "end"].includes(key.name)
        ) {
          this.offset =
            key.name === "home"
              ? 0
              : key.name === "end"
                ? Number.MAX_SAFE_INTEGER
                : this.offset +
                  (key.name.includes("up") ? -1 : 1) *
                    (key.name.startsWith("page") ? this.terminal.bodyHeight : 1);
        } else if (key.name === "return") {
          if (this.view === "list" && this.selectedId) {
            this.view = "actions";
            this.action = 0;
            this.offset = 0;
            this.result = "";
            this.pairHandled = false;
          } else if (this.view === "actions") {
            if (this.action === this.choices().length - 1) {
              this.view = "list";
              this.load();
            } else {
              this.view = "confirm";
              this.confirmed = false;
            }
          } else if (this.view === "confirm") {
            if (this.confirmed) this.submit();
            else this.view = "actions";
          }
        }
        this.render(!["pageup", "pagedown", "home", "end"].includes(key.name));
      }
    } finally {
      ++this.generation;
      this.code = null;
      this.pairs = [];
      this.terminal.blockInput(false);
      this.terminal.render({ title: "返回", body: [], footer: "Ctrl+C 停止服务" });
    }
  }
}

export function runPairingPage(deps: {
  terminal: TerminalSession;
  client: Pick<IpcClient, "request">;
}): Promise<void> {
  return new PairingPage(deps.terminal, deps.client).run();
}
