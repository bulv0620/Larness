import type { ReactNode } from "react";
import { cn } from "./cn";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: ReactNode;
  "aria-label"?: string;
  disabled?: boolean;
  id?: string;
  appearance?: "v321";
  size?: "md" | "sm";
  className?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  "aria-label": ariaLabel,
  disabled = false,
  id,
  appearance = "v321",
  size = "md",
  className,
}: SwitchProps) {
  void appearance;
  const compact = size === "sm";
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      data-state={checked ? "checked" : "unchecked"}
      data-size={size}
      onClick={(event) => {
        event.stopPropagation();
        if (!disabled) onCheckedChange?.(!checked);
      }}
      className={cn(
        "inline-flex min-h-11 select-none items-center gap-2.5 rounded-ds-control font-ds text-ds-ink",
        "ds-focus-ring disabled:cursor-not-allowed disabled:text-ds-disabled",
        className,
      )}
    >
      <span
        data-switch-track=""
        aria-hidden="true"
        className={cn(
          "relative inline-flex shrink-0 items-center rounded-full transition-colors duration-[var(--ds-duration-toggle)] motion-reduce:transition-none",
          compact ? "h-[23px] w-[38px]" : "h-7 w-[46px]",
          disabled ? "bg-ds-control" : checked ? "bg-ds-accent" : "bg-ds-interactive",
        )}
      >
        <span
          data-switch-thumb=""
          className={cn(
            "absolute rounded-full bg-ds-content shadow-[0_1px_3px_rgba(0,0,0,0.22)] transition-transform duration-[var(--ds-duration-toggle)] motion-reduce:transition-none",
            compact ? "left-[2px] top-[2px] size-[19px]" : "left-0.5 top-0.5 size-6",
            checked && (compact ? "translate-x-[15px]" : "translate-x-[18px]"),
          )}
        />
      </span>
      {label !== undefined ? <span className="min-w-0 text-left ds-type-body">{label}</span> : null}
    </button>
  );
}
