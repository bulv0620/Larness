import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Navigate, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BootstrapData, SessionData } from "@/lib/api";
import { AuthScreen } from "./AuthScreen";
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
const storageKey = "larness.pairing.request";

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

function sessionData(): SessionData {
  return {
    clientSessionId: "bs_1",
    deviceId: "dev_1",
    kind: "passkey",
    createdAt: 1,
    expiresAt: Date.now() + 60_000,
    csrfToken: "csrf",
    capabilities: ["workspace.read", "workspace.write"],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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

interface ParsedInit {
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

interface RecordedCall extends ParsedInit {
  path: string;
}

const calls: RecordedCall[] = [];
let handler: (path: string, init: ParsedInit) => Response | Promise<Response>;

function parseInit(init?: RequestInit): ParsedInit {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries((init?.headers ?? {}) as Record<string, string>)) {
    headers[key.toLowerCase()] = String(value);
  }
  let body: unknown;
  if (typeof init?.body === "string") {
    try {
      body = JSON.parse(init.body);
    } catch {
      body = init.body;
    }
  }
  return { method: (init?.method ?? "GET").toUpperCase(), headers, body };
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = new URL(String(input), "http://localhost").pathname;
  const parsed = parseInit(init);
  calls.push({ path, ...parsed });
  return handler(path, parsed);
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

function callsTo(path: string, method?: string) {
  return calls.filter(
    (call) => call.path === path && (method === undefined || call.method === method),
  );
}

function pairingRequestCalls() {
  return callsTo("/api/pairing/requests", "POST");
}

function storeWaitingRequest(overrides: Record<string, unknown> = {}) {
  const request = {
    requestId: "req_code",
    shortCode: "123456",
    pollToken: "poll-secret",
    expiresAt: Date.now() + 600_000,
    ...overrides,
  };
  window.sessionStorage.setItem(storageKey, JSON.stringify(request));
  return request;
}

function optionsPayload() {
  return {
    challengeId: "reg_ch_1",
    options: { challenge: "reg-challenge", rp: { id: "localhost", name: "Larness" } },
  };
}

function registrationResponse() {
  return {
    id: "cred_new",
    rawId: "cred_new",
    response: { clientDataJSON: "e30", attestationObject: "e30" },
    type: "public-key" as const,
    clientExtensionResults: {},
  };
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  calls.splice(0, calls.length);
  window.sessionStorage.clear();
  vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
  vi.mocked(startRegistration).mockReset();
  handler = (path) => {
    if (path === "/api/bootstrap") return jsonResponse(bootstrap());
    if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
    throw new Error(`unexpected request: ${path}`);
  };
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  document.body.innerHTML = "";
});

describe("registration views R1-R9", () => {
  it("renders R1 first registration and R2 candidate domain with help and no automatic requests", async () => {
    handler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap({ passkeyRegistered: false }));
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      throw new Error(`unexpected request: ${path}`);
    };
    const view = renderRoute();
    expect(await screen.findByRole("heading", { level: 1, name: "注册 Passkey" })).toBeVisible();
    expect(screen.getByText("注册需要在本机批准。")).toBeInTheDocument();
    const register = screen.getByRole("button", { name: "注册 Passkey" });
    expect(register.className).toContain("min-h-[52px]");
    expect(register.className).toContain("rounded-ds-auth-primary");
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(calls.some((call) => call.path.startsWith("/api/webauthn"))).toBe(false);

    const user = userEvent.setup();
    const help = screen.getByRole("button", { name: "如何注册？" });
    expect(help).toHaveAttribute("aria-controls", "register-help");
    await user.click(help);
    expect(help).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/在运行 Larness 的本机 TUI 中批准申请/)).toBeInTheDocument();
    expect(screen.getByText("输入本机显示的配对码。")).toBeInTheDocument();
    expect(screen.getByText("按系统提示创建 Passkey。")).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);

    view.unmount();
    cleanup();
    calls.splice(0, calls.length);
    handler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(
          bootstrap({
            pairingEnabled: true,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: "https://agent.example.test",
          }),
        );
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    expect(await screen.findByRole("heading", { level: 1, name: "注册 Passkey" })).toBeVisible();
    expect(screen.getByText("此域名需要在本机确认。")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeVisible();
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("renders R3 creating and R4 waiting with short code, expiry and explicit creation only", async () => {
    const pending = deferred<Response>();
    handler = (path, init) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap({ passkeyRegistered: false }));
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests" && init.method === "POST") return pending.promise;
      if (path === "/api/pairing/requests/req_wait") {
        expect(init.headers["x-pairing-token"]).toBe("poll-secret");
        return jsonResponse({ status: "pending", expiresAt: Date.now() + 600_000 });
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    const user = userEvent.setup();
    expect(await screen.findByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "注册 Passkey" }));

    const creating = await screen.findByRole("button", { name: "正在创建申请…" });
    expect(creating).toBeDisabled();
    expect(creating).toHaveAttribute("aria-busy", "true");
    expect(creating.className).toContain("min-h-[52px]");
    expect(screen.queryByRole("button", { name: "注册 Passkey" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "如何注册？" })).not.toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(1);

    pending.resolve(
      jsonResponse(
        {
          requestId: "req_wait",
          shortCode: "123456",
          pollToken: "poll-secret",
          expiresAt: Date.now() + 600_000,
        },
        201,
      ),
    );
    expect(await screen.findByText("123456")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "等待本机批准" })).toBeVisible();
    expect(screen.getByText("请在本机 TUI 中批准此次申请。")).toBeInTheDocument();
    expect(screen.getByText("短编号")).toBeInTheDocument();
    expect(screen.getByText(/有效期至/)).toBeInTheDocument();
    expect(screen.getByText("123456").className).toContain("font-ds-mono");
    expect(screen.getByText("123456").className).toContain("text-[32px]");
    expect(document.body.textContent).not.toContain("poll-secret");
    const waiting = document.querySelector("[data-auth-stage='waiting']");
    expect(waiting).toHaveAttribute("data-request-id", "req_wait");
    expect(pairingRequestCalls()).toHaveLength(1);
    await waitFor(() =>
      expect(callsTo("/api/pairing/requests/req_wait").length).toBeGreaterThanOrEqual(1),
    );
  });

  it("renders R5 code form and R6 inline FieldError for CODE_INVALID without Toast, preserving input and focus", async () => {
    storeWaitingRequest();
    let redeemAttempt = 0;
    handler = (path, init) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests/req_code") {
        return jsonResponse({ status: "approved", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/pairing/redeem" && init.method === "POST") {
        redeemAttempt += 1;
        const body = init.body as { code: string; requestId: string };
        expect(init.headers["x-pairing-token"]).toBe("poll-secret");
        if (body.code === "WRONG") {
          return apiError("CODE_INVALID", 400, { attemptsLeft: 4 });
        }
        expect(body).toMatchObject({ requestId: "req_code", code: "ABCDE-12345" });
        return jsonResponse({
          status: "passkey_required",
          requestId: "req_code",
          enrollmentExpiresAt: Date.now() + 300_000,
        });
      }
      if (path === "/api/webauthn/registration/options") return jsonResponse(optionsPayload());
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    const user = userEvent.setup();
    expect(await screen.findByRole("heading", { name: "输入配对码" })).toBeVisible();
    expect(document.body.textContent).not.toContain("poll-secret");
    expect(window.location.href).not.toContain("poll-secret");
    const input = screen.getByLabelText("配对码");
    expect(input).toHaveAttribute("placeholder", "XXXXX-XXXXX");
    expect(input).toHaveAttribute("autocomplete", "one-time-code");
    expect(input.className).toContain("min-h-[52px]");
    expect(input.className).toContain("ds-auth-code-input");
    expect(input.className).toContain("rounded-ds-button");
    const submit = screen.getByRole("button", { name: "兑换配对码" });
    expect(submit).toBeDisabled();

    await user.type(input, "wrong");
    expect(input).toHaveValue("WRONG");
    await user.click(submit);
    const errorText = await screen.findByText("配对码不正确，剩余 4 次尝试");
    expect(input).toHaveValue("WRONG");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const errorElement = document.getElementById(describedBy ?? "");
    expect(errorElement).toHaveTextContent("配对码不正确，剩余 4 次尝试");
    expect(errorElement).toHaveAttribute("role", "alert");
    expect(errorElement?.className).toContain("[overflow-wrap:anywhere]");
    expect(errorElement?.className).toContain("text-ds-danger");
    expect(errorElement?.className).toContain("text-[12.5px]");
    expect(errorElement?.contains(errorText)).toBe(true);
    expect(input).toHaveFocus();
    const toastLayer = document.querySelector("[data-larness-toast-layer]");
    expect(toastLayer?.textContent ?? "").not.toContain("配对码不正确");
    expect(redeemAttempt).toBe(1);
    expect(pairingRequestCalls()).toHaveLength(0);

    await user.clear(input);
    expect(screen.queryByText("配对码不正确，剩余 4 次尝试")).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute("aria-invalid");
    await user.type(input, "abcde-12345");
    await user.click(screen.getByRole("button", { name: "兑换配对码" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "创建 Passkey" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/之后才能进入工作台/)).not.toBeInTheDocument();
    expect(screen.getByText(/有效期至/)).toBeInTheDocument();
    expect(redeemAttempt).toBe(2);
    expect(screen.queryByText("配对码不正确，剩余 4 次尝试")).not.toBeInTheDocument();
  });

  it("keeps RATE_LIMITED as a v321 Toast instead of inline code validation", async () => {
    storeWaitingRequest();
    handler = (path, init) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap({ passkeyRegistered: false }));
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests/req_code") {
        return jsonResponse({ status: "approved", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/pairing/redeem" && init.method === "POST") {
        return apiError("RATE_LIMITED", 429);
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    const user = userEvent.setup();
    const input = await screen.findByLabelText("配对码");
    await user.type(input, "ABCDE-12345");
    await user.click(screen.getByRole("button", { name: "兑换配对码" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("尝试过于频繁，请稍后再试");
    expect(alert.closest("[data-larness-toast-layer]")).not.toBeNull();
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).toHaveValue("ABCDE-12345");
    expect(screen.queryByText(/配对码不正确/)).not.toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("renders R7 enrollment preparing/ready/creating, handles cancellation and retries without auto registration", async () => {
    storeWaitingRequest();
    const options = deferred<Response>();
    let authenticated = false;
    handler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap({ passkeyRegistered: false }));
      if (path === "/api/auth/session") {
        return authenticated ? jsonResponse(sessionData()) : apiError("UNAUTHENTICATED", 401);
      }
      if (path === "/api/pairing/requests/req_code") {
        return jsonResponse({ status: "enrollment_pending", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/webauthn/registration/options") return options.promise;
      if (path === "/api/webauthn/registration/verify") {
        authenticated = true;
        return jsonResponse({ ...sessionData(), clientSessionId: "bs_new" }, 201);
      }
      throw new Error(`unexpected request: ${path}`);
    };
    const registration = deferred<unknown>();
    vi.mocked(startRegistration)
      .mockReturnValueOnce(registration.promise as never)
      .mockResolvedValueOnce(registrationResponse() as never);
    renderRoute();
    expect(await screen.findByRole("heading", { name: "创建 Passkey" })).toBeVisible();
    expect(screen.getByText("已恢复同一注册申请的注册窗口。")).toBeInTheDocument();
    const preparing = screen.getByRole("button", { name: "正在准备…" });
    expect(preparing).toBeDisabled();
    expect(preparing).toHaveAttribute("aria-busy", "true");
    expect(preparing.className).toContain("min-h-[52px]");
    expect(callsTo("/api/webauthn/registration/options")).toHaveLength(1);

    options.resolve(jsonResponse(optionsPayload()));
    const create = await screen.findByRole("button", { name: "创建 Passkey" });
    await waitFor(() => expect(create).toBeEnabled());
    const user = userEvent.setup();
    await user.dblClick(create);
    const creating = await screen.findByRole("button", { name: "正在创建…" });
    expect(creating).toBeDisabled();
    expect(creating).toHaveAttribute("aria-busy", "true");
    expect(startRegistration).toHaveBeenCalledTimes(1);

    registration.reject(new DOMException("cancelled", "NotAllowedError"));
    const cancelAlert = await screen.findByRole("alert");
    expect(cancelAlert.textContent).toContain("已取消创建 Passkey，可重试。");
    const retryCreate = await screen.findByRole("button", { name: "创建 Passkey" });
    expect(retryCreate).toBeEnabled();
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(callsTo("/api/webauthn/registration/options")).toHaveLength(1);

    await user.click(retryCreate);
    expect(await screen.findByTestId("workspace-home")).toBeInTheDocument();
    expect(startRegistration).toHaveBeenCalledTimes(2);
    expect(callsTo("/api/webauthn/registration/verify")).toHaveLength(1);
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("retries enrollment options only on explicit Toast retry and after CHALLENGE_EXPIRED", async () => {
    storeWaitingRequest();
    let optionsAttempt = 0;
    handler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap({ passkeyRegistered: false }));
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests/req_code") {
        return jsonResponse({ status: "enrollment_pending", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/webauthn/registration/options") {
        optionsAttempt += 1;
        if (optionsAttempt === 1) return apiError("INTERNAL", 500);
        return jsonResponse(optionsPayload());
      }
      if (path === "/api/webauthn/registration/verify") {
        return apiError("CHALLENGE_EXPIRED", 410);
      }
      throw new Error(`unexpected request: ${path}`);
    };
    vi.mocked(startRegistration).mockResolvedValue(registrationResponse() as never);
    renderRoute();
    const user = userEvent.setup();
    expect(await screen.findByRole("heading", { name: "创建 Passkey" })).toBeVisible();
    const firstAlert = await screen.findByRole("alert");
    expect(firstAlert.textContent).toContain("注册操作失败，请重试。");
    expect(callsTo("/api/webauthn/registration/options")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "正在准备…" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "重试" }));
    const create = await screen.findByRole("button", { name: "创建 Passkey" });
    await waitFor(() => expect(create).toBeEnabled());
    expect(callsTo("/api/webauthn/registration/options")).toHaveLength(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(create);
    const secondAlert = await screen.findByRole("alert");
    expect(secondAlert.textContent).toContain("注册操作失败，请重试。");
    expect(callsTo("/api/webauthn/registration/options")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "正在准备…" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "重试" }));
    const readyAgain = await screen.findByRole("button", { name: "创建 Passkey" });
    await waitFor(() => expect(readyAgain).toBeEnabled());
    expect(callsTo("/api/webauthn/registration/options")).toHaveLength(3);
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("renders R8 structured error, clears stored request and reapplies only on explicit click", async () => {
    let count = 0;
    handler = (path, init) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap({ passkeyRegistered: false }));
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests" && init.method === "POST") {
        count += 1;
        return jsonResponse(
          {
            requestId: `req_${count}`,
            shortCode: count === 1 ? "111111" : "222222",
            pollToken: `poll-${count}`,
            expiresAt: Date.now() + 600_000,
          },
          201,
        );
      }
      if (path === "/api/pairing/requests/req_1") {
        return jsonResponse({ status: "denied", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/pairing/requests/req_2") {
        return jsonResponse({ status: "pending", expiresAt: Date.now() + 600_000 });
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "注册 Passkey" }));
    expect(await screen.findByRole("heading", { name: "注册未完成" })).toBeVisible();
    const panel = document.querySelector("[data-auth-error-panel]");
    expect(panel?.className).toContain("rounded-ds-auth-panel");
    expect(panel?.className).toContain("bg-ds-content");
    expect(panel?.className).toContain("shadow-ds-soft");
    expect(panel?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("本机已拒绝该注册申请，可重新申请。")).toBeInTheDocument();
    expect(window.sessionStorage.getItem(storageKey)).toBeNull();
    expect(screen.queryByRole("button", { name: "返回登录" })).not.toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(pairingRequestCalls()).toHaveLength(1);

    const reapply = screen.getByRole("button", { name: "重新申请" });
    expect(reapply.className).toContain("min-h-[52px]");
    await user.click(reapply);
    expect(await screen.findByText("222222")).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(2);
  });

  it("routes ENROLLMENT_EXPIRED to R8 and clears the stored request", async () => {
    storeWaitingRequest();
    handler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap({ passkeyRegistered: false }));
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests/req_code") {
        return jsonResponse({ status: "approved", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/pairing/redeem") {
        return jsonResponse({
          status: "passkey_required",
          requestId: "req_code",
          enrollmentExpiresAt: Date.now() + 300_000,
        });
      }
      if (path === "/api/webauthn/registration/options") {
        return apiError("ENROLLMENT_EXPIRED", 410);
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    const user = userEvent.setup();
    const input = await screen.findByLabelText("配对码");
    await user.type(input, "ABCDE-12345");
    await user.click(screen.getByRole("button", { name: "兑换配对码" }));
    expect(await screen.findByRole("heading", { name: "注册未完成" })).toBeVisible();
    expect(screen.getByText("注册窗口已过期或来源已变化，请重新申请。")).toBeInTheDocument();
    expect(window.sessionStorage.getItem(storageKey)).toBeNull();
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "重新申请" })).toBeInTheDocument();
  });

  it("maps HTTPS_REQUIRED to a safe Toast and returns to idle without auto retry", async () => {
    handler = (path, init) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap({ passkeyRegistered: false }));
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests" && init.method === "POST") {
        return apiError("HTTPS_REQUIRED", 403);
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "注册 Passkey" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("当前连接不是 HTTPS");
    expect(alert.textContent).toContain("localhost");
    expect(screen.getByRole("heading", { name: "注册 Passkey" })).toBeVisible();
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeEnabled();
    expect(pairingRequestCalls()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "关闭错误消息" })).toBeInTheDocument();
  });
});

