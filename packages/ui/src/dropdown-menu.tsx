import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import {
  type ComponentPropsWithoutRef,
  createContext,
  type ElementRef,
  forwardRef,
  type ReactNode,
  useContext,
} from "react";
import { cn } from "./cn";

type DropdownAppearance = "legacy" | "v321";

const DropdownAppearanceContext = createContext<DropdownAppearance>("legacy");

export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownMenuGroup = DropdownMenuPrimitive.Group;
export const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

export const DropdownMenuContent = forwardRef<
  ElementRef<typeof DropdownMenuPrimitive.Content>,
  ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content> & {
    appearance?: DropdownAppearance;
  }
>(
  (
    { className, sideOffset = 6, align = "end", appearance = "legacy", children, ...props },
    ref,
  ) => (
    <DropdownMenuPrimitive.Portal>
      <DropdownAppearanceContext.Provider value={appearance}>
        <DropdownMenuPrimitive.Content
          ref={ref}
          sideOffset={sideOffset}
          align={align}
          className={
            appearance === "v321"
              ? cn(
                  "z-[200] min-w-[190px] rounded-[15px] border border-ds-divider bg-ds-content p-1.5 font-ds text-ds-ink shadow-ds-float",
                  className,
                )
              : cn(
                  "z-[200] min-w-[190px] rounded-xl border border-line bg-surface/95 p-1.5 text-ink shadow-[var(--shadow-pop)] backdrop-blur-xl",
                  "data-[state=open]:animate-in data-[state=closed]:animate-out",
                  className,
                )
          }
          {...props}
        >
          {children}
        </DropdownMenuPrimitive.Content>
      </DropdownAppearanceContext.Provider>
    </DropdownMenuPrimitive.Portal>
  ),
);
DropdownMenuContent.displayName = "DropdownMenuContent";

export function DropdownMenuLabel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const appearance = useContext(DropdownAppearanceContext);
  return (
    <DropdownMenuPrimitive.Label
      className={
        appearance === "v321"
          ? cn(
              "px-2.5 pb-1 pt-1.5 font-ds text-[11.5px] leading-4 font-semibold tracking-[.04em] text-ds-ink-2",
              className,
            )
          : cn("px-2.5 pb-1 pt-1.5 text-[10.5px] font-semibold text-ink-3", className)
      }
    >
      {children}
    </DropdownMenuPrimitive.Label>
  );
}

export const DropdownMenuItem = forwardRef<
  ElementRef<typeof DropdownMenuPrimitive.Item>,
  ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    inset?: boolean;
    danger?: boolean;
    leading?: ReactNode;
  }
>(({ className, inset, danger = false, leading, children, ...props }, ref) => {
  const appearance = useContext(DropdownAppearanceContext);
  return (
    <DropdownMenuPrimitive.Item
      ref={ref}
      className={
        appearance === "v321"
          ? cn(
              "relative flex min-h-[38px] max-[899px]:min-h-11 cursor-default select-none items-center gap-2 rounded-[var(--ds-radius-control)] px-2.5 py-2 font-ds text-[14px] leading-[20px] text-ds-ink outline-none transition-colors",
              "data-[highlighted]:bg-ds-hover data-[disabled]:pointer-events-none data-[disabled]:text-ds-disabled data-[disabled]:opacity-100",
              danger && "data-[highlighted]:bg-ds-danger-soft data-[highlighted]:text-ds-danger",
              className,
            )
          : cn(
              "relative flex cursor-default select-none items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] text-ink-2 outline-none transition-colors",
              "data-[highlighted]:bg-black/[.05] data-[highlighted]:text-ink dark:data-[highlighted]:bg-white/[.07]",
              "data-[disabled]:pointer-events-none data-[disabled]:opacity-45",
              danger && "text-danger data-[highlighted]:text-danger",
              inset && "pl-8",
              className,
            )
      }
      {...props}
    >
      {leading}
      {children}
    </DropdownMenuPrimitive.Item>
  );
});
DropdownMenuItem.displayName = "DropdownMenuItem";

export const DropdownMenuRadioItem = forwardRef<
  ElementRef<typeof DropdownMenuPrimitive.RadioItem>,
  ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem> & {
    indicatorSize?: number;
  }
>(({ className, children, indicatorSize = 14, ...props }, ref) => {
  const appearance = useContext(DropdownAppearanceContext);
  return (
    <DropdownMenuPrimitive.RadioItem
      ref={ref}
      className={
        appearance === "v321"
          ? cn(
              "relative flex min-h-[38px] max-[899px]:min-h-11 cursor-default select-none items-center gap-2 rounded-[var(--ds-radius-control)] py-2 pl-2.5 pr-8 font-ds text-[14px] leading-[20px] text-ds-ink outline-none transition-colors",
              "data-[highlighted]:bg-ds-hover data-[disabled]:pointer-events-none data-[disabled]:text-ds-disabled data-[disabled]:opacity-100",
              "data-[state=checked]:bg-ds-selected data-[state=checked]:text-ds-brand",
              className,
            )
          : cn(
              "relative flex cursor-default select-none items-center gap-2 rounded-lg py-1.5 pl-2.5 pr-8 text-[12px] text-ink-2 outline-none transition-colors",
              "data-[highlighted]:bg-black/[.05] data-[highlighted]:text-ink dark:data-[highlighted]:bg-white/[.07]",
              className,
            )
      }
      {...props}
    >
      {children}
      <DropdownMenuPrimitive.ItemIndicator
        className={
          appearance === "v321" ? "absolute right-2 flex items-center" : "absolute right-2"
        }
      >
        {appearance === "v321" ? (
          <Check
            data-testid="dropdown-radio-check"
            size={indicatorSize}
            strokeWidth={2}
            aria-hidden="true"
            className="text-ds-accent"
          />
        ) : (
          <span className="block h-1.5 w-1.5 rounded-full bg-accent" />
        )}
      </DropdownMenuPrimitive.ItemIndicator>
    </DropdownMenuPrimitive.RadioItem>
  );
});
DropdownMenuRadioItem.displayName = "DropdownMenuRadioItem";

export const DropdownMenuSeparator = forwardRef<
  ElementRef<typeof DropdownMenuPrimitive.Separator>,
  ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => {
  const appearance = useContext(DropdownAppearanceContext);
  return (
    <DropdownMenuPrimitive.Separator
      ref={ref}
      className={cn("my-1 h-px", appearance === "v321" ? "bg-ds-divider" : "bg-line", className)}
      {...props}
    />
  );
});
DropdownMenuSeparator.displayName = "DropdownMenuSeparator";
