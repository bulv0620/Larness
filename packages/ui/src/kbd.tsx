import type { ReactNode } from "react";
import { cn } from "./cn";

export interface KbdProps {
  children: ReactNode;
  className?: string;
  appearance?: "legacy" | "v321";
}

export function Kbd({ children, className, appearance = "legacy" }: KbdProps) {
  if (appearance === "v321") {
    return (
      <kbd
        className={cn(
          "inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-ds-control bg-ds-secondary px-1.5 font-ds text-[11px] leading-4 font-medium text-ds-ink-2",
          className,
        )}
      >
        {children}
      </kbd>
    );
  }
  return (
    <kbd
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-line bg-surface-2 px-1 font-sans text-[10px] font-medium text-ink-3",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
