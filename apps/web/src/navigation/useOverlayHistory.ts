import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { isOverlayState, withOverlayMarker } from "./historyState";

type Phase = "closed" | "opening" | "open";

/**
 * Makes browser/system back close the active modal/sheet before changing pages.
 * Opening pushes one same-URL guard entry; back consumes it and calls onDismiss.
 * Programmatic dismissal removes the guard entry via navigate(-1).
 */
export function useOverlayHistory(open: boolean, onDismiss: () => void): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  const phaseRef = useRef<Phase>("closed");
  const onDismissRef = useRef(onDismiss);
  const lastKeyRef = useRef(location.key);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!open) {
      phaseRef.current = "closed";
      return;
    }
    if (phaseRef.current !== "closed") return;
    phaseRef.current = "opening";
    const currentUrl = `${location.pathname}${location.search}`;
    navigate(currentUrl, {
      replace: false,
      state: withOverlayMarker(location.state),
    });
  }, [open, location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    if (!open) return;
    const handlePopState = (event: PopStateEvent): void => {
      if (isOverlayState(event.state) || phaseRef.current === "closed") return;
      phaseRef.current = "closed";
      onDismissRef.current();
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [open]);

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
        onDismissRef.current();
      }
    }
  }, [open, location.key, location.state]);

  return useCallback(() => {
    const phase = phaseRef.current;
    phaseRef.current = "closed";
    if (phase === "open" || phase === "opening") {
      navigate(-1);
    }
    onDismissRef.current();
  }, [navigate]);
}
