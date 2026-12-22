import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import type { ApiSessionDetail } from "@/lib/workspaceApi";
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
}));

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  ...api,
}));
vi.mock("@/lib/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: {
      projects: [
        { id: "prj_a", kind: "project", name: "项目 A" },
        { id: "prj_b", kind: "project", name: "项目 B" },
        { id: "prj_policy", kind: "project", name: "策略项目" },
        { id: "prj_default", kind: "default", name: "默认工作区" },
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

function syncTimeline() {
  useTimelineStore.setState({
    sessionId: useNavigationStore.getState().sessionId,
    items: [],
    loading: false,
    turn: turnState(),
    contextTokens: 0,
    contextNotice: null,
    modelUsage: {},
    lastSeq: 0,
  });
}

function startDraft(projectId: string | null) {
  act(() => {
    useNavigationStore.getState().startDraft(projectId);
    syncTimeline();
  });
  return useNavigationStore.getState().sessionId;
}

function selectSession(sessionId: string, projectId: string | null) {
  act(() => {
    useNavigationStore.getState().selectSession(sessionId, projectId);
    syncTimeline();
  });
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

function addFile(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("missing file input");
  fireEvent.change(input, { target: { files: [file] } });
}

async function choosePolicy(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole("button", { name: /审批策略：/ }));
  await user.click(screen.getByRole("menuitemradio", { name: new RegExp(label) }));
}

async function chooseModel(user: ReturnType<typeof userEvent.setup>, from: string, to: string) {
  await user.click(await screen.findByRole("button", { name: new RegExp(`模型与思考：${from}`) }));
  await user.click(screen.getByRole("button", { name: `模型：${from}` }));
  await user.click(screen.getByRole("button", { name: new RegExp(to) }));
}

function newDraftIds(projectId: string | null) {
  return Object.values(useNavigationStore.getState().draftSessions)
    .filter((draft) => draft.projectId === projectId)
    .map((draft) => draft.id);
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient.clear();
  queryClient.setQueryData(["workspace"], {
    projects: ["prj_a", "prj_b", "prj_policy", "prj_default"].map((id) => ({
      id,
      kind: id === "prj_default" ? "default" : "project",
      name: id,
    })),
    sessions: [],
    models: [],
  });
  sessions.clear();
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
  });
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
  api.archiveSession.mockResolvedValue(undefined);
  api.uploadAttachments.mockImplementation(async (_sessionId: string, files: File[]) =>
    files.map((file) => ({ attachment: attachment(file.name), file })),
  );
});

afterEach(() => {
  useTimelineStore.getState().disconnect();
  vi.restoreAllMocks();
});

describe("cross-project new-session draft recovery", () => {
  it("restores the same project draft after project A → project B → project A", () => {
    const draftA = startDraft("prj_a");
    const draftB = startDraft("prj_b");
    expect(draftB).not.toBe(draftA);
    expect(startDraft("prj_a")).toBe(draftA);
    expect(useNavigationStore.getState().draftSession).toMatchObject({
      id: draftA,
      projectId: "prj_a",
    });
    expect(startDraft("prj_b")).toBe(draftB);
    expect(useNavigationStore.getState().draftSession).toMatchObject({
      id: draftB,
      projectId: "prj_b",
    });
  });

  it("keeps the default workspace draft separate from project drafts", () => {
    const defaultDraft = startDraft(null);
    const draftA = startDraft("prj_a");
    expect(defaultDraft).not.toBe(draftA);
    expect(startDraft(null)).toBe(defaultDraft);
    expect(startDraft("prj_a")).toBe(draftA);
  });

  it("restores the project draft after visiting an existing session", () => {
    const draftA = startDraft("prj_a");
    useComposerStore.getState().setDraft("项目 A 草稿");
    selectSession("ses_existing", "prj_a");
    expect(useComposerStore.getState().draft).toBe("");
    expect(startDraft("prj_a")).toBe(draftA);
    expect(useComposerStore.getState().draft).toBe("项目 A 草稿");
  });

  it("reuses draft identities across repeated switching without growth", () => {
    const draftA = startDraft("prj_a");
    const draftB = startDraft("prj_b");
    for (let index = 0; index < 5; index += 1) {
      expect(startDraft("prj_a")).toBe(draftA);
      expect(startDraft("prj_b")).toBe(draftB);
    }
    expect(Object.keys(useNavigationStore.getState().draftSessions)).toHaveLength(2);
    expect(newDraftIds("prj_a")).toEqual([draftA]);
    expect(newDraftIds("prj_b")).toEqual([draftB]);
  });

  it("commits a draft by removing its temporary identity", () => {
    const draftA = startDraft("prj_a");
    useNavigationStore.getState().commitDraft(draftA, "ses_real", "prj_a");
    expect(useNavigationStore.getState().sessionId).toBe("ses_real");
    expect(useNavigationStore.getState().draftSession).toBeNull();
    expect(newDraftIds("prj_a")).toEqual([]);
    const fresh = startDraft("prj_a");
    expect(fresh).not.toBe(draftA);
  });

  it("discarding a draft releases its identity and memory", () => {
    const draftA = startDraft("prj_a");
    useComposerStore.getState().setDraft("放弃");
    useComposerStore.setState({
      trays: { [draftA]: [{ key: "a", file: new File(["x"], "a.txt"), status: "ready" }] },
      draftPolicies: { [draftA]: "strict" },
    });
    act(() => useNavigationStore.getState().discardDraft("prj_a"));
    expect(newDraftIds("prj_a")).toEqual([]);
    expect(useComposerStore.getState().drafts[draftA]).toBeUndefined();
    expect(useComposerStore.getState().trays[draftA]).toBeUndefined();
    expect(useComposerStore.getState().draftPolicies[draftA]).toBeUndefined();
    const fresh = startDraft("prj_a");
    expect(fresh).not.toBe(draftA);
    expect(useComposerStore.getState().draft).toBe("");
  });
});

