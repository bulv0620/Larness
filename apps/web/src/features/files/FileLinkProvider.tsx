import { createContext, type ReactNode, useContext } from "react";

export type OpenFileLink = (path: string) => void;

const FileLinkContext = createContext<OpenFileLink | null>(null);

/**
 * Lets Markdown rendered anywhere inside the workspace open a linked file in
 * the existing files window. `null` keeps links on their browser behavior, so
 * Demo mode and standalone renders need no extra branch.
 */
export function FileLinkProvider({
  onOpen,
  children,
}: {
  onOpen: OpenFileLink | null;
  children: ReactNode;
}) {
  return <FileLinkContext.Provider value={onOpen}>{children}</FileLinkContext.Provider>;
}

export function useFileLinkOpener(): OpenFileLink | null {
  return useContext(FileLinkContext);
}
