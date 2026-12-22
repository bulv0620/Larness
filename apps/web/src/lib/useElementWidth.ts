import { type RefObject, useLayoutEffect, useState } from "react";

/**
 * Tracks an element's rendered width. ResizeObserver is used when available,
 * with a window resize fallback for test/browser environments without it.
 */
export function useElementWidth<T extends HTMLElement>(ref: RefObject<T | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const next = Math.round(node.getBoundingClientRect().width || node.clientWidth || 0);
      setWidth((previous) => (previous === next ? previous : next));
    };
    measure();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(node);
    }
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref]);
  return width;
}
