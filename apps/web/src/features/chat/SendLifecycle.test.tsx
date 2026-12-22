import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { queryClient } from "@/lib/queries";
import type { ApiSessionDetail, CreateTurnResponse } from "@/lib/workspaceApi";
import { useAttachmentDropStore } from "@/stores/attachmentDropStore";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";

const api = vi.hoisted(() => ({
  getSession: vi.fn(),
  getProject: vi.fn(),
  getSessionUsage: vi.fn(),
  updateSession: vi.fn(),
  createSession: vi.fn(),
  createTurn: vi.fn(),
  listModelCatalog: vi.fn(),
  uploadAttachment: vi.fn(),
  uploadAttachments: vi.fn(),
  transcribeAttachment: vi.fn(),
  archiveSession: vi.fn(),
  cancelTurn: vi.fn(),
  fetchAllEvents: vi.fn(),
  getWebSearchSettings: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/queries")>();
  const projects = [
    { id: "prj_a", kind: "project", name: "项目 A" },
    { id: "prj_b", kind: "project", name: "项目 B" },
    { id: "prj_fixture", kind: "project", name: "fixture" },
    { id: "prj_default", kind: "default", name: "默认工作区" },
  ];
  return {
    ...actual,
    useSnapshot: () => ({
      data: {
        projects,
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
  };
});
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  ...api,
}));

const deepseek = { model: "deepseek-flash", credentialProfileId: "cred_ds", thinking: "off" };
const glm = { model: "glm-5.3", credentialProfileId: "cred_glm", thinking: "on" };
const deepseekGroup = {
  provider: "deepseek",
  credentialProfileId: deepseek.credentialProfileId,
  credentialLabel: "DeepSeek",
  models: [
    {
      id: deepseek.model,
      label: "DeepSeek Flash",
      contextWindow: 128000,
      thinking: { supported: false, levels: [] },
    },
  ],
};
const glmGroup = {
  provider: "glm",
  credentialProfileId: glm.credentialProfileId,
  credentialLabel: "GLM",
  models: [
    {
      id: glm.model,
      label: "GLM-5.3",
      contextWindow: 200000,
      thinking: { supported: true, mode: "toggle", levels: [] },
    },
  ],
};

function session(id: string, projectId: string | null = null): ApiSessionDetail {
  return {
    id,
    projectId,
    workspacePath: "/workspace",
    title: "会话",
    status: "active",
    modelProfileId: null,
    approvalPolicyId: "standard",
    createdAt: 1,
    updatedAt: 1,
    lastActivityAt: 1,
    activeTurn: null,
    ...glm,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function attachment(filename: string, mime = "text/plain", sessionId = "ses_a") {
  return {
    id: `att_${filename}`,
    sessionId,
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

const sessions = new Map<string, ApiSessionDetail>();

function setProject(id: string, defaultPolicy = "standard") {
  api.getProject.mockResolvedValue({
    id,
    name: id,
    rootPath: `/workspace/${id}`,
    realPath: `/workspace/${id}`,
    settings: {
      defaultModelProfileId: null,
      defaultApprovalPolicyId: defaultPolicy,
      instructions: "",
      ignore: [],
      memory: { enabled: true, globalEnabled: true },
    },
    gitDetected: false,
    sortOrder: 0,
    createdAt: 0,
    updatedAt: 0,
  });
}

function addFile(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("missing file input");
  fireEvent.change(input, { target: { files: [file] } });
}

async function choosePolicy(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole("button", { name: /审批策略：/ }));
  await user.click(screen.getByRole("menuitemradio", { name: new RegExp(label) }));
}

async function waitSettled(bucket: string) {
  await waitFor(() =>
    expect(useComposerStore.getState().pendingSubmissions[bucket]).toBeUndefined(),
  );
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

async function openDraft(projectId: string | null) {
  act(() => {
    useNavigationStore.getState().startDraft(projectId);
  });
  const id = useNavigationStore.getState().sessionId;
  await act(async () => {
    await useTimelineStore.getState().load(id);
  });
  return id;
}

async function openSession(id: string, projectId: string | null) {
  act(() => {
    useNavigationStore.getState().selectSession(id, projectId);
  });
  await act(async () => {
    await useTimelineStore.getState().load(id);
  });
}

function resetStores() {
  useNavigationStore.setState({
    projectId: null,
    sessionId: "",
    pinnedSessionId: null,
    draftSession: null,
    draftSessions: {},
    mobileSidebarOpen: false,
    fileReveal: null,
    focusComposerNonce: 0,
  });
  useComposerStore.setState({
    draft: "",
    drafts: {},
    trays: {},
    draftPolicies: {},
    transcribing: {},
    textRevisions: {},
    trayRevisions: {},
    pendingSubmissions: {},
    failedSubmissions: {},
  } as never);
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
  });
}

class SilentWebSocket {
  addEventListener(): void {}
  close(): void {}
  send(): void {}
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("WebSocket", SilentWebSocket);
  queryClient.clear();
  queryClient.setQueryData(["workspace"], {
    projects: ["prj_a", "prj_b", "prj_fixture", "prj_default"].map((id) => ({
      id,
      kind: id === "prj_default" ? "default" : "project",
      name: id,
    })),
    sessions: [],
    models: [],
  });
  sessions.clear();
  resetStores();
  useAttachmentDropStore.setState({ pending: [] });
  setProject("prj_a");
  api.listModelCatalog.mockResolvedValue({
    ...glmGroup,
    groups: [deepseekGroup, glmGroup],
    defaultSelection: glm,
  });
  api.getSession.mockImplementation(async (id: string) => sessions.get(id) ?? session(id));
  api.getSessionUsage.mockResolvedValue({
    sessionId: "ses_a",
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    cacheReadTokens: null,
    noCacheTokens: null,
    cache: { hitRate: null, readTokens: 0, missTokens: 0, knownRequests: 0, unknownRequests: 0 },
    turns: 0,
    missingTurns: 0,
    partial: false,
    updatedAt: null,
  });
  api.updateSession.mockImplementation(async (id: string, patch: Partial<ApiSessionDetail>) => {
    const updated = { ...(sessions.get(id) ?? session(id)), ...patch };
    sessions.set(id, updated);
    return updated;
  });
  api.createSession.mockResolvedValue({ ...session("ses_new"), projectId: "prj_a" });
  api.createTurn.mockResolvedValue({ turnId: "turn_1", status: "QUEUED", sessionId: "ses_new" });
  api.cancelTurn.mockResolvedValue({ turnId: "turn_1", status: "CANCELLING" });
  api.archiveSession.mockResolvedValue(undefined);
  api.uploadAttachment.mockImplementation(async (sessionId: string, file: File) => ({
    attachment: attachment(file.name, file.type || "text/plain", sessionId),
    deduplicated: false,
  }));
  api.uploadAttachments.mockImplementation(async (sessionId: string, files: File[]) =>
    files.map((file) => ({
      attachment: attachment(file.name, file.type || "text/plain", sessionId),
      file,
    })),
  );
  api.transcribeAttachment.mockImplementation(async (sessionId: string, id: string) => ({
    ...attachment("shot.png", "image/png", sessionId),
    id,
    method: "ocr",
  }));
  api.fetchAllEvents.mockResolvedValue([]);
  api.getWebSearchSettings.mockResolvedValue({
    activeConnectionId: null,
    maxResults: 5,
    maxSearchesPerTurn: 6,
    maxFetchesPerTurn: 4,
    connections: [],
  });
});

afterEach(() => {
  useTimelineStore.getState().disconnect();
  resetStores();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("WC-11 async send lifecycle reproduction", () => {
  it("P1: keeps input typed during the first draft send and migrates it to the created session", async () => {
    const user = userEvent.setup();
    await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "第一条消息");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));
    await user.clear(textarea);
    await user.type(textarea, "下一条消息");
    expect(textarea).toHaveValue("下一条消息");

    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(useNavigationStore.getState().sessionId);
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.updateSession).toHaveBeenCalledTimes(1);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    expect(api.createTurn.mock.calls[0]?.[1]).toMatchObject({ input: "第一条消息" });
    expect(textarea).toHaveValue("下一条消息");
    expect(useComposerStore.getState().drafts.ses_new).toBe("下一条消息");
  });

  it("P2: clears a real session's sent draft after completing while viewing another project", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    sessions.set("ses_b", session("ses_b", "prj_b"));
    await openSession("ses_a", "prj_a");
    const pendingTurn = deferred<CreateTurnResponse>();
    api.createTurn.mockImplementationOnce(() => pendingTurn.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "已经发送的内容");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(1));

    await openSession("ses_b", "prj_b");
    act(() => {
      pendingTurn.resolve({ turnId: "turn_1", status: "QUEUED", sessionId: "ses_a" });
    });
    await waitFor(() =>
      expect(useComposerStore.getState().pendingSubmissions.ses_a).toBeUndefined(),
    );
    await openSession("ses_a", "prj_a");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    expect(useComposerStore.getState().drafts.ses_a).toBeUndefined();
  });

  it("P3: blocks a second createSession when the composer remounts during a pending draft send", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    const first = renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "只发送一次");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));
    first.unmount();

    await openSession("ses_b", "prj_b");
    act(() => {
      useNavigationStore.getState().startDraft("prj_a");
    });
    expect(useNavigationStore.getState().sessionId).toBe(draftId);
    await act(async () => {
      await useTimelineStore.getState().load(draftId);
    });
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(api.createSession).toHaveBeenCalledTimes(1);

    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.updateSession).toHaveBeenCalledTimes(1);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    expect(api.uploadAttachments).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
  });
});

