import { cn } from "@larness/ui";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpFromLine,
  ChevronRight,
  RotateCw,
  X,
} from "lucide-react";
import { openTransferWindow } from "./open";
import { type Transfer, transferPercent, useTransferStore } from "./store";

/**
 * Footer card under the file segment: a progress ring, the file that is moving
 * and the counts. The total counts every record in the store; the upload and
 * download readouts turn accent only while that direction has work. Progress,
 * failure detail and retry live in the transfers window.
 */
export function TransferStatusBar({ hidden = false }: { hidden?: boolean }) {
  const transfers = useTransferStore((state) => state.transfers);
  if (hidden || !transfers.length) return null;

  const active = transfers.filter((item) => item.status === "queued" || item.status === "running");
  const uploads = active.filter((item) => item.direction === "upload").length;
  const downloads = active.length - uploads;
  // Same set the dock badges as needing action: a conflict waits for an overwrite.
  const issues = transfers.filter(
    (item) => item.status === "failed" || item.status === "conflict",
  ).length;
  const current = active.find((item) => item.status === "running") ?? active[0] ?? null;

  return (
    <div className="shrink-0 px-3 pb-3">
      <button
        type="button"
        data-testid="transfer-status"
        aria-label={`查看传输详情：共 ${transfers.length} 项，上传 ${uploads}，下载 ${downloads}`}
        title="查看传输详情"
        onClick={openTransferWindow}
        className="group flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-surface/90 px-2.5 py-1.5 text-left text-[11px] text-ink-3 shadow-[var(--shadow-card)] backdrop-blur-xl transition-colors hover:border-accent/30 hover:bg-surface"
      >
        <ProgressRing percent={overallPercent(transfers)} idle={active.length === 0} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
          <span className="truncate font-medium text-ink">{current?.name ?? "队列已空闲"}</span>
          <span className="flex items-center gap-1.5 text-[10px]">
            <span className="flex items-center gap-1">
              共{" "}
              <span
                data-testid="transfer-total-count"
                className="min-w-[1.5ch] font-medium tabular-nums text-ink-2"
              >
                {transfers.length}
              </span>{" "}
              项
            </span>
            <span aria-hidden className="h-3 w-px shrink-0 bg-line/70" />
            <DirectionCount direction="upload" count={uploads} testId="transfer-upload-count" />
            <DirectionCount
              direction="download"
              count={downloads}
              testId="transfer-download-count"
            />
            {issues > 0 ? (
              <span
                data-testid="transfer-issue-count"
                title={`${issues} 项需处理`}
                className="shrink-0 rounded bg-danger/15 px-1 text-[10px] font-medium tabular-nums text-danger"
              >
                {issues}
              </span>
            ) : null}
          </span>
        </span>
        <ChevronRight
          size={11}
          strokeWidth={1.7}
          aria-hidden
          className="shrink-0 text-ink-3/70 transition-transform group-hover:translate-x-0.5"
        />
      </button>
    </div>
  );
}

/**
 * Byte-weighted progress across every record; records with an unknown size fall
 * back to the share of finished ones so a streamed download still moves.
 */
function overallPercent(list: Transfer[]): number {
  const sized = list.filter((item) => item.size > 0);
  if (sized.length) {
    const loaded = sized.reduce((sum, item) => sum + Math.min(item.loaded, item.size), 0);
    const total = sized.reduce((sum, item) => sum + item.size, 0);
    if (total > 0) return Math.max(0, Math.min(100, Math.round((loaded / total) * 100)));
  }
  const done = list.filter((item) => item.status === "done").length;
  return Math.round((done / Math.max(1, list.length)) * 100);
}

/** Decorative ring: the same readout is repeated in text right next to it. */
function ProgressRing({ percent, idle }: { percent: number; idle: boolean }) {
  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  // 刚开始的记录给一点可见的弧，0% 的环看起来像没有进度。
  const shown = idle ? percent : Math.max(6, percent);
  return (
    <span
      aria-hidden
      data-testid="transfer-progress-ring"
      data-percent={percent}
      className="relative grid size-5 shrink-0 place-items-center"
    >
      <svg viewBox="0 0 20 20" aria-hidden className="size-5 -rotate-90">
        <circle cx="10" cy="10" r={radius} fill="none" strokeWidth="2.2" className="stroke-line" />
        <circle
          cx="10"
          cy="10"
          r={radius}
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - shown / 100)}
          className={cn(
            "transition-[stroke-dashoffset] duration-300",
            idle ? "stroke-ink-3/40" : "stroke-accent",
          )}
        />
      </svg>
    </span>
  );
}

/**
 * One direction of the running summary. A zero keeps its slot at reduced
 * emphasis so the readout does not shift when a transfer starts or finishes.
 */
