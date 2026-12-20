import type { ReactNode } from "react";
import { cn } from "./cn";

export type StatusIndicatorTone = "ok" | "idle" | "warn" | "danger" | "info";

export interface StatusIndicatorProps {
  tone: StatusIndicatorTone;
  label: ReactNode;
  icon?: ReactNode;
  dot?: boolean;
  className?: string;
}

const toneClasses: Record<StatusIndicatorTone, string> = {
  ok: "text-ds-ink-2",
  idle: "text-ds-ink-2",
  warn: "text-ds-warning",
  danger: "text-ds-danger",
  info: "text-ds-ink-2",
};

const dotClasses: Record<StatusIndicatorTone, string> = {
  ok: "bg-ds-success",
  idle: "bg-ds-ink-3",
  warn: "bg-ds-warning",
  danger: "bg-ds-danger",
  info: "bg-ds-accent",
};

export function StatusIndicator({
  tone,
  label,
  icon,
  dot = false,
  className,
}: StatusIndicatorProps) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 font-ds ds-type-caption font-medium ds-wrap-pretty",
        toneClasses[tone],
        className,
      )}
    >
      {dot ? (
        <span
          data-status-dot="true"
          aria-hidden="true"
          className={cn("size-1.5 shrink-0 rounded-full", dotClasses[tone])}
        />
      ) : null}
      {icon ? (
        <span
          aria-hidden="true"
          className="flex size-3.5 shrink-0 items-center justify-center [&>svg]:size-3.5"
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0">{label}</span>
    </span>
  );
}
