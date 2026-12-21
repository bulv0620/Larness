import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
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
  useSnapshot: () => ({
    data: {
      projects: [
        { id: "prj_a", kind: "project", name: "项目 A" },
        { id: "prj_b", kind: "project", name: "项目 B" },
      ],
      sessions: [],
      models: [],
      host: {
        cpuPercent: 0,
        memoryUsedBytes: 0,
        memoryTotalBytes: 0,
        diskUsedBytes: 0,
        diskTotalBytes: 0,
        sampledAt: 0,
      },
      services: [],
      terminals: [],
      gitChanges: [],
    },
    status: "ready",
    isPending: false,
    isError: false,
    isRefetchError: false,
    refetch: async () => undefined,
  }),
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
    <MemoryRouter initialEntries={["/"]}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Composer />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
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

it("previews local draft text attachments and disables unsupported local binaries", async () => {
  useNavigationStore.setState({
    projectId: "prj_a",
    sessionId: "draft_local",
    draftSession: { id: "draft_local", projectId: "prj_a" },
    draftSessions: { "project:prj_a": { id: "draft_local", projectId: "prj_a" } },
  });
  useTimelineStore.setState({ sessionId: "draft_local", loading: false, loadError: null });
  vi.mocked(useSessionDetail).mockReturnValue(null);
  renderComposer();
  addFile(new File(["local draft text"], "test-file-0.txt", { type: "text/plain" }));
  addFile(new File(["%PDF-1.7"], "spec.pdf", { type: "application/pdf" }));
  expect(await screen.findByText("test-file-0.txt")).toBeInTheDocument();
  const textButton = screen.getByRole("button", { name: "test-file-0.txt" });
  const binaryButton = screen.getByRole("button", { name: /^spec\.pdf/ });
  expect(textButton).toBeEnabled();
  expect(binaryButton).toBeDisabled();
  expect(binaryButton).toHaveAttribute("title", "发送后可预览解析结果");
  expect(uploadAttachment).not.toHaveBeenCalled();
  const user = userEvent.setup();
  await user.click(textButton);
  const dialog = await screen.findByRole("dialog", { name: "附件预览：test-file-0.txt" });
  expect(dialog).toBeVisible();
  expect(await screen.findByTestId("local-preview-text")).toHaveTextContent("local draft text");
  expect(uploadAttachment).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "关闭预览" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(textButton).toHaveFocus();
});

it("sanitizes raw upload failure messages and keeps the attachment retryable", async () => {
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
  const marker = "SECRET_UPLOAD_ERROR_156";
  vi.mocked(uploadAttachment).mockRejectedValueOnce(new ApiError(500, "INTERNAL", marker));
  renderComposer();
  addFile(new File(["upload"], "upload.txt", { type: "text/plain" }));
  expect(await screen.findByText("服务暂时不可用，请稍后重试。")).toBeInTheDocument();
  expect(document.body.textContent).not.toContain(marker);
  expect(useComposerStore.getState().trays.ses_a?.[0]?.status).toBe("failed");
  expect(screen.getByRole("button", { name: "移除 upload.txt" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "重试" })).toBeEnabled();
});
