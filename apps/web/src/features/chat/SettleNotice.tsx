import type { ErrorItem, MessageItem } from "@larness/shared";
import { cn } from "@larness/ui";
import { AlertTriangle, Square } from "lucide-react";

type SettledOutcome = MessageItem["turnOutcome"];

/**
 * Only a failure is an incident. An interruption comes from outside the
 * conversation and a stop is the press the user just made, so both take the
 * neutral fill the plan card already uses; a failed turn is the only one that
 * spends the red tint.
 */
type NoticeTone = "neutral" | "danger";

interface NoticeCopy {
  /** What happened, in one short phrase. */
  label: string;
  /** Why it happened: the stored cause, or the provider's own detail. */
  reason?: string;
  /** Plain explanation for a voluntary stop; never invents counts or files. */
  description?: string;
  /** Stable error code from `turn.failed`, shown in mono ahead of the detail. */
  code?: string;
  tone: NoticeTone;
}

/**
 * The reducer stores the cause rather than a full sentence, so the header can
 * say what happened and the body only has to explain why.
 * `PROVIDER_UNAVAILABLE: provider request timed out` keeps its code, which is
 * the useful half when the provider message is a wall of text.
 */
function failureCopy(message: string): NoticeCopy {
  const match = /^([A-Z][A-Z0-9_]*):\s*([\s\S]+)$/.exec(message);
  if (match === null) return { label: "执行失败", reason: message, tone: "danger" };
  return { label: "执行失败", code: match[1], reason: match[2], tone: "danger" };
}

/**
 * Client-level errors are written as `发送失败：<detail>` by the store. Split
 * the prefix off when it reads as one, so the card keeps the same shape as
 * server-side notices; anything else stays a single line.
 */
function clientCopy(message: string): NoticeCopy {
  const index = message.indexOf("：");
  if (index < 2 || index > 6 || index === message.length - 1) {
    return { label: message, tone: "danger" };
  }
  return { label: message.slice(0, index), reason: message.slice(index + 1), tone: "danger" };
}

function describe(item: ErrorItem, outcome: SettledOutcome): NoticeCopy {
  // A client-level error has no turn slice and states its own condition; it
  // must not inherit the slice's outcome wording.
  if (item.turnId === undefined) return clientCopy(item.message);
  if (outcome === "interrupted") {
    return { label: "上次执行被中断", reason: item.message || undefined, tone: "neutral" };
  }
  if (outcome === "cancelled") {
    return {
      label: item.message,
      ...(item.message === "已停止当前执行。"
        ? { description: "本轮已完成的步骤与文件修改已保留。" }
        : {}),
      tone: "neutral",
    };
  }
  return failureCopy(item.message);
}

/**
 * A settled turn closes the step with a full-width settlement block: icon,
 * verdict and reason share one row, and recovery stays a secondary action
 * rather than competing with the answer. Still `role="alert"` and still in the
 * document flow: a settled turn is region state, not a transient toast.
 */
export function SettleNotice({
  item,
  turnOutcome,
  onRetry,
  retryDisabledReason,
}: {
  item: ErrorItem;
  turnOutcome?: SettledOutcome;
  onRetry?: () => void;
  retryDisabledReason?: string | null;
}) {
  const notice = describe(item, turnOutcome);
  const retryBlocked = retryDisabledReason != null && retryDisabledReason.length > 0;
  // A code already owns the second row, so keep the reason there with it; a
  // reason on its own rides along in the sentence instead of doubling the card.
  const inlineReason = notice.code === undefined ? notice.reason : undefined;
  const danger = notice.tone === "danger";
  return (
    <div
      role="alert"
      data-testid="timeline-error"
      data-tone={notice.tone}
      className={cn("ws321-settle", danger ? "is-danger" : "is-neutral")}
    >
      <div className="ws321-settle-head">
        <span className="ws321-settle-icon" aria-hidden="true">
          {danger ? (
            <AlertTriangle size={16} strokeWidth={1.9} />
          ) : (
            <Square size={12} fill="currentColor" strokeWidth={0} />
          )}
        </span>
        <div className="ws321-settle-copy">
          <strong>{notice.label}</strong>
          {notice.description === undefined ? null : (
            <span className="ws321-settle-reason">{notice.description}</span>
          )}
          {inlineReason === undefined ? null : (
            <span className="ws321-settle-reason">{inlineReason}</span>
          )}
          {notice.code === undefined ? null : (
            <span className="ws321-settle-code">
              <code>{notice.code}</code>
              {notice.reason === undefined ? null : (
                <>
                  <span aria-hidden="true"> · </span>
                  {notice.reason}
                </>
              )}
            </span>
          )}
        </div>
      </div>
      {onRetry === undefined && !retryBlocked ? null : (
        <div className="ws321-settle-actions">
          {onRetry === undefined ? null : (
            <button
              type="button"
              onClick={onRetry}
              disabled={retryBlocked}
              title={retryBlocked ? retryDisabledReason : undefined}
              className="ws321-settle-retry"
            >
              重试
            </button>
          )}
          {retryBlocked ? (
            <span className="ws321-settle-blocked">{retryDisabledReason}</span>
          ) : null}
        </div>
      )}
    </div>
  );
}