describe("WC-11 draft send lifecycle", () => {
  it("sends the full draft snapshot with model, policy and attachment identity, then clears it", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    api.createSession.mockResolvedValueOnce({ ...session("ses_new"), projectId: "prj_a" });
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await choosePolicy(user, "严格审批");
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "发送完整草稿");
    addFile(new File(["doc"], "doc.txt", { type: "text/plain" }));
    expect(await screen.findByText("doc.txt")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);

    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.createSession).toHaveBeenCalledWith({ projectId: "prj_a" });
    expect(api.updateSession).toHaveBeenCalledTimes(1);
    expect(api.updateSession).toHaveBeenCalledWith("ses_new", {
      ...glm,
      approvalPolicyId: "strict",
    });
    expect(api.uploadAttachments).toHaveBeenCalledTimes(1);
    const uploadCall = api.uploadAttachments.mock.calls[0];
    expect(uploadCall?.[0]).toBe("ses_new");
    expect(uploadCall?.[1]?.map((file: File) => file.name)).toEqual(["doc.txt"]);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    const turnCall = api.createTurn.mock.calls[0];
    expect(turnCall?.[0]).toBe("ses_new");
    expect(turnCall?.[1]).toEqual({
      input: "发送完整草稿",
      ...glm,
      attachmentIds: ["att_doc.txt"],
    });
    expect(turnCall?.[2]).toEqual(expect.any(String));
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    expect(useComposerStore.getState().drafts[draftId]).toBeUndefined();
    expect(useComposerStore.getState().trays[draftId]).toBeUndefined();
    expect(useComposerStore.getState().drafts.ses_new).toBeUndefined();
    expect(useComposerStore.getState().trays.ses_new).toBeUndefined();
    expect(useComposerStore.getState().draftPolicies[draftId]).toBeUndefined();
  });

  it("keeps an empty editor empty when the user clears it during a draft send", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "会被清空");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));
    await user.clear(textarea);
    expect(textarea).toHaveValue("");

    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    expect(textarea).toHaveValue("");
    expect(useComposerStore.getState().drafts[draftId]).toBeUndefined();
    expect(useComposerStore.getState().drafts.ses_new).toBeUndefined();
  });

  it("keeps text re-entered identically during a draft send as the next draft", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "相同文字");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));
    await user.clear(textarea);
    await user.type(textarea, "相同文字");
    expect(textarea).toHaveValue("相同文字");

    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_new",
      { input: "相同文字", ...glm },
      expect.any(String),
    );
    expect(textarea).toHaveValue("相同文字");
    expect(useComposerStore.getState().drafts[draftId]).toBeUndefined();
    expect(useComposerStore.getState().drafts.ses_new).toBe("相同文字");
  });

  it("migrates residual draft text after switching projects while the draft send finishes", async () => {
    const user = userEvent.setup();
    const draftA = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "项目 A 第一条");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));
    await user.clear(textarea);
    await user.type(textarea, "项目 A 后续草稿");

    const draftB = await openDraft("prj_b");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "项目 B 正在写");
    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitSettled(draftA);
    expect(useNavigationStore.getState().sessionId).toBe(draftB);
    expect(useNavigationStore.getState().projectId).toBe("prj_b");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("项目 B 正在写");
    expect(useComposerStore.getState().drafts[draftB]).toBe("项目 B 正在写");
    expect(useComposerStore.getState().drafts[draftA]).toBeUndefined();
    expect(useComposerStore.getState().drafts.ses_new).toBe("项目 A 后续草稿");
    expect(useComposerStore.getState().draftPolicies[draftA]).toBeUndefined();
    expect(
      Object.values(useNavigationStore.getState().draftSessions).some(
        (draft) => draft.id === draftA,
      ),
    ).toBe(false);

    await openSession("ses_new", "prj_a");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("项目 A 后续草稿");
  });

  it("restores the draft after createSession fails and retries only once on explicit send", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    api.createSession.mockRejectedValueOnce(new Error("offline"));
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "创建失败重试");
    addFile(new File(["retry"], "retry.txt", { type: "text/plain" }));
    await screen.findByText("retry.txt");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() =>
      expect(useTimelineStore.getState().items.some((item) => item.kind === "error")).toBe(true),
    );
    await waitSettled(draftId);
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(textarea).toHaveValue("创建失败重试");
    expect(screen.getByText("retry.txt")).toBeVisible();
    expect(useNavigationStore.getState().sessionId).toBe(draftId);
    expect(useComposerStore.getState().failedSubmissions[draftId]?.conflict).toBe(false);

    api.createSession.mockResolvedValueOnce({ ...session("ses_new"), projectId: "prj_a" });
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    expect(api.createSession).toHaveBeenCalledTimes(2);
    expect(api.uploadAttachments).toHaveBeenCalledTimes(1);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    expect(textarea).toHaveValue("");
    expect(useComposerStore.getState().trays[draftId]).toBeUndefined();
    expect(useComposerStore.getState().failedSubmissions[draftId]).toBeUndefined();
  });

  it("archives a scaffold session when the first turn fails, keeps the draft, and reuses the idempotency key", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    api.createTurn.mockRejectedValueOnce(new Error("turn failed"));
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "首轮失败");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() =>
      expect(useTimelineStore.getState().items.some((item) => item.kind === "error")).toBe(true),
    );
    await waitSettled(draftId);
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.archiveSession).toHaveBeenCalledTimes(1);
    expect(api.archiveSession).toHaveBeenCalledWith("ses_new");
    expect(textarea).toHaveValue("首轮失败");
    expect(useNavigationStore.getState().sessionId).toBe(draftId);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    const firstKey = api.createTurn.mock.calls[0]?.[2];

    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    expect(api.createSession).toHaveBeenCalledTimes(2);
    expect(api.archiveSession).toHaveBeenCalledTimes(1);
    expect(api.createTurn.mock.calls[1]?.[2]).toBe(firstKey);
    expect(textarea).toHaveValue("");
  });
});

