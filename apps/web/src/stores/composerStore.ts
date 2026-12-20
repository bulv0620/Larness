import { create } from "zustand";
import type { DraftAttachmentItem } from "@/features/chat/AttachmentTray";
import { randomUuid } from "@/lib/browser";
import type { ApiSession, ModelSelection } from "@/lib/workspaceApi";
import { useNavigationStore } from "@/stores/navigationStore";

export type DraftApprovalPolicy = ApiSession["approvalPolicyId"];
export type DraftAgentProfile = ApiSession["agentProfile"];

/**
 * Session memory key. Real session ids are globally unique; the empty-session
 * composer is scoped to its project so drafts never leak across projects.
 */
export function composerBucketKey(sessionId: string, projectId: string | null): string {
  if (sessionId) return sessionId;
  return projectId ? `project:${projectId}` : "";
}

export interface SubmissionSettings {
  selection?: ModelSelection;
  draftPolicy?: DraftApprovalPolicy;
  draftProfile?: DraftAgentProfile;
  draftWebSearch?: boolean;
  acceptsImages: boolean;
}

export interface BeginSubmissionInput extends SubmissionSettings {
  bucketId: string;
  draftId: string | null;
  projectId: string | null;
  text: string;
  screenshots: File[];
  /** Retry of an earlier failed snapshot must not claim the current draft text. */
  captureText?: boolean;
  idempotencyKey?: string;
  retryOfSubmissionId?: string;
}

export interface PendingSubmission extends SubmissionSettings {
  submissionId: string;
  bucketId: string;
  draftId: string | null;
  projectId: string | null;
  idempotencyKey: string;
  submittedText: string;
  /** Exact raw composer draft covered by this submission, when it belongs to the composer. */
  submittedDraftText: string | null;
  submittedRevision: number;
  submittedTrayRevision: number;
  submittedAttachmentKeys: string[];
  attachments: DraftAttachmentItem[];
  retryOfSubmissionId?: string;
  createdAt: number;
}

export interface FailedSubmission extends SubmissionSettings {
  submissionId: string;
  bucketId: string;
  idempotencyKey: string;
  text: string;
  rawText: string | null;
  attachments: DraftAttachmentItem[];
  attachmentKeys: string[];
  message: string;
  conflict: boolean;
  away: boolean;
  retryOfSubmissionId?: string;
  createdAt: number;
}

export interface AcceptSubmissionInput {
  bucketId: string;
  submissionId: string;
  targetSessionId?: string;
  targetProjectId?: string | null;
}

export interface AcceptSubmissionResult {
  applied: boolean;
  consumeText: boolean;
  residualText: string;
  residualAttachments: DraftAttachmentItem[];
}

export interface FailSubmissionInput {
  bucketId: string;
  submissionId: string;
  message: string;
  away: boolean;
}

