import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { isOverlayState, withOverlayMarker } from "./historyState";

type Phase = "closed" | "opening" | "open";

interface OverlayEntry {
  closeLocal: () => void;
}

const overlays: OverlayEntry[] = [];
let expectedProgrammaticPops = 0;
let expectedPopTimer: number | null = null;
let popListenerInstalled = false;

function resetExpectedPops(): void {
  expectedProgrammaticPops = 0;
  if (expectedPopTimer !== null) {
    window.clearTimeout(expectedPopTimer);
    expectedPopTimer = null;
  }
}

function expectProgrammaticPop(): void {
  expectedProgrammaticPops += 1;
  if (expectedPopTimer !== null) window.clearTimeout(expectedPopTimer);
  expectedPopTimer = window.setTimeout(() => {
    expectedPopTimer = null;
    expectedProgrammaticPops = Math.max(0, expectedProgrammaticPops - 1);
  }, 100);
}

function handleOverlayPopstate(event: PopStateEvent): void {
  if (expectedProgrammaticPops > 0) {
    expectedProgrammaticPops -= 1;
    if (expectedProgrammaticPops === 0 && expectedPopTimer !== null) {
      window.clearTimeout(expectedPopTimer);
      expectedPopTimer = null;
    }
    return;
  }
  // React Router wraps state as { usr, key, idx }; accept direct state as well
  // so callers/tests that push guard entries manually keep working.
  const native = event.state as { usr?: unknown } | null;
  const routeState =
    native !== null && typeof native === "object" && "usr" in native ? native.usr : event.state;
  if (isOverlayState(routeState)) {
    // One overlay guard entry was consumed by browser/system back: close only
    // the topmost overlay, leaving lower stacked overlays (drawer + dialog) open.
    const top = overlays.pop();
    top?.closeLocal();
    return;
  }
  // Back left every overlay guard entry: dismiss all overlays without extra
  // history traversal (the browser already moved to the base entry).
  const all = overlays.splice(0).reverse();
  for (const entry of all) entry.closeLocal();
}

function ensurePopListener(): void {
  if (popListenerInstalled || typeof window === "undefined") return;
  popListenerInstalled = true;
  window.addEventListener("popstate", handleOverlayPopstate);
}

export type OverlayDismiss = (() => void) & {
  /** Close UI state after the caller replaces the guard entry (no history.go). */
  consumeForReplace: () => void;
};

/**
 * Makes browser/system back close the active modal/sheet before changing pages.
 * Opening pushes one same-URL guard entry; back consumes it and calls onDismiss.
 * Programmatic dismissal removes the guard entry via navigate(-1). Stacked
 * overlays close top-down and never leave stale guard entries behind.
 */
export function useOverlayHistory(open: boolean, onDismiss: () => void): OverlayDismiss {
  const navigate = useNavigate();
  const location = useLocation();
  const phaseRef = useRef<Phase>("closed");
  const onDismissRef = useRef(onDismiss);
  const lastKeyRef = useRef(location.key);
  const entryRef = useRef<OverlayEntry | null>(null);
  onDismissRef.current = onDismiss;

  const removeEntry = useCallback(() => {
    const entry = entryRef.current;
    if (entry === null) return;
    const index = overlays.indexOf(entry);
    if (index >= 0) overlays.splice(index, 1);
  }, []);

  const closeLocal = useCallback(() => {
    if (phaseRef.current === "closed") return;
    phaseRef.current = "closed";
    removeEntry();
    onDismissRef.current();
  }, [removeEntry]);

  const localCloseRef = useRef(closeLocal);
  localCloseRef.current = closeLocal;
  if (entryRef.current === null) {
    entryRef.current = { closeLocal: () => localCloseRef.current() };
  }

  useEffect(() => {
    ensurePopListener();
  }, []);

  useEffect(() => {
    if (!open) {
      if (phaseRef.current !== "closed") {
        phaseRef.current = "closed";
        removeEntry();
      }
      return;
    }
    const entry = entryRef.current;
    if (phaseRef.current === "closed") {
      phaseRef.current = "opening";
      if (overlays.length === 0) resetExpectedPops();
      if (entry !== null) overlays.push(entry);
      const currentUrl = `${location.pathname}${location.search}`;
      navigate(currentUrl, {
        replace: false,
        state: withOverlayMarker(location.state),
      });
    } else if (entry !== null && !overlays.includes(entry)) {
      // React StrictMode re-runs effects after cleanup; restore the guard entry
      // without pushing a second history entry or resetting the phase.
      overlays.push(entry);
    }
  }, [open, location.pathname, location.search, location.state, navigate, removeEntry]);

  useEffect(() => {
    if (!open) {
      lastKeyRef.current = location.key;
      return;
    }
    if (phaseRef.current === "opening") {
      if (isOverlayState(location.state)) {
        phaseRef.current = "open";
      }
      lastKeyRef.current = location.key;
      return;
    }
    if (phaseRef.current === "open") {
      const keyChanged = location.key !== lastKeyRef.current;
      lastKeyRef.current = location.key;
      if (keyChanged && !isOverlayState(location.state)) {
        phaseRef.current = "closed";
        removeEntry();
        onDismissRef.current();
      }
    }
  }, [open, location.key, location.state, removeEntry]);

  useEffect(
    () => () => {
      removeEntry();
    },
    [removeEntry],
  );

  const dismiss = useCallback(() => {
    const phase = phaseRef.current;
    phaseRef.current = "closed";
    removeEntry();
    if (phase === "open" || phase === "opening") {
      // Only a stacked overlay needs to ignore its own programmatic back; a
      // single overlay's pop lands on a non-overlay entry where nothing closes.
      if (overlays.length > 0) expectProgrammaticPop();
      navigate(-1);
    }
    onDismissRef.current();
  }, [navigate, removeEntry]);

  const consumeForReplace = useCallback(() => {
    phaseRef.current = "closed";
    removeEntry();
    onDismissRef.current();
  }, [removeEntry]);

  return useMemo(() => {
    const fn = (() => dismiss()) as OverlayDismiss;
    fn.consumeForReplace = () => consumeForReplace();
    return fn;
  }, [dismiss, consumeForReplace]);
}
