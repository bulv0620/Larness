import {
  BottomSheet,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  IconButton,
} from "@larness/ui";
import { X } from "lucide-react";
import { type ReactNode, type RefObject, useCallback, useEffect, useRef } from "react";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useOverlayHistory } from "@/navigation/useOverlayHistory";

type OverlayChild = ReactNode | ((dismiss: () => void) => ReactNode);

export interface ResponsiveOverlayProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: OverlayChild;
  footer?: OverlayChild;
  closeLabel?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

export function ResponsiveOverlay({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  closeLabel = "关闭",
  initialFocusRef,
}: ResponsiveOverlayProps) {
  const isDesktop = useMediaQuery("(min-width: 900px)");
  const dismiss = useOverlayHistory(open, onClose);
  const previousFocus = useRef<HTMLElement | null>(null);
  const restoreFrame = useRef<number | null>(null);
  const wasOpen = useRef(false);

  // Capture the trigger synchronously during render before Radix moves focus
  // into the dialog content.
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

  const renderSlot = (slot: OverlayChild | undefined): ReactNode =>
    typeof slot === "function" ? slot(dismiss) : slot;

  if (isDesktop) {
    return (
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) dismiss();
        }}
      >
        <DialogContent appearance="v321" size="md" className="px-5 pb-5 pt-[18px]">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <DialogTitle className="min-w-0 flex-1">{title}</DialogTitle>
            <IconButton
              appearance="v321"
              size="lg"
              label={closeLabel}
              onClick={dismiss}
              disabled={!open}
            >
              <X size={18} aria-hidden="true" />
            </IconButton>
          </div>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
          <div className="mt-4 space-y-4">{renderSlot(children)}</div>
          {footer !== undefined ? (
            <div className="mt-5 flex items-center justify-end gap-2">{renderSlot(footer)}</div>
          ) : null}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
      title={title}
      description={description}
      closeLabel={closeLabel}
      initialFocusRef={initialFocusRef}
      footer={
        footer === undefined ? undefined : (
          <div className="flex flex-col-reverse gap-2">{renderSlot(footer)}</div>
        )
      }
    >
      <div className="space-y-4">{renderSlot(children)}</div>
    </BottomSheet>
  );
}

export function OverlayCancelButton({
  onCancel,
  disabled = false,
}: {
  onCancel: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      appearance="v321"
      variant="ghost"
      size="md"
      disabled={disabled}
      onClick={onCancel}
      className="w-full min-[900px]:w-auto"
    >
      取消
    </Button>
  );
}
