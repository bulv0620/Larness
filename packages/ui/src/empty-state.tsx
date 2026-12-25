import type { ReactNode } from "react";
import { cn } from "./cn";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  /** Necessary reason for non-empty states such as missing or unavailable targets. */
  reason?: ReactNode;
  action?: ReactNode;
  size?: "compact" | "default";
  tone?: "default" | "inverse";
  className?: string;
}

export function EmptyState({
  icon,
  title,
  reason,
  action,
  size = "default",
  tone = "default",
  className,
}: EmptyStateProps) {
  const compact = size === "compact";
  const inverse = tone === "inverse";
  return (
    <div
      data-empty-state="true"
      className={cn(
        "flex min-h-[240px] w-full flex-1 flex-col items-center justify-center gap-2.5 px-5 py-8 text-center font-ds",
        inverse ? "[color:var(--res-term-ink,#e6e9ef)]" : "text-ds-ink",
        compact && "min-h-[180px] gap-2 px-4 py-6",
        className,
      )}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className={cn(
            "grid shrink-0 place-items-center",
            inverse
              ? "[background:rgba(255,255,255,0.08)] [color:var(--res-term-dim,#8c93a0)]"
              : "bg-ds-secondary text-ds-ink-2",
            compact
              ? "size-10 rounded-[13px] [&>svg]:size-5"
              : "size-[44px] rounded-[14px] [&>svg]:size-[22px]",
          )}
        >
          {icon}
        </div>
      ) : null}
      <p
        className={cn(
          "max-w-[min(100%,380px)] font-ds ds-wrap-pretty font-normal",
          inverse ? "[color:var(--res-term-dim,#8c93a0)]" : "text-ds-ink-2",
          compact ? "text-[13px] leading-[18px]" : "text-[14px] leading-[20px]",
        )}
      >
        {title}
      </p>
      {reason ? (
        <p className="max-w-[min(100%,380px)] font-ds ds-type-caption ds-wrap-pretty text-current opacity-70">
          {reason}
        </p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
