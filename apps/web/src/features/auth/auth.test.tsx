import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Navigate, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BootstrapData, SessionData } from "@/lib/api";
import { accessNoticeFor } from "./AccessNotice";
import { HomeRoute } from "./HomeRoute";

vi.mock("@/features/workspace/WorkspaceHome", () => ({
  WorkspaceHome: () => <div data-testid="workspace-home">workspace-home</div>,
}));

vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: vi.fn(() => false),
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

function sessionData(): SessionData {
  return {
    clientSessionId: "bs_1",
    deviceId: "dev_1",
    kind: "passkey",
    createdAt: 1,
    expiresAt: Date.now() + 60_000,
    csrfToken: "csrf",
    capabilities: ["workspace.read", "workspace.write"],
    passkey: { backupEligible: true, backupState: true },
  };
}

function authenticationResponse() {
  return {
    id: "cred_1",
    rawId: "cred_1",
    response: {
      clientDataJSON: "e30",
      authenticatorData: "e30",
      signature: "e30",
    },
    type: "public-key" as const,
    clientExtensionResults: {},
  };
}

function registrationResponse() {
  return {
    id: "cred_new",
    rawId: "cred_new",
    response: {
      clientDataJSON: "e30",
      attestationObject: "e30",
    },
    type: "public-key" as const,
    clientExtensionResults: {},
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function apiError(code: string, status: number, details?: unknown): Response {
  return jsonResponse({ error: { code, message: code, details } }, status);
}

interface RecordedCall {
  path: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function extractInit(init?: RequestInit): {
  method: string;
  headers: Record<string, string>;
  body: unknown;
} {
  const rawHeaders = (init?.headers ?? {}) as Record<string, string>;
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) headers[key.toLowerCase()] = String(value);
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
  const parsed = extractInit(init);
  calls.push({ path, ...parsed });
  const handler = currentHandler;
  return handler(path, parsed);
});

let calls: RecordedCall[] = [];
let currentHandler: (
  path: string,
  init: ReturnType<typeof extractInit>,
) => Promise<Response> | Response;

function renderApp(initialPath = "/") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/pair" element={<Navigate to="/" replace />} />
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
  calls = [];
  window.sessionStorage.clear();
  vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
  vi.mocked(startAuthentication).mockReset();
  vi.mocked(startRegistration).mockReset();
  currentHandler = (path) => {
    if (path === "/api/bootstrap") return jsonResponse(bootstrap());
    if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
    throw new Error(`unexpected request: ${path}`);
  };
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("unified Passkey login and registration", () => {
  it("shows the register main action on an empty RP, creates nothing on open/refresh, and allows one explicit request", async () => {
    currentHandler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests") {
        return jsonResponse(
          {
            requestId: "req_1",
            shortCode: "123456",
            pollToken: "poll-secret",
            expiresAt: Date.now() + 600_000,
          },
          201,
        );
      }
      if (path === "/api/pairing/requests/req_1") {
        return jsonResponse({ status: "pending", expiresAt: Date.now() + 600_000 });
      }
      throw new Error(`unexpected request: ${path}`);
    };

    const view = renderApp("/");
    await screen.findByRole("button", { name: "注册 Passkey" });
    expect(screen.getByText("注册需要在本机批准。")).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);

    // Refresh before interacting must still not create a request.
    view.unmount();
    renderApp("/");
    await screen.findByRole("button", { name: "注册 Passkey" });
    expect(pairingRequestCalls()).toHaveLength(0);

    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: "注册 Passkey" });
    await user.dblClick(button);
    await screen.findByText("123456");
    expect(pairingRequestCalls()).toHaveLength(1);
    expect(pairingRequestCalls()[0]?.body).toMatchObject({ clientLabel: expect.any(String) });
  });

  it("treats an unconfirmed candidate domain as registration-only without creating a request automatically", async () => {
    currentHandler = (path) => {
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
      if (path === "/api/pairing/requests") {
        return jsonResponse(
          {
            requestId: "req_candidate",
            shortCode: "654321",
            pollToken: "poll-candidate",
            expiresAt: Date.now() + 600_000,
          },
          201,
        );
      }
      if (path === "/api/pairing/requests/req_candidate") {
        return jsonResponse({ status: "pending", expiresAt: Date.now() + 600_000 });
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderApp("/");
    const button = await screen.findByRole("button", { name: "注册 Passkey" });
    expect(screen.getByText("此域名需要在本机确认。")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);

    const user = userEvent.setup();
    await user.click(button);
    expect(await screen.findByText("654321")).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(1);
  });

  it("shows login as the main action when credentials exist, keeps an explicit register action, and does not register on cancel", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    vi.mocked(startAuthentication).mockRejectedValue(
      new DOMException("cancelled", "NotAllowedError"),
    );
    currentHandler = (path, init) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap());
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/webauthn/authentication/options") {
        return jsonResponse({
          challengeId: "ch_1",
          options: { challenge: "challenge_1", rpId: "localhost" },
        });
      }
      if (path === "/api/pairing/requests" && init.method === "POST") {
        return jsonResponse(
          {
            requestId: "req_from_login",
            shortCode: "246810",
            pollToken: "poll_from_login",
            expiresAt: Date.now() + 600_000,
          },
          201,
        );
      }
      if (path === "/api/pairing/requests/req_from_login") {
        return jsonResponse({ status: "pending", expiresAt: Date.now() + 600_000 });
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderApp("/pair");

    const loginButton = await screen.findByRole("button", { name: "使用 Passkey 登录" });
    const registerLink = screen.getByRole("button", { name: "注册 Passkey" });
    expect(registerLink.className).toContain("min-h-[46px]");
    expect(registerLink.className).toContain("rounded-ds-auth-secondary");
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(calls.some((call) => call.path === "/api/webauthn/authentication/options")).toBe(false);

    const user = userEvent.setup();
    await user.click(loginButton);
    expect(await screen.findByText(/已取消 Passkey 登录/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(loginButton).toBeEnabled();

    await user.click(registerLink);
    expect(await screen.findByText(/等待本机批准|123456/)).toBeTruthy();
    await waitFor(() => expect(pairingRequestCalls()).toHaveLength(1));
  });

  it("shows recoverable no-match guidance, retries login with a fresh challenge and never auto registers", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    vi.mocked(startAuthentication).mockResolvedValue(authenticationResponse());
    let optionAttempt = 0;
    let verifyAttempt = 0;
    let authenticated = false;
    const challengeIds: string[] = [];
    currentHandler = (path, init) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap());
      if (path === "/api/auth/session") {
        return authenticated ? jsonResponse(sessionData()) : apiError("UNAUTHENTICATED", 401);
      }
      if (path === "/api/webauthn/authentication/options") {
        optionAttempt += 1;
        const challengeId = `ch_${optionAttempt}`;
        challengeIds.push(challengeId);
        return jsonResponse({
          challengeId,
          options: { challenge: `challenge_${optionAttempt}`, rpId: "localhost" },
        });
      }
      if (path === "/api/webauthn/authentication/verify") {
        verifyAttempt += 1;
        expect((init.body as { challengeId: string }).challengeId).toBe(challengeIds.at(-1));
        if (verifyAttempt === 1) return apiError("PASSKEY_AUTH_FAILED", 401);
        authenticated = true;
        return jsonResponse(sessionData());
      }
      throw new Error(`unexpected request: ${path}`);
    };

    renderApp("/");
    const user = userEvent.setup();
    const loginButton = await screen.findByRole("button", { name: "使用 Passkey 登录" });
    await user.click(loginButton);
    const message = await screen.findByText(/没有找到可用 Passkey/);
    expect(message.textContent).toContain("密码管理器");
    expect(message.textContent).toContain("使用其他设备");
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(loginButton).toBeEnabled();

    await user.click(loginButton);
    expect(await screen.findByTestId("workspace-home")).toBeInTheDocument();
    expect(challengeIds).toEqual(["ch_1", "ch_2"]);
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("keeps the login button usable when the challenge request fails", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    vi.mocked(startAuthentication).mockResolvedValue(authenticationResponse());
    let optionAttempt = 0;
    let authenticated = false;
    currentHandler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap());
      if (path === "/api/auth/session") {
        return authenticated ? jsonResponse(sessionData()) : apiError("UNAUTHENTICATED", 401);
      }
      if (path === "/api/webauthn/authentication/options") {
        optionAttempt += 1;
        if (optionAttempt === 1) return apiError("INTERNAL", 500);
        return jsonResponse({
          challengeId: "ch_2",
          options: { challenge: "challenge_2", rpId: "localhost" },
        });
      }
      if (path === "/api/webauthn/authentication/verify") {
        authenticated = true;
        return jsonResponse(sessionData());
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderApp("/");
    const user = userEvent.setup();
    const button = await screen.findByRole("button", { name: "使用 Passkey 登录" });
    await user.click(button);
    expect(await screen.findByText(/登录失败/)).toBeInTheDocument();
    expect(startAuthentication).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
    await user.click(button);
    expect(await screen.findByTestId("workspace-home")).toBeInTheDocument();
    expect(optionAttempt).toBe(2);
  });

  it("runs an explicit registration flow with short code, wrong code feedback, enrollment and duplicate-click protection", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    let authenticated = false;
    currentHandler = (path, init) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: authenticated, authenticated }));
      }
      if (path === "/api/auth/session") {
        return authenticated ? jsonResponse(sessionData()) : apiError("UNAUTHENTICATED", 401);
      }
      if (path === "/api/pairing/requests" && init.method === "POST") {
        return jsonResponse(
          {
            requestId: "req_flow",
            shortCode: "778899",
            pollToken: "poll-flow",
            expiresAt: Date.now() + 600_000,
          },
          201,
        );
      }
      if (path === "/api/pairing/requests/req_flow") {
        return jsonResponse({ status: "approved", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/pairing/redeem") {
        const body = init.body as { code: string };
        if (body.code === "WRONG") {
          return apiError("CODE_INVALID", 400, { attemptsLeft: 4 });
        }
        expect(init.headers["x-pairing-token"]).toBe("poll-flow");
        return jsonResponse(
          {
            status: "passkey_required",
            requestId: "req_flow",
            enrollmentExpiresAt: Date.now() + 300_000,
          },
          200,
          { "content-type": "application/json" },
        );
      }
      if (path === "/api/webauthn/registration/options") {
        return jsonResponse({
          challengeId: "reg_ch_1",
          options: { challenge: "reg-challenge-1", rp: { id: "localhost", name: "Larness" } },
        });
      }
      if (path === "/api/webauthn/registration/verify") {
        authenticated = true;
        return jsonResponse({ ...sessionData(), clientSessionId: "bs_new" }, 201);
      }
      throw new Error(`unexpected request: ${path} ${init.method}`);
    };
    let resolveRegistration: (value: unknown) => void = () => undefined;
    vi.mocked(startRegistration).mockReturnValue(
      new Promise((resolve) => {
        resolveRegistration = resolve;
      }) as never,
    );

    renderApp("/");
    const user = userEvent.setup();
    // Registration main -> waiting -> approved -> code; no request on mount.
    expect(pairingRequestCalls()).toHaveLength(0);
    await user.click(await screen.findByRole("button", { name: "注册 Passkey" }));
    expect(await screen.findByLabelText("配对码")).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(1);

    await user.type(screen.getByLabelText("配对码"), "WRONG");
    await user.click(screen.getByRole("button", { name: "兑换配对码" }));
    expect(await screen.findByText(/配对码不正确，剩余 4 次尝试/)).toBeInTheDocument();
    expect(screen.getByLabelText("配对码")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("配对码"));
    await user.type(screen.getByLabelText("配对码"), "ABCDE-12345");
    await user.click(screen.getByRole("button", { name: "兑换配对码" }));
    const createButton = await screen.findByRole("button", { name: "创建 Passkey" });
    await waitFor(() => expect(createButton).toBeEnabled());
    expect(calls.filter((call) => call.path === "/api/webauthn/registration/options")).toHaveLength(
      1,
    );

    await user.dblClick(createButton);
    await waitFor(() => expect(startRegistration).toHaveBeenCalledTimes(1));
    resolveRegistration(registrationResponse());
    expect(await screen.findByTestId("workspace-home")).toBeInTheDocument();
    expect(calls.filter((call) => call.path === "/api/webauthn/registration/verify")).toHaveLength(
      1,
    );
    const verifyCall = calls.find((call) => call.path === "/api/webauthn/registration/verify");
    expect(verifyCall?.body).toMatchObject({ challengeId: "reg_ch_1" });
    expect(pairingRequestCalls()).toHaveLength(1);
  });

  it("shows denial or expiry as a recoverable state and only reapplies after an explicit click", async () => {
    let requestCount = 0;
    currentHandler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests") {
        requestCount += 1;
        return jsonResponse(
          {
            requestId: `req_${requestCount}`,
            shortCode: requestCount === 1 ? "112233" : "332211",
            pollToken: `poll-${requestCount}`,
            expiresAt: Date.now() + 600_000,
          },
          201,
        );
      }
      if (path === "/api/pairing/requests/req_1") {
        return jsonResponse({ status: "expired", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/pairing/requests/req_2") {
        return jsonResponse({ status: "pending", expiresAt: Date.now() + 600_000 });
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderApp("/");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "注册 Passkey" }));
    const reapply = await screen.findByRole("button", { name: "重新申请" });
    expect(screen.getAllByText(/注册申请已过期/).length).toBeGreaterThanOrEqual(1);
    expect(pairingRequestCalls()).toHaveLength(1);
    await new Promise((done) => setTimeout(done, 20));
    expect(pairingRequestCalls()).toHaveLength(1);

    await user.click(reapply);
    expect(await screen.findByText("332211")).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(2);
  });

  it("recovers from an expired redeem without auto re-requesting and supports returning to login", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    currentHandler = (path, init) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap());
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests" && init.method === "POST") {
        return jsonResponse(
          {
            requestId: "req_retry",
            shortCode: "135790",
            pollToken: "poll-retry",
            expiresAt: Date.now() + 600_000,
          },
          201,
        );
      }
      if (path.startsWith("/api/pairing/requests/")) {
        return jsonResponse({ status: "approved", expiresAt: Date.now() + 600_000 });
      }
      if (path === "/api/pairing/redeem") {
        return apiError("PAIRING_EXPIRED", 410);
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderApp("/");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "注册 Passkey" }));
    // Explicitly open registration from the V3.2.1 login secondary action.
    // (This test starts with credentials then abandons the flow.)
    const codeInput = await screen.findByLabelText("配对码");
    await user.type(codeInput, "AAAAA-BBBBB");
    await user.click(screen.getByRole("button", { name: "兑换配对码" }));
    expect(await screen.findByRole("button", { name: "重新申请" })).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "返回登录" }));
    expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(1);
  });

  it("restores an existing waiting request after refresh without creating another request", async () => {
    window.sessionStorage.setItem(
      "larness.pairing.request",
      JSON.stringify({
        requestId: "req_reused",
        shortCode: "654321",
        pollToken: "poll-token",
        expiresAt: Date.now() + 60_000,
      }),
    );
    currentHandler = (path, init) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/pairing/requests/req_reused") {
        expect(init.headers["x-pairing-token"]).toBe("poll-token");
        return jsonResponse({ status: "pending", expiresAt: Date.now() + 60_000 });
      }
      throw new Error(`unexpected request: ${path}`);
    };
    renderApp("/");
    expect(await screen.findByText("654321")).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("shows register main after credential revocation and keeps original sessions working on old routes", async () => {
    let registered = true;
    let authenticated = false;
    currentHandler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: registered }));
      }
      if (path === "/api/auth/session") {
        return authenticated ? jsonResponse(sessionData()) : apiError("UNAUTHENTICATED", 401);
      }
      throw new Error(`unexpected request: ${path}`);
    };

    // A valid original session enters the workspace from /, /login and /pair.
    authenticated = true;
    for (const route of ["/", "/login", "/pair"]) {
      const view = renderApp(route);
      expect(await screen.findByTestId("workspace-home")).toBeInTheDocument();
      view.unmount();
    }

    // After TUI revokes the credential and the browser reloads, the user sees the empty state.
    authenticated = false;
    registered = false;
    renderApp("/");
    expect(await screen.findByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
  });

  it("keeps desktop and narrow layouts keyboard usable with visible login/register/help focus order", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    vi.mocked(startAuthentication).mockResolvedValue(authenticationResponse());
    currentHandler = (path) => {
      if (path === "/api/bootstrap") return jsonResponse(bootstrap());
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/webauthn/authentication/options") {
        return jsonResponse({
          challengeId: "ch_kb",
          options: { challenge: "challenge_kb", rpId: "localhost" },
        });
      }
      return apiError("PASSKEY_AUTH_FAILED", 401);
    };
    renderApp("/");
    const login = await screen.findByRole("button", { name: "使用 Passkey 登录" });
    const register = screen.getByRole("button", { name: "注册 Passkey" });
    const help = screen.getByRole("button", { name: "无法登录？" });
    const main = screen.getByRole("main");
    const block = main.querySelector("[data-auth-block]");
    expect(main.className).toContain("min-h-dvh");
    expect(main.className).toContain("bg-ds-page");
    expect(block?.className).toContain("w-full");
    expect(block?.className).toContain("max-w-[360px]");
    expect(login.className).toContain("min-h-[52px]");
    expect(register.className).toContain("min-h-[46px]");

    const user = userEvent.setup();
    await user.tab();
    expect(login).toHaveFocus();
    await user.tab();
    expect(register).toHaveFocus();
    await user.tab();
    expect(help).toHaveFocus();
    await user.tab({ shift: true });
    expect(register).toHaveFocus();
    await user.tab({ shift: true });
    expect(login).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(calls.some((call) => call.path === "/api/webauthn/authentication/options")).toBe(true),
    );
  });

  it("explains unsupported WebAuthn without creating any request", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(false);
    currentHandler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(bootstrap({ passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      throw new Error(`unexpected request: ${path}`);
    };
    renderApp("/");
    expect(await screen.findByText(/当前浏览器不支持 WebAuthn/)).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "注册 Passkey" })).not.toBeInTheDocument();
  });
});

