import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Navigate, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LarnessLogo } from "@/components/common/LarnessLogo";
import type { BootstrapData } from "@/lib/api";
import { AccessNotice } from "./AccessNotice";
import { AuthErrorState } from "./AuthFrame";
import { AuthShell } from "./AuthShell";
import { HomeRoute } from "./HomeRoute";

vi.mock("@/features/workspace/WorkspaceHome", () => ({
  WorkspaceHome: () => <div data-testid="workspace-home">workspace-home</div>,
}));

vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: vi.fn(() => true),
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
}));

const origin = window.location.origin;

function bootstrap(overrides: Partial<BootstrapData["auth"]> = {}): BootstrapData {
  return {
    app: { name: "Larness", version: "0.0.0" },
    initialized: true,
    auth: {
      authenticated: false,
      pairingEnabled: true,
      passkeyEnabled: true,
      passkeyOrigin: origin,
      passkeyRegistered: true,
      ...overrides,
    },
    features: { preview: false },
    serverTime: 1,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function apiError(code: string, status: number, details?: unknown): Response {
  return jsonResponse({ error: { code, message: code, details } }, status);
}

interface RecordedCall {
  path: string;
  method: string;
}

const calls: RecordedCall[] = [];
let handler: (path: string, method: string) => Response | Promise<Response>;

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = new URL(String(input), "http://localhost").pathname;
  const method = (init?.method ?? "GET").toUpperCase();
  calls.push({ path, method });
  return handler(path, method);
});

