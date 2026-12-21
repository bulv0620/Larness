import { type ReactNode, useEffect, useRef } from "react";
import { useOverlayHistory } from "@/navigation/useOverlayHistory";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "textarea:not([disabled])",
  "select:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

/**
 * Mobile workspace drawer. Owns the overlay history guard, initial focus,
 * focus trap and focus restoration while the sidebar content stays shared
 * with the desktop navigation.
 */
export function WorkspaceMobileDrawer({
  onClose,
  children,
}: {
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const close = useOverlayHistory(true, onClose);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const initial =
      panel?.querySelector<HTMLElement>("[data-drawer-close]") ??
      panel?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (initial ?? panel)?.focus({ preventScroll: true });
    return () => {
      const previous = previousFocusRef.current;
      if (previous?.isConnected) {
        requestAnimationFrame(() => previous.focus({ preventScroll: true }));
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.offsetParent !== null || element === document.activeElement,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panel)
      ) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close]);

  return (
    <div className="ws321-drawer-layer fixed inset-0 z-[150] md:hidden">
      <div aria-hidden="true" className="ws321-drawer-scrim" onClick={close} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="导航"
        tabIndex={-1}
        className="ws321-drawer-panel"
      >
        {children(close)}
      </div>
    </div>
  );
}