describe("WC-11 existing-session send isolation", () => {
  it("does not overwrite session B's draft while session A completes in the background", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    sessions.set("ses_b", session("ses_b", "prj_b"));
    await openSession("ses_a", "prj_a");
    const pendingTurn = deferred<CreateTurnResponse>();
    api.createTurn.mockImplementationOnce(() => pendingTurn.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "A 已发送");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(1));

    await openSession("ses_b", "prj_b");
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "B 正在写");
    act(() => {
      pendingTurn.resolve({ turnId: "turn_a", status: "QUEUED", sessionId: "ses_a" });
    });
    await waitSettled("ses_a");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("B 正在写");
    expect(useComposerStore.getState().drafts.ses_b).toBe("B 正在写");
    expect(useComposerStore.getState().drafts.ses_a).toBeUndefined();

    await openSession("ses_a", "prj_a");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
  });

  it("preserves text edited during a real session send and allows the next send after settlement", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    await openSession("ses_a", "prj_a");
    const pendingTurn = deferred<CreateTurnResponse>();
    api.createTurn.mockImplementationOnce(() => pendingTurn.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "第一条原文");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(1));
    await user.clear(textarea);
    await user.type(textarea, "第二条新内容");
    act(() => {
      pendingTurn.resolve({ turnId: "turn_1", status: "QUEUED", sessionId: "ses_a" });
    });
    await waitSettled("ses_a");
    expect(textarea).toHaveValue("第二条新内容");
    expect(useComposerStore.getState().drafts.ses_a).toBe("第二条新内容");
    expect(api.createTurn.mock.calls[0]?.[1]).toMatchObject({ input: "第一条原文" });
    // The server keeps the accepted turn active until it settles; only a new
    // legal send after that terminal transition is expected to go through.
    act(() => useTimelineStore.setState({ turn: turnState() }));

    api.createTurn.mockResolvedValueOnce({
      turnId: "turn_2",
      status: "QUEUED",
      sessionId: "ses_a",
    });
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(2));
    await waitSettled("ses_a");
    expect(api.createTurn.mock.calls[1]?.[0]).toBe("ses_a");
    expect(api.createTurn.mock.calls[1]?.[1]).toMatchObject({ input: "第二条新内容" });
    expect(api.createTurn.mock.calls[1]?.[2]).not.toBe(api.createTurn.mock.calls[0]?.[2]);
    expect(textarea).toHaveValue("");
  });

  it("keeps B intact when A fails in the background and offers recovery when returning to A", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    sessions.set("ses_b", session("ses_b", "prj_b"));
    await openSession("ses_a", "prj_a");
    const pendingTurn = deferred<CreateTurnResponse>();
    api.createTurn.mockImplementationOnce(() => pendingTurn.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "A 会失败");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(1));

    await openSession("ses_b", "prj_b");
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "B 不受影响");
    act(() => {
      pendingTurn.reject(new Error("network failed"));
    });
    await waitSettled("ses_a");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("B 不受影响");
    expect(useComposerStore.getState().drafts.ses_b).toBe("B 不受影响");
    expect(useComposerStore.getState().drafts.ses_a).toBe("A 会失败");
    expect(useComposerStore.getState().failedSubmissions.ses_a).toMatchObject({
      conflict: false,
      away: true,
      text: "A 会失败",
    });
    expect(useTimelineStore.getState().items.some((item) => item.kind === "error")).toBe(false);

    await openSession("ses_a", "prj_a");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("A 会失败");
    expect(screen.getByRole("status")).toHaveTextContent("上一条消息发送失败，未发送内容已保留。");
    expect(screen.getByRole("button", { name: "重试上一条" })).toBeVisible();
  });

  it("isolates concurrent sends for two different sessions", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    sessions.set("ses_b", session("ses_b", "prj_b"));
    await openSession("ses_a", "prj_a");
    const pendingA = deferred<CreateTurnResponse>();
    const pendingB = deferred<CreateTurnResponse>();
    api.createTurn
      .mockImplementationOnce(() => pendingA.promise as never)
      .mockImplementationOnce(() => pendingB.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "会话 A 消息");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(1));

    await openSession("ses_b", "prj_b");
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "会话 B 消息");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(2));
    expect(api.createTurn.mock.calls[0]?.[0]).toBe("ses_a");
    expect(api.createTurn.mock.calls[0]?.[1]).toMatchObject({ input: "会话 A 消息" });
    expect(api.createTurn.mock.calls[1]?.[0]).toBe("ses_b");
    expect(api.createTurn.mock.calls[1]?.[1]).toMatchObject({ input: "会话 B 消息" });
    expect(useComposerStore.getState().pendingSubmissions.ses_a).toBeDefined();
    expect(useComposerStore.getState().pendingSubmissions.ses_b).toBeDefined();

    act(() => {
      pendingB.resolve({ turnId: "turn_b", status: "QUEUED", sessionId: "ses_b" });
    });
    await waitSettled("ses_b");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    expect(useComposerStore.getState().drafts.ses_b).toBeUndefined();
    expect(useComposerStore.getState().pendingSubmissions.ses_a).toBeDefined();

    act(() => {
      pendingA.resolve({ turnId: "turn_a", status: "QUEUED", sessionId: "ses_a" });
    });
    await waitSettled("ses_a");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    expect(useComposerStore.getState().drafts.ses_a).toBeUndefined();
    expect(useComposerStore.getState().drafts.ses_b).toBeUndefined();
  });

  it("does not resurrect a real session draft the user cleared during the send", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    await openSession("ses_a", "prj_a");
    const pendingTurn = deferred<CreateTurnResponse>();
    api.createTurn.mockImplementationOnce(() => pendingTurn.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "主动清空");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(1));
    await user.clear(textarea);
    act(() => {
      pendingTurn.resolve({ turnId: "turn_1", status: "QUEUED", sessionId: "ses_a" });
    });
    await waitSettled("ses_a");
    expect(textarea).toHaveValue("");
    expect(useComposerStore.getState().drafts.ses_a).toBeUndefined();
  });
});

