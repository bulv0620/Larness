import { Button, cn, DetailRow, ErrorState } from "@larness/ui";
import { ChevronRight, type LucideIcon, Plus } from "lucide-react";
import type { ReactNode } from "react";

/** Full-height management page root; inner panes own their scrolling. */
export const MANAGEMENT_FILL_CLASS =
  "flex min-h-0 w-full max-w-[1120px] min-w-0 flex-1 flex-col overflow-hidden px-4 min-[900px]:px-8";

export const MANAGEMENT_FORM_PRIMARY_CLASS =
  "min-h-8 w-auto rounded-[12px] px-3.5 text-[13px] leading-[18px] max-[899px]:min-h-11 max-[899px]:rounded-[13px] max-[899px]:px-[18px] max-[899px]:text-[15px] max-[899px]:leading-[22px]";

export const MANAGEMENT_FORM_TEXT_CLASS =
  "min-h-8 w-auto rounded-[12px] px-3 text-[13px] leading-[18px] max-[899px]:min-h-11 max-[899px]:rounded-[13px] max-[899px]:text-[15px] max-[899px]:leading-[22px]";

export function ManagementFormActions({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

export function ManagementInfoGroup({
  children,
  className,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <dl
      aria-label={ariaLabel}
      className={cn("m-0 overflow-hidden rounded-ds-group bg-ds-content", className)}
    >
      {children}
    </dl>
  );
}

export function ManagementInfoRow({
  label,
  value,
  divider = true,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  divider?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      {divider ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-0 h-px bg-ds-divider"
        />
      ) : null}
      <DetailRow label={label} value={value} className={className} />
    </div>
  );
}

export function ManagementInfoBlock({
  label,
  children,
  divider = true,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  divider?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative px-4 py-3.5 font-ds min-[900px]:px-3.5 min-[900px]:py-2.5",
        className,
      )}
    >
      {divider ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-0 h-px bg-ds-divider min-[900px]:inset-x-3.5"
        />
      ) : null}
      <dt className="ds-type-body text-ds-ink-2">{label}</dt>
      <dd className="m-0 mt-2 min-w-0 ds-type-body text-ds-ink [font-weight:450] min-[900px]:mt-1.5">
        {children}
      </dd>
    </div>
  );
}

export function ManagementActionRow({
  icon: Icon,
  label,
  onClick,
  divider = false,
  tone = "default",
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  divider?: boolean;
  tone?: "default" | "danger";
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "relative flex min-h-[54px] w-full items-center gap-3 px-4 text-left font-ds ds-type-list transition-colors hover:bg-ds-hover ds-focus-ring-inset disabled:cursor-not-allowed disabled:text-ds-disabled disabled:hover:bg-transparent min-[900px]:min-h-[36px] min-[900px]:px-3.5",
        tone === "danger" ? "text-ds-danger" : "text-ds-ink",
      )}
    >
      {divider ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-11 right-0 top-0 h-px bg-ds-divider min-[900px]:left-10"
        />
      ) : null}
      <Icon
        size={16}
        aria-hidden="true"
        className={cn("shrink-0", tone === "danger" ? "text-ds-danger" : "text-ds-ink-2")}
      />
      <span className="min-w-0 flex-1 ds-wrap-pretty">{label}</span>
      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ds-ink-3" />
    </button>
  );
}

export function ManagementAddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-ds-secondary text-ds-ink transition-colors hover:bg-ds-hover ds-focus-ring min-[900px]:h-8 min-[900px]:w-auto min-[900px]:rounded-[10px] min-[900px]:bg-ds-action min-[900px]:px-3 min-[900px]:text-ds-action-ink min-[900px]:hover:bg-ds-action-hover"
    >
      <Plus size={20} aria-hidden="true" className="min-[900px]:size-4" />
      <span className="hidden text-[12.5px] leading-[18px] font-medium min-[900px]:inline">
        {label}
      </span>
    </button>
  );
}

export function ManagementLogSurface({
  id,
  label,
  children,
  full = false,
  className,
  tabIndex,
}: {
  id?: string;
  label: string;
  children: ReactNode;
  full?: boolean;
  className?: string;
  tabIndex?: number;
}) {
  return (
    <section
      id={id}
      aria-label={label}
      tabIndex={tabIndex}
      className={cn(
        "max-h-[230px] overflow-auto rounded-[12px] bg-[#0f1115] px-3.5 py-3.5 font-ds-mono text-[12px] leading-[19px] text-[#c7ccd4] ds-focus-ring",
        full && "min-h-[54vh] max-h-[calc(100dvh-190px)] rounded-[14px]",
        className,
      )}
    >
      <div className="m-0 whitespace-pre-wrap break-words font-[inherit] text-[inherit] [overflow-wrap:anywhere]">
        {children}
      </div>
    </section>
  );
}

export function ManagementErrorBlock({
  title,
  description,
  retryLabel = "重试",
  onRetry,
  banner = false,
  tone = "danger",
}: {
  title: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  banner?: boolean;
  tone?: "danger" | "warning";
}) {
  return (
    <ErrorState
      tone={tone}
      banner={banner}
      title={title}
      description={description}
      action={
        onRetry ? (
          <Button appearance="v321" variant="secondary" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : undefined
      }
    />
  );
}
