import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "./cn";
import { LoadingIndicator } from "./loading-indicator";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "soft" | "text" | "danger";
export type ButtonSize = "sm" | "md" | "auth-primary" | "auth-secondary";
export type ButtonAppearance = "legacy" | "v321";

type LegacyVariant = "primary" | "secondary" | "ghost" | "soft" | "danger";
type LegacySize = "sm" | "md";

const variants: Record<LegacyVariant, string> = {
  primary:
    "bg-accent text-white shadow-[0_1px_2px_rgba(0,0,0,.12)] hover:brightness-110 active:brightness-95",
  secondary:
    "border border-line bg-surface text-ink shadow-[0_1px_1px_rgba(0,0,0,.03)] hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-black/[.045] hover:text-ink dark:hover:bg-white/[.06]",
  soft: "bg-accent-soft text-accent hover:bg-accent/20",
  danger:
    "bg-danger text-white shadow-[0_1px_2px_rgba(0,0,0,.12)] hover:brightness-110 active:brightness-95",
};

const sizes: Record<LegacySize, string> = {
  sm: "h-7 gap-1.5 rounded-lg px-2.5 text-[12px]",
  md: "h-8 gap-2 rounded-[9px] px-3 text-[12.5px]",
};

const v321Variants: Record<ButtonVariant, string> = {
  primary: "bg-ds-action text-ds-action-ink hover:bg-ds-action-hover",
  secondary: "bg-ds-secondary text-ds-ink hover:bg-ds-hover",
  ghost: "bg-transparent text-ds-ink-2 hover:bg-ds-hover hover:text-ds-ink",
  soft: "bg-ds-accent-soft text-ds-brand hover:bg-ds-selected",
  text: "bg-transparent text-ds-brand hover:bg-ds-accent-soft",
  danger: "bg-ds-danger text-ds-danger-ink hover:brightness-95",
};

const v321Sizes: Record<ButtonSize, string> = {
  sm: "min-h-8 rounded-ds-button px-2.5 text-[12.5px] leading-[18px] max-[899px]:min-h-11 max-[899px]:px-3 max-[899px]:text-[13px]",
  md: "min-h-8 rounded-ds-button px-3 text-[13px] leading-[18px] max-[899px]:min-h-11 max-[899px]:px-[18px]",
  "auth-primary":
    "min-h-[52px] w-full rounded-ds-auth-primary px-4 ds-type-auth-action shadow-ds-auth-primary",
  "auth-secondary": "min-h-[46px] w-full rounded-ds-auth-secondary px-4 ds-type-auth-secondary",
};

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leading?: ReactNode;
  appearance?: ButtonAppearance;
  loading?: boolean;
  loadingLabel?: string;
}

export function Button({
  variant = "secondary",
  size = "md",
  leading,
  appearance = "legacy",
  loading = false,
  loadingLabel,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  if (appearance === "v321") {
    const label = loading && loadingLabel !== undefined ? loadingLabel : children;
    return (
      <button
        type={type}
        disabled={disabled || loading}
        aria-busy={loading ? true : undefined}
        data-loading={loading ? "true" : undefined}
        className={cn(
          "inline-flex select-none items-center justify-center gap-2 font-ds font-medium transition-colors",
          "ds-focus-ring active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100",
          "disabled:cursor-not-allowed disabled:border-ds-control disabled:bg-ds-secondary disabled:text-ds-disabled disabled:shadow-none disabled:opacity-100",
          v321Variants[variant],
          v321Sizes[size],
          className,
        )}
        {...props}
      >
        {loading ? (
          <LoadingIndicator size="md" tone="current" aria-hidden className="text-current" />
        ) : (
          leading
        )}
        {label}
      </button>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading ? true : undefined}
      data-loading={loading ? "true" : undefined}
      className={cn(
        "inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas",
        "disabled:pointer-events-none disabled:opacity-45",
        variants[variant as LegacyVariant] ?? variants.secondary,
        sizes[size as LegacySize] ?? sizes.md,
        className,
      )}
      {...props}
    >
      {loading ? <LoadingIndicator size="sm" tone="current" aria-hidden /> : leading}
      {loading && loadingLabel !== undefined ? loadingLabel : children}
    </button>
  );
}