describe("entry state and P1-04 revocation boundaries", () => {
  it("renders S-28 current source unavailable in the shared shell with no actions or requests", () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AuthScreen
            bootstrap={bootstrap({
              pairingEnabled: false,
              passkeyEnabled: false,
              passkeyRegistered: false,
            })}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "当前来源不可用" })).toBeVisible();
    expect(screen.getByText("请在本机 TUI 中核对访问来源。")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("distinguishes remaining RP credentials, last credential, cross-RP and candidate entries from the latest bootstrap", async () => {
    let registered = true;
    handler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: registered }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      throw new Error(`unexpected request: ${path}`);
    };
    const view = renderRoute();
    expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/其他设备|凭据数量|已撤销|撤销原因/);
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(calls.some((call) => call.path.startsWith("/api/webauthn"))).toBe(false);
    view.unmount();
    cleanup();

    registered = false;
    calls.splice(0, calls.length);
    renderRoute();
    expect(await screen.findByRole("heading", { name: "注册 Passkey" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
    cleanup();

    calls.splice(0, calls.length);
    handler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(
          bootstrap({
            passkeyRegistered: true,
            passkeyOrigin: "https://other.example.test",
          }),
        );
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    expect(await screen.findByRole("heading", { name: "注册 Passkey" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
    cleanup();

    calls.splice(0, calls.length);
    handler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(
          bootstrap({
            pairingEnabled: true,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: "https://candidate.example.test",
          }),
        );
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    expect(await screen.findByRole("heading", { name: "注册 Passkey" })).toBeVisible();
    expect(screen.getByText("此域名需要在本机确认。")).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("does not show an auth entry or error page while the first session state is still undetermined", async () => {
    const pending = deferred<Response>();
    handler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap());
      if (path === "/api/auth/session") return pending.promise;
      throw new Error(`unexpected request: ${path}`);
    };
    renderRoute();
    await waitFor(() => expect(callsTo("/api/auth/session")).toHaveLength(1));
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "注册 Passkey" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "无法连接本机服务" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    pending.resolve(apiError("UNAUTHENTICATED", 401));
    expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
  });
});
