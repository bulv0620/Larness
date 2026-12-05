import { cn } from "@larness/ui";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { activeNavigatorIndex, type NavigatorTurn, navigatorTickWidth } from "./navigatorModel";

const OVERFLOW_THRESHOLD = 140;
const BOTTOM_THRESHOLD = 8;
const JUMP_MARGIN = 12;

/**
 * A compact reading rail for a long transcript. It is deliberately not a
 * scrollbar: one tick stands for one user turn, its width hints at the prompt
 * length, and the active tick follows the upper third of the viewport.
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
  const turnsRef = useRef(turns);
  turnsRef.current = turns;

  const anchorTop = useCallback((scroll: HTMLElement, id: string): number | null => {
    const anchor = scroll.querySelector<HTMLElement>(`[data-turn-anchor="${id}"]`);
    if (!anchor) return null;
    return (
      anchor.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop
    );
  }, []);

  const refresh = useCallback(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const list = turnsRef.current;
    const overflow = scroll.scrollHeight - scroll.clientHeight > OVERFLOW_THRESHOLD;
    const nextVisible = overflow && list.length > 1;
    setVisible((previous) => (previous === nextVisible ? previous : nextVisible));
    if (!nextVisible) {
      setActiveIndex((previous) => (previous === null ? previous : null));
      return;
    }

    const atBottom =
      scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < BOTTOM_THRESHOLD;
    const tops = list.map((turn) => anchorTop(scroll, turn.id));
    const next = activeNavigatorIndex(tops, scroll.scrollTop, scroll.clientHeight, atBottom);
    setActiveIndex((previous) => (previous === next ? previous : next));
  }, [anchorTop, scrollRef]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: new turns mean new anchors and labels to measure
  useLayoutEffect(() => {
    refresh();
  }, [refresh, turns]);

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

  const jump = (turn: NavigatorTurn, index: number) => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const top = anchorTop(scroll, turn.id);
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

  return (
    <nav
      aria-label="消息导航"
      className="absolute bottom-6 right-3 top-6 z-10 hidden w-6 flex-col lg:flex"
    >
      {turns.map((turn, index) => {
        const active = index === activeIndex;
        return (
          <button
            key={turn.id}
            type="button"
            title={turn.label}
            aria-label={`跳到消息：${turn.label}`}
            aria-current={active ? "location" : undefined}
            onClick={() => jump(turn, index)}
            className="group flex min-h-0 flex-1 items-center justify-end focus-visible:outline-none"
          >
            <span
              aria-hidden="true"
              style={{ width: navigatorTickWidth(turn.textLength) }}
              className={cn(
                "block rounded-full transition-[background-color,height] duration-150",
                active
                  ? "h-[3px] bg-ink"
                  : "h-[2px] bg-ink-3/35 group-hover:bg-ink-3/70 group-focus-visible:bg-accent",
              )}
            />
          </button>
        );
      })}
    </nav>
  );
}
