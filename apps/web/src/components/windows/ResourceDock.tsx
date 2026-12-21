import { cn } from "@larness/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpDown, FileCode2, GitCompare, Globe2, Server, SquareTerminal } from "lucide-react";
import { listProcesses, processesKey } from "@/features/processes/api";
import { openTransferWindow } from "@/features/transfers/open";
import { useTransferStore } from "@/features/transfers/store";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import type { WindowKind } from "@/lib/windowTypes";
import { activeWindowScope, activeWorkspaceScope } from "@/lib/workspaceScope";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";

const icons = {
  files: FileCode2,
  terminal: SquareTerminal,
  services: Server,
  browser: Globe2,
  "git-diff": GitCompare,
  transfers: ArrowUpDown,
};
export function ResourceDock() {
  const { data } = useSnapshot();
  const { projectId, sessionId } = useNavigationStore();
  const { windows, focusedId, open, restore } = useWindowStore();
  const transfers = useTransferStore((state) => state.transfers);
  const runningTransfers = transfers.filter(
    (item) => item.status === "queued" || item.status === "running",
  ).length;
  const failedTransfers = transfers.filter(
    (item) => item.status === "failed" || item.status === "conflict",
  ).length;
  const processes = useQuery({
    queryKey: processesKey(),
    queryFn: () => listProcesses(),
    enabled: !USE_MOCKS,
    refetchInterval: 3_000,
  });
  const serviceCount = USE_MOCKS
    ? data.services.filter((item) => item.projectId === projectId).length
    : (processes.data ?? []).filter(
        (item) => item.status === "RUNNING" && item.projectId === projectId,
      ).length;
  const scope = activeWindowScope(projectId, sessionId, data.sessions);
  const workspace = activeWorkspaceScope(projectId, sessionId, data.sessions);
  const current = windows.filter((win) => windowScopeKey(win) === scope);
  const launch = (kind: "terminal" | "services") => {
    const existing = current.find((win) => win.tabs[0]?.kind === kind);
    if (existing) {
      restore(existing.id);
      return;
    }
    const terminal = data.terminals.find((item) => item.projectId === projectId);
    const service = data.services.find((item) => item.projectId === projectId);
    open({
      kind,
      resourceId: USE_MOCKS
        ? kind === "terminal"
          ? (terminal?.id ?? "terminal:empty")
          : (service?.id ?? "services:empty")
        : `${kind}:empty`,
      title: USE_MOCKS
        ? kind === "terminal"
          ? (terminal?.title ?? "终端")
          : (service?.name ?? "服务")
        : kind === "terminal"
          ? "终端"
          : "服务",
      projectId,
      sessionId: "sessionId" in workspace ? workspace.sessionId : null,
      source: projectId ? "project" : "session",
    });
  };
  return (
    <div
      data-resource-dock
      className="pointer-events-none relative z-10 mb-1.5 flex justify-center px-1"
    >
      <nav
        aria-label="项目窗口"
        data-window-dock
        className="window-tabs-scroll pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[10px] border border-line bg-surface/90 p-0.5 shadow-[var(--shadow-card)] backdrop-blur-xl"
      >
        {(["terminal", "services"] as const).map((kind) => {
          const Icon = icons[kind];
          const win = current.find((item) => item.tabs[0]?.kind === kind);
          const active = win && !win.minimized && win.id === focusedId;
          return (
            <button
              key={kind}
              type="button"
              aria-label={kind === "terminal" ? "打开终端窗口" : "打开服务窗口"}
              aria-pressed={!!active}
              onClick={() => launch(kind)}
              className={cn(
                "flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 [@media(pointer:coarse)]:h-11 text-[11px] font-medium transition-colors",
                active
                  ? "bg-accent-soft text-accent"
                  : "text-ink-2 hover:bg-surface-2 hover:text-ink",
              )}
            >
              <Icon
                size={12}
                strokeWidth={1.7}
                className={kind === "terminal" ? "text-accent" : "text-success"}
              />
              {kind === "terminal" ? "终端" : "服务"}
              {kind === "services" && serviceCount > 0 ? (
                <span className="rounded bg-black/[.045] px-1 font-mono text-[9px] dark:bg-white/[.08]">
                  {serviceCount}
                </span>
              ) : null}
              {kind === "terminal" &&
              win &&
              win.tabs.filter((tab) => !tab.resourceId.endsWith(":empty")).length > 0 ? (
                <span className="rounded bg-black/[.045] px-1 font-mono text-[9px] dark:bg-white/[.08]">
                  {win.tabs.filter((tab) => !tab.resourceId.endsWith(":empty")).length}
                </span>
              ) : null}
            </button>
          );
        })}
        {transfers.length ? (
          <button
            type="button"
            aria-label="打开传输窗口"
            title="传输"
            onClick={openTransferWindow}
            className={cn(
              "flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition-colors [@media(pointer:coarse)]:h-11",
              transfers.some((item) => item.status === "queued" || item.status === "running")
                ? "text-accent"
                : "text-ink-2 hover:bg-surface-2 hover:text-ink",
            )}
          >
            <ArrowUpDown size={12} strokeWidth={1.7} className="text-accent" />
            传输
            {runningTransfers > 0 ? (
              <span className="rounded bg-black/[.045] px-1 font-mono text-[9px] dark:bg-white/[.08]">
                {runningTransfers}
              </span>
            ) : null}
            {failedTransfers > 0 ? (
              <span className="rounded bg-danger/15 px-1 font-mono text-[9px] text-danger">
                {failedTransfers}
              </span>
            ) : null}
          </button>
        ) : null}
        {current
          .filter(
            (win) =>
              win.minimized &&
              !["terminal", "services", "transfers"].includes(win.tabs[0]?.kind ?? ""),
          )
          .map((win) => {
            const tab = win.tabs.find((item) => item.id === win.activeTabId) ?? win.tabs[0];
            if (!tab) return null;
            const Icon = icons[tab.kind as WindowKind];
            return (
              <button
                key={win.id}
                type="button"
                aria-label={`恢复 ${tab.title}`}
                onClick={() => restore(win.id)}
                title={tab.title}
                className="flex h-6 max-w-32 shrink-0 items-center gap-1 rounded-md px-1.5 [@media(pointer:coarse)]:h-11 text-[11px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <Icon size={12} className="shrink-0 text-accent" />
                <span className="truncate">{tab.title}</span>
                {win.tabs.length > 1 ? (
                  <span className="text-[9px] text-ink-3">{win.tabs.length}</span>
                ) : null}
              </button>
            );
          })}
      </nav>
    </div>
  );
}
