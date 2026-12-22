import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
}));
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

function session(id: string): ApiSessionDetail {
  return {
    id,
    projectId: null,
    workspacePath: "/workspace",
    title: "会话",
    status: "active",
    modelProfileId: null,
    approvalPolicyId: "standard",
    createdAt: 1,
    updatedAt: 1,
    lastActivityAt: 1,
    activeTurn: null,
    ...deepseek,
  };
}

const sessions = new Map<string, ApiSessionDetail>();

beforeEach(() => {
  vi.resetAllMocks();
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
  useComposerStore.setState({
    draft: "",
    drafts: {},
    trays: {},
    draftPolicies: {},
    transcribing: {},
  });
  useNavigationStore.setState({ draftSession: null, draftSessions: {} });
  useNavigationStore.getState().selectSession("ses_a", null);
  useTimelineStore.setState({
    sessionId: "ses_a",
    items: [],
    turn: turnState(),
  });
  api.listModelCatalog.mockResolvedValue({
    ...deepseekGroup,
    groups: [deepseekGroup, glmGroup],
    defaultSelection: glm,
  });
  api.getProject.mockResolvedValue({
    id: "prj_default",
    kind: "default",
    name: "默认工作区",
    rootPath: "/workspace",
    realPath: "/workspace",
    settings: {
      defaultModelProfileId: null,
      defaultApprovalPolicyId: "standard",
      instructions: "",
      ignore: [],
      memory: { enabled: true, globalEnabled: true },
    },
    gitDetected: false,
    sortOrder: 0,
    createdAt: 0,
    updatedAt: 0,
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
});

function renderComposer() {
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Composer />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

async function selectModel(
  user: ReturnType<typeof userEvent.setup>,
  current: string,
  next: string,
) {
  await user.click(
    await screen.findByRole("button", { name: new RegExp(`模型与思考：${current}`) }),
  );
  await user.click(screen.getByRole("button", { name: `模型：${current}` }));
  await user.click(screen.getByRole("button", { name: new RegExp(next) }));
}

it("saves the model without sending and restores it after changing sessions", async () => {
  const user = userEvent.setup();
  renderComposer();
  await selectModel(user, "DeepSeek Flash", "GLM-5.3");
  await waitFor(() =>
    expect(api.updateSession).toHaveBeenCalledWith("ses_a", { ...glm, thinking: "off" }),
  );
  act(() => useNavigationStore.getState().selectSession("ses_b", null));
  await screen.findByRole("button", { name: /模型与思考：DeepSeek Flash/ });
  act(() => useNavigationStore.getState().selectSession("ses_a", null));
  expect(screen.getByRole("button", { name: /模型与思考：GLM-5.3/ })).toBeVisible();
  expect(api.createTurn).not.toHaveBeenCalled();
});

it("keeps the saved model and displays an error if saving fails", async () => {
  api.updateSession.mockRejectedValueOnce(new Error("request failed"));
  const user = userEvent.setup();
  renderComposer();
  await selectModel(user, "DeepSeek Flash", "GLM-5.3");
  expect(await screen.findByRole("alert")).toHaveTextContent("模型选择保存失败");
  expect(screen.getByRole("button", { name: /模型与思考：DeepSeek Flash/ })).toBeVisible();
});

it("uses the global default for a draft and for its first turn", async () => {
  const user = userEvent.setup();
  useNavigationStore.getState().startDraft(null);
  useTimelineStore.setState({ sessionId: useNavigationStore.getState().sessionId });
  api.createSession.mockResolvedValue({ ...session("ses_new"), ...glm });
  api.createTurn.mockResolvedValue({ turnId: "turn_1" });
  renderComposer();

  expect(await screen.findByRole("button", { name: /模型与思考：GLM-5.3/ })).toBeVisible();
  await user.type(screen.getByRole("textbox", { name: "对话输入" }), "第一条消息");
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() =>
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_new",
      { input: "第一条消息", ...glm },
      expect.any(String),
    ),
  );
  expect(api.updateSession).toHaveBeenCalledWith("ses_new", {
    ...glm,
    approvalPolicyId: undefined,
  });
});

it("shows the project's remembered policy on a draft without sending an implicit override", async () => {
  const user = userEvent.setup();
  api.getProject.mockResolvedValue({
    id: "prj_policy",
    name: "policy",
    rootPath: "/workspace/policy",
    realPath: "/workspace/policy",
    settings: {
      defaultModelProfileId: null,
      defaultApprovalPolicyId: "readonly",
      instructions: "",
      ignore: [],
      memory: { enabled: true, globalEnabled: true },
    },
    gitDetected: false,
    sortOrder: 1,
    createdAt: 1,
    updatedAt: 1,
  });
  useNavigationStore.getState().startDraft("prj_policy");
  useTimelineStore.setState({ sessionId: useNavigationStore.getState().sessionId });
  api.createSession.mockResolvedValue({
    ...session("ses_new"),
    projectId: "prj_policy",
    ...glm,
  });
  api.createTurn.mockResolvedValue({ turnId: "turn_1" });
  renderComposer();

  expect(await screen.findByRole("button", { name: "审批策略：只读" })).toBeVisible();
  await user.type(screen.getByRole("textbox", { name: "对话输入" }), "第一条消息");
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() => expect(api.createTurn).toHaveBeenCalled());
  expect(api.updateSession).toHaveBeenCalledWith("ses_new", {
    ...glm,
    approvalPolicyId: undefined,
  });
});