export interface FailSubmissionResult {
  applied: boolean;
  conflict: boolean;
  failed: FailedSubmission | null;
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
  /** Monotonic edit versions per bucket; setters increment on user edits. */
  textRevisions: Record<string, number>;
  trayRevisions: Record<string, number>;
  /** One unsettled send per bucket; survives component unmount and session switches. */
  pendingSubmissions: Record<string, PendingSubmission>;
  /** Latest failed send snapshot per bucket for explicit recovery/retry. */
  failedSubmissions: Record<string, FailedSubmission>;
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
  beginSubmission: (input: BeginSubmissionInput) => PendingSubmission | null;
  acceptSubmission: (input: AcceptSubmissionInput) => AcceptSubmissionResult;
  failSubmission: (input: FailSubmissionInput) => FailSubmissionResult;
  migrateDraft: (fromBucket: string, toBucket: string) => DraftAttachmentItem[];
  releaseSubmission: (bucket: string, submissionId?: string) => void;
  recoverFailedSubmission: (bucket: string, submissionId?: string) => boolean;
  dismissFailedSubmission: (bucket: string, submissionId?: string) => void;
  releaseBucket: (bucket: string) => void;
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

function increment(record: Record<string, number>, key: string): Record<string, number> {
  return { ...record, [key]: (record[key] ?? 0) + 1 };
}

function sameKeys(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((key) => right.includes(key));
}

function activeBucketKey(): string {
  const navigation = useNavigationStore.getState();
  return composerBucketKey(navigation.sessionId, navigation.projectId);
}

export const useComposerStore = create<ComposerState>((set, get) => ({
  draft: "",
  drafts: {},
  trays: {},
  draftPolicies: {},
  transcribing: {},
  textRevisions: {},
  trayRevisions: {},
  pendingSubmissions: {},
  failedSubmissions: {},
  setDraft: (draft) =>
    set((state) => {
      const navigation = useNavigationStore.getState();
      const key = composerBucketKey(navigation.sessionId, navigation.projectId);
      const drafts = { ...state.drafts, [key]: draft };
      if (draft === "") delete drafts[key];
      return { draft, drafts, textRevisions: increment(state.textRevisions, key) };
    }),
  addTrayItems: (bucket, items) =>
    set((state) => {
      if (items.length === 0) return state;
      return {
        trays: { ...state.trays, [bucket]: [...(state.trays[bucket] ?? []), ...items] },
        trayRevisions: increment(state.trayRevisions, bucket),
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
      if (!current?.some((item) => item.key === key)) return state;
      const next = current.filter((item) => item.key !== key);
      const failed = state.failedSubmissions[bucket];
      const failedSubmissions =
        failed === undefined || !failed.attachmentKeys.includes(key)
          ? state.failedSubmissions
          : {
              ...state.failedSubmissions,
              [bucket]: {
                ...failed,
                attachments: failed.attachments.filter((item) => item.key !== key),
                attachmentKeys: failed.attachmentKeys.filter((itemKey) => itemKey !== key),
              },
            };
      return {
        trays:
          next.length > 0 ? { ...state.trays, [bucket]: next } : withoutKey(state.trays, bucket),
        trayRevisions: increment(state.trayRevisions, bucket),
        ...(failedSubmissions === state.failedSubmissions ? {} : { failedSubmissions }),
      };
    }),
  clearTray: (bucket) =>
    set((state) => {
      const failed = state.failedSubmissions[bucket];
      const failedSubmissions =
        failed === undefined
          ? state.failedSubmissions
          : {
              ...state.failedSubmissions,
              [bucket]: { ...failed, attachments: [], attachmentKeys: [] },
            };
      return {
        trays: withoutKey(state.trays, bucket),
        transcribing: withoutKey(state.transcribing, bucket),
        trayRevisions: increment(state.trayRevisions, bucket),
        ...(failedSubmissions === state.failedSubmissions ? {} : { failedSubmissions }),
      };
    }),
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
  beginSubmission: (input) => {
    const state = get();
    if (!input.bucketId) return null;
    if (state.pendingSubmissions[input.bucketId] !== undefined) return null;

    const activeKey = activeBucketKey();
    const currentText =
      activeKey === input.bucketId && (input.captureText ?? true)
        ? state.draft
        : (state.drafts[input.bucketId] ?? (activeKey === input.bucketId ? state.draft : ""));
    const ownsText = (input.captureText ?? true) && currentText.trim() === input.text;
    const submittedDraftText = ownsText ? currentText : null;
    const tray = state.trays[input.bucketId] ?? [];
    const screenshots = new Set(input.screenshots);
    const attachments = tray.filter((item) => screenshots.has(item.file));
    const submittedAttachmentKeys = attachments.map((item) => item.key);

    const previousFailed = state.failedSubmissions[input.bucketId];
    let inheritedKey = input.idempotencyKey;
    if (inheritedKey === undefined && previousFailed !== undefined) {
      if (
        input.retryOfSubmissionId !== undefined
          ? previousFailed.submissionId === input.retryOfSubmissionId
          : previousFailed.text === input.text &&
            sameKeys(previousFailed.attachmentKeys, submittedAttachmentKeys)
      ) {
        inheritedKey = previousFailed.idempotencyKey;
      }
    }
    const pending: PendingSubmission = {
      submissionId: `sub_${randomUuid()}`,
      bucketId: input.bucketId,
      draftId: input.draftId,
      projectId: input.projectId,
      idempotencyKey: inheritedKey ?? randomUuid(),
      submittedText: input.text,
      submittedDraftText,
      submittedRevision: state.textRevisions[input.bucketId] ?? 0,
      submittedTrayRevision: state.trayRevisions[input.bucketId] ?? 0,
      submittedAttachmentKeys,
      attachments,
      selection: input.selection,
      draftPolicy: input.draftPolicy,
      draftProfile: input.draftProfile,
      draftWebSearch: input.draftWebSearch,
      acceptsImages: input.acceptsImages,
      retryOfSubmissionId: input.retryOfSubmissionId,
      createdAt: Date.now(),
    };
    set((current) => ({
      pendingSubmissions: { ...current.pendingSubmissions, [input.bucketId]: pending },
    }));
    return pending;
  },
  acceptSubmission: ({ bucketId, submissionId, targetSessionId }) => {
    const state = get();
    const pending = state.pendingSubmissions[bucketId];
    if (pending === undefined || pending.submissionId !== submissionId) {
      return { applied: false, consumeText: false, residualText: "", residualAttachments: [] };
    }

    const activeKey = activeBucketKey();
    const drafts = { ...state.drafts };
    const trays = { ...state.trays };
    const draftPolicies = { ...state.draftPolicies };
    const transcribing = { ...state.transcribing };
    let textRevisions = { ...state.textRevisions };
    let trayRevisions = { ...state.trayRevisions };
    let failedSubmissions = { ...state.failedSubmissions };
    const pendingSubmissions = withoutKey(state.pendingSubmissions, bucketId);

    const currentText = activeKey === bucketId ? state.draft : (drafts[bucketId] ?? "");
    const consumeText =
      pending.submittedDraftText !== null &&
      (textRevisions[bucketId] ?? 0) === pending.submittedRevision &&
      currentText === pending.submittedDraftText;
    if (consumeText) delete drafts[bucketId];
    const consumedKeys = new Set(pending.submittedAttachmentKeys);
    const currentTray = trays[bucketId] ?? [];
    const remainingTray = currentTray.filter((item) => !consumedKeys.has(item.key));
    if (remainingTray.length > 0) trays[bucketId] = remainingTray;
    else delete trays[bucketId];
    const pendingTranscribing = transcribing[bucketId];
    if (pendingTranscribing !== undefined) {
      const rest = pendingTranscribing.filter((key) => !consumedKeys.has(key));
      if (rest.length > 0) transcribing[bucketId] = rest;
      else delete transcribing[bucketId];
    }

    const previousFailed = failedSubmissions[bucketId];
    if (
      previousFailed !== undefined &&
      (pending.retryOfSubmissionId === previousFailed.submissionId ||
        (previousFailed.text === pending.submittedText &&
          sameKeys(previousFailed.attachmentKeys, pending.submittedAttachmentKeys)))
    ) {
      failedSubmissions = withoutKey(failedSubmissions, bucketId);
    } else if (previousFailed !== undefined) {
      const remaining = previousFailed.attachments.filter((item) => !consumedKeys.has(item.key));
      if (remaining.length !== previousFailed.attachments.length) {
        failedSubmissions[bucketId] = {
          ...previousFailed,
          attachments: remaining,
          attachmentKeys: remaining.map((item) => item.key),
        };
      }
      if (!previousFailed.conflict) {
        failedSubmissions = withoutKey(failedSubmissions, bucketId);
      }
    }

    const residualText = consumeText ? "" : currentText;
    const residualAttachments = remainingTray;
    let nextDraftField: string | undefined;
    if (activeKey === bucketId && consumeText) nextDraftField = "";

    if (pending.draftId !== null && targetSessionId !== undefined) {
      const target = targetSessionId;
      const targetText = drafts[target] ?? "";
      if (residualText !== "") {
        drafts[target] = targetText === "" ? residualText : `${targetText}\n${residualText}`;
        textRevisions = increment(textRevisions, target);
        if (activeKey === target && targetText === "") nextDraftField = residualText;
      }
      if (residualAttachments.length > 0) {
        const targetTray = trays[target] ?? [];
        const additions = residualAttachments.filter(
          (item) => !targetTray.some((existing) => existing.key === item.key),
        );
        if (additions.length > 0) {
          trays[target] = [...targetTray, ...additions];
          trayRevisions = increment(trayRevisions, target);
        }
      }
      const retainedFailed = failedSubmissions[bucketId];
      if (retainedFailed !== undefined) failedSubmissions[target] = retainedFailed;
      delete drafts[bucketId];
      delete trays[bucketId];
      delete draftPolicies[bucketId];
      delete transcribing[bucketId];
      delete textRevisions[bucketId];
      delete trayRevisions[bucketId];
      delete failedSubmissions[bucketId];
      if (activeKey === bucketId) nextDraftField = residualText;
    }

    set({
      drafts,
      trays,
      draftPolicies,
      transcribing,
      textRevisions,
      trayRevisions,
      failedSubmissions,
      pendingSubmissions,
      ...(nextDraftField === undefined ? {} : { draft: nextDraftField }),
    });
    return { applied: true, consumeText, residualText, residualAttachments };
  },
  failSubmission: ({ bucketId, submissionId, message, away }) => {
    const state = get();
    const pending = state.pendingSubmissions[bucketId];
    if (pending === undefined || pending.submissionId !== submissionId) {
      return { applied: false, conflict: false, failed: null };
    }
    const pendingSubmissions = withoutKey(state.pendingSubmissions, bucketId);
    const activeKey = activeBucketKey();
    const currentText = activeKey === bucketId ? state.draft : (state.drafts[bucketId] ?? "");
    const currentTray = state.trays[bucketId] ?? [];
    const textChanged =
      pending.submittedDraftText !== null &&
      ((state.textRevisions[bucketId] ?? 0) !== pending.submittedRevision ||
        currentText !== pending.submittedDraftText);
    const currentKeys = currentTray.map((item) => item.key);
    const trayChanged =
      (state.trayRevisions[bucketId] ?? 0) !== pending.submittedTrayRevision ||
      !sameKeys(currentKeys, pending.submittedAttachmentKeys);
    const externalTextConflict =
      pending.submittedDraftText === null &&
      currentText.trim() !== pending.submittedText.trim() &&
      (currentText.trim() !== "" || pending.submittedText.trim() !== "");
    const retryConflict =
      pending.retryOfSubmissionId !== undefined &&
      currentText.trim() !== pending.submittedText.trim();
    const conflict = textChanged || trayChanged || externalTextConflict || retryConflict;
    const ownsSnapshot =
      pending.submittedDraftText !== null ||
      pending.submittedAttachmentKeys.length > 0 ||
      pending.retryOfSubmissionId !== undefined;
    if (!ownsSnapshot) {
      set({ pendingSubmissions });
      return { applied: true, conflict, failed: null };
    }
    const currentByKey = new Map(currentTray.map((item) => [item.key, item]));
    const recoverable = pending.submittedAttachmentKeys
      .map((key) => currentByKey.get(key))
      .filter((item): item is DraftAttachmentItem => item !== undefined);
    const previousFailed = state.failedSubmissions[bucketId];
    const failed: FailedSubmission = {
      submissionId: pending.submissionId,
      bucketId,
      idempotencyKey: pending.idempotencyKey,
      text: pending.submittedText,
      rawText:
        pending.submittedDraftText ??
        (previousFailed?.submissionId === pending.retryOfSubmissionId
          ? previousFailed.rawText
          : pending.submittedText),
      attachments: recoverable,
      attachmentKeys: recoverable.map((item) => item.key),
      message,
      conflict,
      away,
      selection: pending.selection,
      draftPolicy: pending.draftPolicy,
      draftProfile: pending.draftProfile,
      draftWebSearch: pending.draftWebSearch,
      acceptsImages: pending.acceptsImages,
      retryOfSubmissionId: pending.retryOfSubmissionId,
      createdAt: Date.now(),
    };
    set({
      pendingSubmissions,
      failedSubmissions: { ...state.failedSubmissions, [bucketId]: failed },
    });
    return { applied: true, conflict, failed };
  },
  migrateDraft: (fromBucket, toBucket) => {
    if (fromBucket === toBucket) return [];
    const state = get();
    const sourceText = state.drafts[fromBucket] ?? "";
    const sourceTray = state.trays[fromBucket] ?? [];
    const drafts = { ...state.drafts };
    const trays = { ...state.trays };
    let textRevisions = state.textRevisions;
    let trayRevisions = state.trayRevisions;
    if (sourceText !== "") {
      const targetText = drafts[toBucket] ?? "";
      drafts[toBucket] = targetText === "" ? sourceText : `${targetText}\n${sourceText}`;
      textRevisions = increment(textRevisions, toBucket);
    }
    if (sourceTray.length > 0) {
      const targetTray = trays[toBucket] ?? [];
      const additions = sourceTray.filter(
        (item) => !targetTray.some((existing) => existing.key === item.key),
      );
      if (additions.length > 0) {
        trays[toBucket] = [...targetTray, ...additions];
        trayRevisions = increment(trayRevisions, toBucket);
      }
    }
    delete drafts[fromBucket];
    delete trays[fromBucket];
    const failedSubmissions = { ...state.failedSubmissions };
    delete failedSubmissions[fromBucket];
    const activeKey = activeBucketKey();
    set({
      drafts,
      trays,
      draftPolicies: withoutKey(state.draftPolicies, fromBucket),
      transcribing: withoutKey(state.transcribing, fromBucket),
      textRevisions: withoutKey(textRevisions, fromBucket),
      trayRevisions: withoutKey(trayRevisions, fromBucket),
      pendingSubmissions: withoutKey(state.pendingSubmissions, fromBucket),
      failedSubmissions,
      ...(activeKey === toBucket
        ? { draft: drafts[toBucket] ?? "" }
        : activeKey === fromBucket
          ? { draft: "" }
          : {}),
    });
    return sourceTray;
  },
  releaseSubmission: (bucket, submissionId) =>
    set((state) => {
      const pending = state.pendingSubmissions[bucket];
      if (pending === undefined) return state;
      if (submissionId !== undefined && pending.submissionId !== submissionId) return state;
      return { pendingSubmissions: withoutKey(state.pendingSubmissions, bucket) };
    }),
  recoverFailedSubmission: (bucket, submissionId) => {
    const state = get();
    const failed = state.failedSubmissions[bucket];
    if (failed === undefined) return false;
    if (submissionId !== undefined && failed.submissionId !== submissionId) return false;
    const activeKey = activeBucketKey();
    const currentText = activeKey === bucket ? state.draft : (state.drafts[bucket] ?? "");
    const currentTray = state.trays[bucket] ?? [];
    if (currentText.trim() !== "" || currentTray.length > 0) return false;
    const rawText = failed.rawText ?? failed.text;
    if (rawText === "" && failed.attachments.length === 0) return false;
    const drafts = { ...state.drafts };
    const trays = { ...state.trays };
    if (rawText !== "") drafts[bucket] = rawText;
    if (failed.attachments.length > 0) trays[bucket] = [...failed.attachments];
    set({
      drafts,
      trays,
      textRevisions: rawText === "" ? state.textRevisions : increment(state.textRevisions, bucket),
      trayRevisions:
        failed.attachments.length === 0
          ? state.trayRevisions
          : increment(state.trayRevisions, bucket),
      failedSubmissions: withoutKey(state.failedSubmissions, bucket),
      ...(activeKey === bucket ? { draft: rawText } : {}),
    });
    return true;
  },
  dismissFailedSubmission: (bucket, submissionId) =>
    set((state) => {
      const failed = state.failedSubmissions[bucket];
      if (failed === undefined) return state;
      if (submissionId !== undefined && failed.submissionId !== submissionId) return state;
      return { failedSubmissions: withoutKey(state.failedSubmissions, bucket) };
    }),
  releaseBucket: (bucket) =>
    set((state) => ({
      drafts: withoutKey(state.drafts, bucket),
      trays: withoutKey(state.trays, bucket),
      draftPolicies: withoutKey(state.draftPolicies, bucket),
      transcribing: withoutKey(state.transcribing, bucket),
      textRevisions: withoutKey(state.textRevisions, bucket),
      trayRevisions: withoutKey(state.trayRevisions, bucket),
      pendingSubmissions: withoutKey(state.pendingSubmissions, bucket),
      failedSubmissions: withoutKey(state.failedSubmissions, bucket),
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
