import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryClient, useModelCatalog, useSessionDetail } from "@/lib/queries";
import { transcribeAttachment, updateSession, uploadAttachment } from "@/lib/workspaceApi";
import { useAttachmentDropStore } from "@/stores/attachmentDropStore";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";

const originalSend = useTimelineStore.getState().send;

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  uploadAttachment: vi.fn(),
  transcribeAttachment: vi.fn(),
  updateSession: vi.fn(),
}));

const textOnlyGroup = {
  provider: "deepseek" as const,
  billing: "usage" as const,
  credentialProfileId: "cred_mock",
  credentialLabel: "DeepSeek Key",
  syncedAt: 1,
  stale: false,
  lastRefreshError: null,
  models: [
    {
      id: "deepseek-flash",
      label: "DeepSeek Flash",
      contextWindow: 128000,
      capabilities: { inputModalities: ["text"] },
      thinking: { supported: false, levels: [] },
      default: true,
    },
  ],
};

vi.mock("@/lib/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries")>()),
  useSessionDetail: vi.fn(),
  useSessionUsage: vi.fn(() => null),
  useProjectDefaultApprovalPolicy: vi.fn(() => "standard"),
  useWebSearchSettings: vi.fn(() => ({
    data: {
      activeConnectionId: null,
      maxResults: 5,
      maxSearchesPerTurn: 6,
      maxFetchesPerTurn: 4,
      connections: [],
    },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  })),
  useModelCatalog: vi.fn(() => ({
    catalog: { ...textOnlyGroup, groups: [textOnlyGroup], models: [] },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  })),
}));

function attachment(filename: string, mime = "text/plain") {
  return {
    id: `att_${filename}`,
    sessionId: "ses_a",
    filename,
    mime,
    kind: mime.startsWith("image/") ? ("image" as const) : ("document" as const),
    sizeBytes: 5,
    status: "ready" as const,
    method: "native" as const,
    pageCount: null,
    tokenCount: 4,
    warnings: [],
    extractor: null,
    width: null,
    height: null,
    errorCode: null,
    createdAt: 1,
  };
}

function renderComposer() {
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Composer />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

function setRealSession(id = "ses_a", projectId = "prj_a") {
  useNavigationStore.setState({
    projectId,
    sessionId: id,
    pinnedSessionId: null,
    draftSession: null,
    mobileSidebarOpen: false,
  });
  useTimelineStore.setState({ sessionId: id });
}

function addFile(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("missing file input");
  fireEvent.change(input, { target: { files: [file] } });
}

let sendMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  queryClient.clear();
  vi.mocked(useSessionDetail).mockReturnValue(null);
  vi.mocked(useModelCatalog).mockReturnValue({
    catalog: { ...textOnlyGroup, groups: [textOnlyGroup], models: [] },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  } as never);
  vi.mocked(uploadAttachment).mockReset();
  vi.mocked(transcribeAttachment).mockReset();
  vi.mocked(updateSession).mockReset();
  useNavigationStore.setState({
    projectId: null,
    sessionId: "",
    pinnedSessionId: null,
    draftSession: null,
    draftSessions: {},
    focusComposerNonce: 0,
  });
  useComposerStore.setState({
    draft: "",
    drafts: {},
    trays: {},
    draftPolicies: {},
    transcribing: {},
  });
  useAttachmentDropStore.setState({ pending: [] });
  sendMock = vi.fn(async () => undefined);
  useTimelineStore.setState({
    sessionId: "",
    items: [],
    loading: false,
    turn: turnState(),
    contextTokens: 0,
    contextNotice: null,
    modelUsage: {},
    lastSeq: 0,
    scrollToLatestNonce: 0,
    send: sendMock as never,
  });
});

afterEach(() => {
  useTimelineStore.setState({ send: originalSend });
  vi.restoreAllMocks();
});

