import { TooltipProvider } from "@larness/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWebSearchSettings } from "@/lib/queries";
import type {
  ApiWebSearchConnection,
  ApiWebSearchProvider,
  ApiWebSearchSettings,
} from "@/lib/workspaceApi";
import { WebSearchPage } from "./WebSearchPage";

const api = vi.hoisted(() => ({
  getWebSearchSettings: vi.fn(),
  createWebSearchConnection: vi.fn(),
  updateWebSearchConnection: vi.fn(),
  deleteWebSearchConnection: vi.fn(),
  testWebSearchConnection: vi.fn(),
  saveWebSearchSettings: vi.fn(),
}));

vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  getWebSearchSettings: api.getWebSearchSettings,
  createWebSearchConnection: api.createWebSearchConnection,
  updateWebSearchConnection: api.updateWebSearchConnection,
  deleteWebSearchConnection: api.deleteWebSearchConnection,
  testWebSearchConnection: api.testWebSearchConnection,
  saveWebSearchSettings: api.saveWebSearchSettings,
}));

function makeConnection(overrides: Partial<ApiWebSearchConnection> = {}): ApiWebSearchConnection {
  const provider = overrides.provider ?? "deepseek";
  return {
    id: "wsc_1",
    provider,
    label: provider === "deepseek" ? "DeepSeek 搜索" : "GLM 搜索",
    region: provider === "glm" ? "cn" : null,
    endpoint:
      provider === "deepseek" ? "https://api.deepseek.com" : "https://open.bigmodel.cn/api/paas/v4",
    maskedKey: "••••••",
    createdAt: 1,
    ...overrides,
  };
}

function emptySettings(): ApiWebSearchSettings {
  return {
    activeConnectionId: null,
    maxResults: 5,
    maxSearchesPerTurn: 6,
    maxFetchesPerTurn: 4,
    connections: [],
  };
}

let state: ApiWebSearchSettings = emptySettings();
let nextId = 1;
let desktopWidth = 800;

function seed(connections: ApiWebSearchConnection[], activeConnectionId: string | null): void {
  state = { ...emptySettings(), connections, activeConnectionId };
}

function installApi(): void {
  state = emptySettings();
  nextId = 1;
  api.getWebSearchSettings.mockImplementation(async () => structuredClone(state));
  api.createWebSearchConnection.mockImplementation(
    async (input: {
      provider: ApiWebSearchProvider;
      label: string;
      apiKey: string;
      region?: "cn" | "global";
    }) => {
      const connection = makeConnection({
        id: `wsc_${nextId++}`,
        provider: input.provider,
        label: input.label,
        region: input.provider === "glm" ? (input.region ?? "cn") : null,
        endpoint:
          input.provider === "deepseek"
            ? "https://api.deepseek.com"
            : input.region === "global"
              ? "https://api.z.ai/api/paas/v4"
              : "https://open.bigmodel.cn/api/paas/v4",
        maskedKey: "••••••",
        createdAt: 2,
      });
      state = {
        ...state,
        connections: [...state.connections, connection],
        activeConnectionId: state.activeConnectionId ?? connection.id,
      };
      return structuredClone(connection);
    },
  );
  api.updateWebSearchConnection.mockImplementation(
    async (id: string, input: { label?: string; apiKey?: string; region?: "cn" | "global" }) => {
      const existing = state.connections.find((connection) => connection.id === id);
      if (existing === undefined) throw new Error("missing connection");
      const updated: ApiWebSearchConnection = {
        ...existing,
        ...(input.label === undefined ? {} : { label: input.label }),
        ...(input.region === undefined ? {} : { region: input.region }),
        ...(input.apiKey === undefined ? {} : { maskedKey: "••••••" }),
      };
      state = {
        ...state,
        connections: state.connections.map((connection) =>
          connection.id === id ? updated : connection,
        ),
      };
      return structuredClone(updated);
    },
  );
  api.deleteWebSearchConnection.mockImplementation(async (id: string) => {
    state = {
      ...state,
      connections: state.connections.filter((connection) => connection.id !== id),
      activeConnectionId: state.activeConnectionId === id ? null : state.activeConnectionId,
    };
  });
  api.testWebSearchConnection.mockResolvedValue({ ok: true, latencyMs: 42, resultCount: 1 });
  api.saveWebSearchSettings.mockImplementation(
    async (input: {
      activeConnectionId: string | null;
      maxResults: number;
      maxSearchesPerTurn: number;
      maxFetchesPerTurn: number;
    }) => {
      state = { ...state, ...input };
      return structuredClone(state);
    },
  );
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="web-search-url">{`${location.pathname}${location.search}`}</output>;
}

