import { type ReactNode, useCallback, useEffect, useRef } from "react";
import { Button } from "./button";
import { cn } from "./cn";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import { ErrorMessage } from "./error-message";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  danger?: boolean;
  pending?: boolean;
  confirmDisabled?: boolean;
  error?: string | null;
  onDismissError?: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  children?: ReactNode;
  className?: string;
  overlayClassName?: string;
  appearance?: "legacy" | "v321";
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  pendingLabel = "处理中…",
  danger = false,
  pending = false,
  confirmDisabled = false,
  error,
  onDismissError,
  onCancel,
  onConfirm,
  children,
  className,
  overlayClassName,
  appearance = "legacy",
}: ConfirmDialogProps) {
  const cancelButton = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const restoreFrame = useRef<number | null>(null);
  const wasOpen = useRef(false);
  const v321 = appearance === "v321";

  if (open && !wasOpen.current && typeof document !== "undefined") {
    previousFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  wasOpen.current = open;

  const cancelPendingRestore = useCallback(() => {
    if (restoreFrame.current !== null) {
      window.cancelAnimationFrame(restoreFrame.current);
      restoreFrame.current = null;
    }
  }, []);

  const restorePreviousFocus = useCallback(() => {
    const target = previousFocus.current;
    if (target === null || !target.isConnected || restoreFrame.current !== null) return;
    restoreFrame.current = window.requestAnimationFrame(() => {
      restoreFrame.current = null;
      const current = previousFocus.current;
      if (current?.isConnected) {
        current.focus({ preventScroll: true });
        previousFocus.current = null;
      }
    });
  }, []);

  useEffect(() => {
    if (open) {
      cancelPendingRestore();
      return;
    }
    restorePreviousFocus();
  }, [open, cancelPendingRestore, restorePreviousFocus]);

  useEffect(() => {
    cancelPendingRestore();
    return () => {
      restorePreviousFocus();
    };
  }, [cancelPendingRestore, restorePreviousFocus]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <DialogContent
        appearance={appearance}
        {...(v321 ? { role: "alertdialog" } : {})}
        className={cn(
          v321
            ? "w-[min(340px,calc(100vw-48px))] rounded-[24px] px-5 pt-[22px] pb-[18px] text-center pointer-events-auto md:w-[min(380px,calc(100vw-40px))] md:rounded-[var(--ds-radius-dialog)] md:px-[22px]"
            : "w-[min(420px,calc(100vw-40px))] space-y-3 pointer-events-auto",
          className,
        )}
        overlayClassName={overlayClassName}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelButton.current?.focus();
        }}
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription
              className={v321 ? "text-left text-[13.5px] leading-[20px]" : undefined}
            >
              {description}
            </DialogDescription>
          ) : null}
        </div>
        {children}
        {v321 ? (
          <ErrorMessage appearance="v321" message={error} onDismiss={onDismissError} />
        ) : (
          <ErrorMessage message={error} onDismiss={onDismissError} />
        )}
        {v321 ? (
          <div className="mt-[18px] flex flex-col gap-2 md:flex-row-reverse">
            <Button
              appearance="v321"
              variant={danger ? "danger" : "primary"}
              loading={pending}
              loadingLabel={pendingLabel}
              disabled={pending || confirmDisabled}
              className="min-h-[46px] max-[899px]:min-h-[46px] w-full flex-1 rounded-[14px] min-[900px]:min-h-8 min-[900px]:rounded-[12px]"
              onClick={onConfirm}
            >
              {confirmLabel}
            </Button>
            <Button
              ref={cancelButton}
              appearance="v321"
              variant="secondary"
              disabled={pending}
              className="min-h-[46px] max-[899px]:min-h-[46px] w-full flex-1 rounded-[14px] min-[900px]:min-h-8 min-[900px]:rounded-[12px]"
              onClick={onCancel}
            >
              取消
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button ref={cancelButton} variant="secondary" disabled={pending} onClick={onCancel}>
              取消
            </Button>
            <Button
              variant={danger ? "danger" : "primary"}
              disabled={pending || confirmDisabled}
              onClick={onConfirm}
            >
              {pending ? pendingLabel : confirmLabel}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
