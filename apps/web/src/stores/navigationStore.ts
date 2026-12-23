import { create } from "zustand";
import { persist } from "zustand/middleware";
import { randomUuid } from "@/lib/browser";
import { USE_MOCKS } from "@/lib/env";
import type { ModelSelection } from "@/lib/workspaceApi";

export interface DraftSession {
  id: string;
  projectId: string | null;
  selection?: ModelSelection;
  webSearchEnabled?: boolean;
}

export function draftScopeKey(projectId: string | null): string {
  return projectId === null ? "default" : `project:${projectId}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function normalizeDraftSession(value: unknown): DraftSession | null | undefined {
  if (value === null) return null;
  const record = asRecord(value);
  if (record === null || typeof record.id !== "string" || record.id.length === 0) return undefined;
  const projectId =
    record.projectId === null || typeof record.projectId === "string"
      ? record.projectId
      : undefined;
  if (projectId === undefined) return undefined;
  const draft: DraftSession = { id: record.id, projectId };
  const selection = asRecord(record.selection);
  if (
    selection !== null &&
    typeof selection.model === "string" &&
    typeof selection.thinking === "string" &&
    typeof selection.credentialProfileId === "string"
  ) {
    draft.selection = {
      model: selection.model,
      thinking: selection.thinking,
      credentialProfileId: selection.credentialProfileId,
    };
  }
  if (typeof record.webSearchEnabled === "boolean")
    draft.webSearchEnabled = record.webSearchEnabled;
  return draft;
}

function normalizeExpandedProjects(value: unknown): Record<string, boolean> | undefined {
  const record = asRecord(value);
  if (record === null) return undefined;
  return Object.fromEntries(
    Object.entries(record).filter(
      (entry): entry is [string, boolean] => typeof entry[1] === "boolean",
    ),
  );
}

function normalizeExpandedFileDirectories(value: unknown): Record<string, string[]> | undefined {
  const record = asRecord(value);
  if (record === null) return undefined;
  const next: Record<string, string[]> = {};
  for (const [scope, paths] of Object.entries(record)) {
    if (!Array.isArray(paths) || !paths.every((item) => typeof item === "string")) continue;
    next[scope] = [...paths];
  }
  return next;
}

function normalizePositiveNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function normalizePersistedNavigation(
  persisted: unknown,
  current: NavigationState,
): Partial<NavigationState> {
  const record = asRecord(persisted);
  if (record === null) return {};
  const projectId =
    record.projectId === null ||
    (typeof record.projectId === "string" && record.projectId.length > 0)
      ? record.projectId
      : current.projectId;
  const sessionId = typeof record.sessionId === "string" ? record.sessionId : current.sessionId;
  const draftSession =
    record.draftSession === undefined
      ? current.draftSession
      : normalizeDraftSession(record.draftSession);
  return {
    projectId,
    sessionId,
    draftSession: draftSession === undefined ? null : draftSession,
    sidebarWidth: normalizePositiveNumber(record.sidebarWidth, current.sidebarWidth),
    resourceWidth: normalizePositiveNumber(record.resourceWidth, current.resourceWidth),
    sidebarCollapsed:
      typeof record.sidebarCollapsed === "boolean"
        ? record.sidebarCollapsed
        : current.sidebarCollapsed,
    resourceCollapsed:
      typeof record.resourceCollapsed === "boolean"
        ? record.resourceCollapsed
        : current.resourceCollapsed,
    expandedProjects:
      normalizeExpandedProjects(record.expandedProjects) ?? current.expandedProjects,
    expandedFileDirectories:
      normalizeExpandedFileDirectories(record.expandedFileDirectories) ??
      current.expandedFileDirectories,
    showIgnoredFiles:
      typeof record.showIgnoredFiles === "boolean"
        ? record.showIgnoredFiles
        : current.showIgnoredFiles,
  };
}

interface NavigationState {
  projectId: string | null;
  sessionId: string;
  pinnedSessionId: string | null;
  draftSession: DraftSession | null;
  /** In-memory index of the latest new-session draft per project/default workspace. */
  draftSessions: Record<string, DraftSession>;
  sidebarWidth: number;
  resourceWidth: number;
  sidebarCollapsed: boolean;
  resourceCollapsed: boolean;
  mobileSidebarOpen: boolean;
  expandedProjects: Record<string, boolean>;
  expandedFileDirectories: Record<string, string[]>;
  showIgnoredFiles: boolean;
  resourceTab: "files" | "changes" | "history";
  fileReveal: {
    scope: string;
    path: string;
    scroll?: "nearest" | "center" | "none";
  } | null;
  setResourceTab: (tab: "files" | "changes" | "history") => void;
  revealFile: (
    scope: string,
    path: string,
    options?: { scroll?: "nearest" | "center" | "none" },
  ) => void;
  setExpandedFileDirectories: (scope: string, paths: string[]) => void;
  toggleIgnoredFiles: () => void;
  focusComposerNonce: number;
  reconcileWorkspace: (
    projectIds: string[],
    sessions: { id: string; projectId: string | null }[],
  ) => void;
  selectSession: (sessionId: string, projectId: string | null) => void;
  openPinnedSession: (sessionId: string, projectId: string | null) => void;
  startDraft: (projectId: string | null) => void;
  setDraftModel: (id: string, selection: ModelSelection) => void;
  setDraftWebSearch: (id: string, enabled: boolean) => void;
  commitDraft: (draftId: string, sessionId: string, projectId: string | null) => void;
  discardDraft: (projectId: string | null) => void;
  setSidebarWidth: (width: number) => void;
  setResourceWidth: (width: number) => void;
  toggleSidebar: () => void;
  toggleResource: () => void;
  setMobileSidebar: (open: boolean) => void;
  toggleProject: (projectId: string) => void;
  expandProject: (projectId: string) => void;
  setExpandedProjects: (expandedProjects: Record<string, boolean>) => void;
  focusComposer: () => void;
}

export const useNavigationStore = create<NavigationState>()(
  persist(
    (set, get) => ({
      projectId: USE_MOCKS ? "prj_larness" : null,
      sessionId: USE_MOCKS ? "ses_1" : "",
      pinnedSessionId: null,
      draftSession: null,
      draftSessions: {},
      sidebarWidth: 272,
      resourceWidth: 340,
      sidebarCollapsed: false,
      resourceCollapsed: false,
      mobileSidebarOpen: false,
      expandedProjects: { prj_larness: true, prj_docs: true },
      focusComposerNonce: 0,
      expandedFileDirectories: {},
      showIgnoredFiles: false,
      resourceTab: "files",
      fileReveal: null,

      setResourceTab: (resourceTab) => set({ resourceTab, fileReveal: null }),

      revealFile: (scope, path, options) =>
        set((state) => {
          const parents = path.split("/").slice(0, -1);
          return {
            resourceTab: "files",
            resourceCollapsed: false,
            fileReveal: { scope, path, scroll: options?.scroll ?? "center" },
            expandedFileDirectories: {
              ...state.expandedFileDirectories,
              [scope]: [
                ...new Set([
                  ".",
                  ...(state.expandedFileDirectories[scope] ?? []),
                  ...parents.map((_, index) => parents.slice(0, index + 1).join("/")),
                ]),
              ],
            },
          };
        }),

      setExpandedFileDirectories: (scope, paths) =>
        set((state) => ({
          expandedFileDirectories: { ...state.expandedFileDirectories, [scope]: paths },
          fileReveal: null,
        })),

      toggleIgnoredFiles: () =>
        set((state) => ({ showIgnoredFiles: !state.showIgnoredFiles, fileReveal: null })),

      reconcileWorkspace: (projectIds, sessions) => {
        const state = get();
        const validProject = state.projectId === null || projectIds.includes(state.projectId);
        const prunedDrafts: Record<string, DraftSession> = {};
        let draftsChanged = false;
        for (const [key, draft] of Object.entries(state.draftSessions)) {
          if (draft.projectId !== null && !projectIds.includes(draft.projectId)) {
            draftsChanged = true;
            continue;
          }
          prunedDrafts[key] = draft;
        }
        let draftSession = state.draftSession;
        if (
          draftSession !== null &&
          draftSession.projectId !== null &&
          !projectIds.includes(draftSession.projectId)
        ) {
          draftSession = null;
          draftsChanged = true;
        }
        if (draftSession !== null && draftSession.id === state.sessionId) {
          const key = draftScopeKey(draftSession.projectId);
          if (prunedDrafts[key]?.id !== draftSession.id) {
            prunedDrafts[key] = draftSession;
            draftsChanged = true;
          }
        }
        if (draftsChanged) set({ draftSessions: prunedDrafts, draftSession });

        if (state.sessionId !== "" && state.sessionId === state.pinnedSessionId) {
          return;
        }
        if (
          validProject &&
          draftSession?.id === state.sessionId &&
          draftSession.projectId === state.projectId
        )
          return;
        const current = sessions.find((session) => session.id === state.sessionId);
        if (current) {
          if (current.projectId !== state.projectId || draftSession)
            get().selectSession(current.id, current.projectId);
          return;
        }
        const projectId = validProject ? state.projectId : null;
        if (validProject && state.sessionId.startsWith("draft_")) {
          const key = draftScopeKey(projectId);
          const recovered: DraftSession =
            draftSession?.id === state.sessionId && draftSession.projectId === projectId
              ? draftSession
              : prunedDrafts[key]?.id === state.sessionId
                ? (prunedDrafts[key] as DraftSession)
                : { id: state.sessionId, projectId };
          set({
            draftSessions: { ...prunedDrafts, [key]: recovered },
            draftSession: recovered,
            sessionId: recovered.id,
            projectId: recovered.projectId,
          });
          return;
        }
        get().startDraft(projectId);
      },

      selectSession: (sessionId, projectId) =>
        set({
          sessionId,
          projectId,
          fileReveal: null,
          pinnedSessionId: null,
          draftSession: null,
          mobileSidebarOpen: false,
        }),

      openPinnedSession: (sessionId, projectId) =>
        set({
          sessionId,
          projectId,
          fileReveal: null,
          pinnedSessionId: sessionId,
          draftSession: null,
          mobileSidebarOpen: false,
        }),

      startDraft: (projectId) =>
        set((state) => {
          const key = draftScopeKey(projectId);
          const existing =
            state.draftSessions[key] ??
            (state.draftSession?.projectId === projectId ? state.draftSession : null);
          const draftSession: DraftSession = existing ?? {
            id: `draft_${randomUuid()}`,
            projectId,
          };
          const draftSessions =
            state.draftSessions[key]?.id === draftSession.id
              ? state.draftSessions
              : { ...state.draftSessions, [key]: draftSession };
          return {
            draftSessions,
            draftSession,
            sessionId: draftSession.id,
            projectId,
            fileReveal: null,
            mobileSidebarOpen: false,
          };
        }),

      setDraftModel: (id, selection) =>
        set((state) => {
          if (state.draftSession?.id !== id) return state;
          const draftSession = { ...state.draftSession, selection };
          return {
            draftSession,
            draftSessions: {
              ...state.draftSessions,
              [draftScopeKey(draftSession.projectId)]: draftSession,
            },
          };
        }),

      setDraftWebSearch: (id, webSearchEnabled) =>
        set((state) => {
          if (state.draftSession?.id !== id) return state;
          const draftSession = { ...state.draftSession, webSearchEnabled };
          return {
            draftSession,
            draftSessions: {
              ...state.draftSessions,
              [draftScopeKey(draftSession.projectId)]: draftSession,
            },
          };
        }),

      commitDraft: (draftId, sessionId, projectId) =>
        set((state) => {
          const draftSessions = { ...state.draftSessions };
          let changed = false;
          for (const [key, draft] of Object.entries(draftSessions)) {
            if (draft.id === draftId) {
              delete draftSessions[key];
              changed = true;
            }
          }
          if (state.draftSession?.id === draftId) {
            const key = draftScopeKey(state.draftSession.projectId);
            if (key in draftSessions) {
              delete draftSessions[key];
              changed = true;
            }
          }
          const active = state.sessionId === draftId;
          const nextDraftSession =
            active || state.draftSession?.id === draftId ? null : state.draftSession;
          if (!active && !changed && nextDraftSession === state.draftSession) return state;
          return {
            ...(changed ? { draftSessions } : {}),
            ...(active
              ? { sessionId, projectId, draftSession: null, mobileSidebarOpen: false }
              : { draftSession: nextDraftSession }),
          };
        }),

      discardDraft: (projectId) =>
        set((state) => {
          const key = draftScopeKey(projectId);
          const draft =
            state.draftSessions[key] ??
            (state.draftSession?.projectId === projectId ? state.draftSession : null);
          if (draft === null) return state;
          const draftSessions = { ...state.draftSessions };
          delete draftSessions[key];
          for (const [entryKey, entry] of Object.entries(draftSessions)) {
            if (entry.id === draft.id) delete draftSessions[entryKey];
          }
          const active = state.sessionId === draft.id;
          return {
            draftSessions,
            ...(active
              ? { sessionId: "", draftSession: null, fileReveal: null }
              : {
                  draftSession: state.draftSession?.id === draft.id ? null : state.draftSession,
                }),
          };
        }),

      setSidebarWidth: (sidebarWidth) => set({ sidebarWidth }),

      setResourceWidth: (resourceWidth) => set({ resourceWidth }),

      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      toggleResource: () => set((state) => ({ resourceCollapsed: !state.resourceCollapsed })),

      setMobileSidebar: (open) => set({ mobileSidebarOpen: open }),

      toggleProject: (projectId) =>
        set((state) => ({
          expandedProjects: {
            ...state.expandedProjects,
            [projectId]: !(state.expandedProjects[projectId] ?? true),
          },
        })),

      expandProject: (projectId) =>
        set((state) => ({
          expandedProjects: {
            ...state.expandedProjects,
            [projectId]: true,
          },
        })),

      setExpandedProjects: (expandedProjects) => set({ expandedProjects }),

      focusComposer: () => set((state) => ({ focusComposerNonce: state.focusComposerNonce + 1 })),
    }),
    {
      name: "larness.nav.v1",
      version: 1,
      merge: (persisted, current) => ({
        ...current,
        ...normalizePersistedNavigation(persisted, current),
      }),
      partialize: (state) => ({
        projectId: state.projectId,
        sessionId: state.sessionId,
        draftSession: state.draftSession,
        sidebarWidth: state.sidebarWidth,
        resourceWidth: state.resourceWidth,
        sidebarCollapsed: state.sidebarCollapsed,
        resourceCollapsed: state.resourceCollapsed,
        expandedProjects: state.expandedProjects,
        expandedFileDirectories: state.expandedFileDirectories,
        showIgnoredFiles: state.showIgnoredFiles,
      }),
    },
  ),
);
