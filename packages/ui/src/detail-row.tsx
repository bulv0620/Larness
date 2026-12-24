import type { ReactNode } from "react";
import { cn } from "./cn";

export interface DetailRowProps {
  label: ReactNode;
  value: ReactNode;
  align?: "right" | "left";
  className?: string;
}

export function DetailRow({ label, value, align = "right", className }: DetailRowProps) {
  return (
    <div
      className={cn(
        "flex min-h-[54px] items-baseline justify-between gap-5 px-4 py-3.5 font-ds text-[15px] leading-[22px] min-[900px]:min-h-[36px] min-[900px]:px-3.5 min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]",
        className,
      )}
    >
      <dt className="shrink-0 text-ds-ink-2">{label}</dt>
      <dd
        className={cn(
          "m-0 min-w-0 text-ds-ink [font-weight:450] [overflow-wrap:anywhere]",
          align === "right" ? "text-right" : "text-left",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
