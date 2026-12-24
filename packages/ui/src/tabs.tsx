import * as TabsPrimitive from "@radix-ui/react-tabs";
import {
  type ComponentPropsWithoutRef,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "./cn";

type TabsAppearance = "legacy" | "v321";
type TabsSize = "sm" | "md";

const TabsContext = createContext<{ appearance: TabsAppearance; size: TabsSize }>({
  appearance: "legacy",
  size: "md",
});

export interface TabsProps extends ComponentPropsWithoutRef<typeof TabsPrimitive.Root> {
  appearance?: TabsAppearance;
  size?: TabsSize;
}

export function Tabs({ appearance = "legacy", size = "md", children, ...props }: TabsProps) {
  return (
    <TabsContext.Provider value={{ appearance, size }}>
      <TabsPrimitive.Root {...props}>{children}</TabsPrimitive.Root>
    </TabsContext.Provider>
  );
}

export function TabsList({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  const { appearance } = useContext(TabsContext);
  const listRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState({ left: 0, width: 0, visible: false });

  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const active = list.querySelector<HTMLElement>("[data-state='active']");
      if (!active) {
        setThumb((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const next = { left: active.offsetLeft, width: active.offsetWidth, visible: true };
      setThumb((prev) =>
        prev.visible && prev.left === next.left && prev.width === next.width ? prev : next,
      );
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(list);
    for (const node of Array.from(list.children)) resize.observe(node);
    const state = new MutationObserver(measure);
    state.observe(list, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-state"],
    });
    return () => {
      resize.disconnect();
      state.disconnect();
    };
  }, []);

  return (
    <TabsPrimitive.List
      ref={listRef}
      className={
        appearance === "v321"
          ? cn(
              "relative inline-flex items-center gap-0.5 rounded-ds-control bg-ds-secondary p-0.5 font-ds",
              className,
            )
          : cn(
              "relative inline-flex items-center gap-0.5 rounded-[9px] bg-surface-3 p-0.5",
              className,
            )
      }
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-0.5 left-0 rounded-[7px]",
          appearance === "v321"
            ? "bg-ds-selected transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            : "bg-surface shadow-sm ring-1 ring-inset ring-line-strong/40 transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.34,1.3,0.44,1)] motion-reduce:transition-none",
          thumb.visible ? "opacity-100" : "scale-[0.96] opacity-0",
        )}
        style={{ width: thumb.width, transform: `translate3d(${thumb.left}px,0,0)` }}
      />
      {children}
    </TabsPrimitive.List>
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  const { appearance, size } = useContext(TabsContext);
  return (
    <TabsPrimitive.Trigger
      className={
        appearance === "v321"
          ? cn(
              "relative inline-flex items-center rounded-[7px] font-ds font-medium text-ds-ink-2 outline-none transition-colors ds-focus-ring",
              "data-[state=active]:bg-ds-selected data-[state=active]:text-ds-brand",
              "data-[disabled]:pointer-events-none data-[disabled]:text-ds-disabled",
              size === "sm"
                ? "min-h-8 px-2.5 text-[12px] leading-[18px] max-[899px]:min-h-11"
                : "min-h-8 px-3 text-[13px] leading-[18px] max-[899px]:min-h-11",
              className,
            )
          : cn(
              "relative inline-flex h-6 items-center rounded-[7px] px-2 text-[11.5px] font-medium text-ink-2 outline-none transition-colors",
              "data-[state=active]:text-ink",
              className,
            )
      }
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("outline-none", className)} {...props} />;
}
