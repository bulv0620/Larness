import { cn } from "./cn";

export type LoadingIndicatorSize = "sm" | "md" | "lg";
export type LoadingIndicatorTone = "accent" | "current" | "danger";

export interface LoadingIndicatorProps {
  size?: LoadingIndicatorSize;
  label?: string;
  inline?: boolean;
  tone?: LoadingIndicatorTone;
  className?: string;
  "aria-hidden"?: boolean;
}

const sizeClasses: Record<LoadingIndicatorSize, string> = {
  sm: "size-3",
  md: "size-4",
  lg: "size-5",
};

const toneClasses: Record<LoadingIndicatorTone, string> = {
  accent: "text-ds-accent",
  current: "text-current",
  danger: "text-ds-danger",
};

export function LoadingIndicator({
  size = "md",
  label,
  inline = false,
  tone = "accent",
  className,
  "aria-hidden": ariaHidden,
}: LoadingIndicatorProps) {
  const icon = (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn(
        "shrink-0 animate-spin motion-reduce:animate-none",
        sizeClasses[size],
        toneClasses[tone],
        className,
      )}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
  if (!label) return icon;
  return (
    <span
      role="status"
      aria-live="polite"
      aria-hidden={ariaHidden}
      className={cn(
        "inline-flex items-center",
        inline ? "gap-2 align-middle" : undefined,
        className,
      )}
    >
      {icon}
      <span className="sr-only">{label}</span>
    </span>
  );
}
