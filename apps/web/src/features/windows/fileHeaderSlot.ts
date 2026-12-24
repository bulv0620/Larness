import { createContext } from "react";

/**
 * Desktop file editor tab-row slot. When present, FileWindow portals its
 * per-file action controls next to the file tabs at the top of the editor pane
 * instead of stacking another path/action row above the code.
 */
export const FileHeaderSlotContext = createContext<HTMLElement | null>(null);