describe("access notices", () => {
  it("classifies loopback IP, LAN HTTP, disabled HTTPS and uninitialized entries", () => {
    const unavailable = bootstrap({
      pairingEnabled: false,
      passkeyEnabled: false,
      passkeyRegistered: false,
    });
    expect(accessNoticeFor(unavailable, { protocol: "http:", hostname: "127.0.0.1" })).toBe(
      "loopback-ip",
    );
    expect(accessNoticeFor(unavailable, { protocol: "http:", hostname: "[::1]" })).toBe(
      "loopback-ip",
    );
    expect(accessNoticeFor(unavailable, { protocol: "http:", hostname: "192.168.1.10" })).toBe(
      "lan-http",
    );
    expect(
      accessNoticeFor(unavailable, { protocol: "https:", hostname: "agent.example.test" }),
    ).toBe("https-disabled");
    expect(
      accessNoticeFor(
        { ...unavailable, initialized: false },
        { protocol: "https:", hostname: "agent.example.test" },
      ),
    ).toBe("uninitialized");
    expect(
      accessNoticeFor(
        bootstrap({ pairingEnabled: true, passkeyEnabled: false, passkeyRegistered: false }),
        { protocol: "https:", hostname: "agent.example.test" },
      ),
    ).toBeNull();
  });

  it("shows only a notice on unavailable entries and never creates a pairing request", async () => {
    currentHandler = (path) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(
          bootstrap({ pairingEnabled: false, passkeyEnabled: false, passkeyRegistered: false }),
        );
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      throw new Error(`unexpected request: ${path}`);
    };
    renderApp("/");
    expect(
      await screen.findByRole("heading", {
        name: /需要 HTTPS 域名|请使用 localhost 访问|当前域名不可用/,
      }),
    ).toBeInTheDocument();
    expect(pairingRequestCalls()).toHaveLength(0);
  });
});