it("uses the draft model and approval overrides for the first turn", async () => {
  const user = userEvent.setup();
  useNavigationStore.getState().startDraft(null);
  useTimelineStore.setState({ sessionId: useNavigationStore.getState().sessionId });
  api.createSession.mockResolvedValue({ ...session("ses_new"), ...glm });
  api.createTurn.mockResolvedValue({ turnId: "turn_1" });
  renderComposer();

  await selectModel(user, "GLM-5.3", "DeepSeek Flash");
  await user.click(screen.getByRole("button", { name: "审批策略：标准审批" }));
  await user.click(screen.getByRole("menuitemradio", { name: /只读/ }));
  expect(api.updateSession).not.toHaveBeenCalled();
  await user.type(screen.getByRole("textbox", { name: "对话输入" }), "首条改选消息");
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() =>
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_new",
      { input: "首条改选消息", ...deepseek },
      expect.any(String),
    ),
  );
  expect(api.updateSession).toHaveBeenCalledWith("ses_new", {
    ...deepseek,
    approvalPolicyId: "readonly",
  });
});

describe("draft approval policy keeps explicit choices distinct from the inherited default", () => {
  const policyLabels = {
    standard: "标准审批",
    strict: "严格审批",
    readonly: "只读",
    autonomous: "完全自主",
  } as const;

  function setProjectPolicy(policy: keyof typeof policyLabels) {
    api.getProject.mockResolvedValue({
      id: "prj_policy",
      name: "policy",
      rootPath: "/workspace/policy",
      realPath: "/workspace/policy",
      settings: {
        defaultModelProfileId: null,
        defaultApprovalPolicyId: policy,
        instructions: "",
        ignore: [],
        memory: { enabled: true, globalEnabled: true },
      },
      gitDetected: false,
      sortOrder: 1,
      createdAt: 1,
      updatedAt: 1,
    });
  }

  async function setupDraft(defaultPolicy: keyof typeof policyLabels) {
    setProjectPolicy(defaultPolicy);
    useNavigationStore.getState().startDraft("prj_policy");
    const draftId = useNavigationStore.getState().sessionId;
    useTimelineStore.setState({ sessionId: draftId, items: [], turn: turnState() });
    api.createSession.mockResolvedValue({
      ...session("ses_new"),
      projectId: "prj_policy",
      ...glm,
      approvalPolicyId: defaultPolicy,
    });
    api.createTurn.mockResolvedValue({ turnId: "turn_1" });
    return draftId;
  }

  async function choosePolicy(
    user: ReturnType<typeof userEvent.setup>,
    label: keyof typeof policyLabels,
  ) {
    await user.click(screen.getByRole("button", { name: /审批策略：/ }));
    await user.click(screen.getByRole("menuitemradio", { name: new RegExp(policyLabels[label]) }));
  }

  async function sendDraft(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole("textbox", { name: "对话输入" }), "第一条消息");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(api.createTurn).toHaveBeenCalled());
  }

  it.each([
    ["autonomous", "standard"],
    ["strict", "standard"],
    ["readonly", "standard"],
    ["standard", "strict"],
    ["standard", "readonly"],
  ] as const)("default %s → explicit %s is shown, stored and sent", async (defaultPolicy, next) => {
    const user = userEvent.setup();
    const draftId = await setupDraft(defaultPolicy);
    renderComposer();
    expect(
      await screen.findByRole("button", { name: `审批策略：${policyLabels[defaultPolicy]}` }),
    ).toBeVisible();
    await choosePolicy(user, next);
    expect(screen.getByRole("button", { name: `审批策略：${policyLabels[next]}` })).toBeVisible();
    expect(useComposerStore.getState().draftPolicies[draftId]).toBe(next);
    await sendDraft(user);
    expect(api.updateSession).toHaveBeenCalledWith("ses_new", {
      ...glm,
      approvalPolicyId: next,
    });
    expect(api.createSession).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "prj_policy" }),
    );
    expect(api.createTurn).toHaveBeenCalledWith(
      "ses_new",
      { input: "第一条消息", ...glm },
      expect.any(String),
    );
  });

  it("default standard → confirm autonomous stores and sends autonomous", async () => {
    const user = userEvent.setup();
    const draftId = await setupDraft("standard");
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.click(screen.getByRole("button", { name: "审批策略：标准审批" }));
    await user.click(screen.getByRole("menuitemradio", { name: /完全自主/ }));
    const dialog = await screen.findByRole("dialog", { name: "启用完全自主？" });
    await user.click(within(dialog).getByRole("button", { name: "确认启用" }));
    expect(screen.getByRole("button", { name: "审批策略：完全自主" })).toBeVisible();
    expect(useComposerStore.getState().draftPolicies[draftId]).toBe("autonomous");
    await sendDraft(user);
    expect(api.updateSession).toHaveBeenCalledWith("ses_new", {
      ...glm,
      approvalPolicyId: "autonomous",
    });
  });

  it("default standard → cancel autonomous keeps inherited default", async () => {
    const user = userEvent.setup();
    const draftId = await setupDraft("standard");
    renderComposer();
    await screen.findByRole("button", { name: "审批策略：标准审批" });
    await user.click(screen.getByRole("button", { name: "审批策略：标准审批" }));
    await user.click(screen.getByRole("menuitemradio", { name: /完全自主/ }));
    const dialog = await screen.findByRole("dialog", { name: "启用完全自主？" });
    await user.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(screen.getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();
    expect(useComposerStore.getState().draftPolicies[draftId]).toBeUndefined();
    await sendDraft(user);
    expect(api.updateSession).toHaveBeenCalledWith("ses_new", {
      ...glm,
      approvalPolicyId: undefined,
    });
  });

  it("without an explicit choice inherits the project default", async () => {
    const user = userEvent.setup();
    const draftId = await setupDraft("readonly");
    renderComposer();
    expect(await screen.findByRole("button", { name: "审批策略：只读" })).toBeVisible();
    expect(useComposerStore.getState().draftPolicies[draftId]).toBeUndefined();
    await sendDraft(user);
    expect(api.updateSession).toHaveBeenCalledWith("ses_new", {
      ...glm,
      approvalPolicyId: undefined,
    });
  });

  it("explicit standard survives leaving and returning to the draft", async () => {
    const user = userEvent.setup();
    const draftId = await setupDraft("autonomous");
    const view = renderComposer();
    expect(await screen.findByRole("button", { name: "审批策略：完全自主" })).toBeVisible();
    await choosePolicy(user, "standard");
    expect(screen.getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();
    view.unmount();

    renderComposer();
    expect(screen.getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();
    expect(useComposerStore.getState().draftPolicies[draftId]).toBe("standard");
  });
});

it("persists thinking during an active turn and waits for saving before another send", async () => {
  const user = userEvent.setup();
  sessions.set("ses_a", { ...session("ses_a"), ...glm });
  useTimelineStore.setState({ turn: turnState("running", "turn_running", 1) });
  let finishSave: (value: ApiSessionDetail) => void = () => {};
  api.updateSession.mockImplementationOnce(
    () =>
      new Promise<ApiSessionDetail>((resolve) => {
        finishSave = resolve;
      }),
  );
  renderComposer();

  await user.click(await screen.findByRole("button", { name: "模型与思考：GLM-5.3 · 开启" }));
  await user.click(screen.getByRole("button", { name: "思考强度：开启" }));
  await user.click(screen.getByRole("button", { name: "关闭" }));
  expect(api.updateSession).toHaveBeenCalledWith("ses_a", { ...glm, thinking: "off" });
  expect(api.createTurn).not.toHaveBeenCalled();
  expect(useTimelineStore.getState().turn.id).toBe("turn_running");

  act(() => useTimelineStore.setState({ turn: turnState() }));
  await user.type(screen.getByRole("textbox", { name: "对话输入" }), "下一轮");
  expect(screen.getByRole("button", { name: "发送消息" })).toBeDisabled();
  await act(async () => finishSave({ ...session("ses_a"), ...glm, thinking: "off" }));
  expect(await screen.findByRole("button", { name: "模型与思考：GLM-5.3 · 关闭" })).toBeVisible();
  await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
});

it("saves approval policy without sending and restores it after a reload", async () => {
  const user = userEvent.setup();
  const view = renderComposer();
  await user.click(await screen.findByRole("button", { name: "审批策略：标准审批" }));
  await user.click(screen.getByRole("menuitemradio", { name: /严格审批/ }));
  await waitFor(() =>
    expect(api.updateSession).toHaveBeenCalledWith("ses_a", { approvalPolicyId: "strict" }),
  );
  expect(api.createTurn).not.toHaveBeenCalled();
  view.unmount();
  queryClient.clear();

  renderComposer();
  expect(await screen.findByRole("button", { name: "审批策略：严格审批" })).toBeVisible();
  act(() => useNavigationStore.getState().selectSession("ses_b", null));
  expect(await screen.findByRole("button", { name: "审批策略：标准审批" })).toBeVisible();
});

it("keeps the session token row visible in a real session", async () => {
  api.getSessionUsage.mockResolvedValue({
    sessionId: "ses_a",
    inputTokens: 1_000,
    outputTokens: 200,
    totalTokens: 1_200,
    cacheReadTokens: null,
    noCacheTokens: null,
    cache: { hitRate: null, readTokens: 0, missTokens: 0, knownRequests: 0, unknownRequests: 0 },
    turns: 1,
    missingTurns: 0,
    partial: false,
    updatedAt: 1,
  });
  renderComposer();
  expect(await screen.findByText("1.2k tokens")).toBeVisible();
});

it("does not show an Agent Profile switch in the composer", async () => {
  renderComposer();
  await screen.findByRole("button", { name: "发送消息" });
  expect(screen.queryByRole("button", { name: /Agent Profile/ })).toBeNull();
});

it("uses the session's stored approval policy when sending", async () => {
  const user = userEvent.setup();
  sessions.set("ses_a", { ...session("ses_a"), approvalPolicyId: "readonly" });
  api.createTurn.mockResolvedValue({ turnId: "turn_1" });
  renderComposer();
  await user.type(screen.getByRole("textbox", { name: "对话输入" }), "只读检查");
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() => expect(api.createTurn).toHaveBeenCalled());
  expect(api.updateSession).not.toHaveBeenCalled();
  expect(sessions.get("ses_a")?.approvalPolicyId).toBe("readonly");
});

