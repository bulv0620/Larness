/**
 * Shorten a workspace-relative path so it still identifies the file in the
 * 340px resource sidebar.
 *
 * A full path such as `apps/web/src/components/sections/FileTreePanel.tsx` never
 * fits next to the toolbar actions. Keeping the deepest segments that still fit
 * under `limit` preserves the file name and its nearest directory; the caller
 * keeps the exact path in `title` for the full value.
 */
export function shortenPath(path: string, limit = 28): string {
  if (path.length <= limit) return path;
  const parts = path.split("/");
  let tail = parts.at(-1) ?? path;
  for (let index = parts.length - 2; index >= 0; index -= 1) {
    const candidate = `${parts[index]}/${tail}`;
    if (candidate.length > limit) break;
    tail = candidate;
  }
  // A path whose tail alone is too long still beats an empty label.
  return tail === path ? path : `…/${tail}`;
}
