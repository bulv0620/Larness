import { type RefObject, useEffect, useRef, useState } from "react";
import { type DragEntry, dropDestination, dropPath } from "./dragTargets";

/** Pointer travel before a press becomes a drag instead of a click. */
const THRESHOLD = 4;
/** How long a collapsed folder must stay under the pointer before it opens. */
const EXPAND_DELAY = 600;
/** Distance from the panel edge that starts auto-scrolling, and its speed. */
const SCROLL_EDGE = 24;
const SCROLL_STEP = 12;

export interface DragSource extends DragEntry {
  /** Folder entry version; files read their content version when dropped. */
  version?: string;
}

export interface DragMoveOptions {
  enabled: () => boolean;
  isExpanded: (path: string) => boolean;
  expand: (path: string) => void;
  /** Called with the workspace-relative path of the moved entry. */
  move: (source: DragSource, path: string) => void;
}

export interface DragMoveState {
  source: string;
  /** Folder that would receive the entry, for the drop ring. */
  destination: string | null;
}

interface Drop {
  row: HTMLElement | null;
  destination: string | null;
}

/**
 * Drag a tree row onto a folder to move it. Pointer events (not HTML5 drag) keep
 * button rows working in Safari and match the project list's reorder gesture:
 * a 4px threshold separates a drag from a click, the click that follows a drag
 * is swallowed, and the row under the pointer decides the destination.
 */
export function useFileDragMove(
  tree: RefObject<HTMLElement | null>,
  options: DragMoveOptions,
): DragMoveState | null {
  const live = useRef(options);
  live.current = options;
  const [state, setState] = useState<DragMoveState | null>(null);

  useEffect(() => {
    const fieldset = tree.current;
    if (!fieldset) return;
    const panel = fieldset.closest<HTMLElement>("[data-file-tree-scroll]");
    let drag: {
      pointerId: number;
      source: DragSource;
      x: number;
      y: number;
      startX: number;
      startY: number;
      moved: boolean;
      destination: string | null;
    } | null = null;
    let expandTimer: ReturnType<typeof setTimeout> | undefined;
    let expandPath: string | null = null;
    let frame: number | undefined;
    let bodyUserSelect = "";
    let suppressClick = false;

    const rowOf = (target: EventTarget | null) => {
      const element =
        target instanceof Element ? target.closest<HTMLElement>("[data-file-path]") : null;
      return element && fieldset.contains(element) ? element : null;
    };

    const clearExpand = () => {
      if (expandTimer !== undefined) clearTimeout(expandTimer);
      expandTimer = undefined;
      expandPath = null;
    };

    const resolve = (target: EventTarget | null): Drop | null => {
      if (!drag) return null;
      const row = rowOf(target);
      if (!row) {
        if (!(target instanceof Element)) return null;
        // Blank tree space means the workspace root; the toolbar and anything
        // outside the panel cancel the drop instead.
        const blank =
          fieldset.contains(target) ||
          (panel?.contains(target) === true && target.closest('[role="toolbar"]') === null);
        return blank ? { row: null, destination: dropDestination(drag.source, null) } : null;
      }
      const path = row.dataset.filePath ?? "";
      if (!path) return null;
      return {
        row,
        destination: dropDestination(drag.source, {
          path,
          directory: row.hasAttribute("aria-expanded"),
        }),
      };
    };

    const apply = (drop: Drop | null) => {
      if (!drag) return;
      const destination = drop?.destination ?? null;
      if (destination !== drag.destination) {
        drag.destination = destination;
        setState({ source: drag.source.path, destination });
      }
      const row = drop?.row ?? null;
      const path = row?.dataset.filePath ?? null;
      const expandable =
        destination !== null &&
        path !== null &&
        row?.getAttribute("aria-expanded") === "false" &&
        !live.current.isExpanded(path)
          ? path
          : null;
      if (expandable === expandPath) return;
      clearExpand();
      if (expandable === null) return;
      expandPath = expandable;
      expandTimer = setTimeout(() => {
        expandTimer = undefined;
        const target = expandPath;
        expandPath = null;
        if (drag && target !== null && !live.current.isExpanded(target))
          live.current.expand(target);
      }, EXPAND_DELAY);
    };

    const startScroll = () => {
      // Scroll only a panel that can actually scroll; short trees stay idle.
      if (!panel || panel.scrollHeight <= panel.clientHeight) return;
      const tick = () => {
        frame = undefined;
        if (!drag?.moved || !panel) return;
        const rect = panel.getBoundingClientRect();
        const delta =
          drag.y < rect.top + SCROLL_EDGE
            ? -SCROLL_STEP
            : drag.y > rect.bottom - SCROLL_EDGE
              ? SCROLL_STEP
              : 0;
        if (delta !== 0) {
          panel.scrollTop += delta;
          if (typeof document.elementFromPoint === "function")
            apply(resolve(document.elementFromPoint(drag.x, drag.y)));
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    const teardown = () => {
      clearExpand();
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onCancel);
      if (drag?.moved) document.body.style.userSelect = bodyUserSelect;
      drag = null;
    };

    const finish = () => {
      teardown();
      setState(null);
    };

    const onMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < THRESHOLD)
          return;
        drag.moved = true;
        bodyUserSelect = document.body.style.userSelect;
        document.body.style.userSelect = "none";
        startScroll();
      }
      apply(resolve(event.target));
    };

    const onUp = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const current = drag;
      const drop = current.moved ? resolve(event.target) : null;
      if (drop) apply(drop);
      teardown();
      setState(null);
      if (!current.moved) return;
      suppressClick = true;
      setTimeout(() => {
        suppressClick = false;
      }, 0);
      if (drop?.destination != null)
        live.current.move(current.source, dropPath(current.source, drop.destination));
    };

    const onCancel = () => {
      if (drag) finish();
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !drag) return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    };

    const down = (event: PointerEvent) => {
      if (drag || suppressClick) return;
      if (event.button !== 0 || !live.current.enabled()) return;
      const row = rowOf(event.target);
      const path = row?.dataset.filePath;
      if (!row || !path) return;
      const directory = row.hasAttribute("aria-expanded");
      const version = row.dataset.entryVersion;
      // Folders without an entry version have no move action anywhere else either.
      if (directory && !version) return;
      drag = {
        pointerId: event.pointerId,
        source: { path, directory, version },
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        destination: null,
      };
      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onUp);
      document.addEventListener("pointercancel", onCancel);
      document.addEventListener("keydown", onKey, true);
      // Leaving the window drops the release; cancel instead of staying stuck.
      window.addEventListener("blur", onCancel);
    };

    const swallowClick = (event: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.stopPropagation();
      event.preventDefault();
    };

    fieldset.addEventListener("pointerdown", down);
    fieldset.addEventListener("click", swallowClick, true);
    return () => {
      teardown();
      fieldset.removeEventListener("pointerdown", down);
      fieldset.removeEventListener("click", swallowClick, true);
    };
  }, [tree]);

  return state;
}
