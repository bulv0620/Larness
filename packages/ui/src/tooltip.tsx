import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type { ReactElement, ReactNode } from "react";
import { cn } from "./cn";

export const TooltipProvider = TooltipPrimitive.Provider;

export interface HintProps {
  label: string;
  children: ReactElement;
  side?: "top" | "right" | "bottom" | "left";
  className?: string;
  appearance?: "legacy" | "v321";
  delayMs?: number;
}

export function Hint({
  label,
  children,
  side = "bottom",
  className,
  appearance = "legacy",
  delayMs,
}: HintProps) {
  return (
    <TooltipPrimitive.Root delayDuration={delayMs}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className={
            appearance === "v321"
              ? cn(
                  "z-[200] max-w-[240px] select-none rounded-lg bg-ds-action px-2.5 py-1.5 font-ds text-[12px] leading-[18px] font-medium text-ds-action-ink shadow-ds-float [overflow-wrap:anywhere]",
                  "data-[state=delayed-open]:animate-in",
                  className,
                )
              : cn(
                  "z-[200] select-none rounded-md bg-[#1d1d1f] px-2 py-1 text-[11px] font-medium text-white shadow-lg",
                  "data-[state=delayed-open]:animate-in dark:bg-[#f5f5f7] dark:text-[#1d1d1f]",
                  className,
                )
          }
        >
          {label}
          <TooltipPrimitive.Arrow
            className={
              appearance === "v321"
                ? "fill-[var(--ds-action-primary)]"
                : "fill-[#1d1d1f] dark:fill-[#f5f5f7]"
            }
          />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

export function Tooltip({ children }: { children: ReactNode }) {
  return <TooltipPrimitive.Provider delayDuration={250}>{children}</TooltipPrimitive.Provider>;
}
