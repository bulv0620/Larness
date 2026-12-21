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
import { type ReactNode, type RefObject, useEffect, useRef } from "react";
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
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      previousFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    } else if (!open && wasOpen.current) {
      const target = previousFocus.current;
      previousFocus.current = null;
      if (target?.isConnected) {
        window.requestAnimationFrame(() => {
          if (target.isConnected) target.focus({ preventScroll: true });
        });
      }
    }
    wasOpen.current = open;
  }, [open]);

  useEffect(
    () => () => {
      const target = previousFocus.current;
      previousFocus.current = null;
      if (target?.isConnected) {
        window.requestAnimationFrame(() => {
          if (target.isConnected) target.focus({ preventScroll: true });
        });
      }
    },
    [],
  );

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
        <DialogContent appearance="v321" size="md">
          <div className="flex items-start justify-between gap-3">
            <DialogTitle className="min-w-0 flex-1">{title}</DialogTitle>
            <IconButton
              appearance="v321"
              size="sm"
              label={closeLabel}
              className="-mr-1 -mt-1"
              onClick={dismiss}
              disabled={!open}
            >
              <X size={16} aria-hidden="true" />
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
      <div className="space-y-4 pb-2">{renderSlot(children)}</div>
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
