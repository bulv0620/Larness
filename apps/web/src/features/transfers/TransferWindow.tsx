import { cn, EmptyState } from "@larness/ui";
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
    <div className="res321-transfer-status">
      <button
        type="button"
        data-testid="transfer-status"
        aria-label={`查看传输详情：共 ${transfers.length} 项，上传 ${uploads}，下载 ${downloads}`}
        title="查看传输详情"
        onClick={openTransferWindow}
        className="res321-transfer-status-btn group"
      >
        <ProgressRing percent={overallPercent(transfers)} idle={active.length === 0} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
          <span className="res321-transfer-status-name">{current?.name ?? "队列已空闲"}</span>
          <span className="res321-transfer-status-meta">
            <span className="flex items-center gap-1">
              共{" "}
              <span data-testid="transfer-total-count" className="res321-transfer-count">
                {transfers.length}
              </span>{" "}
              项
            </span>
            <span aria-hidden className="res321-transfer-sep" />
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
                className="res321-transfer-issue"
              >
                {issues}
              </span>
            ) : null}
          </span>
        </span>
        <ChevronRight
          size={13}
          strokeWidth={1.75}
          aria-hidden
          className="res321-transfer-chevron"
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
        <circle
          cx="10"
          cy="10"
          r={radius}
          fill="none"
          strokeWidth="2.2"
          className="res321-transfer-ring-track"
        />
        <circle
          cx="10"
          cy="10"
          r={radius}
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - shown / 100)}
          className={cn("res321-transfer-ring-value", idle && "is-idle")}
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
      className={cn("res321-transfer-direction", count > 0 && "is-active")}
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

