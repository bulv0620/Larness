import { cn } from "@larness/ui";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  activeNavigatorIndex,
  type NavigatorTick,
  type NavigatorTurn,
  navigatorMaxTicks,
  navigatorRailMetrics,
  navigatorTicks,
  navigatorTickWidth,
} from "./navigatorModel";

const OVERFLOW_THRESHOLD = 140;
const BOTTOM_THRESHOLD = 8;
const JUMP_MARGIN = 12;
/** `top-6` + `bottom-6`: the rail is this much shorter than the transcript. */
const RAIL_INSET = 24;

/**
 * A compact reading rail for a long transcript. It is deliberately not a
 * scrollbar: one tick stands for one user turn, its width hints at the prompt
 * length, and the stack is centered with a fixed pitch. A transcript with more
 * turns than the rail can hold is merged into buckets instead of shrinking into
 * 2px slivers with 2px hit areas.
 */
export function MessageNavigator({
  turns,
  scrollRef,
  contentRef,
  onJump,
}: {
  turns: NavigatorTurn[];
  scrollRef: RefObject<HTMLDivElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
  onJump: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [railHeight, setRailHeight] = useState(0);
  const ticks = useMemo(
    () => navigatorTicks(turns, navigatorMaxTicks(railHeight)),
    [turns, railHeight],
  );
  const ticksRef = useRef(ticks);
  ticksRef.current = ticks;

  const anchorTop = useCallback((scroll: HTMLElement, id: string): number | null => {
    const anchor = scroll.querySelector<HTMLElement>(`[data-turn-anchor="${id}"]`);
    if (!anchor) return null;
    return (
      anchor.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop
    );
  }, []);

  /**
   * One DOM walk per refresh: a `querySelector` per turn is quadratic, and a
   * long transcript would pay it on every scroll frame. Only the ticks on screen
   * get a layout read.
   */
  const measureTops = useCallback(
    (scroll: HTMLElement, ids: readonly string[]): (number | null)[] => {
      const wanted = new Set(ids);
      const tops = new Map<string, number>();
      const origin = scroll.getBoundingClientRect().top;
      for (const node of scroll.querySelectorAll<HTMLElement>("[data-turn-anchor]")) {
        const id = node.dataset.turnAnchor;
        if (id !== undefined && wanted.has(id)) {
          tops.set(id, node.getBoundingClientRect().top - origin + scroll.scrollTop);
        }
      }
      return ids.map((id) => tops.get(id) ?? null);
    },
    [],
  );

  const refresh = useCallback(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const nextRailHeight = Math.max(0, scroll.clientHeight - RAIL_INSET * 2);
    setRailHeight((previous) => (previous === nextRailHeight ? previous : nextRailHeight));
    const list = ticksRef.current;
    const overflow = scroll.scrollHeight - scroll.clientHeight > OVERFLOW_THRESHOLD;
    const nextVisible = overflow && list.length > 1;
    setVisible((previous) => (previous === nextVisible ? previous : nextVisible));
    if (!nextVisible) {
      setActiveIndex((previous) => (previous === null ? previous : null));
      return;
    }

    const atBottom =
      scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < BOTTOM_THRESHOLD;
    const tops = measureTops(
      scroll,
      list.map((tick) => tick.id),
    );
    const next = activeNavigatorIndex(tops, scroll.scrollTop, scroll.clientHeight, atBottom);
    setActiveIndex((previous) => (previous === next ? previous : next));
  }, [measureTops, scrollRef]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new tick list means new anchors to measure
  useLayoutEffect(() => {
    refresh();
  }, [refresh, ticks]);

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const onScroll = () => refresh();
    scroll.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refresh);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => refresh());
      observer.observe(scroll);
      const content = contentRef.current;
      if (content) observer.observe(content);
    }
    return () => {
      scroll.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", refresh);
      observer?.disconnect();
    };
  }, [contentRef, refresh, scrollRef]);

  const jump = (tick: NavigatorTick, index: number) => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const top = anchorTop(scroll, tick.id);
    if (top === null) return;
    const max = Math.max(0, scroll.scrollHeight - scroll.clientHeight);
    const target = Math.min(max, Math.max(0, top - JUMP_MARGIN));
    onJump();
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof scroll.scrollTo === "function") {
      scroll.scrollTo({ top: target, behavior: reduced ? "auto" : "smooth" });
    } else {
      scroll.scrollTop = target;
    }
    setActiveIndex(index);
  };

  if (!visible) return null;

  const metrics = navigatorRailMetrics(ticks.length, railHeight);

  return (
    <nav
      aria-label="消息导航"
      style={{ gap: metrics.gap }}
      className="absolute bottom-6 right-3 top-6 z-10 hidden w-6 flex-col justify-center lg:flex"
    >
      {ticks.map((tick, index) => {
        const active = index === activeIndex;
        return (
          <button
            key={tick.id}
            type="button"
            title={tick.label}
            aria-label={`跳到消息：${tick.label}`}
            aria-current={active ? "location" : undefined}
            onClick={() => jump(tick, index)}
            style={{ height: metrics.rowHeight }}
            className="group flex w-full shrink-0 items-center justify-end focus-visible:outline-none"
          >
            <span
              aria-hidden="true"
              style={{ width: navigatorTickWidth(tick.textLength) }}
              className={cn(
                "block rounded-full transition-[background-color,height] duration-150",
                // A quiet reading aid: the idle rail stays close to the surface,
                // and the current turn is a step darker rather than full ink.
                active
                  ? "h-[3px] bg-ds-ink-2"
                  : "h-[2px] bg-ds-ink-3/30 group-hover:bg-ds-ink-3/60 group-focus-visible:bg-ds-accent",
              )}
            />
          </button>
        );
      })}
    </nav>
  );
}
