import { type RefObject, useEffect, useRef, useState } from "react";
import { directoryFromRow } from "@/features/transfers/targets";
import { canHandleInteractionTarget, isInteractionScopeActive } from "@/lib/interactionScope";

function panelOf(tree: RefObject<HTMLElement | null>): HTMLElement | null {
  return tree.current?.closest<HTMLElement>("[data-file-tree-scroll]") ?? null;
}

/**
 * Drag-and-drop uploads. The drop target follows the row under the pointer:
 * a directory row receives the file, a file row receives it in its parent, and
 * the blank area below the tree receives it at the workspace root.
 */
export function useFileDrop(
  tree: RefObject<HTMLElement | null>,
  onFiles: (directory: string, files: File[]) => void,
): string | null {
  const [hovered, setHovered] = useState<string | null>(null);
  const callback = useRef(onFiles);
  callback.current = onFiles;

  useEffect(() => {
    const panel = panelOf(tree);
    if (!panel) return;
    const onDragOver = (event: DragEvent) => {
      if (!isInteractionScopeActive(panel)) return;
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setHovered(directoryFromRow(event.target).row);
    };
    const onDragLeave = (event: DragEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && panel.contains(next)) return;
      setHovered(null);
    };
    const onDrop = (event: DragEvent) => {
      if (!isInteractionScopeActive(panel)) return;
      const files = [...(event.dataTransfer?.files ?? [])];
      if (!files.length) return;
      event.preventDefault();
      const { directory } = directoryFromRow(event.target);
      setHovered(null);
      callback.current(directory, files);
    };
    panel.addEventListener("dragover", onDragOver);
    panel.addEventListener("dragleave", onDragLeave);
    panel.addEventListener("drop", onDrop);
    return () => {
      panel.removeEventListener("dragover", onDragOver);
      panel.removeEventListener("dragleave", onDragLeave);
      panel.removeEventListener("drop", onDrop);
    };
  }, [tree]);

  return hovered;
}

/**
 * Clipboard uploads. Browsers only expose file bytes inside a paste event, so
 * the tree listens on the document but takes over only when the last press or
 * the focus is inside the file panel and not in a text field — the composer
 * keeps its own paste path. Tracking the press (not just focus) lets a blank
 * click clear the selection and still paste into the workspace root.
 */
export function useFilePaste(
  tree: RefObject<HTMLElement | null>,
  directory: () => string,
  onFiles: (directory: string, files: File[]) => void,
): void {
  const target = useRef(directory);
  target.current = directory;
  const callback = useRef(onFiles);
  callback.current = onFiles;

  useEffect(() => {
    const panel = panelOf(tree);
    if (!panel) return;
    let pressedInside = false;
    const onPointerDown = (event: Event) => {
      pressedInside =
        isInteractionScopeActive(panel) &&
        event.target instanceof Node &&
        panel.contains(event.target);
    };
    const onPaste = (event: ClipboardEvent) => {
      if (!canHandleInteractionTarget(panel, event)) return;
      const files = [...(event.clipboardData?.files ?? [])];
      if (!files.length) return;
      const active = document.activeElement;
      if (!(active instanceof HTMLElement)) return;
      if (active.closest("input, textarea, [contenteditable='true']")) return;
      if (!pressedInside && !panel.contains(active)) return;
      event.preventDefault();
      callback.current(target.current(), files);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("paste", onPaste);
    };
  }, [tree]);
}
