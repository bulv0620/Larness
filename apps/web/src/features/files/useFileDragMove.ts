import { type RefObject, useEffect, useRef, useState } from "react";
import { isInteractionScopeActive } from "@/lib/interactionScope";
import { checkDrop, type DragEntry, type DropCheck, dropPath } from "./dragTargets";

/** Pointer travel before a press becomes a drag instead of a click. */
const THRESHOLD = 4;
/** How long a collapsed folder must stay under the pointer before it opens. */
const EXPAND_DELAY = 500;
/** Distance from the panel edge that starts auto-scrolling, and the top speed. */
const SCROLL_EDGE = 32;
const SCROLL_MAX = 18;
/** Clicks this soon after a drag ended are the tail of the gesture, not intent. */
const CLICK_GUARD = 250;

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

export type DragPhase = DropCheck["kind"] | "outside";

export interface DragMoveState {
  source: string;
  /** Folder row to paint as the drop target, or null for the workspace root. */
  target: string | null;
  /** File row under the pointer when the target is its parent folder. */
  hover: string | null;
  /** Destination folder, "." for the workspace root; only set while dropping is possible. */
  destination: string | null;
  phase: DragPhase;
  /** Short description of the gesture, also used as the live-region announcement. */
  hint: string;
}

interface Live {
  phase: DragPhase;
  target: string | null;
  hover: string | null;
  destination: string | null;
  hint: string;
}

interface Drag {
  pointerId: number;
  source: DragSource;
  row: HTMLElement;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
  live: Live;
  ghost: HTMLElement | null;
  hint: HTMLElement | null;
  ghostWidth: number;
  ghostHeight: number;
}

function sameLive(left: Live, right: Live) {
  return (
    left.phase === right.phase &&
    left.target === right.target &&
    left.hover === right.hover &&
    left.destination === right.destination &&
    left.hint === right.hint
  );
}

/**
 * The floating preview that follows the pointer. It carries only the row's icon
 * and label: cloning the whole row would also carry its tree indentation, the
 * chevron/alignment spacer and the fixed row height, which read as dead space
 * inside a floating card.
 */
function createGhost(row: HTMLElement) {
  const ghost = document.createElement("div");
  ghost.dataset.fileDragGhost = "true";
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.cssText =
    "position:fixed;left:0;top:0;z-index:900;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start;gap:3px;will-change:transform;";
  const card = document.createElement("div");
  card.style.cssText =
    "display:flex;align-items:center;gap:7px;max-width:240px;padding:4px 10px 4px 8px;border-radius:9px;border:1px solid var(--line);background:var(--surface);box-shadow:0 12px 28px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.1);color:var(--ink);opacity:0.92;";
  // The icon sits right before the label in both row layouts (after the
  // chevron for folders, after the alignment spacer for files).
  const label = row.lastElementChild;
  const icon = label?.previousElementSibling;
  if (icon) card.append(icon.cloneNode(true));
  const name = document.createElement("span");
  name.textContent = row.textContent?.trim() ?? "";
  name.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
  card.append(name);
  // A pill under the card, so the hint stays readable over any background.
  const hint = document.createElement("span");
  hint.style.cssText =
    "padding:1px 6px;font-size:10.5px;line-height:1.35;color:var(--ink-3);background:var(--surface);border:1px solid var(--line);border-radius:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px;box-shadow:0 2px 6px rgba(0,0,0,0.08);";
  ghost.append(card, hint);
  document.body.append(ghost);
  return { ghost, hint };
}