function renderRoute() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function pairingRequestCalls() {
  return calls.filter((call) => call.path === "/api/pairing/requests" && call.method === "POST");
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  calls.splice(0, calls.length);
  vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
  vi.mocked(startAuthentication).mockReset();
  handler = (path) => {
    if (path === "/api/bootstrap") return jsonResponse(bootstrap());
    if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
    throw new Error(`unexpected request: ${path}`);
  };
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("AuthShell and shared auth frame", () => {
  it("renders the V3.2.1 centered shell geometry, logo, title, domain and wrapping classes", () => {
    const { container } = render(
      <AuthShell
        title="使用 Passkey 登录"
        subtitle="通过 Face ID、指纹或设备 PIN 验证身份。"
        domain="[2001:db8:85a3::8a2e:370:7334]:8443"
        actions={<button type="button">主操作</button>}
        help={<p>换一台设备时，请在运行 Larness 的主机上批准申请。</p>}
      />,
    );
    const main = container.querySelector("main");
    expect(main?.className).toContain("min-h-dvh");
    expect(main?.className).toContain("bg-ds-page");
    expect(main?.className).toContain("font-ds");
    expect(main?.className).not.toContain("max-w-[420px]");
    expect(main?.className).not.toContain("shadow-card");

    const block = container.querySelector("[data-auth-block]");
    expect(block?.className).toContain("max-w-[360px]");
    expect(block?.className).toContain("mx-auto");
    expect(block?.className).toContain("-translate-y-[3vh]");
    expect(block?.className).toContain("text-center");

    const logo = container.querySelector("[data-auth-logo]");
    expect(logo?.className).toContain("size-16");
    expect(logo?.className).toContain("rounded-ds-auth-logo");
    expect(logo?.className).toContain("bg-ds-content");
    expect(logo?.className).toContain("shadow-ds-auth-logo");
    expect(logo?.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 32 32");
    expect(logo?.querySelector("svg")?.getAttribute("class")).toContain("size-[34px]");

    const title = screen.getByRole("heading", { level: 1, name: "使用 Passkey 登录" });
    expect(title.className).toContain("mt-[22px]");
    expect(title.className).toContain("ds-type-auth-title");
    expect(title.className).toContain("font-semibold");
    expect(title.className).toContain("ds-wrap-balance");

    const domain = screen.getByText("[2001:db8:85a3::8a2e:370:7334]:8443");
    expect(domain.className).toContain("mt-1.5");
    expect(domain.className).toContain("ds-type-auth-domain");
    expect(domain.className).toContain("text-ds-ink-2");
    expect(domain.className).toContain("ds-wrap-anywhere");
    expect(screen.getByText("通过 Face ID、指纹或设备 PIN 验证身份。")).toBeInTheDocument();

    const actions = container.querySelector("[data-auth-actions]");
    expect(actions?.className).toContain("mt-9");
    expect(actions?.className).not.toContain("dark:");
  });

  it("omits the subtitle node when no description is provided", () => {
    const { container } = render(
      <AuthShell
        title="欢迎使用 Larness"
        domain="localhost:3210"
        actions={<button type="button">使用 Passkey 登录</button>}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "欢迎使用 Larness" })).toBeInTheDocument();
    const hero = screen.getByRole("heading", { level: 1 }).parentElement;
    expect(hero?.children).toHaveLength(3);
    expect(hero?.querySelectorAll("p")).toHaveLength(1);
    expect(screen.queryByText(/Face ID/)).not.toBeInTheDocument();
    expect(container.querySelector("[data-auth-actions]")?.className).toContain("mt-9");
  });

  it("toggles help with keyboard semantics, inert/hidden closed state and no requests", async () => {
    render(
      <AuthShell
        title="使用 Passkey 登录"
        domain="localhost:3210"
        help={<p>帮助内容：由本机 TUI 批准申请并输入配对码。</p>}
      />,
    );
    const user = userEvent.setup();
    const toggle = screen.getByRole("button", { name: "无法登录？" });
    const panel = screen.getByText(/帮助内容/).closest("[data-auth-help-content]");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "login-help");
    expect(toggle.className).toContain("min-h-11");
    expect(toggle.className).toContain("ds-focus-ring");
    expect(panel).toHaveAttribute("inert");
    expect(panel).toHaveAttribute("aria-hidden", "true");

    toggle.focus();
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveAttribute("inert");
    expect(panel).not.toHaveAttribute("aria-hidden");
    expect(toggle.querySelector("svg")?.getAttribute("class") ?? "").toContain("rotate-180");

    await user.keyboard(" ");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(panel).toHaveAttribute("inert");
    expect(panel).toHaveAttribute("aria-hidden", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renders a stable safe service error without raw exception text and keeps retry reachable", async () => {
    const retry = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<AuthErrorState onRetry={retry} />);
    expect(screen.getByRole("heading", { level: 1, name: "无法连接本机服务" })).toBeInTheDocument();
    expect(screen.getByText("请确认 Larness 正在运行。")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "重试" });
    expect(button.className).toContain("min-h-[52px]");
    expect(button.className).toContain("rounded-ds-auth-primary");

    await user.click(button);
    expect(retry).toHaveBeenCalledTimes(1);

    rerender(<AuthErrorState onRetry={retry} retrying />);
    const loading = screen.getByRole("button", { name: "重试" });
    expect(loading).toBeDisabled();
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(loading.className).toContain("min-h-[52px]");
    expect(screen.queryByRole("button", { name: "注册 Passkey" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("SECRET");
  });

  it("renders all four access notices inside the new shell and preserves localhost link semantics", () => {
    const view = render(<AccessNotice kind="uninitialized" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "工作空间尚未初始化" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/pnpm run tui/)).toBeInTheDocument();
    expect(view.container.querySelector("main")?.className).toContain("bg-ds-page");
    expect(view.container.querySelector("[data-auth-logo]")).not.toBeNull();

    view.rerender(<AccessNotice kind="loopback-ip" />);
    expect(screen.getByRole("heading", { level: 1, name: "请使用 localhost 访问" })).toBeVisible();
    const expected = `http://localhost${window.location.port ? `:${window.location.port}` : ""}`;
    const link = screen.getByRole("link", { name: expected });
    expect(link).toHaveAttribute("href", expected);
    expect(link.className).toContain("text-ds-brand");
    expect(link.className).toContain("ds-focus-ring");
    expect(link.className).toContain("ds-wrap-anywhere");

    view.rerender(<AccessNotice kind="lan-http" />);
    expect(screen.getByRole("heading", { level: 1, name: "需要 HTTPS 域名" })).toBeVisible();
    expect(screen.getByText(/不提供配对、登录或工作区访问/)).toBeInTheDocument();

    view.rerender(<AccessNotice kind="https-disabled" />);
    expect(screen.getByRole("heading", { level: 1, name: "当前域名不可用" })).toBeVisible();
    expect(screen.getByText(/请在本机 Larness TUI 中核对来源状态后再试/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders the folded-page logo as an accessible-hidden SVG with a unique mask id", () => {
    const { container } = render(
      <>
        <LarnessLogo />
        <LarnessLogo />
      </>,
    );
    const svgs = container.querySelectorAll("svg");
    expect(svgs).toHaveLength(2);
    for (const svg of svgs) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.getAttribute("focusable")).toBe("false");
    }
    const firstMask = svgs[0]?.querySelector("mask")?.getAttribute("id");
    const secondMask = svgs[1]?.querySelector("mask")?.getAttribute("id");
    expect(firstMask).toBeTruthy();
    expect(secondMask).toBeTruthy();
    expect(firstMask).not.toBe(secondMask);
  });
});

