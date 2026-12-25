import { create } from "zustand";
import { persist } from "zustand/middleware";

export const RESOURCE_LAYOUT_STORAGE_KEY = "larness.resource-layout.v1";
export const LEGACY_NAV_STORAGE_KEY = "larness.nav.v1";

export type ResourceLayoutMode = "narrow" | "compact" | "split";

export interface ResourceLayoutPreferences {
  workspaceCollapsed: boolean;
  workspaceExpanded: boolean;
  conversationWidth: number | null;
  treeVisible: boolean;
  fileTreeWidth: number | null;
  gitListWidth: number | null;
}

export const DEFAULT_RESOURCE_LAYOUT: ResourceLayoutPreferences = {
  workspaceCollapsed: false,
  workspaceExpanded: false,
  conversationWidth: null,
  treeVisible: true,
  fileTreeWidth: null,
  gitListWidth: null,
};

export function resourceLayoutMode(panelWidth: number): ResourceLayoutMode {
  if (!Number.isFinite(panelWidth) || panelWidth < 760) return "narrow";
  if (panelWidth < 960) return "compact";
  return "split";
}

const CONVERSATION_MIN = 340;
const CONVERSATION_MAX_FRACTION = 0.58;
export const CONVERSATION_DEFAULT_WIDTH = 440;

export const TREE_PANE_DEFAULT_WIDTH = 236;
export const TREE_PANE_COMPACT_DEFAULT_WIDTH = 214;
const TREE_PANE_MIN_WIDTH = 160;
const TREE_PANE_RIGHT_MIN_WIDTH = 240;

export function treePaneWidthBounds(availableWidth: number): { min: number; max: number } {
  const width = Number.isFinite(availableWidth) && availableWidth > 0 ? availableWidth : 1024;
  const min = Math.min(TREE_PANE_MIN_WIDTH, Math.round(width * 0.5));
  const max = Math.max(min, Math.floor(width - 1 - TREE_PANE_RIGHT_MIN_WIDTH));
  return { min, max };
}

export function clampTreePaneWidth(
  availableWidth: number,
  requested: number | null,
  defaultWidth = TREE_PANE_DEFAULT_WIDTH,
): number {
  const { min, max } = treePaneWidthBounds(availableWidth);
  const desired = requested !== null && Number.isFinite(requested) ? requested : defaultWidth;
  return Math.min(max, Math.max(min, Math.round(desired)));
}

