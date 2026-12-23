import type { ReactNode } from "react";
import { cn } from "./cn";

export type IconContainerTone = "amber" | "blue" | "teal" | "violet" | "slate" | "gray" | "danger";
export type IconContainerSize = "sm" | "md" | "lg";

export interface IconContainerProps {
  children: ReactNode;
  tone?: IconContainerTone;
  size?: IconContainerSize;
  className?: string;
}

const tones: Record<IconContainerTone, string> = {
  amber: "bg-[var(--ds-tone-amber-bg)] text-[var(--ds-tone-amber-fg)]",
  blue: "bg-[var(--ds-tone-blue-bg)] text-[var(--ds-tone-blue-fg)]",
  teal: "bg-[var(--ds-tone-teal-bg)] text-[var(--ds-tone-teal-fg)]",
  violet: "bg-[var(--ds-tone-violet-bg)] text-[var(--ds-tone-violet-fg)]",
  slate: "bg-[var(--ds-tone-slate-bg)] text-[var(--ds-tone-slate-fg)]",
  gray: "bg-[var(--ds-tone-gray-bg)] text-[var(--ds-tone-gray-fg)]",
  danger: "bg-ds-danger-soft text-ds-danger",
};

const sizes: Record<IconContainerSize, string> = {
  sm: "size-[30px] rounded-ds-icon [&>svg]:size-[17px]",
  md: "size-10 rounded-[12px] [&>svg]:size-5",
  lg: "size-[52px] rounded-[16px] [&>svg]:size-6",
};

export function IconContainer({
  children,
  tone = "gray",
  size = "sm",
  className,
}: IconContainerProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center font-ds",
        sizes[size],
        tones[tone],
        className,
      )}
    >
      {children}
    </div>
  );
}
