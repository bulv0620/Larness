import type { AccessConfirmation, AccessKind } from "@larness/shared";
import type { IpcClient } from "../ipc/client.js";
import { formatPairingCode } from "../pairing/code.js";

export interface PairingItem {
  requestId: string;
  shortCode: string;
  status: string;
  clientLabel: string | null;
  clientOrigin: string | null;
  accessKind: AccessKind;
  currentExternalOrigin: string | null;
  bindingRevision: number;
  userAgent: string | null;
  createdAt: number;
  expiresAt: number;
}

export function pairingAccessConfirmation(
  item: Pick<PairingItem, "accessKind" | "bindingRevision" | "clientOrigin">,
): AccessConfirmation | undefined {
  if (item.clientOrigin === null) return undefined;
  return {
    origin: item.clientOrigin,
    accessKind: item.accessKind,
    bindingRevision: item.bindingRevision,
  };
}

export function pairingAccessNotice(
  item: Pick<PairingItem, "accessKind" | "clientOrigin" | "currentExternalOrigin">,
): string[] {
  const lines: string[] = [];
  if (item.accessKind === "https-candidate") {
    lines.push(`当前外部来源: ${item.currentExternalOrigin ?? "未绑定"}`);
    lines.push(`新外部来源: ${item.clientOrigin ?? "未知"}`);
    lines.push("确认并兑换后旧来源的连接、会话与未完成注册材料将失效；本机入口不受影响。");
  }
  if (item.accessKind === "https") {
    lines.push(`已确认外部来源: ${item.clientOrigin ?? "未知"}`);
  }
  return lines;
}

export interface PairingViewDeps {
  client: Pick<IpcClient, "request">;
  out(text: string): void;
  ask(message: string): Promise<string>;
}

export function formatPairingRequests(items: PairingItem[]): string {
  if (items.length === 0) {
    return "待审批注册申请: 无";
  }

  const lines = ["待审批注册申请:"];

  for (const item of items) {
    lines.push(
      `  ${item.shortCode}  ${item.clientOrigin ?? "unknown origin"}`,
      `    ${item.clientLabel ?? "unknown client"} · ${new Date(item.createdAt).toISOString()}`,
      `    入口: ${item.accessKind}`,
      ...pairingAccessNotice(item).map((line) => `    ${line}`),
    );
  }

  return lines.join("\n");
}

export async function runPairingView(deps: PairingViewDeps): Promise<void> {
  const listed = (await deps.client.request("pairing.list", { status: "pending" })) as {
    requests: PairingItem[];
  };

  deps.out(formatPairingRequests(listed.requests));

  if (listed.requests.length === 0) {
    return;
  }

  const shortCode = (await deps.ask("输入短编号审批（回车返回）: ")).trim();

  if (shortCode.length === 0) {
    return;
  }

  const item = listed.requests.find((request) => request.shortCode === shortCode);

  if (item === undefined) {
    deps.out("未找到该短编号对应的待审批申请");
    return;
  }

  const choice = (await deps.ask("a=允许注册 / d=拒绝: ")).trim().toLowerCase();

  if (choice === "d") {
    const confirmed = (await deps.ask("确认拒绝该申请？(y/N): ")).trim().toLowerCase() === "y";

    if (!confirmed) {
      return;
    }

    try {
      await deps.client.request("pairing.deny", { requestId: item.requestId });
      deps.out("已拒绝注册申请");
    } catch (error) {
      deps.out(`拒绝失败: ${error instanceof Error ? error.message : String(error)}`);
    }

    return;
  }

  if (choice !== "a") {
    return;
  }

  const confirmation = pairingAccessConfirmation(item);
  if (confirmation === undefined) {
    deps.out("该申请缺少来源信息，无法批准");
    return;
  }

  const notice = pairingAccessNotice(item);
  if (notice.length > 0) {
    deps.out(notice.join("\n"));
  }
  const confirmed = (await deps.ask("确认允许注册该申请？(y/N): ")).trim().toLowerCase() === "y";

  if (!confirmed) {
    return;
  }

  try {
    const result = (await deps.client.request("pairing.approve", {
      requestId: item.requestId,
      accessConfirmation: confirmation,
    })) as { code: string; expiresAt: number };

    deps.out(
      `配对码: ${formatPairingCode(result.code)}（${new Date(result.expiresAt).toISOString()} 前有效，仅显示一次）`,
    );
  } catch (error) {
    deps.out(`审批失败: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }

  await deps.ask("按回车返回控制面板: ");
}
