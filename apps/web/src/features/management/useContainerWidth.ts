import { type RefObject, useLayoutEffect, useRef, useState } from "react";

/**
 * Tracks the rendered width of the management content container.
 * Uses ResizeObserver in browsers and falls back to layout size + window resize.
 */
export function useContainerWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const node = ref.current;
    if (node === null) return;

    const measure = (): void => {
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
  }, []);

  return [ref, width];
}