/**
 * Drag a tree row onto a folder to move it. Pointer events (not HTML5 drag) keep
 * button rows working in Safari and match the project list's reorder gesture.
 * Feedback follows what Finder and VS Code do: a floating preview under the
 * pointer, a full-row tint on the receiving folder, a no-drop cursor on refused
 * targets, a 500 ms spring-load for collapsed folders and edge auto-scroll.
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
    let drag: Drag | null = null;
    let expandTimer: ReturnType<typeof setTimeout> | undefined;
    let expandPath: string | null = null;
    let frame: number | undefined;
    let bodyUserSelect = "";
    let clickGuardUntil = 0;
    let stopped = false;
    const titles: Array<[HTMLElement, string]> = [];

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

    const hideTitles = () => {
      for (const element of fieldset.querySelectorAll<HTMLElement>("[title]")) {
        titles.push([element, element.getAttribute("title") ?? ""]);
        element.removeAttribute("title");
      }
    };

    const restoreTitles = () => {
      for (const [element, value] of titles.splice(0))
        if (element.isConnected) element.setAttribute("title", value);
    };

    const measure = () => {
      if (!drag?.ghost) return;
      const rect = drag.ghost.getBoundingClientRect();
      drag.ghostWidth = rect.width || drag.ghost.offsetWidth || 0;
      drag.ghostHeight = rect.height || drag.ghost.offsetHeight || 0;
    };

    const place = () => {
      if (!drag?.ghost) return;
      const width = drag.ghostWidth;
      const height = drag.ghostHeight;
      const left = Math.max(8, Math.min(drag.x + 14, window.innerWidth - width - 8));
      const top = Math.max(8, Math.min(drag.y + 12, window.innerHeight - height - 8));
      drag.ghost.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    };

    const resolve = (
      target: EventTarget | null,
    ): { check: DropCheck | null; row: HTMLElement | null; hover: string | null } => {
      if (!drag) return { check: null, row: null, hover: null };
      const row = rowOf(target);
      if (row) {
        const path = row.dataset.filePath ?? "";
        if (!path) return { check: null, row: null, hover: null };
        return {
          check: checkDrop(drag.source, { path, directory: row.hasAttribute("aria-expanded") }),
          row,
          hover: path,
        };
      }
      if (!(target instanceof Element)) return { check: null, row: null, hover: null };
      // Blank tree space means the workspace root; the toolbar and anything
      // outside the panel cancel the drop instead.
      const blank =
        fieldset.contains(target) ||
        (panel?.contains(target) === true && target.closest('[role="toolbar"]') === null);
      return { check: blank ? checkDrop(drag.source, null) : null, row: null, hover: null };
    };

    const considerExpand = (row: HTMLElement | null, next: Live) => {
      const path = row?.dataset.filePath ?? null;
      const expandable =
        next.phase === "move" &&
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
        // Spring-loaded folders stay open after the drag, like Finder.
        if (drag && target !== null && !live.current.isExpanded(target))
          live.current.expand(target);
      }, EXPAND_DELAY);
    };

    const apply = (check: DropCheck | null, hover: string | null) => {
      if (!drag) return;
      const label = check?.destination === "." ? "工作区根目录" : (check?.destination ?? "");
      // Pressing a row and moving 4px leaves the pointer over the row itself.
      // That is the start of the gesture, not a refused drop.
      const overSource = hover !== null && hover === drag.source.path;
      let next: Live;
      if (!check)
        next = { phase: "outside", target: null, hover: null, destination: null, hint: "松开取消" };
      else if (overSource)
        next = {
          phase: "outside",
          target: null,
          hover: null,
          destination: null,
          hint: "拖动到文件夹",
        };
      else if (check.kind === "move")
        next = {
          phase: "move",
          target: check.folder,
          hover: check.folder !== hover ? hover : null,
          destination: check.destination,
          hint: `移动到 ${label}`,
        };
      else if (check.kind === "same")
        next = {
          phase: "same",
          target: null,
          hover: null,
          destination: null,
          hint: `已经在 ${label}`,
        };
      else
        next = {
          phase: "invalid",
          target: check.folder,
          hover: null,
          destination: null,
          hint: "不能放在这里",
        };
      if (sameLive(drag.live, next)) return;
      if (drag.hint && drag.live.hint !== next.hint) {
        drag.hint.textContent = next.hint;
        measure();
        place();
      }
      drag.live = next;
      if (panel) {
        if (next.phase === "move" && next.destination === ".") panel.dataset.fileDropRoot = "true";
        else delete panel.dataset.fileDropRoot;
      }
      document.documentElement.dataset.fileDrag = next.phase === "invalid" ? "no-drop" : "move";
      if (!stopped) setState({ source: drag.source.path, ...next });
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
      if (drag?.moved) {
        document.body.style.userSelect = bodyUserSelect;
        delete document.documentElement.dataset.fileDrag;
        if (panel) delete panel.dataset.fileDropRoot;
        drag.ghost?.remove();
        restoreTitles();
      }
      drag = null;
    };

    const finish = () => {
      if (drag?.moved) clickGuardUntil = performance.now() + CLICK_GUARD;
      teardown();
      if (!stopped) setState(null);
    };

    const startScroll = () => {
      const tick = () => {
        frame = undefined;
        if (!drag) return;
        // Retarget from the live layout every frame: the list can move under a
        // still pointer through auto-scroll, a wheel, or a folder springing open.
        const point =
          typeof document.elementFromPoint === "function"
            ? document.elementFromPoint(drag.x, drag.y)
            : null;
        if (point && panel?.contains(point)) {
          const { check, row, hover } = resolve(point);
          apply(check, hover);
          considerExpand(row, drag.live);
        }
        if (panel && panel.scrollHeight > panel.clientHeight) {
          const rect = panel.getBoundingClientRect();
          const distance =
            drag.y < rect.top + SCROLL_EDGE
              ? drag.y - rect.top
              : drag.y > rect.bottom - SCROLL_EDGE
                ? rect.bottom - drag.y
                : null;
          if (distance !== null) {
            // Speed ramps up as the pointer gets closer to the edge.
            const intensity = Math.min(1, Math.max(0, 1 - Math.abs(distance) / SCROLL_EDGE));
            panel.scrollTop +=
              Math.max(1, Math.ceil(SCROLL_MAX * intensity)) * (distance < 0 ? -1 : 1);
          }
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    const begin = () => {
      if (!drag) return;
      drag.moved = true;
      bodyUserSelect = document.body.style.userSelect;
      document.body.style.userSelect = "none";
      window.getSelection?.()?.removeAllRanges?.();
      hideTitles();
      const { ghost, hint } = createGhost(drag.row);
      drag.ghost = ghost;
      drag.hint = hint;
      measure();
      place();
      document.documentElement.dataset.fileDrag = "move";
      startScroll();
    };

    function onMove(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < THRESHOLD)
          return;
        begin();
      }
      place();
      const { check, row, hover } = resolve(event.target);
      apply(check, hover);
      considerExpand(row, drag.live);
    }

    function onUp(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const current = drag;
      if (current.moved) {
        const { check, hover } = resolve(event.target);
        apply(check, hover);
      }
      const destination = current.live.phase === "move" ? current.live.destination : null;
      const moved = current.moved;
      teardown();
      if (!stopped) setState(null);
      if (!moved) return;
      clickGuardUntil = performance.now() + CLICK_GUARD;
      if (destination !== null)
        live.current.move(current.source, dropPath(current.source, destination));
    }

    const onCancel = () => {
      if (drag) finish();
    };

    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || !drag) return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    }

    const down = (event: PointerEvent) => {
      if (drag || performance.now() < clickGuardUntil) return;
      if (event.button !== 0 || event.pointerType === "touch") return;
      if (!isInteractionScopeActive(fieldset)) return;
      if (!live.current.enabled()) return;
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
        row,
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        live: { phase: "outside", target: null, hover: null, destination: null, hint: "" },
        ghost: null,
        hint: null,
        ghostWidth: 0,
        ghostHeight: 0,
      };
      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onUp);
      document.addEventListener("pointercancel", onCancel);
      document.addEventListener("keydown", onKey, true);
      // Leaving the window drops the release; cancel instead of staying stuck.
      window.addEventListener("blur", onCancel);
    };

    const swallowGesture = (event: MouseEvent) => {
      if (performance.now() >= clickGuardUntil) return;
      event.stopPropagation();
      event.preventDefault();
    };

    const preventNativeDrag = (event: DragEvent) => {
      if (rowOf(event.target)) event.preventDefault();
    };

    fieldset.addEventListener("pointerdown", down);
    fieldset.addEventListener("click", swallowGesture, true);
    fieldset.addEventListener("dblclick", swallowGesture, true);
    fieldset.addEventListener("dragstart", preventNativeDrag);
    return () => {
      stopped = true;
      teardown();
      fieldset.removeEventListener("pointerdown", down);
      fieldset.removeEventListener("click", swallowGesture, true);
      fieldset.removeEventListener("dblclick", swallowGesture, true);
      fieldset.removeEventListener("dragstart", preventNativeDrag);
    };
  }, [tree]);

  return state;
}
