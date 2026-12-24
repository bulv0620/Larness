import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface PageHeaderProps {
  title: ReactNode;
  level?: 1 | 2 | 3;
  variant?: "primary" | "detail" | "responsive";
  back?: { label: string; onClick?: () => void; href?: string };
  actions?: ReactNode;
  description?: ReactNode;
  className?: string;
}

function BackAction({
  back,
  className,
}: {
  back: NonNullable<PageHeaderProps["back"]>;
  className?: string;
}) {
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
  const classes = cn(
    "inline-flex min-h-11 min-w-11 shrink-0 items-center gap-px rounded-ds-control py-0 pl-0.5 pr-1.5 font-ds text-[15.5px] leading-[22px] font-medium text-ds-brand transition-colors hover:bg-ds-selected ds-focus-ring min-[900px]:min-h-8 min-[900px]:min-w-8 min-[900px]:text-[14px] min-[900px]:leading-[20px]",
    className,
  );
  if (back.href) {
    return (
      <a href={back.href} aria-label={back.label} className={classes} onClick={back.onClick}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" aria-label={back.label} className={classes} onClick={back.onClick}>
      {content}
    </button>
  );
}

export function PageHeader({
  title,
  level = 1,
  variant = "primary",
  back,
  actions,
  description,
  className,
}: PageHeaderProps) {
  const Heading = (level === 1 ? "h1" : level === 2 ? "h2" : "h3") as "h1" | "h2" | "h3";
  const titlePrimaryClasses = "min-w-0 flex-1 ds-page-title-primary ds-wrap-balance text-ds-ink";
  const compactHeadingBase =
    "min-w-0 whitespace-nowrap text-center font-ds font-semibold text-ds-ink";

  return (
    <div className={cn("font-ds text-ds-ink", className)}>
      {variant === "primary" ? (
        <>
          {back ? (
            <div className="-ml-1.5 mb-1 flex min-h-11 items-center min-[900px]:hidden">
              <BackAction back={back} />
            </div>
          ) : null}
          <div className="mb-6 mt-1 flex min-h-11 items-center justify-between gap-3 min-[900px]:mb-4 min-[900px]:mt-0 min-[900px]:min-h-8">
            <Heading className={titlePrimaryClasses}>{title}</Heading>
            {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
          </div>
        </>
      ) : (
        <>
          <div
            className={cn(
              "grid h-[52px] grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-center px-2.5 min-[900px]:flex min-[900px]:h-auto min-[900px]:min-h-8 min-[900px]:gap-3 min-[900px]:px-0",
              variant === "detail" ? "mb-2 min-[900px]:mb-3" : "mb-2 min-[900px]:mb-4",
            )}
          >
            <div
              className={cn(
                "min-w-0 justify-self-start",
                variant === "responsive" && "min-[900px]:hidden",
              )}
            >
              {back ? <BackAction back={back} className="-ml-1.5 min-[900px]:ml-0" /> : null}
            </div>
            <Heading
              className={cn(
                compactHeadingBase,
                variant === "detail"
                  ? "text-[17px] leading-[22px] tracking-[-0.012em] min-[900px]:flex-1 min-[900px]:text-left min-[900px]:text-[18px] min-[900px]:leading-[24px] min-[900px]:tracking-[-0.018em] min-[900px]:whitespace-normal min-[900px]:overflow-visible min-[900px]:text-clip"
                  : "text-[17px] leading-[22px] tracking-[-0.012em] min-[900px]:flex-1 min-[900px]:text-left min-[900px]:text-[22px] min-[900px]:leading-[28px] min-[900px]:tracking-[-0.023em] min-[900px]:whitespace-normal min-[900px]:overflow-visible min-[900px]:text-clip",
              )}
            >
              {title}
            </Heading>
            <div className="flex min-w-11 shrink-0 items-center justify-end gap-2 justify-self-end min-[900px]:ml-auto">
              {actions}
            </div>
          </div>
        </>
      )}
      {description ? (
        <p className="mt-1 px-1 font-ds ds-type-caption text-ds-ink-2">{description}</p>
      ) : null}
    </div>
  );
}