describe("V3.2.1 login view states", () => {
  it("shows L1 login with main/secondary hierarchy, help and no automatic auth requests", async () => {
    const view = renderRoute();
    expect(
      await screen.findByRole("heading", { level: 1, name: "欢迎使用 Larness" }),
    ).toBeVisible();
    expect(screen.queryByText("通过 Face ID、指纹或设备 PIN 验证身份。")).not.toBeInTheDocument();
    expect(view.container.querySelector("[data-auth-help-content]")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(screen.getByText(window.location.host)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    const help = screen.getByRole("button", { name: "无法登录？" });
    expect(help).toHaveAttribute("aria-controls", "login-help");
    await userEvent.setup().click(help);
    expect(screen.getByText(/由系统通过 Face ID、指纹或设备 PIN 验证身份/)).toBeInTheDocument();
    expect(view.container.querySelector("main")?.className).toContain("min-h-dvh");
    expect(calls.some((call) => call.path === "/api/webauthn/authentication/options")).toBe(false);
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Origin|Challenge|Enrollment|RP ID/);
  });

  it("renders L2 login progress with stable geometry, disabled secondary/help and no auto registration", async () => {
    let finishOptions: (response: Response) => void = () => undefined;
    handler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap());
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/webauthn/authentication/options") {
        return new Promise<Response>((resolve) => {
          finishOptions = resolve;
        });
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    const user = userEvent.setup();
    const login = await screen.findByRole("button", { name: "使用 Passkey 登录" });
    const register = screen.getByRole("button", { name: "注册 Passkey" });
    const help = screen.getByRole("button", { name: "无法登录？" });
    const heightClasses = [...login.classList].filter((name) => name.includes("min-h"));

    await user.click(login);
    const busy = await screen.findByRole("button", { name: "正在验证…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy.querySelector("svg")).not.toBeNull();
    expect([...busy.classList].filter((name) => name.includes("min-h"))).toEqual(heightClasses);
    expect(register).toBeDisabled();
    expect(help).toBeDisabled();
    expect(pairingRequestCalls()).toHaveLength(0);

    finishOptions(
      jsonResponse({
        challengeId: "ch_1",
        options: { challenge: "challenge_1", rpId: "localhost" },
      }),
    );
    vi.mocked(startAuthentication).mockRejectedValue(
      new DOMException("cancelled", "NotAllowedError"),
    );
    await waitFor(() => expect(vi.mocked(startAuthentication)).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/已取消 Passkey 登录/)).toBeInTheDocument();
  });

  it("renders L3 as a persistent v321 error Toast with retry/close and restored main actions", async () => {
    vi.mocked(startAuthentication).mockRejectedValue(
      new DOMException("cancelled", "NotAllowedError"),
    );
    handler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap());
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/webauthn/authentication/options") {
        return jsonResponse({
          challengeId: "ch_1",
          options: { challenge: "challenge_1", rpId: "localhost" },
        });
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    const user = userEvent.setup();
    const login = await screen.findByRole("button", { name: "使用 Passkey 登录" });
    await user.click(login);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("已取消 Passkey 登录");
    expect(alert.className).toContain("rounded-ds-button");
    expect(alert.className).toContain("bg-ds-content");
    expect(screen.getByRole("button", { name: "重试" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "关闭错误消息" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeEnabled();
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(
      calls.filter((call) => call.path === "/api/webauthn/authentication/options"),
    ).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "重试" }));
    await waitFor(() =>
      expect(
        calls.filter((call) => call.path === "/api/webauthn/authentication/options"),
      ).toHaveLength(2),
    );
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("renders L4 unsupported browser state without actions, help or any request", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(false);
    handler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法使用 Passkey" }),
    ).toBeVisible();
    expect(
      screen.getByText("当前浏览器不支持 WebAuthn / Passkey，无法登录或注册。"),
    ).toBeInTheDocument();
    expect(screen.getByText(/请更换支持 Passkey 的浏览器/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(calls.some((call) => call.path.startsWith("/api/pairing"))).toBe(false);
    expect(calls.some((call) => call.path.startsWith("/api/webauthn"))).toBe(false);
  });
});