it("A2: keeps draft text, ready attachments and unsent policy across unmount without sending again", async () => {
  setRealSession();
  vi.mocked(useSessionDetail).mockReturnValue({
    id: "ses_a",
    model: "deepseek-flash",
    credentialProfileId: "cred_mock",
    thinking: "off",
    approvalPolicyId: "standard",
    agentProfile: "coding",
    webSearchEnabled: false,
    activeTurn: null,
  } as never);
  vi.mocked(uploadAttachment).mockResolvedValue({
    attachment: attachment("notes.txt"),
    deduplicated: false,
  });
  const user = userEvent.setup();
  const view = renderComposer();
  const textarea = screen.getByRole("textbox", { name: "对话输入" });
  await user.type(textarea, "暂离后继续");
  addFile(new File(["hello"], "notes.txt", { type: "text/plain" }));
  expect(await screen.findByText("notes.txt")).toBeVisible();
  await waitFor(() => expect(uploadAttachment).toHaveBeenCalledTimes(1));

  view.unmount();
  expect(screen.queryByRole("button", { name: "发送消息" })).not.toBeInTheDocument();
  expect(sendMock).not.toHaveBeenCalled();

  renderComposer();
  expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("暂离后继续");
  expect(await screen.findByText("notes.txt")).toBeVisible();
  expect(uploadAttachment).toHaveBeenCalledTimes(1);
  expect(sendMock).not.toHaveBeenCalled();
});

it("keeps an unsent draft approval policy with its draft and isolates another draft", async () => {
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "", draftSession: null });
  useNavigationStore.getState().startDraft("prj_a");
  const draftA = useNavigationStore.getState().sessionId;
  useTimelineStore.setState({ sessionId: draftA });
  const user = userEvent.setup();
  const view = renderComposer();

  await user.click(screen.getByRole("button", { name: "审批策略：标准审批" }));
  await user.click(screen.getByRole("menuitemradio", { name: /严格审批/ }));
  expect(screen.getByRole("button", { name: "审批策略：严格审批" })).toBeVisible();
  expect(updateSession).not.toHaveBeenCalled();
  view.unmount();

  renderComposer();
  expect(screen.getByRole("button", { name: "审批策略：严格审批" })).toBeVisible();
  expect(updateSession).not.toHaveBeenCalled();

  act(() => {
    useNavigationStore.getState().startDraft("prj_b");
    useTimelineStore.setState({ sessionId: useNavigationStore.getState().sessionId });
  });
  expect(screen.getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();

  act(() => {
    useNavigationStore.getState().startDraft("prj_a");
    useTimelineStore.setState({ sessionId: useNavigationStore.getState().sessionId });
  });
  expect(useNavigationStore.getState().sessionId).toBe(draftA);
  expect(screen.getByRole("button", { name: "审批策略：严格审批" })).toBeVisible();
});

it("ignores a late upload after switching sessions and never resurrects a removed item", async () => {
  setRealSession("ses_a");
  vi.mocked(useSessionDetail).mockReturnValue({
    id: "ses_a",
    model: "deepseek-flash",
    credentialProfileId: "cred_mock",
    thinking: "off",
    approvalPolicyId: "standard",
    agentProfile: "coding",
    webSearchEnabled: false,
    activeTurn: null,
  } as never);
  let releaseLate: ((value: unknown) => void) | undefined;
  let releaseRemoved: ((value: unknown) => void) | undefined;
  vi.mocked(uploadAttachment)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseLate = resolve;
        }) as never,
    )
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseRemoved = resolve;
        }) as never,
    );
  const view = renderComposer();
  addFile(new File(["late"], "late.txt", { type: "text/plain" }));
  expect(await screen.findByText("late.txt")).toBeVisible();

  act(() => useNavigationStore.getState().selectSession("ses_b", "prj_b"));
  act(() =>
    releaseLate?.({
      attachment: attachment("late.txt"),
      deduplicated: false,
    }),
  );
  await waitFor(() => expect(useComposerStore.getState().trays.ses_a?.[0]?.status).toBe("ready"));
  expect(useComposerStore.getState().trays.ses_b).toBeUndefined();

  act(() => useNavigationStore.getState().selectSession("ses_a", "prj_a"));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "移除 late.txt" })).toBeInTheDocument(),
  );
  addFile(new File(["remove"], "remove.txt", { type: "text/plain" }));
  await screen.findByText("remove.txt");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "移除 remove.txt" }));
  act(() =>
    releaseRemoved?.({
      attachment: attachment("remove.txt"),
      deduplicated: false,
    }),
  );
  await waitFor(() => expect(uploadAttachment).toHaveBeenCalledTimes(2));
  await act(async () => {
    await Promise.resolve();
  });
  expect(
    useComposerStore.getState().trays.ses_a?.some((item) => item.file.name === "remove.txt"),
  ).toBe(false);
  expect(screen.queryByText("remove.txt")).not.toBeInTheDocument();
  expect(sendMock).not.toHaveBeenCalled();
  view.unmount();
});