function SettingsProbe() {
  const settings = useWebSearchSettings();
  return <output data-testid="probe-active">{settings.data.activeConnectionId ?? "none"}</output>;
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={0}>
        <MemoryRouter initialEntries={["/?view=settings&section=web-search"]}>
          <WebSearchPage />
          <LocationProbe />
          <SettingsProbe />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

async function openConnectionMenu(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
): Promise<void> {
  await user.click(screen.getByRole("button", { name: `${label} 操作` }));
  await screen.findByRole("menu");
}

let originalMatchMedia: typeof window.matchMedia;

beforeEach(() => {
  vi.clearAllMocks();
  installApi();
  desktopWidth = 800;
  originalMatchMedia = window.matchMedia;
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes("min-width: 900px") ? desktopWidth >= 900 : false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
  localStorage.clear();
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  vi.restoreAllMocks();
});

describe("WebSearchPage connections", () => {
  it("adds a DeepSeek search key with validation and never exposes the plaintext", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("还没有搜索 Key")).toBeVisible();
    const toggle = screen.getByRole("switch", { name: "启用联网搜索" });
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("aria-checked", "false");

    await user.click(screen.getByRole("button", { name: "添加搜索 Key" }));
    const dialog = await screen.findByRole("dialog", { name: "添加搜索 Key" });
    expect(dialog.className).toContain("rounded-t-ds-sheet-mobile");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(within(dialog).getByText("请输入名称")).toBeVisible();
    expect(within(dialog).getByLabelText("名称")).toHaveFocus();
    expect(api.createWebSearchConnection).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText("名称"), "DeepSeek 搜索");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(within(dialog).getByText("请输入 API Key")).toBeVisible();
    expect(within(dialog).getByLabelText("API Key")).toHaveFocus();
    expect(within(dialog).getByLabelText("API Key")).toHaveAttribute("type", "password");

    await user.type(within(dialog).getByLabelText("API Key"), "sk-search-secret");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.createWebSearchConnection).toHaveBeenCalledWith({
        provider: "deepseek",
        label: "DeepSeek 搜索",
        apiKey: "sk-search-secret",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const row = (await screen.findByText("DeepSeek 搜索")).closest("li");
    expect(row).not.toBeNull();
    expect(row?.textContent).toContain("DeepSeek");
    expect(row?.textContent).toContain("固定端点");
    expect(row?.textContent).toContain("••••••");
    expect(within(row as HTMLLIElement).getByText("当前")).toBeVisible();
    expect(screen.getByText("当前：DeepSeek 搜索")).toBeVisible();
    expect(toggle).toBeEnabled();
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByText("搜索 Key 已添加")).toBeVisible();
    expect(document.body.textContent).not.toContain("sk-search-secret");
    expect(screen.getByTestId("web-search-url")).toHaveTextContent(
      "/?view=settings&section=web-search",
    );
    expect(screen.getByTestId("web-search-url").textContent).not.toContain("sk-search-secret");
    expect(localStorage.length).toBe(0);
  });

  it("uses the compact enable row, note and one row action menu per connection", async () => {
    const user = userEvent.setup();
    seed([makeConnection({ id: "wsc_1", label: "DeepSeek 搜索" })], "wsc_1");
    renderPage();
    await screen.findByText("在会话中启用联网搜索");
    expect(screen.getByText("已配置", { exact: true })).toBeVisible();
    expect(screen.getByText("当前：DeepSeek 搜索")).toBeVisible();
    expect(
      screen.queryByText("会话内的开关只影响当前会话，并在下一轮生效。"),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "编辑 DeepSeek 搜索" })).toBeNull();
    const trigger = screen.getByRole("button", { name: "DeepSeek 搜索 操作" });
    await user.click(trigger);
    expect(await screen.findByRole("menuitem", { name: "设为当前 DeepSeek 搜索" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("menuitem", { name: "测试连接 DeepSeek 搜索" })).toBeVisible();
    expect(screen.getByRole("menuitem", { name: "编辑 DeepSeek 搜索" })).toBeVisible();
    expect(screen.getByRole("menuitem", { name: "删除 DeepSeek 搜索" })).toBeVisible();
  });

  it("creates a GLM connection with region, clears cancelled keys and edits with or without a new key", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("还没有搜索 Key");

    await user.click(screen.getByRole("button", { name: "添加搜索 Key" }));
    let dialog = await screen.findByRole("dialog", { name: "添加搜索 Key" });
    await user.click(within(dialog).getByRole("button", { name: "服务商" }));
    await user.click(screen.getByRole("menuitemradio", { name: "GLM" }));
    await user.click(within(dialog).getByRole("button", { name: "区域" }));
    await user.click(screen.getByRole("menuitemradio", { name: "国际" }));
    await user.type(within(dialog).getByLabelText("名称"), "GLM 搜索");
    await user.type(within(dialog).getByLabelText("API Key"), "glm-secret");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.createWebSearchConnection).toHaveBeenCalledWith({
        provider: "glm",
        label: "GLM 搜索",
        apiKey: "glm-secret",
        region: "global",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const row = (await screen.findByText("GLM 搜索")).closest("li");
    expect(row?.textContent).toContain("GLM");
    expect(row?.textContent).toContain("国际");
    expect(row?.textContent).toContain("••••••");
    expect(document.body.textContent).not.toContain("glm-secret");

    await openConnectionMenu(user, "GLM 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "编辑 GLM 搜索" }));
    dialog = await screen.findByRole("dialog", { name: "编辑搜索 Key" });
    expect(within(dialog).getByRole("button", { name: "服务商" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "区域" })).toBeVisible();
    expect(within(dialog).getByLabelText("名称")).toHaveValue("GLM 搜索");
    const keyInput = within(dialog).getByLabelText("API Key");
    expect(keyInput).toHaveValue("");
    expect(keyInput).toHaveAttribute("placeholder", "留空表示不修改");
    await user.type(keyInput, "cancelled-key");
    await user.click(within(dialog).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.updateWebSearchConnection).not.toHaveBeenCalled();

    await openConnectionMenu(user, "GLM 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "编辑 GLM 搜索" }));
    dialog = await screen.findByRole("dialog", { name: "编辑搜索 Key" });
    expect(within(dialog).getByLabelText("API Key")).toHaveValue("");
    await user.clear(within(dialog).getByLabelText("名称"));
    await user.type(within(dialog).getByLabelText("名称"), "GLM 新名");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.updateWebSearchConnection).toHaveBeenCalledWith("wsc_1", {
        label: "GLM 新名",
        region: "global",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("GLM 新名")).toBeVisible();
    expect(await screen.findByText("搜索 Key 已更新")).toBeVisible();

    await openConnectionMenu(user, "GLM 新名");
    await user.click(await screen.findByRole("menuitem", { name: "编辑 GLM 新名" }));
    dialog = await screen.findByRole("dialog", { name: "编辑搜索 Key" });
    await user.type(within(dialog).getByLabelText("API Key"), "rotated-secret");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.updateWebSearchConnection).toHaveBeenLastCalledWith("wsc_1", {
        label: "GLM 新名",
        region: "global",
        apiKey: "rotated-secret",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.body.textContent).not.toContain("rotated-secret");
  });

  it("renders the editor as a centered dialog at desktop width", async () => {
    const user = userEvent.setup();
    desktopWidth = 1000;
    renderPage();
    await screen.findByText("还没有搜索 Key");
    await user.click(screen.getByRole("button", { name: "添加搜索 Key" }));
    const dialog = await screen.findByRole("dialog", { name: "添加搜索 Key" });
    expect(dialog.className).toContain("rounded-[var(--ds-radius-dialog)]");
    expect(dialog.className).not.toContain("rounded-t-ds-sheet-mobile");
  });

  it("switches the active key, enables and disables web search, and keeps the shared cache in sync", async () => {
    const user = userEvent.setup();
    seed(
      [
        makeConnection({ id: "wsc_1", label: "DeepSeek 搜索" }),
        makeConnection({
          id: "wsc_2",
          provider: "glm",
          label: "GLM 搜索",
          region: "global",
          endpoint: "https://api.z.ai/api/paas/v4",
        }),
      ],
      "wsc_1",
    );
    renderPage();
    await screen.findByText("当前：DeepSeek 搜索");
    const toggle = screen.getByRole("switch", { name: "启用联网搜索" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByRole("button", { name: "设为当前 DeepSeek 搜索" })).toBeNull();
    await openConnectionMenu(user, "DeepSeek 搜索");
    const activeItem = await screen.findByRole("menuitem", { name: "设为当前 DeepSeek 搜索" });
    expect(activeItem).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");

    await openConnectionMenu(user, "GLM 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "设为当前 GLM 搜索" }));
    await waitFor(() =>
      expect(api.saveWebSearchSettings).toHaveBeenCalledWith({
        activeConnectionId: "wsc_2",
        maxResults: 5,
        maxSearchesPerTurn: 6,
        maxFetchesPerTurn: 4,
      }),
    );
    expect(await screen.findByText("当前搜索 Key：GLM 搜索")).toBeVisible();
    expect(screen.getByText("当前：GLM 搜索")).toBeVisible();
    expect(screen.getByTestId("probe-active")).toHaveTextContent("wsc_2");
    await openConnectionMenu(user, "GLM 搜索");
    expect(await screen.findByRole("menuitem", { name: "设为当前 GLM 搜索" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.keyboard("{Escape}");
    await openConnectionMenu(user, "DeepSeek 搜索");
    expect(
      await screen.findByRole("menuitem", { name: "设为当前 DeepSeek 搜索" }),
    ).not.toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");

    await user.click(toggle);
    await waitFor(() =>
      expect(api.saveWebSearchSettings).toHaveBeenLastCalledWith({
        activeConnectionId: null,
        maxResults: 5,
        maxSearchesPerTurn: 6,
        maxFetchesPerTurn: 4,
      }),
    );
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "false"));
    expect(screen.getByText("已停用")).toBeVisible();
    expect(await screen.findByText("联网搜索已停用")).toBeVisible();
    expect(screen.getByTestId("probe-active")).toHaveTextContent("none");

    api.saveWebSearchSettings.mockRejectedValueOnce(new Error("unavailable"));
    await user.click(toggle);
    expect(await screen.findByRole("alert")).toHaveTextContent("开启联网搜索失败");
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("probe-active")).toHaveTextContent("none");
    await waitFor(() => expect(toggle).toBeEnabled());

    await user.click(toggle);
    await waitFor(() =>
      expect(api.saveWebSearchSettings).toHaveBeenLastCalledWith({
        activeConnectionId: "wsc_1",
        maxResults: 5,
        maxSearchesPerTurn: 6,
        maxFetchesPerTurn: 4,
      }),
    );
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
    expect(await screen.findByText("联网搜索已启用")).toBeVisible();
    expect(screen.getByTestId("probe-active")).toHaveTextContent("wsc_1");
  });

  it("validates quota bounds inline, saves, and keeps drafts after a failed save", async () => {
    const user = userEvent.setup();
    seed([makeConnection()], "wsc_1");
    renderPage();
    await screen.findByText("DeepSeek 搜索");

    await user.click(screen.getByRole("button", { name: "调整每轮配额" }));
    let dialog = await screen.findByRole("dialog", { name: "每轮配额" });
    const searches = within(dialog).getByLabelText("每轮搜索次数");
    const fetches = within(dialog).getByLabelText("每轮抓取次数");
    expect(searches).toHaveValue("6");
    expect(fetches).toHaveValue("4");

    await user.clear(searches);
    await user.type(searches, "51");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(within(dialog).getByText("请输入 0–50 的整数")).toBeVisible();
    expect(searches).toHaveFocus();
    expect(api.saveWebSearchSettings).not.toHaveBeenCalled();

    await user.clear(searches);
    await user.type(searches, "0");
    await user.clear(fetches);
    await user.type(fetches, "-1");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(fetches).toHaveFocus();
    expect(api.saveWebSearchSettings).not.toHaveBeenCalled();

    await user.clear(fetches);
    await user.type(fetches, "50");
    await user.click(within(dialog).getByRole("button", { name: "结果数" }));
    await user.click(screen.getByRole("menuitemradio", { name: "8 条" }));
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.saveWebSearchSettings).toHaveBeenCalledWith({
        activeConnectionId: "wsc_1",
        maxResults: 8,
        maxSearchesPerTurn: 0,
        maxFetchesPerTurn: 50,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("每轮配额已保存")).toBeVisible();
    expect(screen.getByText("8 条")).toBeVisible();
    expect(screen.getByText("0 次")).toBeVisible();
    expect(screen.getByText("50 次")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "调整每轮配额" }));
    dialog = await screen.findByRole("dialog", { name: "每轮配额" });
    const nextSearches = within(dialog).getByLabelText("每轮搜索次数");
    await user.clear(nextSearches);
    await user.type(nextSearches, "3");
    api.saveWebSearchSettings.mockRejectedValueOnce(new Error("unavailable"));
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("保存每轮配额失败");
    expect(screen.getByRole("dialog", { name: "每轮配额" })).toBeVisible();
    expect(within(dialog).getByLabelText("每轮搜索次数")).toHaveValue("3");

    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.saveWebSearchSettings).toHaveBeenLastCalledWith({
        activeConnectionId: "wsc_1",
        maxResults: 8,
        maxSearchesPerTurn: 3,
        maxFetchesPerTurn: 50,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("tests the clicked connection and reports its own identity", async () => {
    const user = userEvent.setup();
    seed(
      [
        makeConnection({ id: "wsc_1", label: "DeepSeek 搜索" }),
        makeConnection({
          id: "wsc_2",
          provider: "glm",
          label: "GLM 搜索",
          region: "cn",
          endpoint: "https://open.bigmodel.cn/api/paas/v4",
        }),
      ],
      "wsc_1",
    );
    renderPage();
    await screen.findByText("GLM 搜索");
    await openConnectionMenu(user, "GLM 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "测试连接 GLM 搜索" }));
    await waitFor(() => expect(api.testWebSearchConnection).toHaveBeenCalledWith("wsc_2"));
    expect(await screen.findByText("「GLM 搜索」连接可用：1 条结果 · 42 ms")).toBeVisible();
    expect(screen.queryByText(/DeepSeek 搜索.*连接可用/)).toBeNull();
  });

  it("shows test loading, success and failure feedback and deletes only after confirmation", async () => {
    const user = userEvent.setup();
    seed([makeConnection()], "wsc_1");
    let resolveTest: (value: { ok: boolean; latencyMs: number; resultCount: number }) => void =
      () => undefined;
    api.testWebSearchConnection.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveTest = resolve;
      }),
    );
    renderPage();
    await screen.findByText("DeepSeek 搜索");

    const trigger = screen.getByRole("button", { name: "DeepSeek 搜索 操作" });
    await openConnectionMenu(user, "DeepSeek 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "测试连接 DeepSeek 搜索" }));
    expect(trigger).toHaveAttribute("aria-busy", "true");
    expect(trigger).toBeDisabled();
    expect(screen.getByText("测试中…")).toBeVisible();
    resolveTest({ ok: true, latencyMs: 42, resultCount: 1 });
    await waitFor(() => expect(trigger).not.toHaveAttribute("aria-busy", "true"));
    expect(await screen.findByText("「DeepSeek 搜索」连接可用：1 条结果 · 42 ms")).toBeVisible();
    expect(screen.queryByText("测试中…")).toBeNull();
    expect(trigger).toBeEnabled();

    api.testWebSearchConnection.mockRejectedValueOnce(new Error("unavailable"));
    await openConnectionMenu(user, "DeepSeek 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "测试连接 DeepSeek 搜索" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("搜索 Key 测试失败");
    expect(trigger).not.toHaveAttribute("aria-busy", "true");

    await openConnectionMenu(user, "DeepSeek 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "删除 DeepSeek 搜索" }));
    let confirm = await screen.findByRole("alertdialog", { name: "删除搜索 Key？" });
    expect(confirm).toHaveTextContent("DeepSeek 搜索");
    expect(confirm).toHaveTextContent("下一轮失败关闭");
    await user.click(within(confirm).getByRole("button", { name: "取消" }));
    expect(api.deleteWebSearchConnection).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    api.deleteWebSearchConnection.mockRejectedValueOnce(new Error("unavailable"));
    await openConnectionMenu(user, "DeepSeek 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "删除 DeepSeek 搜索" }));
    confirm = await screen.findByRole("alertdialog", { name: "删除搜索 Key？" });
    await user.click(within(confirm).getByRole("button", { name: "删除" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("删除搜索 Key 失败");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("DeepSeek 搜索")).toBeVisible();

    await openConnectionMenu(user, "DeepSeek 搜索");
    await user.click(await screen.findByRole("menuitem", { name: "删除 DeepSeek 搜索" }));
    confirm = await screen.findByRole("alertdialog", { name: "删除搜索 Key？" });
    await user.click(within(confirm).getByRole("button", { name: "删除" }));
    await waitFor(() => expect(api.deleteWebSearchConnection).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("还没有搜索 Key")).toBeVisible();
    expect(await screen.findByText("搜索 Key 已删除")).toBeVisible();
    const toggle = screen.getByRole("switch", { name: "启用联网搜索" });
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });
});

describe("WebSearchPage read states", () => {
  it("shows loading while pending and recovers from a load failure with retry", async () => {
    api.getWebSearchSettings.mockReturnValueOnce(new Promise(() => undefined));
    const first = renderPage();
    expect(await screen.findByText("正在读取联网搜索设置…")).toBeVisible();
    first.unmount();

    api.getWebSearchSettings.mockRejectedValueOnce(new Error("unavailable"));
    renderPage();
    expect(await screen.findByText("联网搜索设置读取失败")).toBeVisible();
    const retry = screen.getByRole("button", { name: "重试" });
    expect(retry).toBeEnabled();
    await userEvent.setup().click(retry);
    const emptyTitle = await screen.findByText("还没有搜索 Key");
    expect(emptyTitle).toBeVisible();
    expect(emptyTitle.closest("[data-empty-state]")).not.toBeNull();
    expect(screen.queryByText(/添加 DeepSeek 或 GLM 的搜索 Key/)).toBeNull();
    expect(screen.getAllByRole("button", { name: "添加搜索 Key" })).toHaveLength(1);
  });
});
