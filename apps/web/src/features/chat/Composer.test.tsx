import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryClient, useSessionDetail, useWebSearchSettings } from "@/lib/queries";
import { updateSession } from "@/lib/workspaceApi";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";

vi.mock("@/lib/env", () => ({ USE_MOCKS: true }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  updateSession: vi.fn(),
}));
vi.mock("@/lib/queries", async (importOriginal) => {
  const deepseekGroup = {
    provider: "deepseek",
    billing: "usage",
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
        capabilities: { inputModalities: ["text", "image"], tools: true },
        thinking: {
          supported: true,
          levels: [
            { id: "low", label: "低" },
            { id: "medium", label: "中" },
            { id: "high", label: "高" },
          ],
        },
        default: true,
      },
      {
        id: "deepseek-chat",
        label: "DeepSeek Chat",
        contextWindow: 128000,
        thinking: { supported: false, levels: [] },
        default: false,
      },
    ],
  };
  const glmGroup = {
    provider: "glm",
    billing: "subscription",
    credentialProfileId: "cred_glm",
    credentialLabel: "GLM Key",
    syncedAt: 1,
    stale: false,
    lastRefreshError: null,
    models: [
      {
        id: "glm-4.6",
        label: "GLM-4.6",
        contextWindow: 200000,
        thinking: { supported: true, mode: "toggle", levels: [] },
        default: true,
      },
    ],
  };

  return {
    ...(await importOriginal<typeof import("@/lib/queries")>()),
    useSnapshot: () => ({
      data: {
        projects: [],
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
    useSessionDetail: vi.fn(() => null),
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
    useModelCatalog: () => ({
      catalog: { ...deepseekGroup, groups: [deepseekGroup, glmGroup] },
      isPending: false,
      error: null,
      refetch: async () => undefined,
    }),
  };
});
const originalMatchMedia = window.matchMedia;

function mockMobileViewport(mobile: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: mobile && query.includes("max-width: 899px"),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

beforeEach(() => {
  mockMobileViewport(false);
  vi.mocked(useSessionDetail).mockReturnValue(null);
  vi.mocked(useWebSearchSettings).mockReturnValue({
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
  });
  useComposerStore.setState({
    draft: "任务",
    drafts: {},
    trays: {},
    draftPolicies: {},
    transcribing: {},
  });
  useNavigationStore.setState({ sessionId: "test" });
  useTimelineStore.setState({
    items: [],
    turn: turnState(),
    modelUsage: {
      "deepseek-flash": { inputTokens: 32_000, contextWindow: 128_000, updatedAt: 1 },
    },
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

function optionsTrigger() {
  return screen.getByRole("button", { name: "消息选项" });
}

async function openMessageOptions(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "消息选项" }));
  return screen.findByRole("dialog", { name: "消息选项" });
}

async function openApprovalPolicies(user: ReturnType<typeof userEvent.setup>) {
  const dialog = await openMessageOptions(user);
  await user.click(within(dialog).getByRole("button", { name: /^审批策略/ }));
  return { dialog, menu: within(dialog).getByRole("menu", { name: "审批策略" }) };
}

it("keeps only the plus and model controls on the left of the composer toolbar", () => {
  renderComposer();
  const input = screen.getByRole("textbox", { name: "对话输入" });
  const surface = input.closest('[data-testid="composer-surface"]');
  if (!(surface instanceof HTMLElement)) throw new Error("missing composer surface");
  expect(within(surface).queryByRole("button", { name: /审批策略：/ })).toBeNull();
  expect(within(surface).queryByRole("button", { name: /联网搜索/ })).toBeNull();
  expect(within(surface).getByRole("button", { name: "消息选项" })).toBeVisible();
  expect(within(surface).getByRole("button", { name: /模型与思考：/ })).toBeVisible();
});

it("does not render token statistics under the composer", () => {
  renderComposer();
  expect(screen.queryByRole("status", { name: "会话用量" })).toBeNull();
  expect(screen.queryByRole("progressbar", { name: "上下文用量" })).toBeNull();
  expect(screen.queryByText(/tokens/)).toBeNull();
});

it("offers upload, web search and approval policies from the plus options panel", async () => {
  const user = userEvent.setup();
  renderComposer();
  const fileInput = document.querySelector('input[type="file"]');
  if (!(fileInput instanceof HTMLInputElement)) throw new Error("missing file input");
  const opened = vi.fn();
  fileInput.addEventListener("click", opened);

  const dialog = await openMessageOptions(user);
  expect(opened).not.toHaveBeenCalled();
  expect(within(dialog).getByRole("button", { name: "上传文件" })).toBeEnabled();
  expect(within(dialog).getByRole("switch", { name: "联网搜索" })).toBeDisabled();
  expect(within(dialog).getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();

  await user.click(within(dialog).getByRole("button", { name: "上传文件" }));
  expect(opened).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog", { name: "消息选项" })).toBeNull();
});

it("offers all approval policies with a selected state and restores focus on back and Escape", async () => {
  const user = userEvent.setup();
  renderComposer();
  const trigger = optionsTrigger();
  const { menu } = await openApprovalPolicies(user);
  const options = within(menu).getAllByRole("menuitemradio");
  expect(options).toEqual([
    within(menu).getByRole("menuitemradio", { name: /^只读/ }),
    within(menu).getByRole("menuitemradio", { name: /^严格审批/ }),
    within(menu).getByRole("menuitemradio", { name: /^标准审批/ }),
    within(menu).getByRole("menuitemradio", { name: /^完全自主/ }),
  ]);
  expect(within(menu).queryByText(/上下文/)).toBeNull();
  expect(within(menu).getByRole("menuitemradio", { name: /^标准审批/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  expect(within(menu).getByRole("menuitemradio", { name: /^标准审批/ })).toHaveAttribute(
    "data-selected",
    "true",
  );
  await user.click(screen.getByRole("button", { name: "返回" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "审批策略：标准审批" })).toHaveFocus(),
  );
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog", { name: "消息选项" })).toBeNull();
  expect(trigger).toHaveFocus();
  expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("任务");
});

it("reflects the saved approval policy selection after reopening the options panel", async () => {
  const user = userEvent.setup();
  renderComposer();
  const { menu } = await openApprovalPolicies(user);
  await user.click(within(menu).getByRole("menuitemradio", { name: /^严格审批/ }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "消息选项" })).toBeNull());
  const dialog = await openMessageOptions(user);
  await user.click(within(dialog).getByRole("button", { name: "审批策略：严格审批" }));
  expect(within(dialog).getByRole("menuitemradio", { name: /^严格审批/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

it("returns focus to the composer after stopping when the stop button had focus", () => {
  const stop = vi.fn();
  useTimelineStore.setState({ turn: turnState("running", "turn_stop", 1), stop });
  renderComposer();
  const stopButton = screen.getByRole("button", { name: "停止执行" });
  stopButton.focus();
  expect(stopButton).toHaveFocus();
  fireEvent.click(stopButton);
  expect(stop).toHaveBeenCalledTimes(1);
  act(() => useTimelineStore.setState({ turn: turnState() }));
  expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveFocus();
});

it("requires risk confirmation before switching to autonomous, with cancellation preserving policy", async () => {
  const user = userEvent.setup();
  renderComposer();
  const { menu } = await openApprovalPolicies(user);
  await user.click(within(menu).getByRole("menuitemradio", { name: /^完全自主/ }));
  const dialog = await screen.findByRole("alertdialog", { name: "启用完全自主？" });
  expect(dialog).toHaveTextContent("程序以本机账户权限运行，可访问项目外文件和网络。");
  await user.click(within(dialog).getByRole("button", { name: "取消" }));
  const reopened = await openMessageOptions(user);
  expect(within(reopened).getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();
  await user.click(within(reopened).getByRole("button", { name: /^审批策略/ }));
  expect(within(reopened).getByRole("menuitemradio", { name: /^标准审批/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await user.click(within(reopened).getByRole("menuitemradio", { name: /^完全自主/ }));
  await user.click(await screen.findByRole("button", { name: "确认启用" }));
  const confirmed = await openMessageOptions(user);
  expect(within(confirmed).getByRole("button", { name: "审批策略：完全自主" })).toBeVisible();
});

it("opens separate model and thinking submenus with small Key headings", async () => {
  const user = userEvent.setup();
  renderComposer();
  const trigger = screen.getByRole("button", { name: "模型与思考：DeepSeek Flash · 中" });
  expect(trigger).not.toHaveTextContent("DeepSeek Key");
  await user.click(trigger);
  const popover = () => within(screen.getByRole("dialog", { name: "模型与思考" }));
  expect(popover().getAllByRole("button")).toEqual([
    popover().getByRole("button", { name: "模型：DeepSeek Flash" }),
    popover().getByRole("button", { name: "思考强度：中" }),
  ]);
  await user.click(popover().getByRole("button", { name: "思考强度：中" }));
  await user.click(popover().getByRole("button", { name: "高" }));
  expect(trigger).toHaveAccessibleName("模型与思考：DeepSeek Flash · 高");

  await user.click(trigger);
  await user.click(popover().getByRole("button", { name: "模型：DeepSeek Flash" }));
  expect(popover().getByRole("list", { name: "GLM Key" })).toBeVisible();
  expect(popover().queryByRole("button", { name: /GLM Key/ })).toBeNull();
  expect(popover().getByRole("button", { name: "DeepSeek Flash" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await user.click(popover().getByRole("button", { name: "GLM-4.6" }));
  const switchNotice = screen.getByText("已切换到 GLM-4.6");
  expect(switchNotice).toBeVisible();
  expect(switchNotice).toHaveClass("absolute", "bottom-full");

  await user.click(trigger);
  await user.click(popover().getByRole("button", { name: "思考强度：开启" }));
  await user.click(popover().getByRole("button", { name: /^关闭$/ }));
  expect(trigger).toHaveAccessibleName("模型与思考：GLM-4.6 · 关闭");

  await user.click(trigger);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
  expect(trigger).toHaveFocus();

  await user.click(trigger);
  await user.click(popover().getByRole("button", { name: "模型：GLM-4.6" }));
  await user.click(popover().getByRole("button", { name: "DeepSeek Chat" }));
  expect(screen.getByText("已切换到 DeepSeek Chat")).toBeVisible();
  expect(trigger).toHaveAccessibleName("模型与思考：DeepSeek Chat");
  expect(trigger).not.toHaveTextContent(/Key|不支持/);
  // DeepSeek Chat has no recorded request here: no row instead of a 0% ring.
  expect(screen.queryByRole("progressbar", { name: "上下文用量" })).toBeNull();
});
it("toggles web search from the options panel with its state and saved patch", async () => {
  vi.mocked(useSessionDetail).mockReturnValue({
    id: "test",
    webSearchEnabled: false,
    approvalPolicyId: "standard",
    agentProfile: "coding",
  } as never);
  vi.mocked(useWebSearchSettings).mockReturnValue({
    data: {
      activeConnectionId: "wsc_1",
      maxResults: 5,
      maxSearchesPerTurn: 6,
      maxFetchesPerTurn: 4,
      connections: [
        {
          id: "wsc_1",
          provider: "deepseek",
          label: "DeepSeek 搜索",
          region: null,
          endpoint: "https://api.deepseek.com",
          maskedKey: "••••••",
          createdAt: 1,
        },
      ],
    },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  });
  vi.mocked(updateSession).mockResolvedValue({ webSearchEnabled: true } as never);
  const user = userEvent.setup();
  renderComposer();

  const dialog = await openMessageOptions(user);
  const search = within(dialog).getByRole("switch", { name: "联网搜索" });
  expect(search).toHaveAttribute("aria-checked", "false");
  await user.click(search);
  await waitFor(() =>
    expect(updateSession).toHaveBeenCalledWith("test", { webSearchEnabled: true }),
  );
  // Toggling keeps the panel open so the new state stays reviewable.
  expect(screen.getByRole("dialog", { name: "消息选项" })).toBeVisible();
});

it("disables the web search switch and explains why when no key is configured", async () => {
  const user = userEvent.setup();
  renderComposer();

  const dialog = await openMessageOptions(user);
  const search = within(dialog).getByRole("switch", { name: "联网搜索" });
  expect(search).toBeDisabled();
  expect(search).toHaveAttribute("aria-checked", "false");
  expect(search).toHaveAccessibleDescription(/未配置/);
  expect(updateSession).not.toHaveBeenCalled();
});

it("presets web search on a draft session without calling the session API", async () => {
  vi.mocked(useWebSearchSettings).mockReturnValue({
    data: {
      activeConnectionId: "wsc_1",
      maxResults: 5,
      maxSearchesPerTurn: 6,
      maxFetchesPerTurn: 4,
      connections: [
        {
          id: "wsc_1",
          provider: "deepseek",
          label: "DeepSeek 搜索",
          region: null,
          endpoint: "https://api.deepseek.com",
          maskedKey: "••••••",
          createdAt: 1,
        },
      ],
    },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  });
  useNavigationStore.setState({ projectId: null, draftSession: null, sessionId: "" });
  useNavigationStore.getState().startDraft(null);
  useTimelineStore.setState({ sessionId: useNavigationStore.getState().sessionId });
  const user = userEvent.setup();
  renderComposer();

  const dialog = await openMessageOptions(user);
  const search = within(dialog).getByRole("switch", { name: "联网搜索" });
  expect(search).toBeEnabled();
  await user.click(search);

  expect(within(dialog).getByRole("switch", { name: "联网搜索" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  expect(useNavigationStore.getState().draftSession?.webSearchEnabled).toBe(true);
  expect(screen.getByText("已开启联网搜索")).toBeVisible();
  expect(updateSession).not.toHaveBeenCalled();
});

it("keeps configuration switchable while running but disables upload with the reason", async () => {
  vi.mocked(useSessionDetail).mockReturnValue({
    id: "test",
    webSearchEnabled: false,
    approvalPolicyId: "standard",
    agentProfile: "coding",
  } as never);
  vi.mocked(useWebSearchSettings).mockReturnValue({
    data: {
      activeConnectionId: "wsc_1",
      maxResults: 5,
      maxSearchesPerTurn: 6,
      maxFetchesPerTurn: 4,
      connections: [
        {
          id: "wsc_1",
          provider: "deepseek",
          label: "DeepSeek 搜索",
          region: null,
          endpoint: "https://api.deepseek.com",
          maskedKey: "••••••",
          createdAt: 1,
        },
      ],
    },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  });
  useTimelineStore.setState({ turn: turnState("running", "turn_running_cfg", 1) });
  const user = userEvent.setup();
  renderComposer();

  expect(optionsTrigger()).toBeEnabled();
  await user.click(optionsTrigger());
  const dialog = screen.getByRole("dialog", { name: "消息选项" });
  const upload = within(dialog).getByRole("button", { name: "上传文件" });
  expect(upload).toBeDisabled();
  expect(upload).toHaveAccessibleDescription("正在执行中，暂时不能添加附件。");
  const search = within(dialog).getByRole("switch", { name: "联网搜索" });
  expect(search).toBeEnabled();
  expect(within(dialog).getByRole("button", { name: "审批策略：标准审批" })).toBeEnabled();
  await user.click(within(dialog).getByRole("button", { name: "审批策略：标准审批" }));
  await user.click(within(dialog).getByRole("menuitemradio", { name: /^只读/ }));
  expect(useComposerStore.getState().draftPolicies.test).toBe("readonly");
  // The current turn keeps running; only the next-turn selection changed.
  expect(useTimelineStore.getState().turn.id).toBe("turn_running_cfg");
});

it("sends on Enter on desktop and only inserts a newline on mobile", async () => {
  const send = vi.fn(async () => undefined);
  useComposerStore.setState({ draft: "" });
  useTimelineStore.setState({ turn: turnState(), send });
  const user = userEvent.setup();
  const media = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("767px"),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  try {
    renderComposer();
    const input = screen.getByRole("textbox", { name: "对话输入" });
    await user.type(input, "移动换行");
    await user.keyboard("{Enter}");
    expect(send).not.toHaveBeenCalled();
    expect(input).toHaveValue("移动换行\n");
    await user.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(send).toHaveBeenCalledWith("移动换行"));
  } finally {
    window.matchMedia = media;
  }
});

it("returns focus to the plus trigger and keeps the draft when autonomous confirmation is cancelled", async () => {
  useComposerStore.setState({ draft: "保留草稿" });
  const user = userEvent.setup();
  renderComposer();
  const trigger = optionsTrigger();
  const input = screen.getByRole("textbox", { name: "对话输入" });
  expect(input).toHaveValue("保留草稿");

  const { menu } = await openApprovalPolicies(user);
  await user.click(within(menu).getByRole("menuitemradio", { name: /^完全自主/ }));
  const dialog = await screen.findByRole("alertdialog", { name: "启用完全自主？" });
  await user.click(within(dialog).getByRole("button", { name: "取消" }));
  await waitFor(() => expect(trigger).toHaveFocus());
  const reopened = await openMessageOptions(user);
  expect(within(reopened).getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();
  await user.keyboard("{Escape}");
  expect(input).toHaveValue("保留草稿");
  expect(updateSession).not.toHaveBeenCalled();
});

it("returns focus to the plus trigger after confirming autonomous", async () => {
  useComposerStore.setState({ draft: "保留草稿" });
  const user = userEvent.setup();
  renderComposer();
  const trigger = optionsTrigger();
  const { menu } = await openApprovalPolicies(user);
  await user.click(within(menu).getByRole("menuitemradio", { name: /^完全自主/ }));
  const dialog = await screen.findByRole("alertdialog", { name: "启用完全自主？" });
  await user.click(within(dialog).getByRole("button", { name: "确认启用" }));
  await waitFor(() => expect(trigger).toHaveFocus());
  const reopened = await openMessageOptions(user);
  expect(within(reopened).getByRole("button", { name: "审批策略：完全自主" })).toBeVisible();
  await user.keyboard("{Escape}");
  expect(screen.getByRole("textbox", { name: "对话输入" })).toHaveValue("保留草稿");
});

it("uses the shared mobile bottom sheet for message options with policy subview and risk confirmation", async () => {
  mockMobileViewport(true);
  useComposerStore.setState({ draft: "移动草稿" });
  const user = userEvent.setup();
  renderComposer();
  const input = screen.getByRole("textbox", { name: "对话输入" });
  const trigger = screen.getByRole("button", { name: "消息选项" });
  await user.click(trigger);
  const sheet = screen.getByRole("dialog", { name: "消息选项" });
  expect(sheet.className).toContain("bottom-0");
  expect(sheet.className).toContain("max-w-[520px]");
  expect(sheet.className).toContain("rounded-t-ds-sheet-mobile");
  expect(sheet.className).toContain("pb-[calc(var(--ds-safe-bottom)+16px)]");
  expect(within(sheet).getByRole("button", { name: "上传文件" })).toBeVisible();
  expect(within(sheet).getByRole("switch", { name: "联网搜索" })).toBeVisible();
  await user.click(within(sheet).getByRole("button", { name: "审批策略：标准审批" }));
  const menu = within(sheet).getByRole("menu", { name: "审批策略" });
  expect(within(menu).getAllByRole("menuitemradio")).toHaveLength(4);
  const selected = within(menu).getByRole("menuitemradio", { name: /标准审批/ });
  expect(selected).toHaveAttribute("aria-checked", "true");
  expect(selected).toHaveAttribute("data-selected", "true");
  expect(selected.className).toContain("min-h-[52px]");
  expect(selected.className).toContain("rounded-[14px]");
  expect(selected.className).toContain("bg-ds-selected");
  expect(within(selected).getByText("L0/L1 自动，L2 询问")).toBeVisible();
  expect(within(sheet).queryByText(/下一轮生效/)).toBeNull();
  expect(within(sheet).queryByText(/跳过逐次工具审批/)).toBeNull();

  await user.click(within(menu).getByRole("menuitemradio", { name: /严格审批/ }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "消息选项" })).toBeNull());
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(input).toHaveValue("移动草稿");

  await user.click(trigger);
  const reopened = screen.getByRole("dialog", { name: "消息选项" });
  expect(within(reopened).getByRole("button", { name: "审批策略：严格审批" })).toBeVisible();
  await user.click(within(reopened).getByRole("button", { name: "审批策略：严格审批" }));
  await user.click(within(reopened).getByRole("menuitemradio", { name: /完全自主/ }));
  const confirm = await screen.findByRole("alertdialog", { name: "启用完全自主？" });
  await user.click(within(confirm).getByRole("button", { name: "取消" }));
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(input).toHaveValue("移动草稿");
});

it("keeps the draft and returns focus when the mobile model sheet closes without a selection", async () => {
  mockMobileViewport(true);
  useComposerStore.setState({ draft: "保留草稿" });
  const user = userEvent.setup();
  renderComposer();
  const trigger = screen.getByRole("button", { name: "模型与思考：DeepSeek Flash · 中" });
  const input = screen.getByRole("textbox", { name: "对话输入" });
  await user.click(trigger);
  const sheet = screen.getByRole("dialog", { name: "模型与思考" });
  await user.click(within(sheet).getByRole("button", { name: "模型：DeepSeek Flash" }));
  await user.click(within(sheet).getByRole("button", { name: "返回" }));
  await waitFor(() =>
    expect(within(sheet).getByRole("button", { name: "模型：DeepSeek Flash" })).toHaveFocus(),
  );
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(input).toHaveValue("保留草稿");
  expect(updateSession).not.toHaveBeenCalled();
});
