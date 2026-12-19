import type { z } from "zod";
import type { IpcClient } from "../ipc/client.js";
import { IpcClientError } from "../ipc/client.js";
import { disconnected, displayError } from "./page-error.js";
import { AccessListSchema, AccessOriginSchema } from "./schemas.js";
import { bodyLines, clipLine } from "./screen.js";
import type { TerminalSession } from "./terminal.js";

type OriginItem = z.infer<typeof AccessListSchema>["origins"][number];

const time = (value: number | null) =>
  value === null
    ? "从未"
    : `${new Date(value).toLocaleString()} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`;

function statusLabel(item: Pick<OriginItem, "enabled">): string {
  return item.enabled ? "已启用" : "已停用";
}

export function formatDomains(
  items: Array<Pick<OriginItem, "origin" | "enabled" | "bindingRevision">>,
): string {
  if (items.length === 0) {
    return "访问域名: 无已登记的外部域名";
  }
  return [
    "访问域名:",
    ...items.map(
      (item) => `  ${item.origin} · ${statusLabel(item)} · 版本 ${item.bindingRevision}`,
    ),
  ].join("\n");
}

function impactLines(item: Pick<OriginItem, "origin" | "enabled">): string[] {
  if (item.enabled) {
    return [
      "停用后该域名的新访问、注册申请、登录与业务请求将被拒绝，",
      "现有会话与连接立即失效；Passkey 凭据保留，重新启用后需重新登录。",
      "其他已登记域名与本机 localhost 不受影响。",
    ];
  }
  return [
    "当前域名不提供注册申请、登录或业务访问。",
    "重新启用后可使用已登记凭据重新登录；旧会话不会恢复，需重新验证。",
    "不会改变其他已登记域名或本机 localhost。",
  ];
}

type View = "list" | "detail" | "confirm";

class DomainsPage {
  private view: View = "list";
  private origins: OriginItem[] = [];
  private selectedOrigin: string | null = null;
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
  private refreshKeepsError = false;
  private readonly startedAt = Date.now();

  constructor(
    private readonly terminal: TerminalSession,
    private readonly client: Pick<IpcClient, "request">,
  ) {}

  private get origin(): OriginItem | undefined {
    return this.origins.find((item) => item.origin === this.selectedOrigin);
  }

  private failure(error: unknown, write = false): void {
    if (disconnected(error)) throw error;
    const timedOut = write && error instanceof IpcClientError && error.code === "TIMEOUT";
    if (timedOut) {
      this.uncertain = true;
      this.error = "结果待确认：请刷新列表确认实际状态，写操作不会自动重试。";
      return;
    }
    if (error instanceof IpcClientError && error.code === "CONFLICT") {
      this.error = "状态已变化，请刷新列表核对后重试";
      return;
    }
    this.error = displayError(error);
  }