it("validates transcription ownership when the item is removed before completion", async () => {
  setRealSession("ses_a");
  vi.mocked(useSessionDetail).mockReturnValue({
    id: "ses_a",
    model: "deepseek-flash",
    credentialProfileId: "cred_mock",
    thinking: "off",
    approvalPolicyId: "standard",
    agentProfile: "coding",
    webSearchEnabled: false,
    activeTurn: null,
  } as never);
  let releaseTranscription: ((value: unknown) => void) | undefined;
  vi.mocked(uploadAttachment).mockResolvedValue({
    attachment: {
      ...attachment("shot.png", "image/png"),
      method: "none",
    },
    deduplicated: false,
  });
  vi.mocked(transcribeAttachment).mockImplementation(
    () =>
      new Promise((resolve) => {
        releaseTranscription = resolve;
      }) as never,
  );
  renderComposer();
  addFile(new File(["img"], "shot.png", { type: "image/png" }));
  await screen.findByText("shot.png");
  await waitFor(() => expect(transcribeAttachment).toHaveBeenCalledTimes(1));

  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "移除 shot.png" }));
  act(() =>
    releaseTranscription?.({
      ...attachment("shot.png", "image/png"),
      method: "ocr",
    }),
  );
  await act(async () => {
    await Promise.resolve();
  });
  expect(useComposerStore.getState().trays.ses_a).toBeUndefined();
  expect(screen.queryByText("shot.png")).not.toBeInTheDocument();
});

it("does not send while IME is composing and sends once with Enter after composition", async () => {
  setRealSession();
  vi.mocked(useSessionDetail).mockReturnValue({
    id: "ses_a",
    model: "deepseek-flash",
    credentialProfileId: "cred_mock",
    thinking: "off",
    approvalPolicyId: "standard",
    agentProfile: "coding",
    webSearchEnabled: false,
    activeTurn: null,
  } as never);
  useComposerStore.setState({ draft: "中文输入" });
  renderComposer();
  const textarea = screen.getByRole("textbox", { name: "对话输入" });
  const composing = new KeyboardEvent("keydown", {
    key: "Enter",
    bubbles: true,
    cancelable: true,
    isComposing: true,
  });
  fireEvent(textarea, composing);
  expect(sendMock).not.toHaveBeenCalled();
  expect(textarea).toHaveValue("中文输入");

  fireEvent.keyDown(textarea, { key: "Enter" });
  await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(1));
});

it("ignores a rapid double click on send", async () => {
  setRealSession();
  vi.mocked(useSessionDetail).mockReturnValue({
    id: "ses_a",
    model: "deepseek-flash",
    credentialProfileId: "cred_mock",
    thinking: "off",
    approvalPolicyId: "standard",
    agentProfile: "coding",
    webSearchEnabled: false,
    activeTurn: null,
  } as never);
  sendMock.mockImplementation(() => new Promise(() => undefined));
  useComposerStore.setState({ draft: "只发送一次" });
  renderComposer();
  const button = screen.getByRole("button", { name: "发送消息" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(sendMock).toHaveBeenCalledTimes(1);
});
