import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";
import type { PageHeaderProps } from "./page-header";

export interface CompactNavigationProps {
  title: ReactNode;
  back: NonNullable<PageHeaderProps["back"]>;
  actions?: ReactNode;
  className?: string;
}

export function CompactNavigation({ title, back, actions, className }: CompactNavigationProps) {
  const content = (
    <>
      <ChevronLeft
        size={22}
        aria-hidden="true"
        className="size-[22px] shrink-0 min-[900px]:size-4"
      />
      <span className="whitespace-nowrap">{back.label}</span>
    </>
  );
  const backClasses =
    "inline-flex min-h-11 min-w-11 shrink-0 items-center gap-px rounded-ds-control py-0 pl-0.5 pr-1.5 font-ds text-[15.5px] leading-[22px] font-medium text-ds-brand transition-colors hover:bg-ds-selected ds-focus-ring min-[900px]:min-h-8 min-[900px]:min-w-8 min-[900px]:text-[14px] min-[900px]:leading-[20px]";
  return (
    <div
      className={cn(
        "grid h-[52px] grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-center px-2.5 font-ds text-ds-ink",
        className,
      )}
    >
      <div className="min-w-0 justify-self-start">
        {back.href ? (
          <a
            href={back.href}
            aria-label={back.label}
            className={backClasses}
            onClick={back.onClick}
          >
            {content}
          </a>
        ) : (
          <button
            type="button"
            aria-label={back.label}
            className={backClasses}
            onClick={back.onClick}
          >
            {content}
          </button>
        )}
      </div>
      <h1 className="min-w-0 whitespace-nowrap text-center font-ds text-[17px] leading-[22px] font-semibold tracking-[-0.012em] text-ds-ink min-[900px]:text-[18px] min-[900px]:leading-[24px]">
        {title}
      </h1>
      <div className="flex min-w-11 shrink-0 items-center justify-end gap-2 justify-self-end">
        {actions}
      </div>
    </div>
  );
}
