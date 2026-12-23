import { TooltipProvider } from "@larness/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/app/ThemeProvider";
import { ManagementPage } from "@/features/management/ManagementPage";
import { ManagementShell, useManagementLayout } from "@/features/management/ManagementShell";
import { useAppNavigation, useNormalizedAppRoute } from "@/navigation/useAppNavigation";

vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  USE_MOCKS: true,
}));

const logoutMock = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@/features/auth/useAuth", () => ({
  useLogout: () => logoutMock,
}));

vi.mock("@/features/jobs/AutomationPage", () => ({
  AutomationPage: () => <div data-testid="automation-page-mock" />,
}));

vi.mock("@/features/serviceOps/OpsPage", () => ({
  OpsPage: () => <div data-testid="ops-page-mock" />,
}));

function ManagementHarness() {
  const route = useNormalizedAppRoute();
  const location = useLocation();
  const nav = useAppNavigation();
  return (
    <div>
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
      {route.view !== "workspace" ? (
        <ManagementPage route={route} />
      ) : (
        <button type="button" onClick={() => nav.navigateSettings({})}>
          模拟工作区进入设置
        </button>
      )}
    </div>
  );
}

function renderManagement(initialEntry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <ManagementHarness />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  logoutMock.mockClear();
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes("min-width: 900px"),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
});

