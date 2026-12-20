import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  type ComponentPropsWithoutRef,
  createContext,
  type ElementRef,
  forwardRef,
  type ReactNode,
  useContext,
} from "react";
import { cn } from "./cn";
import { ToastHost } from "./toast";

type DialogAppearance = "legacy" | "v321";

const DialogAppearanceContext = createContext<DialogAppearance>("legacy");

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const v321Sizes = {
  sm: "w-[min(380px,calc(100vw-40px))]",
  md: "w-[min(440px,calc(100vw-40px))]",
  lg: "w-[min(560px,calc(100vw-40px))]",
} as const;

export const DialogContent = forwardRef<
  ElementRef<typeof DialogPrimitive.Content>,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    children: ReactNode;
    /** 嵌套弹窗的遮罩需高于外层弹窗（外层 content 为 z-[301]），用此类提升层级。 */
    overlayClassName?: string;
    appearance?: DialogAppearance;
    size?: keyof typeof v321Sizes;
  }
>(
  (
    { className, overlayClassName, children, appearance = "legacy", size = "md", ...props },
    ref,
  ) => (
    <DialogPrimitive.Portal>
      <DialogAppearanceContext.Provider value={appearance}>
        <DialogPrimitive.Overlay
          className={
            appearance === "v321"
              ? cn("fixed inset-0 z-[300] bg-ds-scrim backdrop-blur-[2px]", overlayClassName)
              : cn("fixed inset-0 z-[300] bg-black/20 backdrop-blur-[2px]", overlayClassName)
          }
        />
        <DialogPrimitive.Content
          ref={ref}
          className={
            appearance === "v321"
              ? cn(
                  "fixed inset-0 z-[301] m-auto h-fit max-h-[min(82vh,720px)] overflow-y-auto rounded-ds-dialog bg-ds-content p-5 font-ds text-ds-ink shadow-ds-float outline-none",
                  v321Sizes[size],
                  className,
                )
              : cn(
                  "fixed inset-0 z-[301] m-auto h-fit w-[min(560px,calc(100vw-40px))]",
                  "rounded-2xl border border-line bg-surface p-5 text-ink shadow-[var(--shadow-pop)] outline-none",
                  className,
                )
          }
          {...props}
        >
          {/* 弹窗内的 Toast 挂到弹窗自身，避免被 Radix 的 aria-hidden 与焦点陷阱隔离。 */}
          <ToastHost>{children}</ToastHost>
        </DialogPrimitive.Content>
      </DialogAppearanceContext.Provider>
    </DialogPrimitive.Portal>
  ),
);
DialogContent.displayName = "DialogContent";

export function DialogTitle({ className, ...props }: ComponentPropsWithoutRef<"h2">) {
  const appearance = useContext(DialogAppearanceContext);
  return (
    <DialogPrimitive.Title
      className={
        appearance === "v321"
          ? cn(
              "font-ds text-[17px] leading-[23px] font-semibold tracking-[-0.01em] text-ds-ink",
              className,
            )
          : cn("text-[15px] font-semibold tracking-[-.01em]", className)
      }
      {...props}
    />
  );
}

export function DialogDescription({ className, ...props }: ComponentPropsWithoutRef<"p">) {
  const appearance = useContext(DialogAppearanceContext);
  return (
    <DialogPrimitive.Description
      className={
        appearance === "v321"
          ? cn("mt-2 font-ds text-[13px] leading-[19px] text-ds-ink-2", className)
          : cn("mt-1 text-[12px] leading-5 text-ink-2", className)
      }
      {...props}
    />
  );
}
