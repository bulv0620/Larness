import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/app/ThemeProvider";
import { ManagementPage } from "@/features/management/ManagementPage";
import { useNormalizedAppRoute } from "@/navigation/useAppNavigation";

vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  USE_MOCKS: true,
}));

function mockMatchMedia(desktop: boolean, prefersDark = false) {
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes("min-width: 900px")
        ? desktop
        : query.includes("prefers-color-scheme: dark")
          ? prefersDark
          : false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

let simulateSystemBack: (() => void) | null = null;

function Harness() {
  const route = useNormalizedAppRoute();
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    simulateSystemBack = () => navigate(-1);
    return () => {
      simulateSystemBack = null;
    };
  }, [navigate]);
  return (
    <div>
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
      {route.view === "settings" ? <ManagementPage route={route} /> : null}
    </div>
  );
}

function renderSettings(
  entry:
    | string
    | { pathname: string; search: string; state?: unknown }
    | Array<{ pathname: string; search: string; state?: unknown }>,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={Array.isArray(entry) ? entry : [entry]}>
          <Harness />
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Appearance desktop page", () => {
  it("renders the three theme radio rows and applies/persists the selected preference", async () => {
    mockMatchMedia(true);
    const user = userEvent.setup();
    renderSettings("/?view=settings&section=appearance");

    const page = await screen.findByTestId("appearance-page");
    expect(within(page).getByRole("heading", { level: 1, name: "外观" })).toBeInTheDocument();
    const group = within(page).getByRole("radiogroup", { name: "主题" });
    const light = within(group).getByRole("radio", { name: "浅色" });
    const dark = within(group).getByRole("radio", { name: "深色" });
    const system = within(group).getByRole("radio", { name: "跟随系统" });
    expect(light).toHaveAttribute("aria-checked", "true");
    expect(dark).toHaveAttribute("aria-checked", "false");
    expect(system).toHaveAttribute("aria-checked", "false");
    expect(page).not.toHaveTextContent("主题作用于对话、菜单、编辑器、终端与弹层。");

    await user.click(dark);
    expect(dark).toHaveAttribute("aria-checked", "true");
    expect(light).toHaveAttribute("aria-checked", "false");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("larness.theme")).toBe("dark");

    await user.keyboard("{ArrowDown}");
    expect(system).toHaveAttribute("aria-checked", "true");
    expect(system).toHaveFocus();
    expect(localStorage.getItem("larness.theme")).toBe("system");
    await user.keyboard("{ArrowDown}");
    expect(light).toHaveAttribute("aria-checked", "true");
    expect(light).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(system).toHaveAttribute("aria-checked", "true");
  });

  it("does not add a duplicate heading above theme rows and keeps back navigation on mobile only", async () => {
    mockMatchMedia(true);
    renderSettings("/?view=settings&section=appearance");
    await screen.findByTestId("appearance-page");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByTestId("manage-side")).toBeInTheDocument();
  });
});

describe("Appearance mobile sheet", () => {
  it("keeps settings root mounted behind the sheet, applies a theme and returns focus on close", async () => {
    mockMatchMedia(false);
    const user = userEvent.setup();
    renderSettings("/?view=settings");

    const root = await screen.findByTestId("settings-root");
    const appearanceRow = within(root).getByRole("button", { name: /外观/ });
    await user.click(appearanceRow);
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=appearance");
    expect(screen.getByTestId("settings-root")).toBe(root);

    const sheet = await screen.findByRole("dialog", { name: "外观" });
    expect(sheet).toHaveTextContent("主题作用于对话、菜单、编辑器、终端与弹层。");
    expect(within(sheet).getByRole("radiogroup", { name: "主题" })).toBeInTheDocument();
    expect(within(sheet).queryByRole("heading", { name: "主题" })).toBeNull();
    expect(within(sheet).getAllByTestId("appearance-radio")).toHaveLength(3);
    expect(
      within(sheet)
        .getAllByTestId("appearance-radio")
        .filter((dot) => dot.dataset.selected === "true"),
    ).toHaveLength(1);
    expect(sheet.querySelector("svg.text-ds-brand")).toBeNull();
    await user.click(within(sheet).getByRole("radio", { name: "深色" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=appearance");
    expect(within(sheet).getByRole("radio", { name: "深色" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await user.click(within(sheet).getByRole("button", { name: "关闭外观" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings"));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "外观" })).toBeNull());
    // The underlying root row is restored as focus target.
    await waitFor(() =>
      expect(
        within(screen.getByTestId("settings-root")).getByRole("button", { name: /外观/ }),
      ).toHaveFocus(),
    );
  });

  it("closes the appearance sheet when browser/system back returns to the settings root", async () => {
    mockMatchMedia(false);
    renderSettings([
      { pathname: "/", search: "?view=settings" },
      {
        pathname: "/",
        search: "?view=settings&section=appearance",
        state: {
          __larnessNav: {
            origin: "workspace",
            depth: 1,
            parent: { to: "/?view=settings", label: "设置" },
          },
        },
      },
    ]);
    expect(await screen.findByRole("dialog", { name: "外观" })).toBeInTheDocument();
    act(() => {
      simulateSystemBack?.();
    });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "外观" })).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings");
    await waitFor(() =>
      expect(
        within(screen.getByTestId("settings-root")).getByRole("button", { name: /外观/ }),
      ).toHaveFocus(),
    );
  });
});
