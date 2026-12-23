import { TooltipProvider } from "@larness/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter, MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ManagementPage } from "@/features/management/ManagementPage";
import type { ApiCredential, ApiModelCatalog, ApiModelPreset } from "@/lib/workspaceApi";
import { resetLeaveGuardForTests } from "@/navigation/unsavedGuard";
import { useNormalizedAppRoute } from "@/navigation/useAppNavigation";

const api = vi.hoisted(() => ({
  listCredentials: vi.fn(),
  listModelCatalog: vi.fn(),
  listModelPresets: vi.fn(),
  createCredential: vi.fn(),
  updateCredentialSettings: vi.fn(),
  deleteCredential: vi.fn(),
  refreshModelCatalog: vi.fn(),
  testModelConnection: vi.fn(),
}));

vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  listCredentials: api.listCredentials,
  listModelCatalog: api.listModelCatalog,
  listModelPresets: api.listModelPresets,
  createCredential: api.createCredential,
  updateCredentialSettings: api.updateCredentialSettings,
  deleteCredential: api.deleteCredential,
  refreshModelCatalog: api.refreshModelCatalog,
  testModelConnection: api.testModelConnection,
}));

const baseCredential: ApiCredential = {
  id: "cred_1",
  provider: "deepseek",
  label: "DeepSeek 个人",
  secretRef: "secret_ref_do_not_render",
  masked: "sk-••••••••1234",
  revision: 2,
  billing: "usage",
  createdAt: 1,
};

const backupCredential: ApiCredential = {
  id: "cred_2",
  provider: "openai-compatible",
  label: "OpenAI 备用",
  secretRef: "secret_ref_backup",
  masked: "sk-••••••••9999",
  revision: 1,
  endpoint: "https://api.example.test/v1",
  contextWindow: 64 * 1024,
  createdAt: 2,
};

const presets: ApiModelPreset[] = [
  {
    id: "deepseek-api",
    provider: "deepseek",
    label: "DeepSeek",
    endpoint: null,
    billing: "usage",
  },
  {
    id: "glm-standard-cn",
    provider: "glm",
    label: "智谱国内 · 标准 API",
    endpoint: "https://open.bigmodel.cn/api/paas/v4",
    billing: "usage",
  },
  {
    id: "glm-coding-intl",
    provider: "glm",
    label: "Z.AI · Coding Plan",
    endpoint: "https://api.z.ai/api/coding/paas/v4",
    billing: "subscription",
  },
  {
    id: "bailian-workspace",
    provider: "bailian",
    label: "百炼业务空间",
    endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    billing: "usage",
    fields: ["workspaceId"],
  },
  {
    id: "compatible",
    provider: "openai-compatible",
    label: "兼容",
    endpoint: null,
    billing: "unknown",
  },
];

const models = [
  {
    id: "deepseek-flash",
    label: "DeepSeek Flash",
    contextWindow: 128_000,
    default: true,
    capabilities: { inputModalities: ["text", "image"], tools: true },
    thinking: {
      supported: true,
      levels: [
        { id: "low", label: "低" },
        { id: "high", label: "高" },
      ],
    },
  },
  {
    id: "deepseek-chat",
    label: "DeepSeek Chat",
    contextWindow: 128_000,
    default: false,
    capabilities: { inputModalities: ["text"], tools: false },
    thinking: { supported: false, levels: [] },
  },
];

const secondGroup = {
  credentialProfileId: "cred_2",
  credentialLabel: "OpenAI 备用",
  provider: "openai-compatible" as const,
  syncedAt: 1_700_000_000_000,
  stale: false,
  lastRefreshError: null,
  models: [],
};

function makeCatalog(): ApiModelCatalog {
  const group = {
    credentialProfileId: "cred_1",
    credentialLabel: "DeepSeek 个人",
    provider: "deepseek" as const,
    syncedAt: 1_700_000_000_000,
    stale: false,
    lastRefreshError: null,
    models,
  };
  return {
    ...group,
    groups: [group, secondGroup],
    defaultSelection: {
      model: "deepseek-flash",
      credentialProfileId: "cred_1",
      thinking: "low",
    },
  };
}

