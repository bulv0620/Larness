import type { ReactNode } from "react";
import { cn } from "./cn";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  size?: "compact" | "default";
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  size = "default",
  className,
}: EmptyStateProps) {
  const compact = size === "compact";
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center font-ds text-ds-ink",
        compact ? "px-5 py-6" : "px-5 pb-6 pt-[52px]",
        className,
      )}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className={cn(
            "grid shrink-0 place-items-center bg-ds-secondary text-ds-ink-2",
            compact
              ? "size-10 rounded-[13px] [&>svg]:size-5"
              : "size-[52px] rounded-[16px] [&>svg]:size-6",
          )}
        >
          {icon}
        </div>
      ) : null}
      <p className="font-ds text-[17px] leading-[23px] font-semibold text-ds-ink">{title}</p>
      {description ? (
        <p className="max-w-[300px] font-ds ds-type-caption ds-wrap-pretty text-ds-ink-2">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