function uploadDirectoryLabel(path: string, name: string): string {
  const normalized = path.replaceAll("\\", "/");
  if (normalized === name) return "工作区根目录";
  if (normalized.endsWith(`/${name}`)) {
    const directory = normalized.slice(0, -(name.length + 1));
    return directory || "工作区根目录";
  }
  return normalized || "工作区根目录";
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} ${unit}`;
}

function MobileTransferRow({
  transfer,
  overwrite,
  retry,
  cancel,
  remove,
}: {
  transfer: Transfer;
  overwrite: (id: string) => void;
  retry: (id: string) => void;
  cancel: (id: string) => void;
  remove: (id: string) => void;
}) {
  const done = transfer.status === "done";
  const Icon = transfer.direction === "upload" ? ArrowUpFromLine : ArrowDownToLine;
  const percent = transferPercent(transfer);
  const stateLabel =
    transfer.status === "running"
      ? transfer.direction === "upload"
        ? "上传中"
        : "下载中"
      : labels[transfer.status];
  const target =
    transfer.direction === "upload"
      ? `上传至 ${uploadDirectoryLabel(transfer.path, transfer.name)}`
      : "下载到浏览器";
  const size = transfer.size > 0 ? formatSize(transfer.size) : null;
  const showProgress = transfer.status === "running" || transfer.status === "queued" || done;

  return (
    <li
      data-testid="transfer-row"
      data-direction={transfer.direction}
      data-status={transfer.status}
      className="res321-transfer-row"
    >
      <span className="res321-transfer-row-iconbox">
        <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="res321-transfer-row-main">
        <div className="res321-transfer-row-top">
          <span className="res321-transfer-name" title={transfer.path}>
            {transfer.name}
          </span>
          <span
            className={cn(
              "res321-transfer-state",
              done && "is-success",
              transfer.status === "failed" && "is-danger",
              transfer.status === "conflict" && "is-warning",
            )}
          >
            {stateLabel}
          </span>
        </div>
        <div className="res321-transfer-row-sub">
          <span className="res321-transfer-target" title={transfer.path}>
            {target}
            {size ? ` · ${size}` : ""}
          </span>
          {percent !== null ? <span className="res321-transfer-percent">{percent}%</span> : null}
        </div>
        {showProgress ? (
          <div
            className="res321-transfer-progress"
            role="progressbar"
            aria-label={`${transfer.name} 进度`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent ?? 0}
          >
            <div
              className={cn("res321-transfer-progress-bar", done && "is-success")}
              style={{ width: `${percent ?? 0}%` }}
            />
          </div>
        ) : null}
        {transfer.error ? (
          <p
            className={cn(
              "res321-transfer-error",
              transfer.status === "failed" ? "is-danger" : "is-warning",
            )}
            title={transfer.error}
          >
            {transfer.error}
          </p>
        ) : null}
      </div>
      <div className="res321-transfer-actions">
        {transfer.status === "conflict" ? (
          <button
            type="button"
            className="res321-transfer-overwrite"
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
            className="res321-transfer-icon"
            onClick={() => retry(transfer.id)}
          >
            <RotateCw size={14} />
          </button>
        ) : null}
        {transfer.status === "queued" || transfer.status === "running" ? (
          <button
            type="button"
            aria-label={`取消 ${transfer.name}`}
            title="取消"
            className="res321-transfer-icon"
            onClick={() => cancel(transfer.id)}
          >
            <X size={14} />
          </button>
        ) : (
          <button
            type="button"
            aria-label={`移除 ${transfer.name}`}
            title="移除"
            className="res321-transfer-icon"
            onClick={() => remove(transfer.id)}
          >
            <X size={14} />
          </button>
        )}
      </div>
    </li>
  );
}

export function TransferWindow({ mobile = false }: { mobile?: boolean }) {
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
    <div className={cn("res321-transfer-window", mobile && "is-mobile")}>
      {mobile || transfers.length === 0 ? null : (
        <div className="res321-transfer-head">
          <span className="text-ink">{active ? `${active} 项进行中` : "没有进行中的传输"}</span>
          <span className="text-ink-3">共 {transfers.length} 项</span>
          <button
            type="button"
            className="res321-transfer-clear"
            disabled={
              !transfers.some(
                (item) =>
                  item.status !== "queued" &&
                  item.status !== "running" &&
                  item.status !== "conflict",
              )
            }
            onClick={clearFinished}
          >
            清除已完成
          </button>
        </div>
      )}
      {transfers.length ? (
        <ul className="res321-transfer-list">
          {transfers.map((transfer) => {
            if (mobile)
              return (
                <MobileTransferRow
                  key={transfer.id}
                  transfer={transfer}
                  overwrite={overwrite}
                  retry={retry}
                  cancel={cancel}
                  remove={remove}
                />
              );
            const Icon = transfer.direction === "upload" ? ArrowUpFromLine : ArrowDownToLine;
            const percent = transferPercent(transfer);
            return (
              <li key={transfer.id} data-testid="transfer-row" className="res321-transfer-row">
                <Icon
                  size={13}
                  strokeWidth={1.8}
                  className={cn(
                    "res321-transfer-row-icon",
                    transfer.status === "failed"
                      ? "is-danger"
                      : transfer.status === "done"
                        ? "is-success"
                        : transfer.status === "conflict"
                          ? "is-warning"
                          : "is-accent",
                  )}
                />
                <div className="res321-transfer-row-main">
                  <div className="res321-transfer-row-top">
                    <span className="res321-transfer-name" title={transfer.path}>
                      {transfer.name}
                    </span>
                    <span className="res321-transfer-state">
                      {transfer.status === "running" && percent !== null
                        ? `${percent}%`
                        : labels[transfer.status]}
                    </span>
                  </div>
                  {transfer.status === "running" ? (
                    <div className="res321-transfer-progress">
                      <div
                        className="res321-transfer-progress-bar"
                        style={{ width: `${percent ?? 0}%` }}
                      />
                    </div>
                  ) : null}
                  {transfer.error ? (
                    <p
                      className={cn(
                        "res321-transfer-error",
                        transfer.status === "failed" ? "is-danger" : "is-warning",
                      )}
                      title={transfer.error}
                    >
                      {transfer.error}
                    </p>
                  ) : transfer.path !== transfer.name ? (
                    <p className="res321-transfer-path" title={transfer.path}>
                      {transfer.path}
                    </p>
                  ) : null}
                </div>
                <div className="res321-transfer-actions">
                  {transfer.status === "conflict" ? (
                    <button
                      type="button"
                      className="res321-transfer-overwrite"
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
                      className="res321-transfer-icon"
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
                      className="res321-transfer-icon"
                      onClick={() => cancel(transfer.id)}
                    >
                      <X size={11} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`移除 ${transfer.name}`}
                      title="移除"
                      className="res321-transfer-icon"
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
        <EmptyState
          size="compact"
          icon={<ArrowUpFromLine />}
          title="暂无传输"
          className="min-h-0 flex-1 py-6"
        />
      )}
    </div>
  );
}