function DirectionCount({
  direction,
  count,
  testId,
}: {
  direction: Transfer["direction"];
  count: number;
  testId: string;
}) {
  const Icon = direction === "upload" ? ArrowUp : ArrowDown;
  return (
    <span
      data-testid={`${testId}-group`}
      data-active={count > 0 ? "true" : "false"}
      className={cn("flex items-center gap-0.5", count > 0 ? "text-accent" : "text-ink-3/50")}
    >
      <Icon size={12} strokeWidth={1.7} aria-hidden className="shrink-0" />
      <span data-testid={testId} className="min-w-[1.5ch] font-medium tabular-nums">
        {count}
      </span>
    </span>
  );
}

const labels: Record<string, string> = {
  queued: "等待中",
  running: "传输中",
  done: "已完成",
  failed: "失败",
  conflict: "已存在",
  cancelled: "已取消",
};

export function TransferWindow() {
  const transfers = useTransferStore((state) => state.transfers);
  const overwrite = useTransferStore((state) => state.overwrite);
  const retry = useTransferStore((state) => state.retry);
  const cancel = useTransferStore((state) => state.cancel);
  const remove = useTransferStore((state) => state.remove);
  const clearFinished = useTransferStore((state) => state.clearFinished);
  const active = transfers.filter(
    (item) => item.status === "queued" || item.status === "running",
  ).length;

  return (
    <div className="flex h-full min-h-0 flex-col text-[11px] text-ink-2">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line/60 px-3">
        <span className="text-ink">
          {active ? `${active} 项进行中` : transfers.length ? "没有进行中的传输" : "暂无传输"}
        </span>
        <span className="text-ink-3">共 {transfers.length} 项</span>
        <button
          type="button"
          className="ml-auto rounded px-1.5 py-1 text-[10.5px] text-ink-3 hover:bg-surface-2 hover:text-ink disabled:opacity-40"
          disabled={
            !transfers.some(
              (item) =>
                item.status !== "queued" && item.status !== "running" && item.status !== "conflict",
            )
          }
          onClick={clearFinished}
        >
          清除已完成
        </button>
      </div>
      {transfers.length ? (
        <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {transfers.map((transfer) => {
            const Icon = transfer.direction === "upload" ? ArrowUpFromLine : ArrowDownToLine;
            const percent = transferPercent(transfer);
            return (
              <li
                key={transfer.id}
                data-testid="transfer-row"
                className="flex items-center gap-2 rounded px-1.5 py-1.5 hover:bg-surface-2/60"
              >
                <Icon
                  size={13}
                  strokeWidth={1.8}
                  className={cn(
                    "shrink-0",
                    transfer.status === "failed"
                      ? "text-danger"
                      : transfer.status === "done"
                        ? "text-success"
                        : transfer.status === "conflict"
                          ? "text-warning"
                          : "text-accent",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-ink" title={transfer.path}>
                      {transfer.name}
                    </span>
                    <span className="ml-auto shrink-0 tabular-nums text-[10px] text-ink-3">
                      {transfer.status === "running" && percent !== null
                        ? `${percent}%`
                        : labels[transfer.status]}
                    </span>
                  </div>
                  {transfer.status === "running" ? (
                    <div className="mt-1 h-0.5 overflow-hidden rounded bg-surface-3">
                      <div
                        className="h-full bg-accent transition-[width]"
                        style={{ width: `${percent ?? 0}%` }}
                      />
                    </div>
                  ) : null}
                  {transfer.error ? (
                    <p
                      className={cn(
                        "mt-0.5 truncate text-[10px]",
                        transfer.status === "failed" ? "text-danger" : "text-warning",
                      )}
                      title={transfer.error}
                    >
                      {transfer.error}
                    </p>
                  ) : transfer.path !== transfer.name ? (
                    <p className="mt-0.5 truncate text-[10px] text-ink-3" title={transfer.path}>
                      {transfer.path}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  {transfer.status === "conflict" ? (
                    <button
                      type="button"
                      className="rounded px-1.5 py-0.5 text-[10px] text-warning hover:bg-warning/10"
                      onClick={() => overwrite(transfer.id)}
                    >
                      覆盖
                    </button>
                  ) : null}
                  {transfer.status === "failed" || transfer.status === "cancelled" ? (
                    <button
                      type="button"
                      aria-label={`重试 ${transfer.name}`}
                      title="重试"
                      className="rounded p-1 text-ink-3 hover:bg-surface-2 hover:text-ink"
                      onClick={() => retry(transfer.id)}
                    >
                      <RotateCw size={11} />
                    </button>
                  ) : null}
                  {transfer.status === "queued" || transfer.status === "running" ? (
                    <button
                      type="button"
                      aria-label={`取消 ${transfer.name}`}
                      title="取消"
                      className="rounded p-1 text-ink-3 hover:bg-surface-2 hover:text-ink"
                      onClick={() => cancel(transfer.id)}
                    >
                      <X size={11} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`移除 ${transfer.name}`}
                      title="移除"
                      className="rounded p-1 text-ink-3 hover:bg-surface-2 hover:text-ink"
                      onClick={() => remove(transfer.id)}
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-1 items-center justify-center text-[11px] text-ink-3">
          拖入或粘贴文件即可上传
        </div>
      )}
    </div>
  );
}