let credentials: ApiCredential[] = [];
let catalog: ApiModelCatalog = makeCatalog();

function installDefaultApi(): void {
  credentials = structuredClone([baseCredential, backupCredential]);
  catalog = makeCatalog();
  api.listCredentials.mockImplementation(async () => structuredClone(credentials));
  api.listModelCatalog.mockImplementation(async () => structuredClone(catalog));
  api.listModelPresets.mockResolvedValue(presets);
  api.createCredential.mockImplementation(async (input: Record<string, unknown>) => {
    const saved: ApiCredential = {
      id: "cred_new",
      provider:
        presets.find((preset) => preset.id === (input.presetId as string))?.provider ?? "deepseek",
      label: String(input.label),
      secretRef: "secret_new",
      masked: "sk-••••••••NEW",
      revision: 1,
      endpoint: typeof input.endpoint === "string" ? input.endpoint : null,
      contextWindow: typeof input.contextWindow === "number" ? input.contextWindow : null,
      createdAt: 3,
    };
    credentials = [...credentials.filter((item) => item.id !== saved.id), saved];
    catalog = {
      ...catalog,
      groups: [
        ...catalog.groups.filter((group) => group.credentialProfileId !== saved.id),
        {
          credentialProfileId: saved.id,
          credentialLabel: saved.label,
          provider: saved.provider,
          syncedAt: 1_700_000_000_000,
          stale: false,
          lastRefreshError: null,
          models: [],
        },
      ],
    };
    return saved;
  });
  api.updateCredentialSettings.mockImplementation(
    async (id: string, input: Record<string, unknown>) => {
      credentials = credentials.map((item) => {
        if (item.id !== id) return item;
        const updated: ApiCredential = { ...item };
        if (typeof input.label === "string") updated.label = input.label;
        if (typeof input.endpoint === "string") updated.endpoint = input.endpoint;
        if (typeof input.contextWindow === "number") updated.contextWindow = input.contextWindow;
        if (typeof input.apiKey === "string") updated.masked = "sk-••••••••NEW";
        updated.revision = (item.revision ?? 1) + 1;
        return updated;
      });
      catalog = {
        ...catalog,
        groups: catalog.groups.map((group) =>
          group.credentialProfileId === id
            ? {
                ...group,
                credentialLabel:
                  credentials.find((item) => item.id === id)?.label ?? group.credentialLabel,
              }
            : group,
        ),
      };
    },
  );
  api.deleteCredential.mockImplementation(async (id: string) => {
    credentials = credentials.filter((item) => item.id !== id);
    catalog = {
      ...catalog,
      groups: catalog.groups.filter((group) => group.credentialProfileId !== id),
    };
  });
  api.refreshModelCatalog.mockImplementation(async () => structuredClone(catalog));
  api.testModelConnection.mockResolvedValue(undefined);
}

function Harness() {
  const route = useNormalizedAppRoute();
  const location = useLocation();
  return (
    <div>
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
      {route.view === "settings" ? <ManagementPage route={route} /> : null}
    </div>
  );
}

let measuredWidth = 800;
let originalRect: typeof HTMLElement.prototype.getBoundingClientRect;