export function clampConversationWidth(panelWidth: number, requested: number | null): number {
  const width = Number.isFinite(panelWidth) && panelWidth > 0 ? panelWidth : 1024;
  const min = Math.min(CONVERSATION_MIN, Math.round(width * 0.5));
  const max = Math.max(min, Math.floor(width * CONVERSATION_MAX_FRACTION));
  const desired =
    requested !== null && Number.isFinite(requested) ? requested : CONVERSATION_DEFAULT_WIDTH;
  return Math.min(max, Math.max(min, Math.round(desired)));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function normalizeResourceLayout(value: unknown): ResourceLayoutPreferences {
  const record = asRecord(value);
  if (record === null) return { ...DEFAULT_RESOURCE_LAYOUT };
  const envelope = asRecord(record.state);
  const source = envelope ?? record;
  const workspaceExpanded = source.workspaceExpanded === true;
  const workspaceCollapsed = source.workspaceCollapsed === true && !workspaceExpanded;
  const rawWidth = source.conversationWidth;
  const conversationWidth =
    typeof rawWidth === "number" && Number.isFinite(rawWidth) && rawWidth >= 200 && rawWidth <= 2000
      ? Math.round(rawWidth)
      : null;
  const treeVisible = typeof source.treeVisible === "boolean" ? source.treeVisible : true;
  const normalizeTreeWidth = (raw: unknown): number | null =>
    typeof raw === "number" && Number.isFinite(raw) && raw >= 120 && raw <= 2000
      ? Math.round(raw)
      : null;
  const fileTreeWidth = normalizeTreeWidth(source.fileTreeWidth);
  const gitListWidth = normalizeTreeWidth(source.gitListWidth);
  return {
    workspaceCollapsed,
    workspaceExpanded,
    conversationWidth,
    treeVisible,
    fileTreeWidth,
    gitListWidth,
  };
}

function readStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function parseRaw(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Reads the new layout preferences. When the new key is absent we only borrow
 * the old collapsed flag; the old sidebar width is not reused as a split ratio.
 * A corrupt new value falls back to defaults instead of resurrecting legacy.
 */
export function initialResourceLayout(): ResourceLayoutPreferences {
  const storage = readStorage();
  if (storage === null) return { ...DEFAULT_RESOURCE_LAYOUT };
  const own = storage.getItem(RESOURCE_LAYOUT_STORAGE_KEY);
  if (own !== null) {
    const parsed = parseRaw(own);
    return parsed === undefined ? { ...DEFAULT_RESOURCE_LAYOUT } : normalizeResourceLayout(parsed);
  }
  const legacy = parseRaw(storage.getItem(LEGACY_NAV_STORAGE_KEY));
  const legacyState = asRecord(asRecord(legacy)?.state);
  const legacyCollapsed = legacyState?.resourceCollapsed === true;
  return {
    ...DEFAULT_RESOURCE_LAYOUT,
    workspaceCollapsed: legacyCollapsed,
  };
}

interface ResourceLayoutState extends ResourceLayoutPreferences {
  setConversationWidth: (width: number | null) => void;
  setFileTreeWidth: (width: number | null) => void;
  setGitListWidth: (width: number | null) => void;
  setWorkspaceCollapsed: (collapsed: boolean) => void;
  toggleWorkspaceCollapsed: () => void;
  setWorkspaceExpanded: (expanded: boolean) => void;
  toggleWorkspaceExpanded: () => void;
  setTreeVisible: (visible: boolean) => void;
  toggleTree: () => void;
}

export const useResourceLayoutStore = create<ResourceLayoutState>()(
  persist(
    (set) => ({
      ...initialResourceLayout(),
      setConversationWidth: (width) =>
        set({
          conversationWidth: width !== null && Number.isFinite(width) ? Math.round(width) : null,
        }),
      setFileTreeWidth: (width) =>
        set({
          fileTreeWidth: width !== null && Number.isFinite(width) ? Math.round(width) : null,
        }),
      setGitListWidth: (width) =>
        set({
          gitListWidth: width !== null && Number.isFinite(width) ? Math.round(width) : null,
        }),
      setWorkspaceCollapsed: (workspaceCollapsed) =>
        set({
          workspaceCollapsed,
          ...(workspaceCollapsed ? { workspaceExpanded: false } : {}),
        }),
      toggleWorkspaceCollapsed: () =>
        set((state) =>
          state.workspaceCollapsed
            ? { workspaceCollapsed: false }
            : { workspaceCollapsed: true, workspaceExpanded: false },
        ),
      setWorkspaceExpanded: (workspaceExpanded) =>
        set({
          workspaceExpanded,
          ...(workspaceExpanded ? { workspaceCollapsed: false } : {}),
        }),
      toggleWorkspaceExpanded: () =>
        set((state) =>
          state.workspaceExpanded
            ? { workspaceExpanded: false }
            : { workspaceExpanded: true, workspaceCollapsed: false },
        ),
      setTreeVisible: (treeVisible) => set({ treeVisible }),
      toggleTree: () => set((state) => ({ treeVisible: !state.treeVisible })),
    }),
    {
      name: RESOURCE_LAYOUT_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({
        workspaceCollapsed: state.workspaceCollapsed,
        workspaceExpanded: state.workspaceExpanded,
        conversationWidth: state.conversationWidth,
        treeVisible: state.treeVisible,
        fileTreeWidth: state.fileTreeWidth,
        gitListWidth: state.gitListWidth,
      }),
      migrate: (persisted) => normalizeResourceLayout(persisted),
      merge: (persisted, current) => ({
        ...current,
        ...(persisted === undefined ? {} : normalizeResourceLayout(persisted)),
      }),
    },
  ),
);
