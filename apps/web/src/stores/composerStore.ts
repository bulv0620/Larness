import { create } from "zustand";
import type { DraftAttachmentItem } from "@/features/chat/AttachmentTray";
import type { ApiSession } from "@/lib/workspaceApi";
import { useNavigationStore } from "@/stores/navigationStore";

export type DraftApprovalPolicy = ApiSession["approvalPolicyId"];

/**
 * Session memory key. Real session ids are globally unique; the empty-session
 * composer is scoped to its project so drafts never leak across projects.
 */
export function composerBucketKey(sessionId: string, projectId: string | null): string {
  if (sessionId) return sessionId;
  return projectId ? `project:${projectId}` : "";
}

interface ComposerState {
  /** Draft text of the session currently being viewed. */
  draft: string;
  /** Drafts saved per bucket; the "" bucket holds text typed with no scope. */
  drafts: Record<string, string>;
  /** Attachment trays kept per session bucket while the view is away. */
  trays: Record<string, DraftAttachmentItem[]>;
  /** Unsent draft approval policy per session bucket. */
  draftPolicies: Record<string, DraftApprovalPolicy>;
  /** In-flight transcription ownership per session bucket. */
  transcribing: Record<string, string[]>;
  setDraft: (draft: string) => void;
  addTrayItems: (bucket: string, items: DraftAttachmentItem[]) => void;
  updateTrayItem: (
    bucket: string,
    key: string,
    update: (item: DraftAttachmentItem) => DraftAttachmentItem,
  ) => boolean;
  removeTrayItem: (bucket: string, key: string) => void;
  clearTray: (bucket: string) => void;
  setDraftPolicy: (bucket: string, policy: DraftApprovalPolicy) => void;
  beginTranscribing: (bucket: string, key: string) => boolean;
  endTranscribing: (bucket: string, key: string) => void;
  releaseBucket: (bucket: string) => void;
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

export const useComposerStore = create<ComposerState>((set, get) => ({
  draft: "",
  drafts: {},
  trays: {},
  draftPolicies: {},
  transcribing: {},
  setDraft: (draft) =>
    set((state) => {
      const navigation = useNavigationStore.getState();
      const key = composerBucketKey(navigation.sessionId, navigation.projectId);
      const drafts = { ...state.drafts, [key]: draft };
      if (draft === "") delete drafts[key];
      return { draft, drafts };
    }),
  addTrayItems: (bucket, items) =>
    set((state) => {
      if (items.length === 0) return state;
      return {
        trays: { ...state.trays, [bucket]: [...(state.trays[bucket] ?? []), ...items] },
      };
    }),
  updateTrayItem: (bucket, key, update) => {
    const items = get().trays[bucket];
    if (!items?.some((item) => item.key === key)) return false;
    set((state) => {
      const current = state.trays[bucket];
      if (!current?.some((item) => item.key === key)) return state;
      return {
        trays: {
          ...state.trays,
          [bucket]: current.map((item) => (item.key === key ? update(item) : item)),
        },
      };
    });
    return true;
  },
  removeTrayItem: (bucket, key) =>
    set((state) => {
      const current = state.trays[bucket];
      if (!current) return state;
      const next = current.filter((item) => item.key !== key);
      return {
        trays:
          next.length > 0 ? { ...state.trays, [bucket]: next } : withoutKey(state.trays, bucket),
      };
    }),
  clearTray: (bucket) =>
    set((state) => ({
      trays: withoutKey(state.trays, bucket),
      transcribing: withoutKey(state.transcribing, bucket),
    })),
  setDraftPolicy: (bucket, policy) =>
    set((state) => ({
      // `undefined` (no key) means inherit the project default; every explicit
      // choice, including standard, must stay distinguishable and be sent.
      draftPolicies: { ...state.draftPolicies, [bucket]: policy },
    })),
  beginTranscribing: (bucket, key) => {
    const current = get().transcribing[bucket] ?? [];
    if (current.includes(key)) return false;
    set((state) => ({
      transcribing: {
        ...state.transcribing,
        [bucket]: [...(state.transcribing[bucket] ?? []), key],
      },
    }));
    return true;
  },
  endTranscribing: (bucket, key) =>
    set((state) => {
      const current = state.transcribing[bucket];
      if (!current) return state;
      const next = current.filter((item) => item !== key);
      return {
        transcribing:
          next.length > 0
            ? { ...state.transcribing, [bucket]: next }
            : withoutKey(state.transcribing, bucket),
      };
    }),
  releaseBucket: (bucket) =>
    set((state) => ({
      drafts: withoutKey(state.drafts, bucket),
      trays: withoutKey(state.trays, bucket),
      draftPolicies: withoutKey(state.draftPolicies, bucket),
      transcribing: withoutKey(state.transcribing, bucket),
    })),
}));

// Switching sessions or the unassigned project swaps the visible draft for the
// one saved with that scope, so unfinished prompts stay where they were typed.
// Only a draft identity removed by commit/discard/project pruning releases its
// memory; simply leaving a draft for another page or session preserves it.
useNavigationStore.subscribe((state, previous) => {
  const previousIds = new Set([
    ...Object.values(previous.draftSessions).map((draft) => draft.id),
    ...(previous.draftSession ? [previous.draftSession.id] : []),
  ]);
  const nextIds = new Set([
    ...Object.values(state.draftSessions).map((draft) => draft.id),
    ...(state.draftSession ? [state.draftSession.id] : []),
  ]);
  for (const id of previousIds) {
    if (!nextIds.has(id)) useComposerStore.getState().releaseBucket(id);
  }
  if (state.sessionId === previous.sessionId && state.projectId === previous.projectId) return;
  const key = composerBucketKey(state.sessionId, state.projectId);
  useComposerStore.setState({
    draft: useComposerStore.getState().drafts[key] ?? "",
  });
});
