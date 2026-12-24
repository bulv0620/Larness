import { TooltipProvider } from "@larness/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ManagementPage } from "@/features/management/ManagementPage";
import { ApiError } from "@/lib/api";
import type { ApiCredential, ApiModelCatalog } from "@/lib/workspaceApi";
import { useNormalizedAppRoute } from "@/navigation/useAppNavigation";

const api = vi.hoisted(() => ({
  listCredentials: vi.fn<() => Promise<ApiCredential[]>>(),
  listModelCatalog: vi.fn<() => Promise<ApiModelCatalog>>(),
  listModelPresets: vi.fn(async () => []),
}));

vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  listCredentials: api.listCredentials,
  listModelCatalog: api.listModelCatalog,
  listModelPresets: api.listModelPresets,
}));

const credential: ApiCredential = {
  id: "cred_1",
  provider: "deepseek",
  label: "DeepSeek 个人",
  secretRef: "secret_ref_do_not_render",
  masked: "sk-••••••••1234",
  revision: 2,
  billing: "usage",
  createdAt: 1,
};

const backup: ApiCredential = {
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

function catalogFixture(overrides: Partial<ApiModelCatalog> = {}): ApiModelCatalog {
  const group = {
    credentialProfileId: "cred_1",
    credentialLabel: "DeepSeek 个人",
    provider: "deepseek" as const,
    syncedAt: 1_700_000_000_000,
    stale: false,
    lastRefreshError: null,
    models: [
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
        visible: false,
        capabilities: { inputModalities: ["text"], tools: false },
        thinking: { supported: false, levels: [] },
      },
    ],
  };
  return {
    ...group,
    groups: [group],
    defaultSelection: {
      model: "deepseek-flash",
      credentialProfileId: "cred_1",
      thinking: "low",
    },
    ...overrides,
  };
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
  api.listCredentials.mockReset();
  api.listModelCatalog.mockReset();
  api.listModelPresets.mockReset();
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

describe("ModelsPage read states", () => {
  it("lists credentials by Key with real counts, default marker and synced models", async () => {
    api.listCredentials.mockResolvedValue([credential, backup]);
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    renderModels();

    const page = await screen.findByTestId("models-page");
    expect(
      await within(page).findByRole("heading", { level: 1, name: "模型与凭据" }),
    ).toBeVisible();
    const deepseek = await within(page).findByRole("button", { name: /DeepSeek 个人/ });
    expect(deepseek.textContent).toContain("2 个模型 · 1 个已启用 · 默认");
    const openai = within(page).getByRole("button", { name: /OpenAI 备用/ });
    expect(openai.textContent).toContain("目录未同步");
    expect(within(page).getByRole("button", { name: "添加连接" })).toBeInTheDocument();
    expect(screen.queryByText(/secret_ref_/)).toBeNull();
    expect(api.listCredentials).toHaveBeenCalledTimes(1);
    expect(api.listModelCatalog).toHaveBeenCalledTimes(1);
  });

  it("opens the connection detail with masked credential, real sync and model capabilities", async () => {
    api.listCredentials.mockResolvedValue([credential]);
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    renderModels();

    fireEvent.click(await screen.findByRole("button", { name: /DeepSeek 个人/ }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=models&connection=cred_1",
      ),
    );
    const detail = await screen.findByTestId("connection-detail");
    expect(screen.getByRole("heading", { level: 1, name: "连接详情" })).toBeInTheDocument();
    expect(within(detail).getByRole("heading", { level: 2, name: "DeepSeek 个人" })).toBeVisible();
    expect(detail.textContent).toContain("sk-••••••••1234");
    expect(detail.textContent).toContain("同步于");
    expect(detail.textContent).toContain("2 个模型 · 1 个已启用");
    expect(within(detail).getByText("DeepSeek Flash")).toBeVisible();
    expect(within(detail).getByRole("img", { name: "新会话默认模型" })).toBeVisible();
    const hiddenRow = within(detail).getByText("DeepSeek Chat").closest("li");
    expect(hiddenRow?.className).toContain("text-ds-ink-3");
    expect(within(detail).getByRole("img", { name: /^支持截图 · 支持工具调用/ })).toBeVisible();
    expect(detail.textContent).not.toContain("secret_ref_");
    expect(detail.textContent).not.toContain("https://");

    fireEvent.click(within(detail).getByRole("button", { name: "模型与凭据" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models"),
    );
    expect(await screen.findByRole("button", { name: /DeepSeek 个人/ })).toBeVisible();
  });

  it("shows an explicit error for a missing connection entity without selecting another one", async () => {
    api.listCredentials.mockResolvedValue([credential]);
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    renderModels("/?view=settings&section=models&connection=cred_missing");

    expect(await screen.findByText("找不到该连接")).toBeVisible();
    expect(screen.queryByText("DeepSeek 个人")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "返回模型与凭据" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models"),
    );
    expect(await screen.findByRole("button", { name: /DeepSeek 个人/ })).toBeVisible();
  });

  it("shows loading, failure with retry, and an honest empty state", async () => {
    api.listCredentials.mockReturnValueOnce(new Promise(() => undefined));
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    const first = renderModels();
    expect(await screen.findByText("正在读取模型连接…")).toBeVisible();
    first.unmount();

    api.listCredentials
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValue([credential]);
    const second = renderModels();
    expect(await screen.findByText("模型连接读取失败，请重试。")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByRole("button", { name: /DeepSeek 个人/ })).toBeVisible();
    second.unmount();

    api.listCredentials.mockResolvedValue([]);
    const emptyPage = renderModels();
    expect(await screen.findByText("还没有模型连接")).toBeVisible();
    expect(screen.getByText("还没有模型连接").closest("[data-empty-state]")).not.toBeNull();
    expect(screen.getAllByRole("button", { name: "添加连接" })).toHaveLength(1);
    expect(screen.queryByText(/添加连接前/)).toBeNull();
    expect(screen.queryByRole("button", { name: /DeepSeek/ })).toBeNull();
    emptyPage.unmount();

    api.listCredentials.mockResolvedValue([]);
    api.listModelCatalog.mockRejectedValue(new Error("catalog unavailable"));
    renderModels();
    expect(await screen.findByText("模型目录读取失败")).toBeVisible();
    expect(screen.queryByText("还没有模型连接")).toBeNull();
    expect(screen.getByRole("button", { name: "重试" })).toBeVisible();
    expect(screen.getByRole("button", { name: "添加连接" })).toBeVisible();
  });

  it("shows a permission failure instead of an empty state when reads are forbidden", async () => {
    api.listCredentials.mockRejectedValue(new ApiError(403, "FORBIDDEN", "raw forbidden"));
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    renderModels();
    expect(await screen.findByText("当前操作没有权限。")).toBeVisible();
    expect(screen.queryByText("还没有模型连接")).toBeNull();
    expect(screen.queryByText(/raw forbidden/)).toBeNull();
    expect(screen.getByRole("button", { name: "重试" })).toBeVisible();
  });

  it("keeps saved keys selectable when the catalog is unavailable and shows the warning", async () => {
    api.listCredentials.mockResolvedValue([credential]);
    api.listModelCatalog.mockRejectedValue(new Error("unavailable"));
    renderModels();

    const row = await screen.findByRole("button", { name: /DeepSeek 个人/ });
    expect(row.textContent).toContain("目录暂不可用");
    expect(screen.getByText("目录暂不可用，已保存的连接仍可选择。")).toBeVisible();
    fireEvent.click(row);
    const detail = await screen.findByTestId("connection-detail");
    expect(within(detail).getAllByText("目录暂不可用").length).toBeGreaterThanOrEqual(1);
    expect(within(detail).getByText("已保存的 Key 仍可使用", { exact: false })).toBeVisible();
    expect(detail.textContent).toContain("sk-••••••••1234");
  });

  it("shows a group sync failure and stale indicator from real catalog state", async () => {
    api.listCredentials.mockResolvedValue([credential]);
    api.listModelCatalog.mockResolvedValue(
      catalogFixture({
        groups: [
          {
            credentialProfileId: "cred_1",
            credentialLabel: "DeepSeek 个人",
            provider: "deepseek",
            syncedAt: 1_700_000_000_000,
            stale: false,
            lastRefreshError: "PROVIDER_AUTH_FAILED",
            models: [],
          },
        ],
      }),
    );
    renderModels();
    const row = await screen.findByRole("button", { name: /DeepSeek 个人/ });
    expect(row.textContent).toContain("目录同步失败");
    fireEvent.click(row);
    const detail = await screen.findByTestId("connection-detail");
    expect(within(detail).getByText("目录同步失败")).toBeVisible();
    expect(within(detail).getByText("此 Key 暂无模型")).toBeVisible();
  });
});

describe("ModelsPage independent connection pages (P3)", () => {
  it("renders connection detail as an independent desktop page, keeps the sidebar and restores list scroll and focus", async () => {
    measuredWidth = 1000;
    api.listCredentials.mockResolvedValue([credential, backup]);
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    renderModels();

    const page = await screen.findByTestId("models-page");
    expect(page).toHaveAttribute("data-layout", "list");
    expect(
      await within(page).findByRole("heading", { level: 1, name: "模型与凭据" }),
    ).toBeVisible();
    const scroller = document.querySelector<HTMLElement>('[data-testid="manage-scroll"]');
    if (scroller === null) throw new Error("missing management scroll container");
    scroller.scrollTop = 140;
    const row = within(page).getByRole("button", { name: /DeepSeek 个人/ });
    fireEvent.click(row);
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=models&connection=cred_1",
      ),
    );
    const detail = await screen.findByTestId("connection-detail");
    expect(screen.getByTestId("models-page")).toHaveAttribute("data-layout", "detail");
    expect(screen.getByTestId("manage-side")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "连接详情" })).toBeVisible();
    expect(screen.queryByRole("heading", { level: 1, name: "模型与凭据" })).toBeNull();
    expect(screen.queryByRole("button", { name: /OpenAI 备用/ })).toBeNull();
    expect(within(detail).getByRole("heading", { level: 2, name: "DeepSeek 个人" })).toBeVisible();
    expect(scroller.scrollTop).toBe(0);

    fireEvent.click(
      within(screen.getByTestId("manage-main")).getByRole("button", { name: "模型与凭据" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models"),
    );
    expect(await screen.findByRole("heading", { level: 1, name: "模型与凭据" })).toBeVisible();
    expect(screen.getByTestId("models-page")).toHaveAttribute("data-layout", "list");
    await waitFor(() => expect(scroller.scrollTop).toBe(140));
    await waitFor(() =>
      expect(
        within(screen.getByTestId("models-page")).getByRole("button", { name: /DeepSeek 个人/ }),
      ).toHaveFocus(),
    );
    expect(screen.queryByTestId("connection-detail")).toBeNull();
  });

  it("renders add connection as an independent desktop page and cancel returns to the list source", async () => {
    measuredWidth = 1000;
    api.listCredentials.mockResolvedValue([credential]);
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    renderModels();

    const page = await screen.findByTestId("models-page");
    const addButton = await within(page).findByRole("button", { name: "添加连接" });
    const scroller = document.querySelector<HTMLElement>('[data-testid="manage-scroll"]');
    if (scroller === null) throw new Error("missing management scroll container");
    scroller.scrollTop = 120;
    fireEvent.click(addButton);
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=models&connection=new",
      ),
    );
    expect(await screen.findByTestId("add-connection-page")).toBeInTheDocument();
    expect(screen.getByTestId("models-page")).toHaveAttribute("data-layout", "detail");
    expect(screen.getByRole("heading", { level: 1, name: "添加连接" })).toBeVisible();
    expect(screen.queryByRole("heading", { level: 1, name: "模型与凭据" })).toBeNull();
    expect(screen.queryByRole("button", { name: /DeepSeek 个人/ })).toBeNull();
    expect(scroller.scrollTop).toBe(0);

    fireEvent.click(
      within(screen.getByTestId("add-connection-page")).getByRole("button", { name: "取消" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models"),
    );
    await waitFor(() => expect(scroller.scrollTop).toBe(120));
    await waitFor(() =>
      expect(
        within(screen.getByTestId("models-page")).getByRole("button", { name: "添加连接" }),
      ).toHaveFocus(),
    );
    expect(screen.queryByTestId("add-connection-page")).toBeNull();
  });

  it("shows an independent missing-connection page at desktop width and returns to the list", async () => {
    measuredWidth = 1000;
    api.listCredentials.mockResolvedValue([credential]);
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    renderModels("/?view=settings&section=models&connection=cred_missing");

    expect(await screen.findByText("找不到该连接")).toBeVisible();
    expect(screen.getByRole("heading", { level: 1, name: "连接详情" })).toBeVisible();
    expect(screen.queryByRole("heading", { level: 1, name: "模型与凭据" })).toBeNull();
    expect(screen.queryByRole("button", { name: /DeepSeek 个人/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "返回模型与凭据" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models"),
    );
    expect(await screen.findByRole("button", { name: /DeepSeek 个人/ })).toBeVisible();
  });

  it("keeps a single list page at narrow width and never shows list selection state", async () => {
    measuredWidth = 800;
    api.listCredentials.mockResolvedValue([credential]);
    api.listModelCatalog.mockResolvedValue(catalogFixture());
    renderModels();

    const row = await screen.findByRole("button", { name: /DeepSeek 个人/ });
    expect(screen.getByTestId("models-page")).toHaveAttribute("data-layout", "list");
    expect(row).not.toHaveAttribute("aria-current");
    fireEvent.click(row);
    expect(await screen.findByRole("heading", { level: 1, name: "连接详情" })).toBeVisible();
    expect(screen.getByTestId("models-page")).toHaveAttribute("data-layout", "detail");
    expect(screen.queryByRole("button", { name: /DeepSeek 个人/ })).toBeNull();
  });
});
