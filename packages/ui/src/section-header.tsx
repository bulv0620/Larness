import type { ReactNode } from "react";
import { cn } from "./cn";

export interface SectionHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  as?: "h2" | "h3";
  className?: string;
}

export function SectionHeader({
  title,
  description,
  action,
  as: Heading = "h2",
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "mb-2 flex items-end justify-between gap-3 pl-1 font-ds text-ds-ink-2 min-[900px]:mb-1.5",
        className,
      )}
    >
      <div className="min-w-0">
        <Heading className="ds-type-group-label font-medium text-ds-ink-2">{title}</Heading>
        {description ? <p className="mt-0.5 ds-type-caption text-ds-ink-2">{description}</p> : null}
      </div>
      {action ? (
        <div className="flex min-h-11 shrink-0 items-center justify-end min-[900px]:min-h-7">
          {action}
        </div>
      ) : null}
    </div>
  );
}
