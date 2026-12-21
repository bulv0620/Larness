import { cn } from "@larness/ui";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { LarnessLogo } from "@/components/common/LarnessLogo";

export interface AuthShellProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Current browser host; defaults to `window.location.host` (includes port / IPv6 brackets). */
  domain?: string;
  actions?: ReactNode;
  children?: ReactNode;
  /** Expandable help content displayed under a 44px disclosure. */
  help?: ReactNode;
  helpLabel?: string;
  helpId?: string;
  helpDisabled?: boolean;
  stage?: string;
  requestId?: string;
  className?: string;
}

function AuthHelp({
  content,
  disabled,
  label,
  id,
}: {
  content: ReactNode;
  disabled?: boolean;
  label: string;
  id: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2.5 w-full">
      <button
        type="button"
        className="inline-flex min-h-11 items-center gap-1 rounded-ds-control px-1.5 font-ds text-[14px] leading-[20px] font-medium text-ds-ink-2 transition-colors hover:text-ds-ink disabled:cursor-not-allowed disabled:text-ds-disabled ds-focus-ring"
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{label}</span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={cn(
            "transition-transform duration-[var(--ds-duration-overlay)] motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        id={id}
        data-open={open ? "true" : "false"}
        className={cn(
          "grid transition-[grid-template-rows] duration-[var(--ds-duration-expander)] ease-[var(--ds-ease-standard)] motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div
          data-auth-help-content="true"
          inert={!open}
          aria-hidden={open ? undefined : "true"}
          className={cn("min-h-0 overflow-hidden", open ? "visible" : "invisible")}
        >
          <div
            data-auth-help-panel="true"
            className="mt-0.5 rounded-ds-auth-panel bg-ds-content px-4 pt-[14px] pb-[15px] text-left shadow-ds-soft"
          >
            <div className="font-ds text-[13.5px] leading-[21px] text-ds-ink-2 ds-wrap-pretty">
              {content}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * V3.2.1 centered auth surface shared by login, registration, notice and
 * service-error views. It owns no auth state, requests or protocol logic.
 */
export function AuthShell({
  title,
  subtitle,
  domain,
  actions,
  children,
  help,
  helpLabel = "无法登录？",
  helpId = "login-help",
  helpDisabled,
  stage,
  requestId,
  className,
}: AuthShellProps) {
  const host = domain ?? window.location.host;
  return (
    <main
      className={cn(
        "flex min-h-dvh w-full flex-col overflow-x-hidden bg-ds-page font-ds text-ds-ink",
        className,
      )}
    >
      <div className="flex flex-1 flex-col pl-[var(--ds-safe-left)] pr-[var(--ds-safe-right)]">
        <div className="flex flex-1 flex-col px-[var(--ds-auth-pad-inline)] pt-[calc(var(--ds-safe-top)_+_var(--ds-auth-pad-top)_+_3vh)] pb-[calc(var(--ds-safe-bottom)_+_var(--ds-auth-pad-bottom)_+_3vh)]">
          <div
            data-auth-block="true"
            data-stage={stage}
            data-auth-stage={stage}
            data-request-id={requestId}
            className="mx-auto my-auto w-full min-w-0 max-w-[360px] -translate-y-[3vh] text-center"
          >
            <div className="flex flex-col items-center">
              <div
                data-auth-logo="true"
                className="grid size-16 shrink-0 place-items-center rounded-ds-auth-logo bg-ds-content text-ds-ink shadow-ds-auth-logo"
              >
                <LarnessLogo className="size-[34px]" />
              </div>
              <h1 className="mt-[22px] max-w-full font-ds text-ds-ink ds-type-auth-title ds-wrap-balance font-semibold tracking-[var(--ds-tracking-auth-title)]">
                {title}
              </h1>
              <p className="mt-1.5 max-w-full font-ds ds-type-auth-domain ds-wrap-anywhere tracking-[var(--ds-tracking-auth-domain)] text-ds-ink-2">
                {host}
              </p>
              {subtitle ? (
                <div className="mx-auto mt-2.5 max-w-[320px] font-ds text-[13.5px] leading-[21px] text-ds-ink-2 ds-wrap-pretty">
                  {subtitle}
                </div>
              ) : null}
            </div>

            {children}

            {actions ? (
              <div data-auth-actions="true" className="mt-9 flex w-full flex-col gap-2">
                {actions}
              </div>
            ) : null}

            {help ? (
              <AuthHelp content={help} disabled={helpDisabled} label={helpLabel} id={helpId} />
            ) : null}
          </div>
        </div>
      </div>
    </main>
  );
}
