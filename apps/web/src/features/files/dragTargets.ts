import { parentPath } from "@/features/transfers/targets";

export interface DragEntry {
  path: string;
  directory: boolean;
}

/**
 * What releasing here would do. `folder` is the row that should show the drop
 * state (`null` for the workspace root, which has no row), `destination` is the
 * folder path the entry would move into.
 */
export type DropCheck = {
  kind: "move" | "same" | "invalid";
  destination: string;
  folder: string | null;
};

function folderOf(destination: string) {
  return destination === "." ? null : destination;
}

/**
 * Classify a drop. A directory row means that folder, a file row means its
 * parent folder and blank space means the workspace root. Dropping into the
 * current parent is a no-op; dropping a folder into itself or a descendant is
 * refused instead of being sent to the server.
 */
export function checkDrop(source: DragEntry, target: DragEntry | null): DropCheck {
  const destination = target ? (target.directory ? target.path : parentPath(target.path)) : ".";
  const folder = folderOf(destination);
  if (
    source.directory &&
    (destination === source.path || destination.startsWith(`${source.path}/`))
  )
    return { kind: "invalid", destination, folder };
  if (destination === parentPath(source.path)) return { kind: "same", destination, folder };
  return { kind: "move", destination, folder };
}

/** Workspace-relative path the dragged entry takes inside the destination folder. */
export function dropPath(source: DragEntry, destination: string): string {
  const name = source.path.split("/").at(-1) ?? source.path;
  return destination === "." ? name : `${destination}/${name}`;
}
