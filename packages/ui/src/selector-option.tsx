import { type ComponentPropsWithRef, forwardRef, type ReactNode } from "react";
import { cn } from "./cn";

export type SelectorOptionVariant = "popover" | "sheet";

export interface SelectorOptionProps extends Omit<ComponentPropsWithRef<"button">, "title"> {
  leading?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  variant?: SelectorOptionVariant;
}

/**
 * Shared single-choice row used by desktop selector popovers and mobile bottom
 * sheets. Titles wrap instead of truncating so long project and model names
 * stay readable in narrow containers.
 */
export const SelectorOption = forwardRef<HTMLButtonElement, SelectorOptionProps>(
  function SelectorOption(
    {
      leading,
      title,
      description,
      trailing,
      selected = false,
      variant = "popover",
      className,
      type = "button",
      disabled,
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        data-selected={selected ? "true" : undefined}
        className={cn(
          "flex w-full select-none items-center gap-[11px] text-left font-ds text-ds-ink outline-none transition-colors ds-focus-ring",
          variant === "popover"
            ? "min-h-[50px] rounded-[13px] px-2"
            : "min-h-[52px] rounded-[14px] px-2.5 py-1.5",
          selected ? "bg-ds-selected hover:bg-ds-selected" : "hover:bg-ds-hover",
          disabled && "cursor-not-allowed text-ds-disabled hover:bg-transparent",
          className,
        )}
        {...props}
      >
        {leading ? (
          <span
            className={cn(
              "inline-flex w-[22px] shrink-0 justify-center",
              selected ? "text-ds-brand" : "text-ds-ink-2",
              disabled && "text-ds-disabled",
            )}
          >
            {leading}
          </span>
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn(
              "min-w-0 ds-wrap-anywhere font-[450] text-current",
              variant === "sheet" ? "text-[15.5px]" : "text-[15px]",
              "leading-[21px]",
              selected && "font-[550]",
            )}
          >
            {title}
          </span>
          {description ? (
            <span className="min-w-0 ds-wrap-anywhere text-[12.5px] leading-[18px] font-normal text-ds-ink-2">
              {description}
            </span>
          ) : null}
        </span>
        {trailing ? (
          <span className="flex shrink-0 items-center text-ds-ink-2">{trailing}</span>
        ) : null}
      </button>
    );
  },
);
