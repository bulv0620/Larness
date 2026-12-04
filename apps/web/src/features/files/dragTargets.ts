import { parentPath } from "@/features/transfers/targets";

export interface DragEntry {
  path: string;
  directory: boolean;
}

/** A row under the pointer, read from the tree's data attributes. */
function destinationOf(target: DragEntry | null): string {
  if (!target) return ".";
  return target.directory ? target.path : parentPath(target.path);
}

/**
 * Destination directory for a drop, or `null` when the drop would do nothing or
 * is impossible: the current parent folder, the dragged folder itself, or one of
 * its descendants.
 */
export function dropDestination(source: DragEntry, target: DragEntry | null): string | null {
  const destination = destinationOf(target);
  if (destination === parentPath(source.path)) return null;
  if (
    source.directory &&
    (destination === source.path || destination.startsWith(`${source.path}/`))
  )
    return null;
  return destination;
}

/** Workspace-relative path the dragged entry takes inside the destination folder. */
export function dropPath(source: DragEntry, destination: string): string {
  const name = source.path.split("/").at(-1) ?? source.path;
  return destination === "." ? name : `${destination}/${name}`;
}