beforeEach(() => {
  vi.clearAllMocks();
  resetLeaveGuardForTests();
  installDefaultApi();
  measuredWidth = 800;
  originalRect = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function patchedRect() {
    if (this.getAttribute("data-testid") === "manage-main") {
      return {
        width: measuredWidth,
        height: 800,
        top: 0,
        left: 0,
        right: measuredWidth,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    }
    return originalRect.call(this);
  };
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes("min-width: 900px") ? measuredWidth >= 900 : false,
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
  HTMLElement.prototype.getBoundingClientRect = originalRect;
  vi.restoreAllMocks();
});

function renderModels(entry = "/?view=settings&section=models") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={0}>
        <MemoryRouter initialEntries={[entry]}>
          <Harness />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

function renderBrowserModels(entry = "/?view=settings&section=models") {
  window.history.replaceState({ idx: 0, key: "browser-test-start", usr: null }, "", entry);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={0}>
        <BrowserRouter>
          <Harness />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("AddConnectionPage", () => {
  it("shows field guidance and a primary-first horizontal action row", async () => {
    renderModels("/?view=settings&section=models&connection=new");
    const page = await screen.findByTestId("add-connection-page");
    expect(await within(page).findByText("用于区分同一提供方的不同凭据。")).toBeVisible();
    expect(
      within(page).getByText("保存后仅显示掩码；离开或取消时清空输入，不写入日志或草稿。"),
    ).toBeVisible();
    expect(within(page).getByLabelText("API Key")).toHaveAttribute("placeholder", "粘贴新凭据");
    const save = within(page).getByRole("button", { name: "保存连接" });
    const cancel = within(page).getByRole("button", { name: "取消" });
    expect(save.parentElement).toBe(cancel.parentElement);
    expect(save.parentElement?.className).toContain("flex-wrap");
    expect(save.parentElement?.className).not.toContain("flex-col-reverse");
    expect(save.compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cancel.className).toContain("text-ds-brand");
  });

  it("validates fields, submits a DeepSeek key, replaces add with detail and clears the secret", async () => {
    const user = userEvent.setup();
    renderModels();
    fireEvent.click(await screen.findByRole("button", { name: "添加连接" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=models&connection=new",
      ),
    );
    expect(await screen.findByTestId("add-connection-page")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "添加连接" })).toBeVisible();
    expect(
      screen
        .getAllByRole("button")
        .filter((button) => button.hasAttribute("aria-pressed"))
        .map((button) => button.textContent),
    ).toEqual(["DeepSeek", "GLM", "阿里云百炼", "兼容"]);
    expect(screen.getByLabelText("连接名称")).toHaveValue("DeepSeek Key");

    await user.click(screen.getByRole("button", { name: "保存连接" }));
    expect(screen.getByText("请输入 API Key")).toBeVisible();
    expect(screen.getByLabelText("API Key")).toHaveFocus();
    expect(screen.getByLabelText("API Key")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("API Key").className).toContain("border-ds-danger");
    expect(api.createCredential).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("连接名称"));
    await user.type(screen.getByLabelText("连接名称"), "目录同步测试");
    await user.type(screen.getByLabelText("API Key"), "placeholder-key");
    await user.click(screen.getByRole("button", { name: "保存连接" }));

    await waitFor(() =>
      expect(api.createCredential).toHaveBeenCalledWith({
        presetId: "deepseek-api",
        label: "目录同步测试",
        apiKey: "placeholder-key",
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=models&connection=cred_new",
      ),
    );
    const detail = await screen.findByTestId("connection-detail");
    expect(within(detail).getByRole("heading", { level: 2, name: "目录同步测试" })).toBeVisible();
    expect(await screen.findByText("连接已添加")).toBeVisible();
    expect(api.refreshModelCatalog).toHaveBeenCalledWith({ credentialProfileId: "cred_new" });
    expect(screen.getByTestId("url").textContent).not.toContain("placeholder-key");
    expect(document.body.textContent).not.toContain("placeholder-key");
  });

  it("protects unsaved AddConnection edits on browser back without showing the secret in history", async () => {
    const user = userEvent.setup();
    renderBrowserModels();
    fireEvent.click(await screen.findByRole("button", { name: "添加连接" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=models&connection=new",
      ),
    );
    const page = await screen.findByTestId("add-connection-page");
    await user.type(within(page).getByLabelText("API Key"), "draft-secret-value");
    await user.clear(within(page).getByLabelText("连接名称"));
    await user.type(within(page).getByLabelText("连接名称"), "未保存连接");
    const createIdx = (window.history.state as { idx: number }).idx;

    await act(async () => {
      window.history.back();
    });
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    expect(screen.getByTestId("url")).toHaveTextContent("connection=new");
    expect(within(page).getByLabelText("API Key")).toHaveValue("draft-secret-value");
    expect(within(page).getByLabelText("连接名称")).toHaveValue("未保存连接");
    expect((window.history.state as { idx: number }).idx).toBe(createIdx);
    expect(window.location.href).not.toContain("draft-secret-value");
    expect(JSON.stringify(window.history.state)).not.toContain("draft-secret-value");

    await user.click(within(leave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("connection=new");
    expect(within(page).getByLabelText("API Key")).toHaveValue("draft-secret-value");

    await act(async () => {
      window.history.back();
    });
    const leaveAgain = await screen.findByRole("alertdialog", {
      name: "放弃未保存的更改？",
    });
    await user.click(within(leaveAgain).getByRole("button", { name: "放弃更改" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models"),
    );
    expect(screen.queryByTestId("add-connection-page")).toBeNull();
    expect(window.location.href).not.toContain("draft-secret-value");
  });

  it("guards the AddConnection back action and allows explicit cancel without a prompt", async () => {
    const user = userEvent.setup();
    renderModels("/?view=settings&section=models&connection=new");
    const page = await screen.findByTestId("add-connection-page");
    await user.type(await within(page).findByLabelText("API Key"), "back-action-secret");
    const backButton = screen
      .getAllByRole("button", { name: "模型与凭据" })
      .find((candidate) => candidate.getAttribute("aria-label") === "模型与凭据");
    if (backButton === undefined) throw new Error("missing add connection back button");

    await user.click(backButton);
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    expect(screen.getByTestId("url")).toHaveTextContent("connection=new");
    expect(within(page).getByLabelText("API Key")).toHaveValue("back-action-secret");
    await user.click(within(leave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("connection=new");

    await user.click(within(page).getByRole("button", { name: "取消" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models"),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByTestId("add-connection-page")).toBeNull();
  });

  it("selects a GLM preset, validates compatible endpoint/window and workspace fields", async () => {
    const user = userEvent.setup();
    const view = renderModels("/?view=settings&section=models&connection=new");
    await user.click(await screen.findByRole("button", { name: "GLM" }));
    await user.click(screen.getByRole("button", { name: "Key 来源" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Z.AI · Coding Plan" }));
    await user.type(screen.getByLabelText("API Key"), "glm-key");
    await user.click(screen.getByRole("button", { name: "保存连接" }));
    await waitFor(() =>
      expect(api.createCredential).toHaveBeenCalledWith({
        presetId: "glm-coding-intl",
        label: "GLM Key",
        apiKey: "glm-key",
      }),
    );
    expect(screen.getByTestId("url")).not.toHaveTextContent("glm-key");
    view.unmount();

    installDefaultApi();
    api.createCredential.mockClear();
    renderModels("/?view=settings&section=models&connection=new");
    await user.click(await screen.findByRole("button", { name: "兼容" }));
    expect(screen.getByLabelText("端点 URL")).toBeInTheDocument();
    expect(screen.getByLabelText("上下文窗口（K）")).toHaveValue("128");
    await user.type(screen.getByLabelText("API Key"), "compat-key");
    await user.type(screen.getByLabelText("端点 URL"), "https://api.example.test/v1");
    await user.clear(screen.getByLabelText("上下文窗口（K）"));
    await user.type(screen.getByLabelText("上下文窗口（K）"), "0");
    await user.click(screen.getByRole("button", { name: "保存连接" }));
    expect(await screen.findByText("请输入大于 0 的整数")).toBeVisible();
    expect(api.createCredential).not.toHaveBeenCalled();
    await user.clear(screen.getByLabelText("上下文窗口（K）"));
    await user.type(screen.getByLabelText("上下文窗口（K）"), "64");
    await user.click(screen.getByRole("button", { name: "保存连接" }));
    await waitFor(() =>
      expect(api.createCredential).toHaveBeenCalledWith({
        presetId: "compatible",
        label: "兼容 Key",
        apiKey: "compat-key",
        endpoint: "https://api.example.test/v1",
        contextWindow: 64 * 1024,
      }),
    );
  });

  it("requires a workspace ID for Bailian and keeps editable values after failed saves", async () => {
    const user = userEvent.setup();
    renderModels("/?view=settings&section=models&connection=new");
    await user.click(await screen.findByRole("button", { name: "阿里云百炼" }));
    expect(screen.getByLabelText("工作空间 ID")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "保存连接" }));
    expect(await screen.findByText("请输入工作空间 ID")).toBeVisible();
    expect(screen.getByLabelText("工作空间 ID")).toHaveAttribute("aria-invalid", "true");
    expect(api.createCredential).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("工作空间 ID"), "ws-123");
    await user.type(screen.getByLabelText("API Key"), "bailian-key");
    let rejectSave: (error: Error) => void = () => undefined;
    api.createCredential.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectSave = reject;
        }),
    );
    await user.click(screen.getByRole("button", { name: "保存连接" }));
    const saveButton = screen.getByRole("button", { name: /正在保存…/ });
    expect(saveButton).toBeDisabled();
    fireEvent.click(saveButton);
    expect(api.createCredential).toHaveBeenCalledTimes(1);
    rejectSave(new Error("unavailable"));
    expect(await screen.findByRole("alert")).toHaveTextContent("保存 Key 失败");
    expect(screen.getByLabelText("API Key")).toHaveValue("bailian-key");
    expect(screen.getByTestId("url")).toHaveTextContent("connection=new");

    await user.click(screen.getByRole("button", { name: "保存连接" }));
    await waitFor(() =>
      expect(api.createCredential).toHaveBeenLastCalledWith({
        presetId: "bailian-workspace",
        label: "阿里云百炼 Key",
        apiKey: "bailian-key",
        workspaceId: "ws-123",
      }),
    );
  });

  it("keeps the saved key when catalog sync fails and exposes retry", async () => {
    const user = userEvent.setup();
    api.refreshModelCatalog
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockImplementationOnce(async () => structuredClone(catalog));
    renderModels();
    fireEvent.click(await screen.findByRole("button", { name: "添加连接" }));
    await screen.findByLabelText("API Key");
    await user.type(screen.getByLabelText("API Key"), "placeholder-key");
    await user.click(screen.getByRole("button", { name: "保存连接" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=models&connection=cred_new",
      ),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Key 已保存，目录同步失败");
    await user.click(screen.getByRole("button", { name: "重试" }));
    await waitFor(() => expect(api.refreshModelCatalog).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("目录已刷新")).toBeVisible();
    expect(api.createCredential).toHaveBeenCalledTimes(1);
  });
});

describe("ConnectionDetail management actions", () => {
  it("edits the connection name in a mobile sheet and restores focus after closing", async () => {
    const user = userEvent.setup();
    renderModels("/?view=settings&section=models&connection=cred_1");
    await screen.findByTestId("connection-detail");
    const editButton = screen.getByRole("button", { name: "编辑连接名称" });
    await user.click(editButton);
    const dialog = await screen.findByRole("dialog", { name: "编辑连接名称" });
    expect(dialog.className).toContain("rounded-t-ds-sheet-mobile");
    const input = within(dialog).getByLabelText("连接名称");
    expect(input).toHaveValue("DeepSeek 个人");
    await user.clear(input);
    await user.type(input, "重命名 Key");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.updateCredentialSettings).toHaveBeenCalledWith("cred_1", {
        label: "重命名 Key",
        revision: 2,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByRole("heading", { level: 2, name: "重命名 Key" })).toBeVisible();
    expect(await screen.findByText("连接名称已更新")).toBeVisible();
    await waitFor(() => expect(editButton).toHaveFocus());
  });

  it("uses a centered dialog at desktop width for editing and validates empty names", async () => {
    const user = userEvent.setup();
    measuredWidth = 1000;
    renderModels("/?view=settings&section=models&connection=cred_1");
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: "编辑连接名称" }));
    const dialog = await screen.findByRole("dialog", { name: "编辑连接名称" });
    expect(dialog.className).toContain("rounded-[var(--ds-radius-dialog)]");
    expect(dialog.className).toContain("pt-[18px]");
    const close = within(dialog).getByRole("button", { name: "关闭编辑连接名称" });
    expect(close.className).toContain("h-11");
    expect(close.className).toContain("w-11");
    const input = within(dialog).getByLabelText("连接名称");
    await user.clear(input);
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(api.updateCredentialSettings).not.toHaveBeenCalled();
    expect(within(dialog).getByLabelText("连接名称")).toHaveValue("");
    await user.click(within(dialog).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("replaces credentials with password input, clears on cancel and never renders the secret", async () => {
    const user = userEvent.setup();
    renderModels("/?view=settings&section=models&connection=cred_1");
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: /更换凭据/ }));
    let dialog = await screen.findByRole("dialog", { name: "更换凭据" });
    expect(dialog).toHaveTextContent("DeepSeek 个人");
    expect(within(dialog).getByText(/sk-••••••••1234/)).toBeVisible();
    expect(
      within(dialog).getByText("取消或离开时清空输入，不写入日志、草稿或截图。"),
    ).toBeVisible();
    const keyInput = within(dialog).getByLabelText("新 API Key");
    expect(keyInput).toHaveAttribute("type", "password");
    expect(keyInput).toHaveAttribute("placeholder", "粘贴新凭据");
    expect(keyInput).toHaveValue("");
    const saveButton = within(dialog).getByRole("button", { name: "保存新凭据" });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);
    expect(within(dialog).getByText("请输入新的 API Key")).toBeVisible();
    expect(keyInput).toHaveFocus();
    await user.type(keyInput, "cancelled-secret");
    await user.click(within(dialog).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.updateCredentialSettings).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /更换凭据/ }));
    dialog = await screen.findByRole("dialog", { name: "更换凭据" });
    expect(within(dialog).getByLabelText("新 API Key")).toHaveValue("");
    await user.type(within(dialog).getByLabelText("新 API Key"), "new-secret-key");
    await user.click(within(dialog).getByRole("button", { name: "保存新凭据" }));
    await waitFor(() =>
      expect(api.updateCredentialSettings).toHaveBeenCalledWith("cred_1", {
        apiKey: "new-secret-key",
        revision: 2,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.refreshModelCatalog).toHaveBeenCalledWith({ credentialProfileId: "cred_1" });
    expect(await screen.findByText("凭据已更换")).toBeVisible();
    expect(await screen.findByText("sk-••••••••NEW")).toBeVisible();
    expect(document.body.textContent).not.toContain("new-secret-key");
    expect(screen.getByTestId("url").textContent).not.toContain("new-secret-key");
    expect(localStorage.length).toBe(0);
  });

  it("edits compatible endpoint and window with validation and refreshes the catalog", async () => {
    const user = userEvent.setup();
    renderModels("/?view=settings&section=models&connection=cred_2");
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: "端点与窗口" }));
    const dialog = await screen.findByRole("dialog", { name: "端点与窗口" });
    expect(within(dialog).getByLabelText("端点 URL")).toHaveValue("https://api.example.test/v1");
    expect(within(dialog).getByLabelText("上下文窗口（K）")).toHaveValue("64");
    await user.clear(within(dialog).getByLabelText("上下文窗口（K）"));
    await user.type(within(dialog).getByLabelText("上下文窗口（K）"), "0");
    await user.click(within(dialog).getByRole("button", { name: "保存端点" }));
    expect(await within(dialog).findByText("请输入大于 0 的整数")).toBeVisible();
    expect(api.updateCredentialSettings).not.toHaveBeenCalled();
    await user.clear(within(dialog).getByLabelText("上下文窗口（K）"));
    await user.type(within(dialog).getByLabelText("上下文窗口（K）"), "32");
    await user.clear(within(dialog).getByLabelText("端点 URL"));
    await user.type(within(dialog).getByLabelText("端点 URL"), "https://api.example.test/v2");
    await user.click(within(dialog).getByRole("button", { name: "保存端点" }));
    await waitFor(() =>
      expect(api.updateCredentialSettings).toHaveBeenCalledWith("cred_2", {
        endpoint: "https://api.example.test/v2",
        contextWindow: 32 * 1024,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.refreshModelCatalog).toHaveBeenCalledWith({ credentialProfileId: "cred_2" });
    expect(await screen.findByText("端点与窗口已保存")).toBeVisible();
  });

  it("deletes only after confirmation, returns to the list and keeps the entity on failure", async () => {
    const user = userEvent.setup();
    renderModels("/?view=settings&section=models&connection=cred_1");
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: "删除连接" }));
    let confirm = await screen.findByRole("alertdialog", { name: "删除连接？" });
    expect(confirm).toHaveTextContent("DeepSeek 个人");
    expect(confirm).toHaveTextContent("此操作不可撤销");
    await user.click(within(confirm).getByRole("button", { name: "取消" }));
    expect(api.deleteCredential).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "删除连接" }));
    confirm = await screen.findByRole("alertdialog", { name: "删除连接？" });
    await user.click(within(confirm).getByRole("button", { name: "删除连接" }));
    await waitFor(() => expect(api.deleteCredential).toHaveBeenCalledWith("cred_1"));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models"),
    );
    expect(await screen.findByText("连接已删除")).toBeVisible();
    expect(await screen.findByRole("button", { name: /OpenAI 备用/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: /DeepSeek 个人/ })).toBeNull();

    api.deleteCredential.mockRejectedValueOnce(new Error("failed"));
    await user.click(screen.getByRole("button", { name: /OpenAI 备用/ }));
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: "删除连接" }));
    confirm = await screen.findByRole("alertdialog", { name: "删除连接？" });
    await user.click(within(confirm).getByRole("button", { name: "删除连接" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("删除 Key 失败");
    expect(screen.getByTestId("url")).toHaveTextContent("connection=cred_2");
    expect(await screen.findByRole("heading", { level: 2, name: "OpenAI 备用" })).toBeVisible();
  });

  it("refreshes and tests a connection with pending and failure feedback", async () => {
    const user = userEvent.setup();
    let resolveRefresh: (value: ApiModelCatalog) => void = () => undefined;
    api.refreshModelCatalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        }),
    );
    renderModels("/?view=settings&section=models&connection=cred_1");
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: "刷新目录" }));
    expect(await screen.findByRole("button", { name: /正在刷新/ })).toBeDisabled();
    expect(api.refreshModelCatalog).toHaveBeenCalledWith({
      credentialProfileId: "cred_1",
      includePublicDirectory: true,
    });
    const refreshed = makeCatalog();
    refreshed.groups[0] = {
      ...refreshed.groups[0],
      models: [
        ...models,
        {
          id: "deepseek-v4",
          label: "DeepSeek V4",
          contextWindow: 256_000,
          default: false,
          thinking: { supported: false, levels: [] },
        },
      ],
    };
    catalog = refreshed;
    resolveRefresh(structuredClone(refreshed));
    expect(await screen.findByText("DeepSeek V4")).toBeVisible();
    expect(await screen.findByText("目录已刷新")).toBeVisible();

    let resolveTest: () => void = () => undefined;
    api.testModelConnection.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveTest = resolve;
        }),
    );
    await user.click(screen.getByRole("button", { name: "测试连接" }));
    expect(screen.getByText("正在测试连接…")).toBeVisible();
    expect(screen.getByRole("button", { name: /测试中/ })).toBeDisabled();
    expect(api.testModelConnection).toHaveBeenCalledWith("cred_1", "deepseek-flash");
    resolveTest();
    expect(await screen.findByText("测试通过 · DeepSeek Flash")).toBeVisible();
    expect(await screen.findByText("连接测试通过")).toBeVisible();

    api.testModelConnection.mockRejectedValueOnce(new Error("failed"));
    await user.click(screen.getByRole("button", { name: "测试连接" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("测试调用失败");
    expect(await screen.findByText("测试失败，请检查凭据")).toBeVisible();
  });

  it("ignores late test results from connection A after switching to B", async () => {
    const user = userEvent.setup();
    measuredWidth = 1000;
    let rejectA: (error: Error) => void = () => undefined;
    api.testModelConnection.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectA = reject;
        }),
    );
    renderModels("/?view=settings&section=models&connection=cred_1");
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: "测试连接" }));
    expect(screen.getByText("正在测试连接…")).toBeVisible();

    await user.click(
      within(screen.getByTestId("manage-main")).getByRole("button", { name: "模型与凭据" }),
    );
    await user.click(await screen.findByRole("button", { name: /OpenAI 备用/ }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=models&connection=cred_2",
      ),
    );
    expect(await screen.findByRole("heading", { level: 2, name: "OpenAI 备用" })).toBeVisible();
    rejectA(new Error("late failure"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole("alert")).toBeNull();
    const detail = screen.getByTestId("connection-detail");
    expect(detail.textContent).not.toContain("测试失败");
    expect(detail.textContent).not.toContain("DeepSeek Flash");
    expect(api.testModelConnection).toHaveBeenCalledTimes(1);
  });
});
