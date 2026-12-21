import { type ReactNode, useRef } from "react";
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
  const v321 = appearance === "v321";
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
            ? "w-[min(380px,calc(100vw-40px))] px-[22px] pt-[22px] pb-[18px] text-center pointer-events-auto"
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
            <DialogDescription className={v321 ? "text-left" : undefined}>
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
          <div className="flex flex-col gap-2 pt-1.5 md:flex-row-reverse">
            <Button
              appearance="v321"
              variant={danger ? "danger" : "primary"}
              loading={pending}
              loadingLabel={pendingLabel}
              disabled={pending || confirmDisabled}
              className="min-h-[46px] w-full flex-1 rounded-[14px] md:min-h-[42px]"
              onClick={onConfirm}
            >
              {confirmLabel}
            </Button>
            <Button
              ref={cancelButton}
              appearance="v321"
              variant="secondary"
              disabled={pending}
              className="min-h-[46px] w-full flex-1 rounded-[14px] md:min-h-[42px]"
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