describe("WC-11 send deduplication and settlement", () => {
  it("sends once on rapid double click and consecutive Enter or click+Enter", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "只发一次");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    const button = screen.getByRole("button", { name: "发送消息" });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(api.createSession).toHaveBeenCalledTimes(1);

    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.updateSession).toHaveBeenCalledTimes(1);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    expect(api.uploadAttachments).not.toHaveBeenCalled();
  });

  it("sends once on repeated Enter", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "回车只发一次");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    fireEvent.keyDown(textarea, { key: "Enter" });
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(api.createSession).toHaveBeenCalledTimes(1);
    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
  });

  it("blocks duplicate submission after switching projects and returning to the pending draft", async () => {
    const user = userEvent.setup();
    const draftA = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "切换后防重");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));

    const draftB = await openDraft("prj_b");
    expect(draftB).not.toBe(draftA);
    expect(await openDraft("prj_a")).toBe(draftA);
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("切换后防重");
    expect(screen.getByRole("button", { name: "发送消息" })).toBeDisabled();
    await act(async () => {
      await useTimelineStore.getState().send("切换后防重", glm, undefined, undefined, undefined);
    });
    expect(api.createSession).toHaveBeenCalledTimes(1);

    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftA);
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
  });

  it("survives timelineStore.load during a pending send and keeps the send-entry guard", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "加载期间防重");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));

    await act(async () => {
      await useTimelineStore.getState().load(draftId);
    });
    expect(useTimelineStore.getState().turn.phase).toBe("idle");
    expect(useComposerStore.getState().pendingSubmissions[draftId]).toBeDefined();
    expect(screen.getByRole("button", { name: "发送消息" })).toBeDisabled();
    await act(async () => {
      await useTimelineStore.getState().send("加载期间防重", glm, undefined, undefined, undefined);
    });
    expect(api.createSession).toHaveBeenCalledTimes(1);

    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);
    expect(api.updateSession).toHaveBeenCalledTimes(1);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
  });
});

