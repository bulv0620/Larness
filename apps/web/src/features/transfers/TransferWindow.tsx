import { cn } from "@larness/ui";
import { ArrowDownToLine, ArrowUpDown, ArrowUpFromLine, RotateCw, X } from "lucide-react";
import { openTransferWindow } from "./open";
import { transferPercent, useTransferStore } from "./store";

/**
 * Footer summary under the file segment. It is the only always-visible entry to
 * the transfers window, so it stays compact and quiet when nothing runs.
 */
export function TransferStatusBar({ hidden = false }: { hidden?: boolean }) {
  const transfers = useTransferStore((state) => state.transfers);
  if (hidden || !transfers.length) return null;

  const active = transfers.filter((item) => item.status === "queued" || item.status === "running");
  const failed = transfers.filter((item) => item.status === "failed").length;
  const conflicts = transfers.filter((item) => item.status === "conflict").length;
  const uploads = active.filter((item) => item.direction === "upload").length;
  const downloads = active.filter((item) => item.direction === "download").length;
  const labels: string[] = [];
  if (uploads) labels.push(`上传 ${uploads}`);
  if (downloads) labels.push(`下载 ${downloads}`);
  const known = active.filter((item) => item.size > 0);
  const percent =
    known.length && known.length === active.length
      ? Math.min(
          100,
          Math.round(
            (known.reduce((sum, item) => sum + item.loaded, 0) /
              known.reduce((sum, item) => sum + item.size, 0)) *
              100,
          ),
        )
      : null;
  const summary = labels.length
    ? `${labels.join(" · ")}${percent === null ? "" : ` · ${percent}%`}`
    : conflicts
      ? `${conflicts} 项待确认`
      : failed
        ? `${failed} 项失败`
        : transfers.length === 1
          ? transfers[0]?.direction === "download"
            ? "下载 1"
            : "上传 1"
          : "传输详情";

  return (
    <button
      type="button"
      data-testid="transfer-status"
      aria-label="查看传输详情"
      title="查看传输详情"
      onClick={openTransferWindow}
      className="group flex min-h-8 shrink-0 items-center gap-1.5 border-t border-line/60 px-3 text-[10.5px] text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
    >
      <ArrowUpDown size={12} strokeWidth={1.8} className="shrink-0 text-accent" />
      <span className="truncate">{summary}</span>
      {failed ? (
        <span className="shrink-0 rounded bg-danger/15 px-1 font-mono text-[9px] text-danger">
          {failed}
        </span>
      ) : null}
      {conflicts ? (
        <span className="shrink-0 rounded bg-warning/20 px-1 font-mono text-[9px] text-warning">
          {conflicts}
        </span>
      ) : null}
      <span className="ml-auto shrink-0 opacity-0 transition-opacity group-hover:opacity-100">
        详情
      </span>
    </button>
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
