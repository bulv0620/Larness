import type { ButtonHTMLAttributes, ReactNode } from "react";
import { forwardRef } from "react";
import { cn } from "./cn";

export type IconButtonSize = "sm" | "md" | "lg";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  tone?: "default" | "danger";
  appearance?: "legacy" | "v321";
  size?: IconButtonSize;
  children: ReactNode;
}

const v321Sizes: Record<IconButtonSize, string> = {
  sm: "h-8 w-8 rounded-ds-control ds-tap-44",
  md: "h-8 w-8 rounded-ds-control ds-tap-44",
  lg: "h-11 w-11 rounded-full",
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    label,
    active = false,
    tone = "default",
    appearance = "legacy",
    size = "md",
    className,
    children,
    type = "button",
    ...props
  },
  ref,
) {
  if (appearance === "v321") {
    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={label}
        aria-pressed={active || undefined}
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center transition-colors ds-focus-ring",
          "disabled:cursor-not-allowed disabled:text-ds-disabled disabled:hover:bg-transparent",
          active
            ? "bg-ds-selected text-ds-accent hover:bg-ds-selected hover:text-ds-accent"
            : "text-ds-ink-2 hover:bg-ds-hover hover:text-ds-ink",
          tone === "danger" && !active && "hover:bg-ds-danger-soft hover:text-ds-danger",
          v321Sizes[size],
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={cn(
        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
        "disabled:pointer-events-none disabled:opacity-40",
        active
          ? "bg-accent-soft text-accent"
          : "text-ink-2 hover:bg-black/[.05] hover:text-ink dark:hover:bg-white/[.07]",
        tone === "danger" && "hover:bg-danger/10 hover:text-danger",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});
