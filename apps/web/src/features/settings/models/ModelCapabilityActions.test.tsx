import { TooltipProvider } from "@larness/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModelControl } from "@/features/chat/ModelControl";
import { ManagementPage } from "@/features/management/ManagementPage";
import { useModelCatalog } from "@/lib/queries";
import type {
  ApiCatalogGroup,
  ApiCatalogModel,
  ApiCredential,
  ApiModelCatalog,
  ApiModelPreset,
} from "@/lib/workspaceApi";
import { useNormalizedAppRoute } from "@/navigation/useAppNavigation";

const api = vi.hoisted(() => ({
  listCredentials: vi.fn(),
  listModelCatalog: vi.fn(),
  listModelPresets: vi.fn(),
  refreshModelCatalog: vi.fn(),
  setCapabilityOverride: vi.fn(),
  setModelDefault: vi.fn(),
  setModelVisibility: vi.fn(),
  testModelConnection: vi.fn(),
  updateCredentialSettings: vi.fn(),
  deleteCredential: vi.fn(),
}));

vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  listCredentials: api.listCredentials,
  listModelCatalog: api.listModelCatalog,
  listModelPresets: api.listModelPresets,
  refreshModelCatalog: api.refreshModelCatalog,
  setCapabilityOverride: api.setCapabilityOverride,
  setModelDefault: api.setModelDefault,
  setModelVisibility: api.setModelVisibility,
  testModelConnection: api.testModelConnection,
  updateCredentialSettings: api.updateCredentialSettings,
  deleteCredential: api.deleteCredential,
}));

vi.mock("@/features/jobs/JobsDialog", () => ({ JobsDialog: () => null }));
vi.mock("@/features/serviceOps/ServiceOpsDialog", () => ({ ServiceOpsDialog: () => null }));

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
];

function fixtureModels(): ApiCatalogModel[] {
  return [
    {
      id: "deepseek-flash",
      label: "DeepSeek Flash",
      contextWindow: 128_000,
      default: true,
      capabilities: {
        inputModalities: ["text", "image"],
        tools: true,
        maxInputTokens: 96_000,
        maxOutputTokens: 8_000,
        outputModalities: ["text"],
        streaming: true,
      },
      sources: {
        maxInputTokens: "user",
        maxOutputTokens: "user",
        outputModalities: "user",
        streaming: "user",
      },
      thinking: {
        supported: true,
        levels: [
          { id: "low", label: "低" },
          { id: "high", label: "高" },
        ],
      },
      visible: true,
    },
    {
      id: "deepseek-chat",
      label: "DeepSeek Chat",
      contextWindow: 128_000,
      default: false,
      capabilities: { inputModalities: ["text"], tools: false },
      thinking: { supported: false, levels: [] },
      visible: false,
    },
    {
      id: "deepseek-reasoner",
      label: "DeepSeek Reasoner",
      contextWindow: 64_000,
      default: false,
      capabilities: {
        inputModalities: ["text", "image"],
        tools: true,
        maxInputTokens: 50_000,
      },
      sources: {
        maxInputTokens: "user",
        contextWindow: "user",
        tools: "user",
        inputModalities: "user",
        thinking: "user",
      },
      thinking: {
        supported: true,
        mode: "levels",
        levels: [{ id: "high", label: "高" }],
      },
      visible: true,
    },
  ];
}

function groupFor(
  credential: ApiCredential,
  models: ApiCatalogModel[],
  overrides: Partial<ApiCatalogGroup> = {},
): ApiCatalogGroup {
  return {
    credentialProfileId: credential.id,
    credentialLabel: credential.label,
    provider: credential.provider,
    syncedAt: 1_700_000_000_000,
    stale: false,
    lastRefreshError: null,
    models,
    ...overrides,
  };
}

function makeCatalog(
  models: ApiCatalogModel[] = fixtureModels(),
  extraGroup?: ApiCatalogGroup,
): ApiModelCatalog {
  const group = groupFor(baseCredential, models);
  return {
    ...group,
    groups: extraGroup ? [group, extraGroup] : [group],
    defaultSelection: {
      model: "deepseek-flash",
      credentialProfileId: "cred_1",
      thinking: "low",
    },
  };
}

let catalog: ApiModelCatalog = makeCatalog();

