/** Directory that receives an upload for a row (or the root when there is none). */
export function uploadDirectory(path: string | null, directory: boolean): string {
  if (!path || path === ".") return ".";
  return directory ? path : parentPath(path);
}

export function parentPath(path: string): string {
  return path.split("/").slice(0, -1).join("/") || ".";
}

export function joinPath(directory: string, name: string): string {
  return directory === "." ? name : `${directory}/${name}`;
}

/** Control characters are not valid in a portable file name. */
function hasControlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * Browsers hand over `File.name`, which normally cannot contain separators, but
 * a drag from another app or a crafted paste can. Reject the same shapes the
 * server rejects so the failure is immediate and readable.
 */
export function uploadPath(directory: string, name: string): string | null {
  if (
    !name ||
    name === "." ||
    name === ".." ||
    /[\\/:*?"<>|]/.test(name) ||
    hasControlCharacters(name)
  )
    return null;
  return joinPath(directory, name);
}

export function directoryFromRow(target: EventTarget | null): {
  directory: string;
  row: string | null;
} {
  if (!(target instanceof Element)) return { directory: ".", row: null };
  const element = target.closest<HTMLElement>("[data-file-path]");
  const path = element?.dataset.filePath;
  if (!element || !path) return { directory: ".", row: null };
  const directory = element.hasAttribute("aria-expanded");
  return { directory: uploadDirectory(path, directory), row: directory ? path : null };
}