it("keeps the saved approval policy on a failed change", async () => {
  const user = userEvent.setup();
  sessions.set("ses_a", { ...session("ses_a"), approvalPolicyId: "strict" });
  api.updateSession.mockRejectedValueOnce(new Error("request failed"));
  renderComposer();
  await user.click(await screen.findByRole("button", { name: "审批策略：严格审批" }));
  await user.click(screen.getByRole("menuitemradio", { name: /只读/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent("审批策略保存失败");
  expect(screen.getByRole("button", { name: "审批策略：严格审批" })).toBeEnabled();
});

it("discards an open autonomous confirmation when changing sessions", async () => {
  const user = userEvent.setup();
  renderComposer();
  await user.click(await screen.findByRole("button", { name: "审批策略：标准审批" }));
  await user.click(screen.getByRole("menuitemradio", { name: /完全自主/ }));
  expect(await screen.findByRole("dialog", { name: "启用完全自主？" })).toBeVisible();
  act(() => useNavigationStore.getState().selectSession("ses_b", null));
  act(() => useNavigationStore.getState().selectSession("ses_a", null));
  expect(screen.queryByRole("dialog", { name: "启用完全自主？" })).toBeNull();
  expect(api.updateSession).not.toHaveBeenCalled();
});

it("writes autonomous only after confirmation and restores it as a session setting", async () => {
  const user = userEvent.setup();
  const view = renderComposer();
  await user.click(await screen.findByRole("button", { name: "审批策略：标准审批" }));
  await user.click(screen.getByRole("menuitemradio", { name: /完全自主/ }));
  expect(api.updateSession).not.toHaveBeenCalled();
  await user.click(await screen.findByRole("button", { name: "确认启用" }));
  await waitFor(() =>
    expect(api.updateSession).toHaveBeenCalledWith("ses_a", { approvalPolicyId: "autonomous" }),
  );
  expect(await screen.findByRole("button", { name: "审批策略：完全自主" })).toBeVisible();
  view.unmount();
  queryClient.clear();
  renderComposer();
  expect(await screen.findByRole("button", { name: "审批策略：完全自主" })).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "启用完全自主？" })).toBeNull();
});

it("binds an identical model to the Key selected inside the picker", async () => {
  const secondKey = {
    ...deepseekGroup,
    credentialProfileId: "cred_other",
    credentialLabel: "另一把 Key",
    billing: "subscription",
  };
  api.listModelCatalog.mockResolvedValue({
    ...deepseekGroup,
    groups: [deepseekGroup, secondKey],
    defaultSelection: deepseek,
  });
  const user = userEvent.setup();
  renderComposer();
  const trigger = await screen.findByRole("button", { name: "模型与思考：DeepSeek Flash" });
  expect(trigger).not.toHaveTextContent("Key");
  await user.click(trigger);
  await user.click(screen.getByRole("button", { name: "模型：DeepSeek Flash" }));
  const options = screen.getByRole("list", { name: /另一把 Key/ });
  await user.click(within(options).getByRole("button", { name: "DeepSeek Flash" }));
  await waitFor(() =>
    expect(api.updateSession).toHaveBeenCalledWith("ses_a", {
      ...deepseek,
      credentialProfileId: "cred_other",
    }),
  );
  expect(api.createTurn).not.toHaveBeenCalled();
});