describe("WC-11 attachment lifecycle during async sends", () => {
  it("uploads draft attachments once, consumes them on success, and never migrates them as pending", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "带附件发送");
    addFile(new File(["a"], "a.txt", { type: "text/plain" }));
    expect(await screen.findByText("a.txt")).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);
    expect(api.uploadAttachments).toHaveBeenCalledTimes(1);
    expect(api.uploadAttachments).toHaveBeenCalledWith("ses_new", [expect.any(File)]);
    expect(api.transcribeAttachment).not.toHaveBeenCalled();
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_new",
      { input: "带附件发送", ...glm, attachmentIds: ["att_a.txt"] },
      expect.any(String),
    );
    expect(useComposerStore.getState().trays[draftId]).toBeUndefined();
    expect(useComposerStore.getState().trays.ses_new).toBeUndefined();
    expect(useComposerStore.getState().drafts.ses_new).toBeUndefined();
  });

  it("consumes a real session attachment on success without extra upload or transcription", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    await openSession("ses_a", "prj_a");
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "会话附件");
    addFile(new File(["a"], "a.txt", { type: "text/plain" }));
    await waitFor(() => expect(useComposerStore.getState().trays.ses_a?.[0]?.status).toBe("ready"));
    expect(api.uploadAttachment).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitSettled("ses_a");
    expect(api.uploadAttachments).toHaveBeenCalledTimes(1);
    expect(api.uploadAttachments).toHaveBeenCalledWith("ses_a", [expect.any(File)]);
    expect(api.transcribeAttachment).not.toHaveBeenCalled();
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_a",
      { input: "会话附件", ...glm, attachmentIds: ["att_a.txt"] },
      expect.any(String),
    );
    expect(useComposerStore.getState().trays.ses_a).toBeUndefined();
    expect(useComposerStore.getState().drafts.ses_a).toBeUndefined();
  });

  it("blocks adding attachments during a pending send while preserving any concurrent new tray item", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession.mockImplementationOnce(() => pendingCreate.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "发送期间附件");
    addFile(new File(["a"], "a.txt", { type: "text/plain" }));
    await screen.findByText("a.txt");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "添加附件" })).toBeDisabled();
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!fileInput) throw new Error("missing file input");
    fireEvent.change(fileInput, {
      target: { files: [new File(["b"], "b.txt", { type: "text/plain" })] },
    });
    act(() => {
      useAttachmentDropStore
        .getState()
        .enqueue([new File(["drop"], "drop.txt", { type: "text/plain" })]);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(useComposerStore.getState().trays[draftId]?.map((item) => item.file.name)).toEqual([
      "a.txt",
    ]);
    expect(useAttachmentDropStore.getState().pending).toEqual([]);

    // Even if another code path inserts a new tray item during the send, only
    // the submitted keys are consumed; the newer item stays as a draft.
    act(() => {
      useComposerStore.getState().addTrayItems(draftId, [
        {
          key: "concurrent:new",
          file: new File(["new"], "new.txt", { type: "text/plain" }),
          status: "ready",
        },
      ]);
    });
    act(() => {
      pendingCreate.resolve({ ...session("ses_new"), projectId: "prj_a" });
    });
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);
    expect(api.uploadAttachments).toHaveBeenCalledWith("ses_new", [expect.any(File)]);
    expect(api.uploadAttachments.mock.calls[0]?.[1]).toHaveLength(1);
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_new",
      { input: "发送期间附件", ...glm, attachmentIds: ["att_a.txt"] },
      expect.any(String),
    );
    expect(useComposerStore.getState().trays[draftId]).toBeUndefined();
    expect(useComposerStore.getState().trays.ses_new?.map((item) => item.key)).toEqual([
      "concurrent:new",
    ]);
    expect(screen.getByText("new.txt")).toBeVisible();
  });

  it("keeps the original attachment after a failed first turn and uploads it once per explicit retry", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    api.createSession
      .mockResolvedValueOnce({ ...session("ses_new"), projectId: "prj_a" })
      .mockResolvedValueOnce({ ...session("ses_new2"), projectId: "prj_a" });
    api.createTurn.mockRejectedValueOnce(new Error("turn failed"));
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "附件失败重试");
    addFile(new File(["retry"], "retry.txt", { type: "text/plain" }));
    await screen.findByText("retry.txt");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.archiveSession).toHaveBeenCalledWith("ses_new"));
    await waitSettled(draftId);
    expect(api.uploadAttachments).toHaveBeenCalledTimes(1);
    expect(api.uploadAttachments.mock.calls[0]?.[0]).toBe("ses_new");
    expect(screen.getByText("retry.txt")).toBeVisible();
    expect(useComposerStore.getState().trays[draftId]).toHaveLength(1);
    expect(useComposerStore.getState().failedSubmissions[draftId]?.attachmentKeys).toHaveLength(1);

    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(2));
    await waitSettled(draftId);
    expect(api.uploadAttachments).toHaveBeenCalledTimes(2);
    expect(api.uploadAttachments.mock.calls[1]?.[0]).toBe("ses_new2");
    expect(api.createTurn.mock.calls[1]?.[1]).toMatchObject({
      input: "附件失败重试",
      attachmentIds: ["att_retry.txt"],
    });
    expect(useComposerStore.getState().trays[draftId]).toBeUndefined();
    expect(useComposerStore.getState().failedSubmissions[draftId]).toBeUndefined();
  });

  it("keeps late upload and transcription results scoped to the originating session", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    const pendingUpload = deferred<unknown>();
    const pendingTranscription = deferred<unknown>();
    api.uploadAttachment.mockImplementationOnce(() => pendingUpload.promise as never);
    api.transcribeAttachment.mockImplementationOnce(() => pendingTranscription.promise as never);
    await openSession("ses_a", "prj_a");
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    addFile(new File(["img"], "shot.png", { type: "image/png" }));
    await screen.findByText("shot.png");

    const draftB = await openDraft("prj_b");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    act(() => {
      pendingUpload.resolve({
        attachment: { ...attachment("shot.png", "image/png", "ses_a"), method: "none" },
        deduplicated: false,
      });
    });
    await waitFor(() =>
      expect(api.transcribeAttachment).toHaveBeenCalledWith("ses_a", "att_shot.png"),
    );
    expect(useComposerStore.getState().trays[draftB]).toBeUndefined();
    act(() => {
      pendingTranscription.resolve({
        ...attachment("shot.png", "image/png", "ses_a"),
        method: "ocr",
      });
    });
    await waitFor(() =>
      expect(useComposerStore.getState().trays.ses_a?.[0]?.attachment?.method).toBe("ocr"),
    );
    expect(useComposerStore.getState().trays[draftB]).toBeUndefined();
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "B 草稿不受污染");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    expect(api.uploadAttachments).not.toHaveBeenCalled();
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_new",
      { input: "B 草稿不受污染", ...glm },
      expect.any(String),
    );
  });

  it("does not resurrect a removed attachment when retrying a failed conflicting snapshot", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession
      .mockImplementationOnce(() => pendingCreate.promise as never)
      .mockResolvedValueOnce({ ...session("ses_new"), projectId: "prj_a" });
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "旧消息");
    addFile(new File(["old"], "old.txt", { type: "text/plain" }));
    await screen.findByText("old.txt");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));
    await user.clear(textarea);
    await user.type(textarea, "新内容");
    act(() => {
      pendingCreate.reject(new Error("offline"));
    });
    await waitSettled(draftId);
    expect(textarea).toHaveValue("新内容");
    expect(useComposerStore.getState().failedSubmissions[draftId]?.conflict).toBe(true);
    expect(screen.getByText("old.txt")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "移除 old.txt" }));
    expect(useComposerStore.getState().trays[draftId]).toBeUndefined();
    expect(useComposerStore.getState().failedSubmissions[draftId]?.attachmentKeys).toEqual([]);
    expect(screen.queryByText("old.txt")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "重试上一条" }));
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    await waitSettled(draftId);
    expect(api.uploadAttachments).not.toHaveBeenCalled();
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_new",
      { input: "旧消息", ...glm },
      expect.any(String),
    );
    expect(textarea).toHaveValue("新内容");
    expect(useComposerStore.getState().drafts.ses_new).toBe("新内容");
    expect(useComposerStore.getState().failedSubmissions[draftId]).toBeUndefined();
  });

  it("never resurrects a removed tray item when a late upload settles", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    const pendingUpload = deferred<unknown>();
    api.uploadAttachment.mockImplementationOnce(() => pendingUpload.promise as never);
    await openSession("ses_a", "prj_a");
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    addFile(new File(["late"], "late.txt", { type: "text/plain" }));
    await screen.findByText("late.txt");
    await user.click(screen.getByRole("button", { name: "移除 late.txt" }));
    act(() => {
      pendingUpload.resolve({
        attachment: attachment("late.txt", "text/plain", "ses_a"),
        deduplicated: false,
      });
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(useComposerStore.getState().trays.ses_a).toBeUndefined();
    expect(screen.queryByText("late.txt")).not.toBeInTheDocument();
  });

  it("releases failed and pending attachment references when a draft is discarded", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    api.createSession.mockRejectedValueOnce(new Error("offline"));
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "将放弃");
    addFile(new File(["x"], "x.txt", { type: "text/plain" }));
    await screen.findByText("x.txt");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitSettled(draftId);
    expect(useComposerStore.getState().failedSubmissions[draftId]).toBeDefined();
    act(() => {
      useNavigationStore.getState().discardDraft("prj_a");
    });
    expect(useComposerStore.getState().drafts[draftId]).toBeUndefined();
    expect(useComposerStore.getState().trays[draftId]).toBeUndefined();
    expect(useComposerStore.getState().failedSubmissions[draftId]).toBeUndefined();
    expect(useComposerStore.getState().pendingSubmissions[draftId]).toBeUndefined();
    expect(useComposerStore.getState().textRevisions[draftId]).toBeUndefined();
    expect(useComposerStore.getState().trayRevisions[draftId]).toBeUndefined();
  });
});

