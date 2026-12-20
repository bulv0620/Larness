import type { ReactNode } from "react";
import { cn } from "./cn";

export interface GroupedListProps {
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
  as?: "ul" | "div";
}

export function GroupedList({
  children,
  className,
  "aria-label": ariaLabel,
  as = "div",
}: GroupedListProps) {
  const classes = cn(
    "w-full overflow-hidden rounded-ds-group bg-ds-content font-ds text-ds-ink",
    as === "ul" ? "m-0 list-none p-0" : undefined,
    className,
  );
  if (as === "ul") {
    return (
      <ul aria-label={ariaLabel} className={classes}>
        {children}
      </ul>
    );
  }
  if (ariaLabel) {
    return (
      <section aria-label={ariaLabel} className={classes}>
        {children}
      </section>
    );
  }
  return <div className={classes}>{children}</div>;
}
