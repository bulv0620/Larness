import { ATTACHMENT_ACCEPT, ATTACHMENT_MAX_BYTES, attachmentRejection } from "@larness/shared";
import {
  ConfirmDialog,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  ErrorMessage,
  IconButton,
  Textarea,
  Toast,
} from "@larness/ui";
import { useIsMutating, useMutation } from "@tanstack/react-query";
import {
  ArrowUp,
  Clock,
  Globe,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Square,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, operationError, stableErrorText } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import { pendingApprovals } from "@/lib/pendingApprovals";
import {
  projectApprovalPolicyKeyPrefix,
  queryClient,
  saveSessionSettingsKey,
  sessionDetailKey,
  useModelCatalog,
  useProjectDefaultApprovalPolicy,
  useSessionDetail,
  useSessionUsage,
  useSnapshot,
  useWebSearchSettings,
} from "@/lib/queries";
import {
  sendTargetIssue,
  workspaceTrustFromQueryState,
  workspaceTrustFromSnapshot,
} from "@/lib/sendTarget";
import { useMediaQuery } from "@/lib/useMediaQuery";
import {
  type ApiCatalogGroup,
  type ApiSession,
  type ApiSessionDetail,
  type ModelSelection,
  transcribeAttachment,
  updateSession,
  uploadAttachment,
} from "@/lib/workspaceApi";
import { useAttachmentDropStore } from "@/stores/attachmentDropStore";
import { composerBucketKey, useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { selectActiveTurnId, selectIsStreaming, useTimelineStore } from "@/stores/timelineStore";
import {
  AttachmentPreview,
  localAttachmentPreviewKind,
  type PreviewTarget,
} from "./AttachmentPreview";
import { AttachmentTray, type DraftAttachmentItem } from "./AttachmentTray";
import { ModelControl } from "./ModelControl";
import { ProjectControl } from "./ProjectControl";
import { SessionUsageLine } from "./SessionUsageLine";

const standardPolicy = {
  id: "standard",
  label: "标准审批",
  short: "标准",
  detail: "L0/L1 自动，L2 询问",
  icon: ShieldCheck,
  tone: "text-ds-success",
} as const;

const EMPTY_TRAY: DraftAttachmentItem[] = [];

const policies = [
  {
    id: "readonly",
    label: "只读",
    short: "只读",
    detail: "禁止修改与执行",
    icon: Shield,
    tone: "text-ds-success",
  },
  {
    id: "strict",
    label: "严格审批",
    short: "严格",
    detail: "所有写入都询问",
    icon: ShieldAlert,
    tone: "text-ds-warning",
  },
  standardPolicy,
  {
    id: "autonomous",
    label: "完全自主",
    short: "自主",
    detail: "所有工具免人工审批",
    icon: ShieldAlert,
    tone: "text-ds-danger",
  },
] as const;

function defaultThinkingFor(model: {
  thinking: {
    supported: boolean;
    mode?: string;
    defaultLevel?: string;
    levels: { id: string; label: string }[];
  };
}): string {
  if (!model.thinking.supported) return "off";
  if (model.thinking.mode === "toggle") return "on";
  if (model.thinking.defaultLevel) return model.thinking.defaultLevel;
  const preferred = model.thinking.mode === "mandatory-levels" ? "high" : "medium";
  return (
    model.thinking.levels.find((level) => level.id === preferred)?.id ??
    model.thinking.levels[0]?.id ??
    "off"
  );
}

function thinkingAllowed(
  model: {
    thinking: {
      supported: boolean;
      mode?: string;
      defaultLevel?: string;
      levels: { id: string; label: string }[];
    };
  },
  thinking: string,
): boolean {
  if (!model.thinking.supported) return thinking === "off";
  const mode = model.thinking.mode ?? "levels";
  if (mode === "toggle") return thinking === "off" || thinking === "on";
  if (mode === "variants") return model.thinking.levels.some((level) => level.id === thinking);
  return (
    (mode !== "mandatory-levels" && thinking === "off") ||
    model.thinking.levels.some((level) => level.id === thinking)
  );
}

export function Composer({
  centered = false,
  onSubmit,
}: {
  centered?: boolean;
  onSubmit?: () => void;
}) {
  const [attachmentError, setAttachmentError] = useState("");
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "info" | "error";
  } | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const previewOriginRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sendingBuckets = useRef(new Map<string, symbol>());
  const [autonomousSession, setAutonomousSession] = useState<string | null>(null);
  const [switchNotice, setSwitchNotice] = useState<{ sessionId: string; message: string } | null>(
    null,
  );
  const [saveError, setSaveError] = useState<{ sessionId: string; message: string } | null>(null);
  const [mockSelection, setMockSelection] = useState<ModelSelection>();
  const [layoutRevision, setLayoutRevision] = useState(0);
  const mobileComposer = useMediaQuery("(max-width: 767px)");
  const { catalog, error: catalogError } = useModelCatalog();
  const draft = useComposerStore((state) => state.draft);
  const setDraft = useComposerStore((state) => state.setDraft);
  const pendingDrops = useAttachmentDropStore((state) => state.pending);
  const isStreaming = useTimelineStore(selectIsStreaming);
  const activeTurnId = useTimelineStore(selectActiveTurnId);
  const send = useTimelineStore((state) => state.send);
  const stop = useTimelineStore((state) => state.stop);
  const focusNonce = useNavigationStore((state) => state.focusComposerNonce);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const sessionId = useNavigationStore((state) => state.sessionId);
  const sessionLoadFailed = useTimelineStore(
    (state) => state.sessionId === sessionId && state.loadError !== null,
  );
  const timelineSessionId = useTimelineStore((state) => state.sessionId);
  const timelineLoading = useTimelineStore((state) => state.loading);
  const projectId = useNavigationStore((state) => state.projectId);
  const bucketKey = composerBucketKey(sessionId, projectId);
  const trayItems = useComposerStore((state) => state.trays[bucketKey] ?? EMPTY_TRAY);
  const selectedDraftPolicy = useComposerStore((state) => state.draftPolicies[bucketKey]);
  const pendingSubmission = useComposerStore((state) => state.pendingSubmissions[bucketKey]);
  const failedSubmission = useComposerStore((state) => state.failedSubmissions[bucketKey]);
  const hasSession = Boolean(sessionId);
  const draftSession = useNavigationStore((state) => state.draftSession);
  const isDraftSession = draftSession?.id === sessionId;
  const snapshot = useSnapshot();
  const workspaceStatus = snapshot.status ?? "ready";
  const workspaceReady = workspaceStatus === "ready";
  const workspaceLoading = workspaceStatus === "loading";
  const workspaceError = workspaceStatus === "error";
  const scopedProjectId =
    isDraftSession && draftSession !== null ? draftSession.projectId : projectId;
  const projectScopeConfirmed =
    USE_MOCKS ||
    (workspaceReady &&
      (scopedProjectId === null ||
        snapshot.data.projects.some((project) => project.id === scopedProjectId)));
  const targetBlockedReason = sendTargetIssue({
    mock: USE_MOCKS,
    sessionId,
    timelineSessionId,
    timelineLoading,
    timelineLoadError: sessionLoadFailed ? "会话加载失败" : null,
    projectId: scopedProjectId,
    workspace: workspaceTrustFromSnapshot(snapshot),
  });
  const sessionDetail = useSessionDetail(hasSession && !isDraftSession ? sessionId : null);
  const sessionReady = USE_MOCKS || isDraftSession || sessionDetail?.id === sessionId;
  const projectDefaultPolicy = useProjectDefaultApprovalPolicy(
    draftSession?.id === sessionId ? draftSession.projectId : undefined,
  );
  const policy =
    sessionDetail?.approvalPolicyId ??
    selectedDraftPolicy ??
    (isDraftSession ? projectDefaultPolicy : standardPolicy.id);
  const savingSettings =
    useIsMutating({ mutationKey: saveSessionSettingsKey(sessionId) }, queryClient) > 0;
  const settingsDisabled =
    !hasSession ||
    !sessionReady ||
    !(USE_MOCKS || (workspaceReady && projectScopeConfirmed)) ||
    savingSettings ||
    (isStreaming && !activeTurnId);
  const confirmAutonomous = autonomousSession !== null && autonomousSession === sessionId;
  const saveSettings = useMutation(
    {
      mutationKey: saveSessionSettingsKey(sessionId),
      mutationFn: async ({
        id,
        patch,
      }: {
        id: string;
        patch:
          | ModelSelection
          | Partial<Pick<ApiSession, "approvalPolicyId" | "agentProfile" | "webSearchEnabled">>;
      }) => {
        const key = sessionDetailKey(id);
        await queryClient.cancelQueries({ queryKey: key });
        const saved = await updateSession(id, patch);
        await queryClient.cancelQueries({ queryKey: key });
        queryClient.setQueryData<ApiSessionDetail>(key, (previous) =>
          previous ? { ...previous, ...saved } : { ...saved, activeTurn: null },
        );
      },
    },
    queryClient,
  );

  const groups: ApiCatalogGroup[] = catalog?.groups ?? (catalog ? [catalog] : []);
  const visibleGroups = groups.map((group) => ({
    ...group,
    models: group.models.filter(
      (item) => item.visible !== false && (item.agentSelectable ?? item.contextWindow !== null),
    ),
  }));
  const pairs = groups.flatMap((group) => group.models.map((model) => ({ group, model })));
  const selectable = pairs.filter(
    ({ model }) =>
      model.visible !== false && (model.agentSelectable ?? model.contextWindow !== null),
  );
  const saved = USE_MOCKS ? mockSelection : isDraftSession ? draftSession.selection : sessionDetail;
  const matches = (selection: Pick<ApiSessionDetail, "model" | "credentialProfileId">) =>
    pairs.find(
      ({ group, model }) =>
        model.id === selection.model &&
        (selection.credentialProfileId == null ||
          selection.credentialProfileId === group.credentialProfileId),
    );
  const savedPair = saved ? matches(saved) : undefined;
  const configuredDefault = catalog?.defaultSelection
    ? matches(catalog.defaultSelection)
    : undefined;
  const defaultPair = configuredDefault?.model.visible === false ? undefined : configuredDefault;
  const missingBoundModel = Boolean(saved?.model && saved?.credentialProfileId && !savedPair);
  const pair = savedPair ?? (missingBoundModel ? undefined : (defaultPair ?? selectable[0]));
  const model = sessionReady ? pair?.model : undefined;
  const credentialProfileId = pair?.group.credentialProfileId ?? null;
  const configuredThinking = savedPair
    ? saved?.thinking
    : defaultPair
      ? catalog?.defaultSelection?.thinking
      : null;
  const savedThinking = configuredThinking === "default" ? "medium" : configuredThinking;
  const thinking =
    model && savedThinking && thinkingAllowed(model, savedThinking)
      ? savedThinking
      : model
        ? defaultThinkingFor(model)
        : "off";
  const webSearchSettings = useWebSearchSettings();
  const webSearchConfigured =
    webSearchSettings.data.activeConnectionId !== null &&
    webSearchSettings.data.connections.some(
      (connection) => connection.id === webSearchSettings.data.activeConnectionId,
    );
  const webSearchEnabled = isDraftSession
    ? (draftSession?.webSearchEnabled ?? false)
    : USE_MOCKS
      ? false
      : (sessionDetail?.webSearchEnabled ?? false);
  const webSearchActive = webSearchEnabled && webSearchConfigured;
  const canSend =
    hasSession &&
    targetBlockedReason === null &&
    model !== undefined &&
    (model.agentSelectable ?? model.contextWindow !== null) &&
    !savingSettings &&
    !isStreaming &&
    pendingSubmission === undefined;
  const files = trayItems.map((item) => item.file);
  const imageAllowed = model?.capabilities?.inputModalities?.includes("image") === true;
  const attachmentBlocked =
    !isDraftSession &&
    !imageAllowed &&
    trayItems.some(
      (item) =>
        item.file.type.startsWith("image/") &&
        item.status === "ready" &&
        item.attachment?.method !== "ocr" &&
        item.attachment?.method !== "vision",
    );
  const attachmentUnavailableMessage = USE_MOCKS
    ? null
    : targetBlockedReason !== null
      ? targetBlockedReason
      : isStreaming
        ? "正在执行中，暂时不能添加附件。"
        : pendingSubmission !== undefined
          ? "正在发送消息，暂时不能添加附件。"
          : null;
  const trayBusy = trayItems.some(
    (item) => item.status === "uploading" || item.status === "pending",
  );
  const trayFailed = trayItems.some((item) => item.status === "failed");
  const trayRetryDisabledReason =
    attachmentUnavailableMessage ??
    (isStreaming
      ? "正在执行中，暂时不能重试附件。"
      : pendingSubmission !== undefined
        ? "正在发送消息，暂时不能重试附件。"
        : null);

  const transcribeItem = useCallback(
    async (bucket: string, ownerSessionId: string, key: string, attachmentId: string) => {
      if (!ownerSessionId) return;
      if (!useComposerStore.getState().beginTranscribing(bucket, key)) return;
      try {
        const updated = await transcribeAttachment(ownerSessionId, attachmentId);
        const present = useComposerStore.getState().updateTrayItem(bucket, key, (item) => ({
          ...item,
          status: updated.status,
          attachment: updated,
          errorCode: updated.errorCode,
        }));
        if (!present) return;
      } catch (error) {
        const code = error instanceof ApiError ? error.code : "ATTACHMENT_VISION_UNAVAILABLE";
        const present = useComposerStore.getState().updateTrayItem(bucket, key, (item) => ({
          ...item,
          status: "failed" as const,
          errorCode: code,
        }));
        if (present) {
          setToast({
            message: "图片需要视觉模型或本地 OCR 才能发送。",
            tone: "error",
          });
        }
      } finally {
        useComposerStore.getState().endTranscribing(bucket, key);
      }
    },
    [],
  );
  const uploadItem = async (bucket: string, ownerSessionId: string, key: string, file: File) => {
    if (!ownerSessionId || isDraftSession) return;
    try {
      const result = await uploadAttachment(ownerSessionId, file);
      const present = useComposerStore.getState().updateTrayItem(bucket, key, (item) => ({
        ...item,
        status: result.attachment.status,
        attachment: result.attachment,
        errorCode: result.attachment.errorCode,
      }));
      if (!present) return;
      if (result.attachment.status === "failed") {
        setToast({ message: "附件解析失败，可重试或移除。", tone: "error" });
      }
      if (
        result.attachment.kind === "image" &&
        result.attachment.status === "ready" &&
        result.attachment.method === "none" &&
        !imageAllowed
      ) {
        void transcribeItem(bucket, ownerSessionId, key, result.attachment.id);
      }
    } catch (error) {
      const present = useComposerStore.getState().updateTrayItem(bucket, key, (item) => ({
        ...item,
        status: "failed" as const,
      }));
      if (!present) return;
      setToast({
        message: stableErrorText(error, "附件上传失败，请重试。"),
        tone: "error",
      });
    }
  };
  const addFiles = (incoming: File[]) => {
    if (incoming.length === 0 || USE_MOCKS) return;
    if (attachmentUnavailableMessage !== null) {
      setToast({ message: attachmentUnavailableMessage, tone: "error" });
      return;
    }
    if (useComposerStore.getState().pendingSubmissions[bucketKey] !== undefined || !sessionId) {
      setToast({ message: "正在发送消息，暂时不能添加附件。", tone: "error" });
      return;
    }
    const current = useComposerStore.getState().trays[bucketKey] ?? [];
    const room = 8 - current.length;
    if (room <= 0) {
      setToast({ message: "每轮最多添加 8 个附件。", tone: "error" });
      return;
    }
    const accepted = incoming.slice(0, room);
    const rejected = accepted
      .map((file) => ({ file, reason: attachmentRejection(file.name, file.size) }))
      .find((entry) => entry.reason !== null);
    if (rejected !== undefined && rejected.reason !== null) {
      setToast({
        message:
          rejected.reason === "secret"
            ? `${rejected.file.name} 可能是凭据文件，附件不接收密钥或证书。`
            : rejected.reason === "size"
              ? `${rejected.file.name} 超过 ${ATTACHMENT_MAX_BYTES / 1024 / 1024} MiB 上限。`
              : `不支持 ${rejected.file.name}（代码/配置/文档/图片，最大 20 MiB）。`,
        tone: "error",
      });
      return;
    }
    const items: DraftAttachmentItem[] = accepted.map((file) => ({
      key: `${file.name}:${file.lastModified}:${Math.random().toString(36).slice(2, 7)}`,
      file,
      status: isDraftSession ? "ready" : "uploading",
    }));
    useComposerStore.getState().addTrayItems(bucketKey, items);
    setAttachmentError("");
    if (!isDraftSession) {
      for (const item of items) void uploadItem(bucketKey, sessionId, item.key, item.file);
    }
  };
  // The conversation surface queues files dropped anywhere in its bounds; from
  // here they take the same validation, upload and transcription path as the
  // file picker and paste. The latest handler is kept in a ref so the effect
  // only runs for a new drop batch, not for every render `addFiles` changes.
  const addFilesRef = useRef(addFiles);
  useEffect(() => {
    addFilesRef.current = addFiles;
  });
  useEffect(() => {
    if (pendingDrops.length === 0) return;
    const files = useAttachmentDropStore.getState().take();
    if (files.length > 0) addFilesRef.current(files);
  }, [pendingDrops]);
  const removeItem = (key: string) => {
    useComposerStore.getState().removeTrayItem(bucketKey, key);
  };
  const retryItem = (key: string) => {
    const navigation = useNavigationStore.getState();
    const timeline = useTimelineStore.getState();
    const currentBucket = composerBucketKey(navigation.sessionId, navigation.projectId);
    const queryState = queryClient.getQueryState(["workspace"]);
    const currentDraft = navigation.draftSession;
    const currentProjectId =
      currentDraft?.id === sessionId ? currentDraft.projectId : navigation.projectId;
    const freshTargetIssue =
      queryState === undefined
        ? null
        : sendTargetIssue({
            mock: USE_MOCKS,
            sessionId,
            timelineSessionId: timeline.sessionId,
            timelineLoading: timeline.loading,
            timelineLoadError:
              timeline.sessionId === sessionId && timeline.loadError !== null
                ? timeline.loadError
                : null,
            projectId: currentProjectId,
            workspace: workspaceTrustFromQueryState(queryState),
          });
    if (
      !sessionId ||
      navigation.sessionId !== sessionId ||
      currentBucket !== bucketKey ||
      timeline.sessionId !== sessionId ||
      timeline.loading ||
      timeline.loadError !== null ||
      isDraftSession ||
      trayRetryDisabledReason !== null ||
      freshTargetIssue !== null
    ) {
      const reason = trayRetryDisabledReason ?? freshTargetIssue;
      if (reason !== null) setToast({ message: reason, tone: "error" });
      return;
    }
    const item = useComposerStore
      .getState()
      .trays[bucketKey]?.find((candidate) => candidate.key === key);
    if (item?.status !== "failed") return;
    const present = useComposerStore.getState().updateTrayItem(bucketKey, key, (candidate) => ({
      ...candidate,
      status: "uploading" as const,
    }));
    if (present) void uploadItem(bucketKey, sessionId, key, item.file);
  };
  const currentPolicy = policies.find((item) => item.id === policy) ?? standardPolicy;
  const PolicyIcon = currentPolicy.icon;
  const modelUsage = useTimelineStore((state) => state.modelUsage);
  const usage = model ? modelUsage[model.id] : undefined;
  const sessionUsage = useSessionUsage(hasSession && !isDraftSession ? sessionId : null);
  // A brand-new session (draft, or created but without a completed turn) has
  // nothing to report yet, so the row is not rendered at all rather than
  // showing an empty ring or a fake 0%. It appears with the first recorded
  // usage: a live `model.usage` step or a session that already has turns.
  const showUsageLine =
    hasSession && !isDraftSession && (usage !== undefined || (sessionUsage?.turns ?? 0) > 0);
  const contextWindow = usage?.contextWindow ?? model?.contextWindow ?? null;
  const lastStep =
    usage?.outputTokens !== undefined && usage.durationMs !== undefined
      ? { outputTokens: usage.outputTokens, durationMs: usage.durationMs }
      : null;
  const pendingApproval = useTimelineStore((state) => pendingApprovals(state.items).length > 0);

  useEffect(
    () =>
      useNavigationStore.subscribe((state, previous) => {
        if (state.sessionId === previous.sessionId) return;
        setAutonomousSession(null);
        setPreview(null);
        setToast(null);
        setAttachmentError("");
      }),
    [],
  );

  useEffect(() => {
    if (focusNonce > 0) textareaRef.current?.focus();
  }, [focusNonce]);

  useEffect(() => {
    const onLayoutChange = () => setLayoutRevision((value) => value + 1);
    window.addEventListener("resize", onLayoutChange);
    window.addEventListener("orientationchange", onLayoutChange);
    return () => {
      window.removeEventListener("resize", onLayoutChange);
      window.removeEventListener("orientationchange", onLayoutChange);
    };
  }, []);

  // Switching from a vision model to a text-only model leaves raw images
  // unsendable: transcribe them before the operator hits send.
  useEffect(() => {
    if (USE_MOCKS || isDraftSession || imageAllowed || !sessionId) return;
    for (const item of trayItems) {
      if (
        item.file.type.startsWith("image/") &&
        item.status === "ready" &&
        item.attachment?.method === "none"
      ) {
        void transcribeItem(bucketKey, sessionId, item.key, item.attachment.id);
      }
    }
  }, [bucketKey, imageAllowed, isDraftSession, sessionId, trayItems, transcribeItem]);

  useEffect(() => {
    if (switchNotice === null) return;
    const timer = setTimeout(() => setSwitchNotice(null), 4_000);
    return () => clearTimeout(timer);
  }, [switchNotice]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: draft is the resize trigger
  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    const max = Number.parseFloat(getComputedStyle(element).maxHeight) || 156;
    const next = Math.min(max, Math.max(26, element.scrollHeight));
    element.style.height = `${next}px`;
    element.style.overflowY = element.scrollHeight > max ? "auto" : "hidden";
  }, [draft, layoutRevision]);

  const select = async (selection: ModelSelection, label?: string) => {
    if (settingsDisabled) return;
    setSaveError(null);
    setSwitchNotice(null);

    try {
      if (USE_MOCKS) setMockSelection(selection);
      else if (isDraftSession) useNavigationStore.getState().setDraftModel(sessionId, selection);
      else await saveSettings.mutateAsync({ id: sessionId, patch: selection });

      if (label && useNavigationStore.getState().sessionId === sessionId) {
        setSwitchNotice({ sessionId, message: `已切换到 ${label}` });
      }
    } catch (error) {
      setSaveError({ sessionId, message: operationError(error, "模型选择保存失败，请重试。") });
    }
  };

  const selectModel = (nextModelId: string, nextCredentialProfileId: string) => {
    const next = selectable.find(
      ({ group, model }) =>
        model.id === nextModelId && group.credentialProfileId === nextCredentialProfileId,
    );
    if (!next) return;
    void select(
      {
        model: nextModelId,
        credentialProfileId: nextCredentialProfileId,
        thinking: thinkingAllowed(next.model, thinking) ? thinking : defaultThinkingFor(next.model),
      },
      next.model.label,
    );
  };

  const selectPolicy = async (value: ApiSession["approvalPolicyId"]) => {
    if (settingsDisabled || value === policy) return;
    setSaveError(null);
    if (USE_MOCKS || isDraftSession) {
      useComposerStore.getState().setDraftPolicy(bucketKey, value);
      return;
    }

    try {
      await saveSettings.mutateAsync({ id: sessionId, patch: { approvalPolicyId: value } });
      await queryClient.invalidateQueries({ queryKey: projectApprovalPolicyKeyPrefix });
    } catch (error) {
      setSaveError({ sessionId, message: operationError(error, "审批策略保存失败，请重试。") });
    }
  };

  const toggleWebSearch = async (): Promise<void> => {
    if (!hasSession || settingsDisabled || !webSearchConfigured) return;
    setSaveError(null);
    setSwitchNotice(null);
    if (isDraftSession) {
      const next = !webSearchEnabled;
      useNavigationStore.getState().setDraftWebSearch(sessionId, next);
      setSwitchNotice({ sessionId, message: next ? "已开启联网搜索" : "已关闭联网搜索" });
      return;
    }
    try {
      await saveSettings.mutateAsync({
        id: sessionId,
        patch: { webSearchEnabled: !webSearchEnabled },
      });
      setSwitchNotice({
        sessionId,
        message: webSearchEnabled ? "已关闭联网搜索" : "已开启联网搜索，下一轮生效",
      });
    } catch (error) {
      setSaveError({ sessionId, message: operationError(error, "联网搜索开关保存失败，请重试。") });
    }
  };

  const submit = () => {
    if (
      sendingBuckets.current.has(bucketKey) ||
      targetBlockedReason !== null ||
      !canSend ||
      !model ||
      !credentialProfileId ||
      pendingApproval ||
      attachmentBlocked ||
      trayBusy ||
      trayFailed ||
      useComposerStore.getState().pendingSubmissions[bucketKey] !== undefined
    )
      return;
    const value = draft.trim();
    if (!value && files.length === 0) return;
    const token = Symbol("send");
    sendingBuckets.current.set(bucketKey, token);
    const release = () => {
      if (sendingBuckets.current.get(bucketKey) === token) sendingBuckets.current.delete(bucketKey);
    };
    onSubmit?.();
    const selection = { model: model.id, credentialProfileId, thinking };
    // Only an explicit draft selection overrides the server-side project
    // default; otherwise the session is created without touching the policy.
    const initialPolicy = isDraftSession ? selectedDraftPolicy : undefined;
    const initialProfile = undefined;
    const initialWebSearch =
      isDraftSession && webSearchEnabled && webSearchConfigured ? true : undefined;
    if (USE_MOCKS) {
      void send(value).finally(release);
      setDraft("");
    } else {
      void send(
        value,
        selection,
        initialPolicy,
        initialProfile,
        initialWebSearch,
        files,
        undefined,
        imageAllowed,
      ).finally(release);
    }
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const recoverFailed = () => {
    if (failedSubmission === undefined) return;
    if (
      useComposerStore.getState().recoverFailedSubmission(bucketKey, failedSubmission.submissionId)
    ) {
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const retryFailedBlockedReason =
    targetBlockedReason ??
    (isStreaming
      ? "当前正在执行，请等待本轮结束后重试。"
      : pendingSubmission !== undefined
        ? "正在发送消息，请稍后重试。"
        : null);

  const retryFailed = () => {
    if (
      failedSubmission === undefined ||
      retryFailedBlockedReason !== null ||
      sendingBuckets.current.has(bucketKey) ||
      useComposerStore.getState().pendingSubmissions[bucketKey] !== undefined
    )
      return;
    const token = Symbol("retry");
    sendingBuckets.current.set(bucketKey, token);
    const release = () => {
      if (sendingBuckets.current.get(bucketKey) === token) sendingBuckets.current.delete(bucketKey);
    };
    onSubmit?.();
    void send(
      failedSubmission.text,
      failedSubmission.selection,
      failedSubmission.draftPolicy,
      failedSubmission.draftProfile,
      failedSubmission.draftWebSearch,
      failedSubmission.attachments.map((item) => item.file),
      undefined,
      failedSubmission.acceptsImages,
      {
        idempotencyKey: failedSubmission.idempotencyKey,
        retryOfSubmissionId: failedSubmission.submissionId,
      },
    ).finally(release);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const dismissFailed = () => {
    if (failedSubmission === undefined) return;
    useComposerStore.getState().dismissFailedSubmission(bucketKey, failedSubmission.submissionId);
  };
  const showFailedSubmission =
    failedSubmission !== undefined &&
    pendingSubmission === undefined &&
    (failedSubmission.conflict || failedSubmission.away);
  const currentHasDraft = draft.trim() !== "" || trayItems.length > 0;

  const hasContent = draft.trim() !== "" || files.length > 0;
  const sendBlocked = !canSend || pendingApproval || attachmentBlocked || trayBusy || trayFailed;
  const placeholder = centered
    ? hasSession
      ? "描述任务，或添加文件…"
      : "新建或选择一个会话…"
    : isStreaming
      ? "补充要求…（本轮结束后可发送）"
      : "补充要求…";
  const workspaceBlockedMessage =
    targetBlockedReason === null || !hasSession
      ? null
      : workspaceLoading
        ? "正在加载工作区…"
        : workspaceError
          ? "工作区加载失败，请稍后重试。"
          : !projectScopeConfirmed
            ? "目标项目不可用，请重新选择项目。"
            : sessionLoadFailed
              ? "会话加载失败，请稍后重试。"
              : targetBlockedReason;

  return (
    <>
      <div
        data-testid="composer-surface"
        data-layout={centered ? "centered" : "dock"}
        className={cn("ws321-composer", centered && "is-centered")}
      >
        {switchNotice?.sessionId === sessionId ? (
          <p role="status" className="ws321-composer-switch-notice absolute bottom-full">
            {switchNotice.message}
          </p>
        ) : null}
        {workspaceBlockedMessage ? (
          <p
            role="status"
            data-testid="composer-workspace-status"
            className="ws321-composer-warning"
          >
            {workspaceBlockedMessage}
          </p>
        ) : null}
        <ErrorMessage
          message={saveError?.sessionId === sessionId ? saveError.message : null}
          onDismiss={() => setSaveError(null)}
        />
        {showFailedSubmission && failedSubmission !== undefined ? (
          <div role="status" className="ws321-composer-failed">
            <span>
              上一条消息发送失败，未发送内容已保留。
              {retryFailedBlockedReason === null ? "" : ` ${retryFailedBlockedReason}`}
            </span>
            {!currentHasDraft ? (
              <button type="button" onClick={recoverFailed} className="ws321-inline-action">
                恢复上一条
              </button>
            ) : null}
            <button
              type="button"
              onClick={retryFailed}
              disabled={retryFailedBlockedReason !== null}
              title={retryFailedBlockedReason ?? undefined}
              className="ws321-inline-action"
            >
              重试上一条
            </button>
            <button type="button" onClick={dismissFailed} className="ws321-inline-muted">
              忽略
            </button>
          </div>
        ) : null}
        {trayItems.length > 0 ? (
          <div className="ws321-composer-atts">
            <AttachmentTray
              items={trayItems}
              disabled={trayRetryDisabledReason !== null}
              retryDisabledReason={trayRetryDisabledReason}
              onRemove={removeItem}
              onRetry={retryItem}
              onPreview={(item) => {
                if (item.status !== "ready") return;
                const origin =
                  document.activeElement instanceof HTMLElement ? document.activeElement : null;
                if (item.attachment) {
                  previewOriginRef.current = origin;
                  setPreview({
                    id: item.attachment.id,
                    filename: item.attachment.filename,
                    kind: item.attachment.kind,
                    mime: item.attachment.mime,
                  });
                  return;
                }
                if (localAttachmentPreviewKind(item.file) !== null) {
                  previewOriginRef.current = origin;
                  setPreview({
                    filename: item.file.name,
                    kind: item.file.type.startsWith("image/") ? "image" : "document",
                    mime: item.file.type,
                    localFile: item.file,
                  });
                }
              }}
            />
          </div>
        ) : null}
        {attachmentError || attachmentBlocked ? (
          <p role="status" className="ws321-composer-warning">
            {attachmentError || "当前模型连接未声明图片输入。请切换模型、启用 OCR 或移除图片。"}
          </p>
        ) : null}
        <input
          ref={fileInputRef}
          type="file"
          accept={ATTACHMENT_ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => {
            addFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        <Toast
          message={toast?.message ?? null}
          tone={toast?.tone}
          onDismiss={() => setToast(null)}
        />
        {preview ? (
          <AttachmentPreview
            sessionId={sessionId}
            target={preview}
            restoreFocusTo={previewOriginRef.current}
            onClose={() => {
              setPreview(null);
              previewOriginRef.current = null;
            }}
          />
        ) : null}
        <Textarea
          variant="bare"
          appearance="v321"
          ref={textareaRef}
          value={draft}
          rows={1}
          placeholder={placeholder}
          onPaste={(event) => {
            const files = [...event.clipboardData.files];
            if (!USE_MOCKS && files.length > 0) {
              event.preventDefault();
              addFiles(files);
            }
          }}
          aria-label="对话输入"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !mobileComposer) {
              if (event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (!isStreaming) submit();
            }
          }}
          className="ws321-composer-input"
        />
        {isStreaming && draft.trim() ? (
          <p className="ws321-composer-hint">
            <Clock size={13} aria-hidden="true" />
            <span>补充要求已保留，本轮结束后可发送</span>
          </p>
        ) : null}
        <div className={cn("ws321-composer-tools", centered && !mobileComposer && "has-project")}>
          {centered ? <ProjectControl className="ws321-comp-project" /> : null}
          <IconButton
            label="添加附件"
            title={attachmentUnavailableMessage ?? "添加 PDF、Office、文本或图片（最大 20 MiB）"}
            disabled={attachmentUnavailableMessage !== null}
            onClick={() => fileInputRef.current?.click()}
            className="ws321-comp-btn ws321-comp-plus"
          >
            <Plus size={18} aria-hidden="true" />
          </IconButton>

          <ModelControl
            key={sessionId}
            groups={visibleGroups}
            model={model}
            credentialProfileId={credentialProfileId}
            thinking={thinking}
            catalogError={catalogError}
            disabled={settingsDisabled || sessionLoadFailed}
            onSelectModel={selectModel}
            onSelectThinking={(nextThinking) => {
              if (model && credentialProfileId) {
                void select({ model: model.id, credentialProfileId, thinking: nextThinking });
              }
            }}
          />

          <button
            type="button"
            aria-label={
              !webSearchConfigured
                ? "联网搜索：未配置"
                : webSearchActive
                  ? "联网搜索：已开启"
                  : "联网搜索：已关闭"
            }
            aria-pressed={webSearchActive}
            title={
              webSearchConfigured
                ? webSearchEnabled
                  ? "关闭联网搜索"
                  : "开启联网搜索"
                : "请先在左侧「联网搜索」添加搜索 Key"
            }
            disabled={!hasSession || settingsDisabled || !webSearchConfigured || sessionLoadFailed}
            onClick={() => void toggleWebSearch()}
            className={cn("ws321-comp-btn ws321-comp-icon-btn", webSearchActive && "is-active")}
          >
            <Globe size={16} aria-hidden="true" />
          </button>

          <span className="ws321-comp-spacer" />

          <DropdownMenu key={`policy-${sessionId}`}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={settingsDisabled || sessionLoadFailed}
                aria-label={`审批策略：${currentPolicy.label}`}
                title={`${currentPolicy.label} · ${currentPolicy.detail}`}
                className={cn(
                  "ws321-comp-btn ws321-comp-policy",
                  policy === "autonomous" && "is-autonomous",
                )}
              >
                <PolicyIcon size={16} className={currentPolicy.tone} aria-hidden="true" />
                <span className="ws321-policy-label">{currentPolicy.short}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent appearance="v321" align="end" className="w-[240px]">
              <DropdownMenuLabel>审批策略</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={policy}
                onValueChange={(value) => {
                  const next = policies.find((item) => item.id === value);
                  if (!next || next.id === policy) return;
                  if (next.id === "autonomous") setAutonomousSession(sessionId);
                  else void selectPolicy(next.id);
                }}
              >
                {policies.map((item) => (
                  <DropdownMenuRadioItem key={item.id} value={item.id} className="items-start py-2">
                    <span className="flex flex-col">
                      <span className="text-[13px] font-medium text-ds-ink">{item.label}</span>
                      <span className="text-[11px] text-ds-ink-2">{item.detail}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {isStreaming ? (
            <button
              type="button"
              onClick={stop}
              aria-label="停止执行"
              title="停止执行"
              className="ws321-comp-action is-stop"
            >
              <Square size={13} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={!hasContent || sendBlocked}
              aria-label="发送消息"
              title={targetBlockedReason ?? "发送消息"}
              className={cn("ws321-comp-action is-send", hasContent && !sendBlocked && "is-ready")}
            >
              <ArrowUp size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
        <ConfirmDialog
          open={confirmAutonomous}
          title="启用完全自主？"
          description="Agent 将不再逐次请求工具审批，可自行修改或删除文件、执行命令、进行 Git 推送等操作。程序以本机账户权限运行，可访问项目外文件和网络。请仅在信任当前任务时启用。此设置从下一轮起在当前会话持续生效，随时可以切回标准审批。"
          confirmLabel="确认启用"
          danger
          onCancel={() => setAutonomousSession(null)}
          onConfirm={() => {
            if (confirmAutonomous) void selectPolicy("autonomous");
            setAutonomousSession(null);
          }}
        />
      </div>
      {showUsageLine ? (
        <SessionUsageLine
          usage={isDraftSession || USE_MOCKS ? undefined : sessionUsage}
          streaming={isStreaming}
          lastStep={lastStep}
          contextUsage={{
            used: usage?.inputTokens ?? null,
            limit: contextWindow,
          }}
        />
      ) : null}
    </>
  );
}