  private load(keepResult = false, keepError = false): void {
    if (this.loading || this.busy) return;
    this.loading = true;
    const generation = ++this.generation;
    if (!keepResult) this.result = "";
    this.render();
    void this.client
      .request("access.list")
      .then((value) => {
        if (generation !== this.generation) return;
        this.origins = AccessListSchema.parse(value).origins;
        const previous =
          this.selectedOrigin === null
            ? -1
            : this.origins.findIndex((item) => item.origin === this.selectedOrigin);
        this.selected =
          previous >= 0 ? previous : Math.max(0, Math.min(this.selected, this.origins.length - 1));
        this.selectedOrigin = this.origins[this.selected]?.origin ?? null;
        if (!keepError) this.error = "";
        this.uncertain = false;
        if (this.selectedOrigin === null) {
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
    const item = this.origin;
    if (this.busy || this.uncertain || item === undefined || !this.confirmed) return;
    this.busy = true;
    this.error = "";
    this.result = "";
    this.terminal.blockInput(true);
    const generation = ++this.generation;
    const target = {
      origin: item.origin,
      enabled: !item.enabled,
      bindingRevision: item.bindingRevision,
    };
    this.render();
    void this.client
      .request("access.setEnabled", target)
      .then((value) => {
        if (generation !== this.generation) return;
        const updated = AccessOriginSchema.parse(value);
        this.origins = this.origins.map((entry) =>
          entry.origin === updated.origin ? updated : entry,
        );
        this.result = `${statusLabel(updated)} ${updated.origin}`;
        this.view = "detail";
        this.confirmed = false;
        this.needsRefresh = true;
      })
      .catch((error: unknown) => {
        if (generation !== this.generation) return;
        this.view = "detail";
        this.failure(error, true);
        this.confirmed = false;
        if (error instanceof IpcClientError && error.code === "CONFLICT") {
          this.needsRefresh = true;
          this.refreshKeepsError = true;
        }
      })
      .finally(() => {
        if (generation === this.generation) {
          this.busy = false;
          this.terminal.blockInput(false);
          this.offset = 0;
          if (this.needsRefresh) {
            this.needsRefresh = false;
            const keepError = this.refreshKeepsError;
            this.refreshKeepsError = false;
            this.load(true, keepError);
          } else {
            this.render();
          }
          this.terminal.notify();
        }
      });
  }

  private content(): { title: string; body: string[]; footer: string } {
    if (this.view === "list") {
      const labels = this.origins.map(
        (item) => `${item.origin} · ${statusLabel(item)} · 版本 ${item.bindingRevision}`,
      );
      return {
        title: "访问域名",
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
            : [this.loading ? "" : this.error ? "读取未成功" : "暂无已登记的外部域名"]),
          "",
          this.error,
          this.result,
        ],
        footer: "↑↓ 选择 · Enter 打开 · r 刷新 · Esc 返回控制面板",
      };
    }
    if (this.view === "confirm") {
      const item = this.origin;
      const enabling = item?.enabled === false;
      return {
        title: enabling ? "启用域名确认" : "停用域名确认",
        body: [
          `目标：${item?.origin ?? "未找到"}`,
          `版本：${item?.bindingRevision ?? 0}`,
          ...(item === undefined ? [] : impactLines(item)),
          "",
          `${this.confirmed ? "  " : "› "}取消`,
          `${this.confirmed ? "› " : "  "}确认${enabling ? "启用" : "停用"}`,
          "",
          this.busy ? "正在提交，请等待结果…" : "",
        ],
        footer: this.busy
          ? "写操作已发送，返回不会撤销 · Ctrl+C 停止"
          : "↑↓ 选择 · Enter 确认 · Esc 取消",
      };
    }
    const item = this.origin;
    return {
      title: "域名详情",
      body: [
        `域名：${item?.origin ?? "未找到"}`,
        `状态：${item === undefined ? "未知" : statusLabel(item)}`,
        `版本：${item?.bindingRevision ?? 0}`,
        "",
        ...(item === undefined ? [] : impactLines(item)),
        "",
        `最后读取：${new Date(this.startedAt).toLocaleString()}（本机时间 ${time(Date.now())}）`,
        "",
        this.result,
        this.error,
      ],
      footer:
        item === undefined
          ? "r 刷新 · Esc 返回列表"
          : this.uncertain
            ? "r 刷新核实 · Esc 返回列表"
            : `Enter ${item.enabled ? "停用" : "启用"} · r 刷新 · Esc 返回列表`,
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
            this.selected = Math.max(0, Math.min(this.origins.length - 1, this.selected + delta));
            this.selectedOrigin = this.origins[this.selected]?.origin ?? null;
            this.render();
          } else if (key.name === "return" && this.selectedOrigin !== null) {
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
          } else if (key.name === "return" && this.origin !== undefined && !this.uncertain) {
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
      this.origins = [];
      this.terminal.blockInput(false);
      this.terminal.render({ title: "返回", body: [], footer: "Ctrl+C 停止服务" });
    }
  }
}

export function runDomainsPage(deps: {
  terminal: TerminalSession;
  client: Pick<IpcClient, "request">;
}): Promise<void> {
  return new DomainsPage(deps.terminal, deps.client).run();
}
