import type { z } from "zod";
import type { IpcClient } from "../ipc/client.js";
import { IpcClientError } from "../ipc/client.js";
import { shortMarkers } from "./markers.js";
import { disconnected, displayError } from "./page-error.js";
import { DevicesSchema, RevokeSchema } from "./schemas.js";
import { bodyLines, clipLine } from "./screen.js";
import type { TerminalSession } from "./terminal.js";

type DeviceEntry = z.infer<typeof DevicesSchema>["devices"][number];
type CredentialEntry = DeviceEntry["credentials"][number];

interface PasskeyRow {
  credentialId: string;
  deviceId: string;
  label: string;
  rpId: string | null;
  createdAt: number;
  lastUsedAt: number | null;
  activeSessionCount: number;
  revoked: boolean;
}

const LAST_WARNING =
  "这是当前域名最后一枚有效 Passkey；撤销后该域名下次需重新申请注册并经本机批准。";

const time = (value: number | null) =>
  value === null
    ? "从未"
    : `${new Date(value).toLocaleString()} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`;

function flattenCredentials(devices: DeviceEntry[]): PasskeyRow[] {
  return devices.flatMap((device) =>
    device.credentials.map((credential: CredentialEntry) => ({
      credentialId: credential.id,
      deviceId: device.id,
      label: device.label,
      rpId: credential.rpId,
      createdAt: credential.createdAt,
      lastUsedAt: credential.lastUsedAt,
      activeSessionCount:
        credential.revokedAt === null && device.revokedAt === null
          ? credential.activeSessionCount
          : 0,
      revoked: credential.revokedAt !== null || device.revokedAt !== null,
    })),
  );
}

type View = "list" | "detail" | "confirm";

class PasskeysPage {
  private view: View = "list";
  private rows: PasskeyRow[] = [];
  private markers = new Map<string, string>();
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

  private get row(): PasskeyRow | undefined {
    return this.rows.find((item) => item.credentialId === this.selectedId);
  }

  private marker(id: string): string {
    return this.markers.get(id) ?? id.slice(0, 8);
  }

  private isLastActive(row: PasskeyRow): boolean {
    if (row.revoked) return false;
    const key = row.rpId ?? "\u0000unknown";
    return (
      this.rows.filter((item) => !item.revoked && (item.rpId ?? "\u0000unknown") === key).length ===
      1
    );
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
      if (error.code === "CONFLICT") {
        return "CONFLICT：目标关联存在歧义或记录已变化，请刷新核对";
      }
      if (error.code === "NOT_FOUND") {
        return "NOT_FOUND：目标不存在或已变化，请刷新核对";
      }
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
      .request("devices.list")
      .then((value) => {
        if (generation !== this.generation) return;
        const previousId = this.selectedId;
        this.rows = flattenCredentials(DevicesSchema.parse(value).devices);
        this.markers = shortMarkers(this.rows.map((row) => row.credentialId));
        const previousIndex =
          previousId === null ? -1 : this.rows.findIndex((row) => row.credentialId === previousId);
        this.selected =
          previousIndex >= 0
            ? previousIndex
            : Math.max(0, Math.min(this.selected, this.rows.length - 1));
        this.selectedId = this.rows[this.selected]?.credentialId ?? null;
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
    const row = this.row;
    if (this.busy || this.uncertain || row === undefined || row.revoked || !this.confirmed) return;
    const generation = ++this.generation;
    this.busy = true;
    this.error = "";
    this.result = "";
    this.terminal.blockInput(true);
    const marker = this.marker(row.credentialId);
    this.render();
    void this.client
      .request("devices.revoke", {
        deviceId: row.deviceId,
        credentialId: row.credentialId,
      })
      .then((value) => {
        if (generation !== this.generation) return;
        const parsed = RevokeSchema.parse(value);
        this.result = `已撤销 Passkey ${marker}：结束 ${parsed.revokedSessions} 个会话`;
        this.confirmed = false;
        this.view = "detail";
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
    if (this.view === "list") {
      const labels = this.rows.map(
        (row) =>
          `${this.marker(row.credentialId)} · ${row.rpId ?? "未知域名"} · ${
            row.revoked ? "已撤销" : "有效"
          } · 会话 ${row.activeSessionCount}`,
      );
      return {
        title: "Passkey 管理",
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
            : [this.loading ? "" : this.error ? "读取未成功" : "暂无已登记的 Passkey"]),
          "",
          this.error,
          this.result,
        ],
        footer: "↑↓ 选择 · Enter 打开 · r 刷新 · Esc 返回控制面板",
      };
    }
    const row = this.row;
    const marker = row === undefined ? "未找到" : this.marker(row.credentialId);
    const domain = row?.rpId ?? "未知域名";
    if (this.view === "confirm") {
      return {
        title: "撤销 Passkey 确认",
        body: [
          "确认撤销这枚 Passkey？",
          `目标：${domain} · ${marker}`,
          `受影响有效会话：${row?.activeSessionCount ?? 0}`,
          "撤销后无法再使用这枚 Passkey 登录，将结束其全部关联会话。",
          "仅影响选中凭据；其他凭据与域名状态不变。",
          ...(row !== undefined && this.isLastActive(row) ? [LAST_WARNING] : []),
          "",
          `${this.confirmed ? "  " : "› "}取消`,
          `${this.confirmed ? "› " : "  "}确认撤销`,
          "",
          this.busy ? "正在提交，请等待结果…" : "",
        ],
        footer: this.busy
          ? "写操作已发送，返回不会撤销 · Ctrl+C 停止"
          : "↑↓ 选择 · Enter 确认 · Esc 取消",
      };
    }
    return {
      title: "Passkey 详情",
      body: [
        `凭据标识：${marker}`,
        `域名：${domain}`,
        `来源标签：${row?.label ?? "未知"}`,
        `状态：${row === undefined ? "未找到" : row.revoked ? "已撤销（只读）" : "有效"}`,
        `注册时间：${row === undefined ? "未知" : time(row.createdAt)}`,
        `最近使用：${row === undefined ? "未知" : time(row.lastUsedAt)}`,
        `有效登录会话数：${row?.activeSessionCount ?? 0}`,
        "",
        "撤销后无法再使用这枚 Passkey 登录，将结束其全部关联会话。",
        "其他凭据与域名状态不变；不会从系统密码管理器删除条目。",
        ...(row !== undefined && !row.revoked && this.isLastActive(row) ? [LAST_WARNING] : []),
        "",
        this.result,
        this.error,
      ],
      footer:
        row === undefined
          ? "r 刷新 · Esc 返回列表"
          : this.uncertain
            ? "结果待确认 · r 刷新核实 · Esc 返回列表"
            : row.revoked
              ? "只读 · r 刷新 · Esc 返回列表"
              : "Enter 撤销 Passkey · r 刷新 · Esc 返回列表",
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
            this.selected = Math.max(0, Math.min(this.rows.length - 1, this.selected + delta));
            this.selectedId = this.rows[this.selected]?.credentialId ?? null;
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
          } else if (
            key.name === "return" &&
            this.row !== undefined &&
            !this.row.revoked &&
            !this.uncertain
          ) {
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
      this.rows = [];
      this.terminal.blockInput(false);
      this.terminal.render({ title: "返回", body: [], footer: "Ctrl+C 停止服务" });
    }
  }
}

export function runPasskeysPage(deps: {
  terminal: TerminalSession;
  client: Pick<IpcClient, "request">;
}): Promise<void> {
  return new PasskeysPage(deps.terminal, deps.client).run();
}
