import { createContext } from "react";

/**
 * Desktop resource workspace header slot. When present, FileWindow portals its
 * path/action controls into the 54px workspace header so the editor starts at
 * the top of the workspace body instead of stacking tab and path rows.
 */
export const FileHeaderSlotContext = createContext<HTMLElement | null>(null);
