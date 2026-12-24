import type { ReactNode } from "react";
import { cn } from "./cn";

export interface ListRowProps {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  as?: "button" | "a" | "div" | "li";
  onClick?: () => void;
  href?: string;
  current?: boolean;
  className?: string;
}

export function ListRow({
  leading,
  title,
  subtitle,
  meta,
  trailing,
  selected = false,
  disabled = false,
  as,
  onClick,
  href,
  current = false,
  className,
}: ListRowProps) {
  const tag = as ?? (href !== undefined ? "a" : onClick !== undefined ? "button" : "div");
  const classes = cn(
    "ds-list-row flex w-full items-center gap-3 px-3.5 py-2 text-left font-ds text-ds-ink transition-colors",
    subtitle
      ? "min-h-[68px] py-2.5 min-[900px]:min-h-[56px] min-[900px]:py-1.5"
      : "min-h-[54px] min-[900px]:min-h-[36px] min-[900px]:py-0",
    selected ? "bg-ds-selected hover:bg-ds-selected" : "hover:bg-ds-hover",
    disabled && "cursor-not-allowed text-ds-disabled hover:bg-transparent",
    tag === "button" || tag === "a" ? "ds-focus-ring-inset" : undefined,
    className,
  );
  const content = (
    <>
      {leading ? <span className="flex shrink-0 items-center">{leading}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="min-w-0 ds-type-list ds-wrap-pretty text-current">{title}</span>
        {subtitle ? (
          <span className="min-w-0 ds-type-caption text-ds-ink-2 ds-wrap-pretty">{subtitle}</span>
        ) : null}
      </span>
      {meta ? <span className="shrink-0 ds-type-caption text-ds-ink-2">{meta}</span> : null}
      {trailing ? <span className="flex shrink-0 items-center gap-2">{trailing}</span> : null}
    </>
  );
  const dataProps = {
    "data-selected": selected ? "true" : undefined,
    "data-leading": leading ? "true" : "false",
    "data-disabled": disabled ? "true" : undefined,
    "aria-current": current || selected ? true : undefined,
  };
  if (tag === "button") {
    return (
      <button
        type="button"
        disabled={disabled}
        className={classes}
        onClick={disabled ? undefined : onClick}
        {...dataProps}
      >
        {content}
      </button>
    );
  }
  if (tag === "a") {
    return (
      <a
        href={href}
        aria-disabled={disabled || undefined}
        className={classes}
        onClick={(event) => {
          if (disabled) {
            event.preventDefault();
            return;
          }
          onClick?.();
        }}
        {...dataProps}
      >
        {content}
      </a>
    );
  }
  if (tag === "li") {
    return (
      <li className={classes} {...dataProps}>
        {content}
      </li>
    );
  }
  return (
    <div className={classes} {...dataProps}>
      {content}
    </div>
  );
}