function installApi(): void {
  catalog = makeCatalog();
  api.listCredentials.mockResolvedValue([
    structuredClone(baseCredential),
    structuredClone(backupCredential),
  ]);
  api.listModelCatalog.mockImplementation(async () => structuredClone(catalog));
  api.listModelPresets.mockResolvedValue(presets);
  api.setModelDefault.mockImplementation(
    async (input: { model: string; credentialProfileId: string }) => {
      catalog = {
        ...catalog,
        defaultSelection: {
          model: input.model,
          credentialProfileId: input.credentialProfileId,
          thinking: "off",
        },
      };
    },
  );
  api.setModelVisibility.mockImplementation(
    async (input: { credentialProfileId: string; modelId: string; visible: boolean }) => {
      const clearDefault =
        catalog.defaultSelection?.credentialProfileId === input.credentialProfileId &&
        catalog.defaultSelection.model === input.modelId &&
        !input.visible;
      catalog = {
        ...catalog,
        groups: catalog.groups.map((group) =>
          group.credentialProfileId !== input.credentialProfileId
            ? group
            : {
                ...group,
                models: group.models.map((model) =>
                  model.id === input.modelId ? { ...model, visible: input.visible } : model,
                ),
              },
        ),
        defaultSelection: clearDefault ? null : catalog.defaultSelection,
      };
    },
  );
  api.setCapabilityOverride.mockResolvedValue(undefined);
  api.testModelConnection.mockResolvedValue(undefined);
  api.refreshModelCatalog.mockImplementation(async () => structuredClone(catalog));
  api.updateCredentialSettings.mockResolvedValue(undefined);
  api.deleteCredential.mockResolvedValue(undefined);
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

function CatalogMenuProbe() {
  const { catalog: liveCatalog } = useModelCatalog();
  const groups =
    liveCatalog?.groups.map((group) => ({
      ...group,
      models: group.models.filter((model) => model.visible !== false),
    })) ?? [];
  return (
    <ModelControl
      groups={groups}
      model={undefined}
      credentialProfileId={null}
      thinking="off"
      catalogError={null}
      disabled={false}
      onSelectModel={() => undefined}
      onSelectThinking={() => undefined}
    />
  );
}

function HybridHarness() {
  const route = useNormalizedAppRoute();
  const location = useLocation();
  return (
    <div>
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
      <CatalogMenuProbe />
      {route.view === "settings" ? <ManagementPage route={route} /> : null}
    </div>
  );
}

let originalRect: typeof HTMLElement.prototype.getBoundingClientRect;

beforeEach(() => {
  vi.clearAllMocks();
  installApi();
  originalRect = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function patchedRect() {
    if (this.getAttribute("data-testid") === "manage-main") {
      return {
        width: 800,
        height: 800,
        top: 0,
        left: 0,
        right: 800,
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
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
});

afterEach(() => {
  HTMLElement.prototype.getBoundingClientRect = originalRect;
  vi.restoreAllMocks();
});

function renderModels(entry = "/?view=settings&section=models&connection=cred_1") {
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

function renderHybrid() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={0}>
        <MemoryRouter initialEntries={["/?view=settings&section=models&connection=cred_1"]}>
          <HybridHarness />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("model visibility and default actions", () => {
  it("clears the default marker when hiding it and allows default only for visible selectable models", async () => {
    const user = userEvent.setup();
    renderModels();
    await screen.findByTestId("connection-detail");
    expect(await screen.findByRole("img", { name: "新会话默认模型" })).toBeVisible();

    const flashRow = screen.getByRole("button", { name: "DeepSeek Flash" }).closest("li");
    if (!(flashRow instanceof HTMLLIElement)) throw new Error("missing flash row");
    await user.click(within(flashRow).getByRole("button", { name: "DeepSeek Flash" }));
    expect(within(flashRow).getByRole("button", { name: "设为默认" })).toBeDisabled();

    await user.click(within(flashRow).getByRole("switch", { name: "DeepSeek Flash 在会话中显示" }));
    await waitFor(() =>
      expect(api.setModelVisibility).toHaveBeenCalledWith({
        credentialProfileId: "cred_1",
        modelId: "deepseek-flash",
        visible: false,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("img", { name: "新会话默认模型" })).toBeNull());
    expect(
      within(flashRow).getByRole("switch", { name: "DeepSeek Flash 在会话中显示" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(within(flashRow).getByRole("button", { name: "设为默认" })).toBeDisabled();

    await user.click(within(flashRow).getByRole("switch", { name: "DeepSeek Flash 在会话中显示" }));
    await waitFor(() =>
      expect(
        within(flashRow).getByRole("switch", { name: "DeepSeek Flash 在会话中显示" }),
      ).toHaveAttribute("aria-checked", "true"),
    );
    const setDefault = within(flashRow).getByRole("button", { name: "设为默认" });
    expect(setDefault).toBeEnabled();
    await user.click(setDefault);
    await waitFor(() =>
      expect(api.setModelDefault).toHaveBeenCalledWith({
        model: "deepseek-flash",
        credentialProfileId: "cred_1",
      }),
    );
    await waitFor(() =>
      expect(within(flashRow).getByRole("img", { name: "新会话默认模型" })).toBeVisible(),
    );

    const hiddenRow = screen.getByRole("button", { name: "DeepSeek Chat" }).closest("li");
    if (!(hiddenRow instanceof HTMLLIElement)) throw new Error("missing hidden row");
    await user.click(within(hiddenRow).getByRole("button", { name: "DeepSeek Chat" }));
    expect(within(hiddenRow).getByRole("button", { name: "设为默认" })).toBeDisabled();
    await user.click(within(hiddenRow).getByRole("switch", { name: "DeepSeek Chat 在会话中显示" }));
    await waitFor(() =>
      expect(within(hiddenRow).getByRole("button", { name: "设为默认" })).toBeEnabled(),
    );
    await user.click(within(hiddenRow).getByRole("button", { name: "设为默认" }));
    await waitFor(() =>
      expect(api.setModelDefault).toHaveBeenLastCalledWith({
        model: "deepseek-chat",
        credentialProfileId: "cred_1",
      }),
    );
    await waitFor(() =>
      expect(within(hiddenRow).getByRole("img", { name: "新会话默认模型" })).toBeVisible(),
    );
    expect(within(flashRow).queryByRole("img", { name: "新会话默认模型" })).toBeNull();
    expect(screen.getByTestId("url").textContent).not.toContain("secret");
  });

  it("filters models by label or id and reports an empty search result", async () => {
    const user = userEvent.setup();
    renderModels();
    await screen.findByTestId("connection-detail");
    const search = screen.getByLabelText("搜索当前 Key 的模型");
    expect(screen.getByText("3 个模型 · 2 个已启用")).toBeVisible();

    await user.type(search, "reasoner");
    expect(screen.getByRole("button", { name: "DeepSeek Reasoner" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "DeepSeek Flash" })).toBeNull();

    await user.clear(search);
    await user.type(search, "deepseek-chat");
    expect(screen.getByRole("button", { name: "DeepSeek Chat" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "DeepSeek Reasoner" })).toBeNull();

    await user.clear(search);
    await user.type(search, "missing-model");
    expect(screen.getByText("没有匹配的模型")).toBeVisible();
    await user.clear(search);
    expect(screen.getByRole("button", { name: "DeepSeek Flash" })).toBeVisible();
  });

  it("binds model mutations to the open connection when Keys share a model id", async () => {
    const user = userEvent.setup();
    const shared: ApiCatalogModel = {
      id: "deepseek-flash",
      label: "备用 Flash",
      contextWindow: 128_000,
      default: false,
      capabilities: { inputModalities: ["text"], tools: true },
      thinking: { supported: false, levels: [] },
      visible: true,
    };
    catalog = makeCatalog(fixtureModels(), groupFor(backupCredential, [shared]));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter initialEntries={["/?view=settings&section=models&connection=cred_2"]}>
            <Harness />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: "备用 Flash" }));
    await user.click(screen.getByRole("switch", { name: "备用 Flash 在会话中显示" }));
    await waitFor(() =>
      expect(api.setModelVisibility).toHaveBeenCalledWith({
        credentialProfileId: "cred_2",
        modelId: "deepseek-flash",
        visible: false,
      }),
    );
  });
});

describe("model capability editing and registration", () => {
  it("validates, keeps drafts after failure and registers a custom model override", async () => {
    const user = userEvent.setup();
    renderModels();
    await screen.findByTestId("connection-detail");
    await user.click(screen.getByRole("button", { name: "登记模型" }));
    const dialog = await screen.findByRole("dialog", { name: "登记模型" });
    const modelInput = within(dialog).getByLabelText("模型 ID");
    const form = modelInput.closest("form");
    if (!(form instanceof HTMLFormElement)) throw new Error("missing capability form");
    fireEvent.submit(form);
    expect(within(dialog).getByText("请输入模型 ID")).toBeVisible();
    expect(modelInput).toHaveFocus();
    expect(api.setCapabilityOverride).not.toHaveBeenCalled();

    await user.type(modelInput, "custom-model");
    const windowInput = within(dialog).getByLabelText("上下文窗口（Token）");
    await user.type(windowInput, "0");
    await user.click(within(dialog).getByRole("button", { name: "保存能力" }));
    expect(within(dialog).getByText("请输入大于 0 的整数")).toBeVisible();
    expect(windowInput).toHaveFocus();
    expect(api.setCapabilityOverride).not.toHaveBeenCalled();

    await user.clear(windowInput);
    await user.type(windowInput, "200000");
    api.setCapabilityOverride.mockRejectedValueOnce(new Error("failed"));
    await user.click(within(dialog).getByRole("button", { name: "保存能力" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("保存模型能力失败");
    expect(within(dialog).getByLabelText("模型 ID")).toHaveValue("custom-model");
    expect(within(dialog).getByLabelText("上下文窗口（Token）")).toHaveValue(200000);

    await user.click(within(dialog).getByRole("button", { name: "保存能力" }));
    await waitFor(() =>
      expect(api.setCapabilityOverride).toHaveBeenCalledWith("cred_1", "custom-model", {
        contextWindow: 200000,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("模型能力已保存")).toBeVisible();
  });

  it("edits existing overrides with merged original fields and removes them", async () => {
    const user = userEvent.setup();
    renderModels();
    await screen.findByTestId("connection-detail");
    const reasonerRow = screen.getByRole("button", { name: "DeepSeek Reasoner" }).closest("li");
    if (!(reasonerRow instanceof HTMLLIElement)) throw new Error("missing reasoner row");
    await user.click(within(reasonerRow).getByRole("button", { name: "DeepSeek Reasoner" }));
    await user.click(within(reasonerRow).getByRole("button", { name: "详情" }));
    const dialog = await screen.findByRole("dialog", { name: "模型能力" });
    const modelId = within(dialog).getByLabelText("模型 ID");
    expect(modelId).toHaveValue("deepseek-reasoner");
    expect(modelId).toHaveAttribute("readonly");
    const windowInput = within(dialog).getByLabelText("上下文窗口（Token）");
    expect(windowInput).toHaveValue(64000);
    for (const label of ["工具调用", "截图输入", "思考模式"]) {
      expect(within(dialog).getByText(label, { exact: true })).toBeVisible();
    }
    await user.clear(windowInput);
    await user.type(windowInput, "96000");
    await user.click(within(dialog).getByRole("button", { name: "保存能力" }));
    await waitFor(() =>
      expect(api.setCapabilityOverride).toHaveBeenCalledWith("cred_1", "deepseek-reasoner", {
        maxInputTokens: 50_000,
        thinking: "levels",
        inputModalities: ["text", "image"],
        contextWindow: 96000,
        tools: true,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("模型能力已保存")).toBeVisible();

    await user.click(within(reasonerRow).getByRole("button", { name: "详情" }));
    const removeDialog = await screen.findByRole("dialog", { name: "模型能力" });
    await user.click(within(removeDialog).getByRole("button", { name: "移除覆盖" }));
    await waitFor(() =>
      expect(api.setCapabilityOverride).toHaveBeenLastCalledWith(
        "cred_1",
        "deepseek-reasoner",
        null,
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("模型能力覆盖已移除")).toBeVisible();
  });
});

describe("per-model connectivity test and shared catalog cache", () => {
  it("shows per-model testing state, passes, then recovers after failure", async () => {
    const user = userEvent.setup();
    let resolveAttempt: () => void = () => undefined;
    api.testModelConnection.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveAttempt = resolve;
        }),
    );
    renderModels();
    await screen.findByTestId("connection-detail");
    const row = screen.getByRole("button", { name: "DeepSeek Flash" }).closest("li");
    if (!(row instanceof HTMLLIElement)) throw new Error("missing flash row");
    await user.click(within(row).getByRole("button", { name: "DeepSeek Flash" }));
    await user.click(within(row).getByRole("button", { name: /测试调用/ }));
    expect(api.testModelConnection).toHaveBeenCalledWith("cred_1", "deepseek-flash");
    expect(within(row).getByRole("status")).toHaveTextContent("测试中…");
    expect(within(row).getByRole("button", { name: /测试调用/ })).toBeDisabled();

    resolveAttempt();
    await waitFor(() =>
      expect(within(row).getByRole("status")).toHaveTextContent("DeepSeek Flash 测试通过"),
    );
    expect(await screen.findByText("连接测试通过")).toBeVisible();
    expect(within(row).getByText("已验证")).toBeVisible();

    api.testModelConnection.mockRejectedValueOnce(new Error("unavailable"));
    await user.click(within(row).getByRole("button", { name: /测试调用/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("测试调用失败");
    expect(within(row).queryByRole("status")).toBeNull();
    expect(within(row).queryByText("已验证")).toBeNull();
    expect(within(row).getByRole("button", { name: /测试调用/ })).toBeEnabled();
  });

  it("updates the shared catalog menu after refresh and visibility changes", async () => {
    const user = userEvent.setup();
    renderHybrid();
    await screen.findByTestId("connection-detail");

    const trigger = screen.getByRole("button", { name: /^模型与思考：选择模型/ });
    const openModels = async () => {
      await user.click(trigger);
      await user.click(screen.getByRole("button", { name: "模型：选择模型" }));
      return within(screen.getByRole("dialog", { name: "模型与思考" }));
    };
    let picker = await openModels();
    expect(picker.getByRole("button", { name: "DeepSeek Flash" })).toBeVisible();
    expect(picker.queryByRole("button", { name: "DeepSeek Chat" })).toBeNull();
    await user.keyboard("{Escape}");

    const refreshedGroup = groupFor(baseCredential, [
      ...fixtureModels(),
      {
        id: "deepseek-v4",
        label: "DeepSeek V4",
        contextWindow: 256_000,
        default: false,
        capabilities: { inputModalities: ["text", "image"], tools: true },
        thinking: { supported: false, levels: [] },
        visible: true,
      },
    ]);
    api.refreshModelCatalog.mockImplementationOnce(async () => {
      catalog = { ...catalog, ...refreshedGroup, groups: [refreshedGroup] };
      return structuredClone(catalog);
    });
    await user.click(screen.getByRole("button", { name: "刷新目录" }));
    expect(await screen.findByText("目录已刷新")).toBeVisible();

    picker = await openModels();
    expect(picker.getByRole("button", { name: "DeepSeek V4" })).toBeVisible();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("switch", { name: "DeepSeek Reasoner 在会话中显示" }));
    await waitFor(() =>
      expect(
        screen.getByRole("switch", { name: "DeepSeek Reasoner 在会话中显示" }),
      ).toHaveAttribute("aria-checked", "false"),
    );
    picker = await openModels();
    expect(picker.queryByRole("button", { name: "DeepSeek Reasoner" })).toBeNull();
    expect(picker.getByRole("button", { name: "DeepSeek V4" })).toBeVisible();
  });
});

describe("ModelControl settings link", () => {
  it("links empty and failed model lists to the model settings page and closes the menu", async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider delayDuration={0}>
        <MemoryRouter initialEntries={["/"]}>
          <div>
            <ModelControl
              groups={[]}
              model={undefined}
              credentialProfileId={null}
              thinking="off"
              catalogError={null}
              disabled={false}
              onSelectModel={() => undefined}
              onSelectThinking={() => undefined}
            />
            <LocationProbe />
          </div>
        </MemoryRouter>
      </TooltipProvider>,
    );
    await user.click(screen.getByRole("button", { name: /^模型与思考：选择模型/ }));
    await user.click(screen.getByRole("button", { name: "模型：选择模型" }));
    const link = screen.getByRole("link", { name: "打开模型与凭据" });
    expect(link).toHaveAttribute("href", "/?view=settings&section=models");
    await user.click(link);
    await waitFor(() =>
      expect(screen.getByTestId("probe-url")).toHaveTextContent("/?view=settings&section=models"),
    );
    expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
  });

  it("shows the settings link beside an empty failed Key group", async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider delayDuration={0}>
        <MemoryRouter initialEntries={["/"]}>
          <ModelControl
            groups={[
              {
                credentialProfileId: "cred_1",
                credentialLabel: "DeepSeek 个人",
                provider: "deepseek",
                syncedAt: 1,
                stale: false,
                lastRefreshError: "FAILED",
                models: [],
              },
            ]}
            model={undefined}
            credentialProfileId={null}
            thinking="off"
            catalogError={null}
            disabled={false}
            onSelectModel={() => undefined}
            onSelectThinking={() => undefined}
          />
        </MemoryRouter>
      </TooltipProvider>,
    );
    await user.click(screen.getByRole("button", { name: /^模型与思考：选择模型/ }));
    const picker = within(screen.getByRole("dialog", { name: "模型与思考" }));
    await user.click(picker.getByRole("button", { name: "模型：选择模型" }));
    expect(picker.getByText("目录读取失败。")).toBeVisible();
    expect(picker.getByRole("link", { name: "打开模型与凭据" })).toHaveAttribute(
      "href",
      "/?view=settings&section=models",
    );
  });
});

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="probe-url">{`${location.pathname}${location.search}`}</output>;
}