describe("WC-11 failed recovery and stale settlement", () => {
  it("restores a failed snapshot only when the current draft is empty and leaves newer input untouched", async () => {
    const user = userEvent.setup();
    const draftId = await openDraft("prj_a");
    const pendingCreate = deferred<ApiSessionDetail>();
    api.createSession
      .mockImplementationOnce(() => pendingCreate.promise as never)
      .mockResolvedValueOnce({ ...session("ses_new"), projectId: "prj_a" });
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "失败前内容");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1));
    await user.clear(textarea);
    act(() => {
      pendingCreate.reject(new Error("offline"));
    });
    await waitSettled(draftId);
    expect(textarea).toHaveValue("");
    expect(useComposerStore.getState().failedSubmissions[draftId]).toMatchObject({
      text: "失败前内容",
      conflict: true,
    });
    expect(screen.getByRole("button", { name: "恢复上一条" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "恢复上一条" }));
    expect(textarea).toHaveValue("失败前内容");
    expect(useComposerStore.getState().failedSubmissions[draftId]).toBeUndefined();
    expect(screen.queryByRole("button", { name: "恢复上一条" })).not.toBeInTheDocument();
  });

  it("ignores stale accept/fail/release callbacks from an older submission after a newer send starts", async () => {
    const user = userEvent.setup();
    sessions.set("ses_a", session("ses_a", "prj_a"));
    await openSession("ses_a", "prj_a");
    const firstTurn = deferred<CreateTurnResponse>();
    const secondTurn = deferred<CreateTurnResponse>();
    api.createTurn
      .mockImplementationOnce(() => firstTurn.promise as never)
      .mockImplementationOnce(() => secondTurn.promise as never);
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "第一版");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(1));
    const staleId = useComposerStore.getState().pendingSubmissions.ses_a?.submissionId;
    expect(staleId).toBeDefined();
    act(() => {
      firstTurn.reject(new Error("first failed"));
    });
    await waitSettled("ses_a");
    const failedId = useComposerStore.getState().failedSubmissions.ses_a?.submissionId;
    expect(failedId).toBe(staleId);

    act(() => useTimelineStore.setState({ turn: turnState() }));
    await user.clear(textarea);
    await user.type(textarea, "第二版");
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(2));
    const current = useComposerStore.getState().pendingSubmissions.ses_a;
    expect(current?.submissionId).not.toBe(staleId);
    expect(current?.submittedText).toBe("第二版");

    const staleAccept = useComposerStore.getState().acceptSubmission({
      bucketId: "ses_a",
      submissionId: staleId ?? "",
    });
    expect(staleAccept.applied).toBe(false);
    const staleFail = useComposerStore.getState().failSubmission({
      bucketId: "ses_a",
      submissionId: staleId ?? "",
      message: "old",
      away: false,
    });
    expect(staleFail.applied).toBe(false);
    useComposerStore.getState().releaseSubmission("ses_a", staleId);
    expect(useComposerStore.getState().pendingSubmissions.ses_a?.submissionId).toBe(
      current?.submissionId,
    );
    expect(useComposerStore.getState().drafts.ses_a).toBe("第二版");

    act(() => {
      secondTurn.resolve({ turnId: "turn_2", status: "QUEUED", sessionId: "ses_a" });
    });
    await waitSettled("ses_a");
    expect(textarea).toHaveValue("");
    expect(useComposerStore.getState().drafts.ses_a).toBeUndefined();
  });
});

