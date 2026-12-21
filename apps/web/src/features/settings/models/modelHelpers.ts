import type { ApiCatalogGroup } from "@/lib/workspaceApi";

export interface ModelNotice {
  message: string;
  tone: "success" | "error" | "info";
  retry?: { label: string; run: () => void };
}

export type ModelNotify = (notice: ModelNotice) => void;

export function syncLabel(group: ApiCatalogGroup | undefined): string {
  if (group === undefined) return "目录未同步";
  if (group.candidatesOnly && group.syncedAt !== null) return "候选目录 · 调用待验证";
  if (group.syncedAt === null) return "尚未同步";
  const synced = `同步于 ${new Date(group.syncedAt).toLocaleString("zh-CN", { hour12: false })}`;
  return group.stale ? `${synced} · 待刷新` : synced;
}

export function enabledModelCount(group: ApiCatalogGroup | undefined): number {
  if (group === undefined) return 0;
  return group.models.filter((model) => model.visible !== false).length;
}
