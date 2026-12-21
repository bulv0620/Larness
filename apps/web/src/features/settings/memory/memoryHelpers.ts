import type { MemoryBudget, MemoryDto } from "@larness/shared";
import { ApiError, operationError } from "@/lib/api";

export type MemoryFilterStatus = "active" | "review" | "evicted";

export interface MemoryNotice {
  tone: "success" | "error" | "info";
  message: string;
}

export type MemoryNotify = (notice: MemoryNotice) => void;

export const memoryStatusOptions: readonly { value: MemoryFilterStatus; label: string }[] = [
  { value: "active", label: "生效中" },
  { value: "review", label: "待审核" },
  { value: "evicted", label: "已遗忘" },
];

export const memoryProjectKindOptions: readonly { value: string; label: string }[] = [
  { value: "fact", label: "fact" },
  { value: "command", label: "command" },
  { value: "gotcha", label: "gotcha" },
  { value: "decision", label: "decision" },
];

export const MEMORY_KEY_PATTERN = /^[a-z0-9][a-z0-9._-]{2,79}$/;

export function formatMemoryBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

export function memoryBudgetPercent(budget: MemoryBudget): number {
  return Math.min(
    100,
    Math.round((budget.activeBytes / Math.max(1, budget.limits.activeBytes)) * 100),
  );
}

export function memoryStatusLabel(status: MemoryDto["status"]): string {
  switch (status) {
    case "active":
      return "生效中";
    case "review":
      return "待审核";
    case "evicted":
      return "已遗忘";
    case "rejected":
      return "已拒绝";
    case "superseded":
      return "已替代";
    case "expired":
      return "已过期";
  }
}

export function memoryStatusToneClass(status: MemoryDto["status"]): string {
  if (status === "active") return "bg-ds-success-soft text-ds-success";
  if (status === "review") return "bg-ds-warning-soft text-ds-warning";
  return "bg-ds-secondary text-ds-ink-2";
}

export function formatMemoryTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
}

export function memoryErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "VERSION_CONFLICT":
        return "记忆已被其他客户端修改，请刷新后重试。";
      case "MEMORY_KEY_TAKEN":
        return "该 key 已有生效中的记忆。";
      case "MEMORY_SECRET_REJECTED":
        return "内容包含疑似密钥，已拒绝保存。";
      case "MEMORY_BUDGET_FULL":
        return "记忆预算已满，请先清理或遗忘旧记忆。";
      case "MEMORY_DISABLED":
        return "项目记忆已停用。";
      case "MEMORY_SCOPE_FORBIDDEN":
        return "当前作用域不允许该操作。";
      case "MEMORY_SUPPRESSED":
        return "该记忆仍在 90 天抑制期内。";
      case "MEMORY_INVALID_STATE":
        return "当前状态不允许该操作。";
      case "MEMORY_RATE_LIMITED":
        return "记忆写入过于频繁，请稍后重试。";
    }
  }
  return operationError(error, fallback);
}