it("sanitizes raw API errors on send failure while keeping the draft and recovery snapshot", async () => {
  const user = userEvent.setup();
  const draftId = await openDraft("prj_a");
  const marker = "SECRET_SEND_ERROR_156";
  api.createSession.mockRejectedValueOnce(new ApiError(500, "INTERNAL", marker));
  renderComposer();
  await screen.findByRole("button", { name: "审批策略：标准审批" });
  const textarea = screen.getByRole("textbox", { name: "对话输入" });
  await user.type(textarea, "发送失败保留");
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() =>
    expect(useTimelineStore.getState().items.some((item) => item.kind === "error")).toBe(true),
  );
  await waitSettled(draftId);
  const errorItem = useTimelineStore
    .getState()
    .items.find((item) => item.kind === "error" && item.message.startsWith("发送失败"));
  expect(errorItem).toBeDefined();
  if (errorItem?.kind !== "error") throw new Error("missing error item");
  expect(errorItem.message).not.toContain(marker);
  expect(useComposerStore.getState().failedSubmissions[draftId]?.message).not.toContain(marker);
  expect(document.body.textContent).not.toContain(marker);
  expect(textarea).toHaveValue("发送失败保留");
});

it("cancels a pending turn after the turn is created when stop is clicked while submitting", async () => {
  const user = userEvent.setup();
  await openSession("ses_a", "prj_a");
  const pendingCreate = deferred<CreateTurnResponse>();
  api.createTurn.mockImplementationOnce(() => pendingCreate.promise as never);
  renderComposer();
  const textarea = await screen.findByRole("textbox", { name: "对话输入" });
  await user.type(textarea, "稍后停止");
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() => expect(api.createTurn).toHaveBeenCalledTimes(1));
  await user.click(screen.getByRole("button", { name: "停止执行" }));
  expect(api.cancelTurn).not.toHaveBeenCalled();
  act(() => {
    pendingCreate.resolve({ turnId: "turn_pending", status: "QUEUED", sessionId: "ses_a" });
  });
  await waitFor(() => expect(api.cancelTurn).toHaveBeenCalledWith("turn_pending"));
  await waitSettled("ses_a");
  expect(useTimelineStore.getState().turn.id).toBe("turn_pending");
});
