import { create } from "zustand";
import type { ManagedWindow, WindowKind } from "@/lib/windowTypes";
import { windowScopeKey } from "./windowStore";

export type ResourceTab = "files" | "git" | "terminal" | "preview" | "services";
export type NarrowView = "conversation" | "workspace";
export type ResourceFileView = "tree" | "editor";
export type ResourceGitView = "list" | "diff";
export type ResourcePreviewView = "list" | "browser";

export function resourceTabForWindowKind(kind: WindowKind): ResourceTab {
  switch (kind) {
    case "git-diff":
      return "git";
    case "terminal":
      return "terminal";
    case "browser":
      return "preview";
    case "services":
      return "services";
    case "files":
    case "transfers":
      return "files";
  }
  return "files";
}

export function deriveInitialResourceTab(
  windows: ManagedWindow[],
  focusedId: string | null,
  scope: string,
): ResourceTab {
  const scoped = windows.filter((win) => windowScopeKey(win) === scope);
  const focused = scoped.find((win) => win.id === focusedId && win.tabs.length > 0);
  const chosen = focused ?? scoped.find((win) => win.tabs.length > 0);
  const first = chosen?.tabs[0];
  if (!first) return "files";
  const tab = resourceTabForWindowKind(first.kind);
  return tab === "git" && first.git === undefined ? "files" : tab;
}

export interface ResourceWorkspaceState {
  activeTab: ResourceTab;
  initialized: boolean;
  narrowView: NarrowView;
  mobileWorkspaceOpen: boolean;
  fileView: ResourceFileView;
  transfersOpen: boolean;
  gitView: ResourceGitView;
  previewView: ResourcePreviewView;
  /** In-memory opt-in to show the workspace beside a centered new chat. */
  centeredWorkspaceOpen: boolean;
  initializeTab: (tab: ResourceTab) => void;
  setActiveTab: (tab: ResourceTab) => void;
  revealTab: (tab: ResourceTab) => void;
  setNarrowView: (view: NarrowView) => void;
  setMobileWorkspaceOpen: (open: boolean) => void;
  openMobileWorkspace: (tab?: ResourceTab) => void;
  closeMobileWorkspace: () => void;
  setFileView: (view: ResourceFileView) => void;
  openTransfers: () => void;
  closeTransfers: () => void;
  setGitView: (view: ResourceGitView) => void;
  setPreviewView: (view: ResourcePreviewView) => void;
  setCenteredWorkspaceOpen: (open: boolean) => void;
  toggleCenteredWorkspaceOpen: () => void;
}

export const DEFAULT_RESOURCE_WORKSPACE_STATE: Omit<
  ResourceWorkspaceState,
  | "initializeTab"
  | "setActiveTab"
  | "revealTab"
  | "setNarrowView"
  | "setMobileWorkspaceOpen"
  | "openMobileWorkspace"
  | "closeMobileWorkspace"
  | "setFileView"
  | "openTransfers"
  | "closeTransfers"
  | "setGitView"
  | "setPreviewView"
  | "setCenteredWorkspaceOpen"
  | "toggleCenteredWorkspaceOpen"
> = {
  activeTab: "files",
  initialized: false,
  narrowView: "conversation",
  mobileWorkspaceOpen: false,
  fileView: "tree",
  transfersOpen: false,
  gitView: "list",
  previewView: "list",
  centeredWorkspaceOpen: false,
};

/** In-memory UI state for the resource workspace; never persisted. */
export const useResourceWorkspaceStore = create<ResourceWorkspaceState>()((set) => ({
  ...DEFAULT_RESOURCE_WORKSPACE_STATE,
  initializeTab: (activeTab) => set({ activeTab, initialized: true }),
  setActiveTab: (activeTab) => set({ activeTab, initialized: true }),
  revealTab: (activeTab) => set({ activeTab, initialized: true, narrowView: "workspace" }),
  setNarrowView: (narrowView) => set({ narrowView }),
  setMobileWorkspaceOpen: (mobileWorkspaceOpen) => set({ mobileWorkspaceOpen }),
  openMobileWorkspace: (activeTab) =>
    set((state) => ({
      mobileWorkspaceOpen: true,
      initialized: true,
      ...(activeTab === undefined ? {} : { activeTab }),
      ...(state.activeTab === "git" && activeTab === undefined ? {} : {}),
    })),
  closeMobileWorkspace: () => set({ mobileWorkspaceOpen: false }),
  setFileView: (fileView) => set({ fileView }),
  openTransfers: () =>
    set({
      activeTab: "files",
      initialized: true,
      transfersOpen: true,
      narrowView: "workspace",
    }),
  closeTransfers: () => set({ transfersOpen: false }),
  setGitView: (gitView) => set({ gitView }),
  setPreviewView: (previewView) => set({ previewView }),
  setCenteredWorkspaceOpen: (centeredWorkspaceOpen) => set({ centeredWorkspaceOpen }),
  toggleCenteredWorkspaceOpen: () =>
    set((state) => ({ centeredWorkspaceOpen: !state.centeredWorkspaceOpen })),
}));