describe("Composer draft context follows project-scoped draft identity", () => {
  it("restores text, attachment, model and approval policy together", async () => {
    setProject("prj_a", "autonomous");
    const user = userEvent.setup();
    const draftA = startDraft("prj_a");
    const view = renderComposer();
    expect(await screen.findByRole("button", { name: "审批策略：完全自主" })).toBeVisible();
    await choosePolicy(user, "标准审批");
    await chooseModel(user, "GLM-5.3", "DeepSeek Flash");
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "项目 A 的文字");
    addFile(new File(["a"], "a.txt", { type: "text/plain" }));
    expect(await screen.findByText("a.txt")).toBeVisible();

    const draftB = startDraft("prj_b");
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    expect(screen.queryByText("a.txt")).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "项目 B 的文字");
    addFile(new File(["b"], "b.txt", { type: "text/plain" }));
    expect(await screen.findByText("b.txt")).toBeVisible();

    expect(startDraft("prj_a")).toBe(draftA);
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("项目 A 的文字");
    expect(screen.getByText("a.txt")).toBeVisible();
    expect(screen.queryByText("b.txt")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();
    expect(screen.getByRole("button", { name: /模型与思考：DeepSeek Flash/ })).toBeVisible();
    expect(useComposerStore.getState().draftPolicies[draftA]).toBe("standard");
    expect(useNavigationStore.getState().draftSessions).toMatchObject({
      "project:prj_a": { id: draftA, projectId: "prj_a", selection: deepseek },
      "project:prj_b": { id: draftB, projectId: "prj_b" },
    });
    view.unmount();
  });

  it("clears the completed draft and never restores already-sent content", async () => {
    const user = userEvent.setup();
    const draftA = startDraft("prj_a");
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await choosePolicy(user, "严格审批");
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "已经发送");
    addFile(new File(["done"], "done.txt", { type: "text/plain" }));
    await screen.findByText("done.txt");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalled());
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    expect(newDraftIds("prj_a")).toEqual([]);
    expect(useComposerStore.getState().drafts[draftA]).toBeUndefined();
    expect(useComposerStore.getState().trays[draftA]).toBeUndefined();
    expect(useComposerStore.getState().draftPolicies[draftA]).toBeUndefined();
    expect(api.updateSession).toHaveBeenCalledWith(
      "ses_new",
      expect.objectContaining({ approvalPolicyId: "strict" }),
    );

    const nextDraft = startDraft("prj_a");
    expect(nextDraft).not.toBe(draftA);
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
    expect(screen.queryByText("done.txt")).not.toBeInTheDocument();
  });

  it("keeps text and allows retry when creating the draft session fails", async () => {
    const user = userEvent.setup();
    const draftA = startDraft("prj_a");
    api.createSession.mockRejectedValueOnce(new Error("offline"));
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "不要丢失");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() =>
      expect(useTimelineStore.getState().items.some((item) => item.kind === "error")).toBe(true),
    );
    expect(textarea).toHaveValue("不要丢失");
    expect(useNavigationStore.getState().sessionId).toBe(draftA);
    expect(useNavigationStore.getState().draftSession?.id).toBe(draftA);

    api.createSession.mockResolvedValueOnce({ ...session("ses_new"), projectId: "prj_a" });
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    expect(useTimelineStore.getState().items.some((item) => item.kind === "message")).toBe(false);
  });

  it("keeps text and attachments when a draft send fails and clears them after retry succeeds", async () => {
    const user = userEvent.setup();
    const draftA = startDraft("prj_a");
    api.uploadAttachments.mockRejectedValueOnce(new Error("upload offline"));
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    const textarea = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(textarea, "带附件重试");
    addFile(new File(["retry"], "retry.txt", { type: "text/plain" }));
    await screen.findByText("retry.txt");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() =>
      expect(useTimelineStore.getState().items.some((item) => item.kind === "error")).toBe(true),
    );
    expect(textarea).toHaveValue("带附件重试");
    expect(screen.getByText("retry.txt")).toBeVisible();
    expect(useNavigationStore.getState().sessionId).toBe(draftA);
    expect(useComposerStore.getState().trays[draftA]).toHaveLength(1);

    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(useNavigationStore.getState().sessionId).toBe("ses_new"));
    expect(useComposerStore.getState().trays[draftA]).toBeUndefined();
    expect(useComposerStore.getState().drafts[draftA]).toBeUndefined();
  });

  it("keeps the draft intact while an attachment upload/transcription finishes after switching projects", async () => {
    const sessionA = { ...session("ses_a", "prj_a") };
    sessions.set("ses_a", sessionA);
    let releaseUpload: ((value: unknown) => void) | undefined;
    let releaseTranscription: ((value: unknown) => void) | undefined;
    api.uploadAttachment.mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseUpload = resolve;
        }) as never,
    );
    api.transcribeAttachment.mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseTranscription = resolve;
        }) as never,
    );
    selectSession("ses_a", "prj_a");
    renderComposer();
    addFile(new File(["img"], "shot.png", { type: "image/png" }));
    await screen.findByText("shot.png");

    const draftB = startDraft("prj_b");
    act(() =>
      releaseUpload?.({
        attachment: { ...attachment("shot.png", "image/png"), method: "none" },
        deduplicated: false,
      }),
    );
    await waitFor(() => expect(api.transcribeAttachment).toHaveBeenCalledTimes(1));
    expect(useComposerStore.getState().trays[draftB]).toBeUndefined();

    act(() =>
      releaseTranscription?.({
        ...attachment("shot.png", "image/png"),
        method: "ocr",
      }),
    );
    await waitFor(() =>
      expect(useComposerStore.getState().trays.ses_a?.[0]?.attachment?.method).toBe("ocr"),
    );
    expect(useComposerStore.getState().trays[draftB]).toBeUndefined();
    expect(useNavigationStore.getState().sessionId).toBe(draftB);
    expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("");
  });

  it("prunes drafts and composer memory when a project is removed", () => {
    const draftA = startDraft("prj_a");
    useComposerStore.getState().setDraft("项目 A 将被移除");
    useComposerStore.getState().setDraftPolicy(draftA, "strict");
    useComposerStore.setState({
      trays: { [draftA]: [{ key: "a", file: new File(["x"], "a.txt"), status: "ready" }] },
    });
    act(() => {
      useNavigationStore.getState().reconcileWorkspace(["prj_b"], []);
      syncTimeline();
    });
    expect(newDraftIds("prj_a")).toEqual([]);
    expect(useNavigationStore.getState().projectId).toBeNull();
    expect(useNavigationStore.getState().sessionId).toMatch(/^draft_/);
    expect(useComposerStore.getState().drafts[draftA]).toBeUndefined();
    expect(useComposerStore.getState().trays[draftA]).toBeUndefined();
    expect(useComposerStore.getState().draftPolicies[draftA]).toBeUndefined();
  });
});
