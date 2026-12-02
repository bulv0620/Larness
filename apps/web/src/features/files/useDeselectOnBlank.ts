import { type RefObject, useEffect } from "react";

/**
 * Clicks that belong to a control stay out of the "blank area" path: rows,
 * the toolbar, inline editors, dialogs, menus and error messages. Everything
 * else inside the file panel's scroll container clears the tree selection.
 */
const INTERACTIVE =
  "[data-file-path], [data-testid='file-tree-header'], button, input, textarea, select, form, [role='dialog'], [role='alert'], [role='menu']";

/**
 * Clear the file tree selection when its scroll container is clicked outside
 * the interactive parts. The listener lives on the container (not the tree)
 * so clicks below the last row and in the panel padding also count, while the
 * "changes" / "history" panels stay untouched.
 */
export function useDeselectOnBlank(root: RefObject<HTMLElement | null>, clear: () => void) {
  useEffect(() => {
    const container = root.current?.closest<HTMLElement>("[data-file-tree-scroll]") ?? root.current;
    if (!container) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(INTERACTIVE)) return;
      clear();
    };
    container.addEventListener("click", onClick);
    return () => container.removeEventListener("click", onClick);
  }, [root, clear]);
}
