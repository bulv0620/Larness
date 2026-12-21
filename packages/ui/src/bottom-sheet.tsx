import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { cn } from "./cn";
import { ToastHost } from "./toast";

export interface BottomSheetProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onOpenAutoFocus?: (event: Event) => void;
  className?: string;
  contentClassName?: string;
}

export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  closeLabel = "关闭",
  initialFocusRef,
  onOpenAutoFocus,
  className,
  contentClassName,
}: BottomSheetProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[300] bg-ds-scrim backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(event) => {
            if (initialFocusRef?.current) {
              event.preventDefault();
              initialFocusRef.current.focus();
            }
            onOpenAutoFocus?.(event);
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-[301] mx-auto flex max-h-[86%] w-full max-w-[520px] flex-col overflow-y-auto rounded-t-ds-sheet-mobile rounded-b-none bg-ds-content px-4 pb-[calc(var(--ds-safe-bottom)+16px)] pt-2 font-ds text-ds-ink shadow-ds-float outline-none",
            "min-[900px]:inset-0 min-[900px]:m-auto min-[900px]:h-fit min-[900px]:max-h-[min(82vh,720px)] min-[900px]:max-w-[440px] min-[900px]:rounded-ds-dialog min-[900px]:px-5 min-[900px]:pb-5 min-[900px]:pt-[18px]",
            contentClassName,
            className,
          )}
        >
          <span
            data-bottom-sheet-grabber="true"
            aria-hidden="true"
            className="mx-auto mb-2.5 block h-1 w-9 shrink-0 rounded-full bg-ds-border-strong min-[900px]:hidden"
          />
          <div className="mb-1 flex min-h-10 shrink-0 items-center justify-between gap-3 min-[900px]:mb-2 min-[900px]:min-h-8">
            <DialogPrimitive.Title className="min-w-0 flex-1 font-ds text-[17px] leading-[22px] font-semibold tracking-[-0.015em] text-ds-ink min-[900px]:leading-[23px]">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <button
                type="button"
                aria-label={closeLabel}
                className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ds-ink-2 transition-colors hover:bg-ds-hover hover:text-ds-ink ds-focus-ring"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </DialogPrimitive.Close>
          </div>
          {description ? (
            <DialogPrimitive.Description className="px-1 pb-3.5 pt-0.5 font-ds text-[14px] leading-[21px] text-ds-ink-2 min-[900px]:px-0 min-[900px]:pb-3 min-[900px]:text-[13px] min-[900px]:leading-[19px]">
              {description}
            </DialogPrimitive.Description>
          ) : null}
          <ToastHost>
            <div className="min-h-0 flex-1">{children}</div>
          </ToastHost>
          {footer ? <div className="mt-3 shrink-0">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
