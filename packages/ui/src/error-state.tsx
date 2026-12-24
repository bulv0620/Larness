import { CircleAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type ErrorStateTone = "danger" | "warning";

export interface ErrorStateProps {
  tone?: ErrorStateTone;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  banner?: boolean;
  className?: string;
}

export function ErrorState({
  tone = "danger",
  title,
  description,
  icon,
  action,
  banner = false,
  className,
}: ErrorStateProps) {
  const danger = tone === "danger";
  const Icon = danger ? CircleAlert : TriangleAlert;
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 font-ds text-ds-ink",
        banner
          ? cn(
              "rounded-[14px] border px-3 py-3",
              danger
                ? "border-ds-danger-border bg-ds-danger-surface"
                : "border-transparent bg-ds-warning-soft",
            )
          : "rounded-ds-group bg-ds-content p-4 min-[900px]:p-3",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center [&>svg]:size-4",
          danger ? "text-ds-danger" : "text-ds-warning",
        )}
      >
        {icon ?? <Icon />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] leading-[20px] font-semibold text-ds-ink min-[900px]:text-[14px] min-[900px]:leading-[20px]">
          {title}
        </p>
        {description ? (
          <p className="mt-0.5 font-ds ds-type-caption text-[12px] leading-[18px] text-ds-ink-2 [overflow-wrap:anywhere]">
            {description}
          </p>
        ) : null}
        {action ? <div className="mt-2.5 flex flex-wrap items-center gap-2">{action}</div> : null}
      </div>
    </div>
  );
}
