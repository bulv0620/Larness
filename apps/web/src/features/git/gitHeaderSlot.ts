import { createContext } from "react";

/**
 * Desktop resource workspace header slot for the Git segment switcher. When
 * present, ResourceGitPanel portals its 更改 / 暂存区 / 历史 tabs into the 54px
 * workspace header so the change list and diff start at the top of the body.
 */
export const GitHeaderSlotContext = createContext<HTMLElement | null>(null);