describe("ManagementPage shell and sidebar", () => {
  it("keeps the persistent desktop sidebar mounted while sections change and returns to workspace", async () => {
    renderManagement();
    fireEvent.click(screen.getByRole("button", { name: "模拟工作区进入设置" }));
    expect(await screen.findByTestId("settings-root")).toBeInTheDocument();
    const sidebar = screen.getByTestId("manage-side");
    expect(sidebar).toHaveClass("w-[232px]");
    expect(sidebar).toHaveClass("hidden");
    expect(sidebar).toHaveClass("min-[900px]:flex");
    expect(sidebar.tagName).toBe("ASIDE");
    expect(within(sidebar).getByRole("button", { name: "返回工作空间" })).toBeInTheDocument();

    const labels = [
      "外观",
      "模型与凭据",
      "联网搜索",
      "记忆与偏好",
      "自动化",
      "运维",
      "当前登录",
      "关于 Larness",
    ];
    for (const label of labels) {
      expect(within(sidebar).getByRole("button", { name: label })).toBeInTheDocument();
    }

    fireEvent.click(within(sidebar).getByRole("button", { name: "模型与凭据" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models");
    expect(within(sidebar).getByRole("button", { name: "模型与凭据" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByTestId("manage-side")).toBe(sidebar);
    expect(screen.getByRole("heading", { level: 1, name: "模型与凭据" })).toBeInTheDocument();

    fireEvent.click(within(sidebar).getByRole("button", { name: "联网搜索" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=web-search");
    expect(within(sidebar).getByRole("button", { name: "联网搜索" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(sidebar).getByRole("button", { name: "模型与凭据" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByTestId("manage-side")).toBe(sidebar);

    fireEvent.click(within(sidebar).getByRole("button", { name: "返回工作空间" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
    expect(screen.queryByTestId("manage-shell")).toBeNull();
    expect(screen.getByRole("button", { name: "模拟工作区进入设置" })).toBeInTheDocument();
  });

  it("pushes settings sections from the root list and exposes instance/summary rows", async () => {
    renderManagement("/?view=settings");
    const root = await screen.findByTestId("settings-root");
    const scope = within(root);
    expect(scope.getByRole("heading", { level: 1, name: "设置" })).toBeInTheDocument();
    for (const label of [
      "个性化",
      "AI 与工具",
      "实例",
      "管理",
      "外观",
      "模型与凭据",
      "联网搜索",
      "记忆与偏好",
      "当前登录",
      "关于 Larness",
    ]) {
      expect(scope.getByText(label, { exact: true })).toBeInTheDocument();
    }
    expect(scope.getByRole("button", { name: /外观/ })).toHaveTextContent("浅色");
    expect(scope.getByRole("button", { name: /模型与凭据/ })).toHaveTextContent("未配置");
    expect(scope.getByRole("button", { name: /联网搜索/ })).toHaveTextContent("未配置");
    expect(scope.getByRole("button", { name: /当前登录/ })).toHaveTextContent("本设备");
    fireEvent.click(scope.getByRole("button", { name: "关于 Larness" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=about");
    expect(screen.getByRole("heading", { level: 1, name: "关于 Larness" })).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByTestId("manage-side")).getByRole("button", { name: "外观" }),
    );
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=appearance");
    expect(screen.getAllByRole("heading", { level: 1, name: "外观" })).toHaveLength(1);
  });

  it("links the mobile management group rows to the automation and ops pages", async () => {
    renderManagement("/?view=settings");
    const root = await screen.findByTestId("settings-root");
    fireEvent.click(within(root).getByRole("button", { name: "自动化" }));
    expect(await screen.findByTestId("automation-page-mock")).toBeInTheDocument();
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation");
    fireEvent.click(
      within(screen.getByTestId("manage-side")).getByRole("button", { name: "返回工作空间" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "模拟工作区进入设置" }));
    const secondRoot = await screen.findByTestId("settings-root");
    fireEvent.click(within(secondRoot).getByRole("button", { name: "运维" }));
    expect(await screen.findByTestId("ops-page-mock")).toBeInTheDocument();
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=ops");
  });

  it("navigates automation and ops routes inside the persistent management shell", async () => {
    renderManagement("/?view=settings");
    const sidebar = screen.getByTestId("manage-side");
    fireEvent.click(within(sidebar).getByRole("button", { name: "自动化" }));
    expect(await screen.findByTestId("automation-page-mock")).toBeInTheDocument();
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation");
    expect(within(sidebar).getByRole("button", { name: "自动化" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByTestId("manage-side")).toBe(sidebar);
    fireEvent.click(within(sidebar).getByRole("button", { name: "运维" }));
    expect(await screen.findByTestId("ops-page-mock")).toBeInTheDocument();
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=ops");
    expect(within(sidebar).getByRole("button", { name: "运维" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(sidebar).getByRole("button", { name: "自动化" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByTestId("manage-side")).toBe(sidebar);

    fireEvent.click(within(sidebar).getByRole("button", { name: "返回工作空间" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
    fireEvent.click(screen.getByRole("button", { name: "模拟工作区进入设置" }));
    const root = await screen.findByTestId("settings-root");
    const manageGroup = within(root).getByRole("region", { name: "管理" });
    expect(manageGroup.parentElement).toHaveClass("min-[900px]:hidden");
  });

  it("confirms logout before invoking the real cleanup flow", async () => {
    renderManagement("/?view=settings");
    const sidebar = screen.getByTestId("manage-side");
    fireEvent.click(within(sidebar).getByRole("button", { name: "退出登录" }));
    const confirm = await screen.findByRole("alertdialog", { name: "退出登录？" });
    expect(confirm).toHaveTextContent("主机上运行的服务、自动化和任务不会停止");
    fireEvent.click(within(confirm).getByRole("button", { name: "取消" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(logoutMock).not.toHaveBeenCalled();

    fireEvent.click(within(sidebar).getByRole("button", { name: "退出登录" }));
    const second = await screen.findByRole("alertdialog", { name: "退出登录？" });
    fireEvent.click(within(second).getByRole("button", { name: "退出登录" }));
    await waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1));
  });
});

function LayoutProbe() {
  const layout = useManagementLayout();
  return <output data-testid="layout-probe">{`${layout.containerWidth}:${layout.isSplit}`}</output>;
}

describe("ManagementShell container breakpoint", () => {
  it("switches split layout at the 900px content container boundary without touching history", async () => {
    let measured = 899;
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function patchedRect() {
      if (this.getAttribute("data-testid") === "manage-main") {
        return {
          width: measured,
          height: 800,
          top: 0,
          left: 0,
          right: measured,
          bottom: 800,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return original.call(this);
    };
    try {
      render(
        <MemoryRouter>
          <ManagementShell
            route={{
              view: "settings",
              section: null,
              connection: null,
              scope: null,
              project: null,
              memory: null,
            }}
          >
            <LayoutProbe />
          </ManagementShell>
        </MemoryRouter>,
      );
      expect(screen.getByTestId("layout-probe")).toHaveTextContent("899:false");
      measured = 900;
      fireEvent(window, new Event("resize"));
      expect(screen.getByTestId("layout-probe")).toHaveTextContent("900:true");
      measured = 899;
      fireEvent(window, new Event("resize"));
      expect(screen.getByTestId("layout-probe")).toHaveTextContent("899:false");
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
    }
  });
});

// Ensure the test setup does not leak router effects after each render.
afterEach(() => {
  vi.restoreAllMocks();
});
