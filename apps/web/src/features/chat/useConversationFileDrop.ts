import { type DragEvent, useCallback, useEffect, useRef, useState } from "react";

/** A short delay absorbs the enter/leave pair fired while the pointer crosses
 * from one child element to another, so the mask does not flicker. */
const HIDE_DELAY_MS = 60;

function carriesFiles(transfer: DataTransfer | null): transfer is DataTransfer {
  return transfer !== null && Array.from(transfer.types).includes("Files");
}

export interface ConversationFileDrop {
  /** True while files are dragged over the conversation and attachment input is available. */
  active: boolean;
  handlers: {
    onDragEnter: (event: DragEvent<HTMLElement>) => void;
    onDragOver: (event: DragEvent<HTMLElement>) => void;
    onDragLeave: (event: DragEvent<HTMLElement>) => void;
    onDrop: (event: DragEvent<HTMLElement>) => void;
  };
}

/**
 * Makes the whole conversation surface a file drop target. `enabled` only gates
 * the mask and delivery: a file drop is always swallowed so the browser never
 * navigates to the dropped file, even in an empty session.
 */
export function useConversationFileDrop({
  enabled,
  onFiles,
}: {
  enabled: boolean;
  onFiles: (files: File[]) => void;
}): ConversationFileDrop {
  const [active, setActive] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHide = useCallback(() => {
    if (hideTimer.current !== null) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    cancelHide();
    setActive(false);
  }, [cancelHide]);

  const show = useCallback(() => {
    cancelHide();
    setActive(true);
  }, [cancelHide]);

  const scheduleHide = useCallback(() => {
    cancelHide();
    hideTimer.current = setTimeout(() => {
      hideTimer.current = null;
      setActive(false);
    }, HIDE_DELAY_MS);
  }, [cancelHide]);

  useEffect(() => () => cancelHide(), [cancelHide]);

  useEffect(() => {
    if (enabled) return;
    hide();
  }, [enabled, hide]);

  // A drop or drag that ends outside the conversation still has to clear the
  // mask; `blur` covers switching away from the window mid-drag.
  useEffect(() => {
    if (!enabled) return;
    const clear = () => hide();
    window.addEventListener("drop", clear);
    window.addEventListener("dragend", clear);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("drop", clear);
      window.removeEventListener("dragend", clear);
      window.removeEventListener("blur", clear);
    };
  }, [enabled, hide]);

  return {
    active: enabled && active,
    handlers: {
      onDragEnter: (event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        if (enabled) show();
      },
      onDragOver: (event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        // Preventing the default is what lets the browser deliver `drop` here
        // instead of opening the file itself.
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        if (enabled) show();
      },
      onDragLeave: (event) => {
        if (!carriesFiles(event.dataTransfer) || !enabled) return;
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        scheduleHide();
      },
      onDrop: (event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        event.preventDefault();
        const files = [...event.dataTransfer.files];
        hide();
        if (enabled && files.length > 0) onFiles(files);
      },
    },
  };
}
