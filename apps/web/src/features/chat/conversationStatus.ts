import type { TimelineItem } from "@larness/shared";
import { pendingApprovals } from "@/lib/pendingApprovals";
import { pendingInputRequests } from "@/lib/pendingInputRequests";
import type { TimelineConnection, TurnPhase } from "@/stores/timelineStore";

export type ConversationStatusTone = "ok" | "live" | "warn" | "danger" | "idle";

export interface ConversationStatus {
  text: string;
  tone: ConversationStatusTone;
}

export function formatTurnDuration(durationMs: number | undefined): string | null {
  if (durationMs === undefined || !Number.isFinite(durationMs) || durationMs < 1000) return null;
  const totalSeconds = Math.round(durationMs / 1000);
  if (totalSeconds < 60) return `${totalSeconds} 秒`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${minutes} 分` : `${minutes} 分 ${seconds} 秒`;
}

/**
 * Derives the conversation status shown in the header/top bar from the real
 * timeline projection, turn phase and WebSocket connection state. No synthetic
 * state is invented when a session has no recorded outcome.
 */
export function conversationStatus(
  items: TimelineItem[],
  phase: TurnPhase,
  connection: TimelineConnection,
  load?: { loading: boolean; error: string | null },
): ConversationStatus {
  if (load?.error != null) return { text: "加载失败", tone: "danger" };
  if (load?.loading === true) return { text: "正在加载", tone: "idle" };
  if (connection !== "connected") {
    if (connection === "connecting" || connection === "awaiting_subscribe") {
      return { text: "正在连接", tone: "warn" };
    }
    return { text: "正在同步", tone: "warn" };
  }
  const waitingInput = pendingInputRequests(items).length > 0 || phase === "waiting_input";
  const waitingApproval = pendingApprovals(items).length > 0 || phase === "waiting_approval";
  if (phase === "cancelling") return { text: "正在停止", tone: "warn" };
  if (waitingInput) return { text: "等待回答", tone: "warn" };
  if (waitingApproval) return { text: "等待批准", tone: "warn" };
  if (phase !== "idle") return { text: "运行中", tone: "live" };

  let lastUser: Extract<TimelineItem, { kind: "message" }> | undefined;
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item?.kind === "message" && item.role === "user") {
      lastUser = item;
      break;
    }
  }
  switch (lastUser?.turnOutcome) {
    case "failed":
      return { text: "执行失败", tone: "danger" };
    case "cancelled":
    case "interrupted":
      return { text: "已停止", tone: "idle" };
    case "completed":
      return { text: "已完成", tone: "ok" };
    default:
      return { text: "空闲", tone: "idle" };
  }
}

export function conversationDurationLabel(items: TimelineItem[]): string | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item?.kind === "message" && item.role === "user") {
      return formatTurnDuration(item.durationMs);
    }
  }
  return null;
}
