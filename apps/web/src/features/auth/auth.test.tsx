import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BootstrapData, SessionData } from "@/lib/api";
import { accessNoticeFor } from "./AccessNotice";
import { HomeRoute } from "./HomeRoute";
import { LoginPage } from "./LoginPage";
import { PairPage } from "./PairPage";
import { RequireAuth } from "./RequireAuth";

vi.mock("@/features/workspace/WorkspaceHome", () => ({
  WorkspaceHome: () => <div>workspace-home</div>,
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function unauthorised(): Response {
  return jsonResponse(
    { error: { code: "UNAUTHENTICATED", message: "Authentication required" } },
    401,
  );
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

function renderLogin() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/" element={<div>workspace-home</div>} />
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<div>login-route</div>} />
          <Route path="/pair" element={<div>pair-route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockFetch(handler: (url: string) => Response): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => handler(String(input))),
  );
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(browserSupportsWebAuthn).mockReturnValue(false);
  vi.mocked(startAuthentication).mockReset();
  window.sessionStorage.clear();
  mockFetch((url) => {
    if (url.endsWith("/api/bootstrap")) {
      return jsonResponse(bootstrap());
    }
    return unauthorised();
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("auth routing", () => {
  it("routes an unauthenticated browser with a registered passkey to /login", async () => {
    renderAt("/");
    expect(await screen.findByText("login-route")).toBeInTheDocument();
  });

  it("routes to /pair when no passkey is registered", async () => {
    mockFetch((url) => {
      if (url.endsWith("/api/bootstrap")) {
        return jsonResponse(bootstrap({ passkeyRegistered: false }));
      }
      return unauthorised();
    });

    renderAt("/");
    expect(await screen.findByText("pair-route")).toBeInTheDocument();
  });

  it("routes to /pair when the current origin is not canonical", async () => {
    mockFetch((url) => {
      if (url.endsWith("/api/bootstrap")) {
        return jsonResponse(bootstrap({ passkeyOrigin: "https://larness.example.com" }));
      }
      return unauthorised();
    });

    renderAt("/");
    expect(await screen.findByText("pair-route")).toBeInTheDocument();
  });

  it("renders the workspace when the session is authenticated", async () => {
    const session: SessionData = {
      clientSessionId: "bs_1",
      kind: "passkey",
      deviceId: "dev_1",
      createdAt: 1,
      expiresAt: Date.now() + 60_000,
      csrfToken: "csrf",
      capabilities: ["workspace.read"],
    };

    mockFetch((url) => {
      if (url.endsWith("/api/bootstrap")) {
        return jsonResponse(bootstrap({ authenticated: true }));
      }
      if (url.endsWith("/api/auth/session")) {
        return jsonResponse(session);
      }
      return unauthorised();
    });

    renderAt("/");
    expect(await screen.findByText("workspace-home")).toBeInTheDocument();
  });

  it("RequireAuth redirects unauthenticated visitors to /login", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route
              path="/"
              element={
                <RequireAuth>
                  <div>protected</div>
                </RequireAuth>
              }
            />
            <Route path="/login" element={<div>login-route</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText("login-route")).toBeInTheDocument();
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
        bootstrap({
          pairingEnabled: false,
          passkeyEnabled: false,
          passkeyRegistered: false,
          ...{},
        }),
        { protocol: "https:", hostname: "agent.example.test" },
      ),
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
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/bootstrap")) {
        return jsonResponse(
          bootstrap({ pairingEnabled: false, passkeyEnabled: false, passkeyRegistered: false }),
        );
      }
      if (url.endsWith("/api/auth/session")) return unauthorised();
      throw new Error(`unexpected request: ${url} ${init?.method ?? "GET"}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/pair"]}>
          <Routes>
            <Route path="/pair" element={<PairPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", { name: /需要 HTTPS 域名|请使用 localhost 访问/ }),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          String(url).endsWith("/api/pairing/requests") &&
          (init as RequestInit | undefined)?.method === "POST",
      ),
    ).toBe(false);
  });
});

describe("login and pair pages", () => {
  it("explains unsupported WebAuthn on /login", async () => {
    mockFetch((url) => {
      if (url.endsWith("/api/bootstrap")) {
        return jsonResponse(bootstrap());
      }
      return unauthorised();
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/当前浏览器不支持 WebAuthn/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "使用配对码" })).toHaveAttribute("href", "/pair");
  });

  it("reuses a stored pairing request after a page refresh", async () => {
    window.sessionStorage.setItem(
      "larness.pairing.request",
      JSON.stringify({
        requestId: "req_reused",
        shortCode: "654321",
        pollToken: "poll-token",
        expiresAt: Date.now() + 60_000,
      }),
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);

      if (url.endsWith("/api/bootstrap")) {
        return jsonResponse(bootstrap());
      }

      if (url.endsWith("/api/auth/session")) {
        return unauthorised();
      }

      if (url.endsWith("/api/pairing/requests/req_reused")) {
        return jsonResponse({
          status: "pending",
          decision: null,
          expiresAt: Date.now() + 60_000,
        });
      }

      throw new Error(`unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/pair"]}>
          <Routes>
            <Route path="/pair" element={<PairPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText("654321")).toBeInTheDocument();

    await waitFor(() => {
      const creates = fetchMock.mock.calls.filter(
        ([url, init]) =>
          String(url).endsWith("/api/pairing/requests") &&
          (init as RequestInit | undefined)?.method === "POST",
      );
      expect(creates).toHaveLength(0);
    });
  });

  it("shows the initialization guidance when pairing is unavailable", async () => {
    mockFetch((url) => {
      if (url.endsWith("/api/bootstrap")) {
        return jsonResponse(bootstrap());
      }
      if (url.endsWith("/api/auth/session")) {
        return unauthorised();
      }
      if (url.endsWith("/api/pairing/requests")) {
        return jsonResponse(
          { error: { code: "NOT_INITIALIZED", message: "workspace is not initialized" } },
          409,
        );
      }
      return unauthorised();
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/pair"]}>
          <Routes>
            <Route path="/pair" element={<PairPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/工作空间尚未初始化/)).toBeInTheDocument();
  });

  it("fetches a fresh challenge after the login page sits past the challenge TTL", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    vi.mocked(startAuthentication).mockResolvedValue(authenticationResponse());
    vi.useFakeTimers({ toFake: ["Date"] });

    const startedAt = Date.now();
    const optionTimes: number[] = [];
    const challengeExpiry = new Map<string, number>();
    const verifyBodies: Array<{ challengeId: string }> = [];
    let authenticated = false;
    let sequence = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);

        if (url.endsWith("/api/bootstrap")) {
          return jsonResponse(bootstrap());
        }
        if (url.endsWith("/api/auth/session")) {
          return authenticated ? jsonResponse(sessionData()) : unauthorised();
        }
        if (url.endsWith("/api/webauthn/authentication/options")) {
          sequence += 1;
          optionTimes.push(Date.now());
          const challengeId = `ch_${sequence}`;
          challengeExpiry.set(challengeId, Date.now() + 5 * 60_000);
          return jsonResponse({
            challengeId,
            options: {
              challenge: `challenge_${sequence}`,
              rpId: "localhost",
              timeout: 60_000,
              userVerification: "required",
              allowCredentials: [],
            },
          });
        }
        if (url.endsWith("/api/webauthn/authentication/verify")) {
          const body = JSON.parse(String(init?.body)) as { challengeId: string };
          verifyBodies.push(body);

          const expiry = challengeExpiry.get(body.challengeId);
          if (expiry === undefined || expiry <= Date.now()) {
            return jsonResponse(
              { error: { code: "CHALLENGE_EXPIRED", message: "challenge expired" } },
              410,
            );
          }

          authenticated = true;
          return jsonResponse(sessionData());
        }

        throw new Error(`unexpected request: ${url}`);
      }),
    );

    renderLogin();
    const button = await screen.findByRole("button", { name: "使用 Passkey 登录" });

    vi.setSystemTime(startedAt + 6 * 60_000);
    await userEvent.setup().click(button);

    expect(await screen.findByText("workspace-home")).toBeInTheDocument();
    expect(optionTimes).toEqual([startedAt + 6 * 60_000]);
    expect(verifyBodies).toEqual([{ challengeId: "ch_1", response: authenticationResponse() }]);
  });

  it("fetches a new challenge after a failed verification", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    vi.mocked(startAuthentication).mockResolvedValue(authenticationResponse());

    const challengeIds: string[] = [];
    const verifyBodies: Array<{ challengeId: string }> = [];
    const used = new Set<string>();
    let authenticated = false;
    let latest = "";
    let failNext = true;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);

        if (url.endsWith("/api/bootstrap")) {
          return jsonResponse(bootstrap());
        }
        if (url.endsWith("/api/auth/session")) {
          return authenticated ? jsonResponse(sessionData()) : unauthorised();
        }
        if (url.endsWith("/api/webauthn/authentication/options")) {
          latest = `ch_${challengeIds.length + 1}`;
          challengeIds.push(latest);
          return jsonResponse({
            challengeId: latest,
            options: {
              challenge: `challenge_${challengeIds.length}`,
              rpId: "localhost",
              timeout: 60_000,
              userVerification: "required",
              allowCredentials: [],
            },
          });
        }
        if (url.endsWith("/api/webauthn/authentication/verify")) {
          const body = JSON.parse(String(init?.body)) as { challengeId: string };
          verifyBodies.push(body);

          if (body.challengeId !== latest || used.has(body.challengeId)) {
            return jsonResponse(
              { error: { code: "CHALLENGE_EXPIRED", message: "challenge expired" } },
              410,
            );
          }

          used.add(body.challengeId);

          if (failNext) {
            failNext = false;
            return jsonResponse(
              { error: { code: "PASSKEY_AUTH_FAILED", message: "passkey authentication failed" } },
              401,
            );
          }

          authenticated = true;
          return jsonResponse(sessionData());
        }

        throw new Error(`unexpected request: ${url}`);
      }),
    );

    renderLogin();
    const user = userEvent.setup();
    const button = await screen.findByRole("button", { name: "使用 Passkey 登录" });

    await user.click(button);
    expect(
      await screen.findByText("Passkey 登录失败；如果设备已被撤销，请重新配对"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "使用 Passkey 登录" }));

    expect(await screen.findByText("workspace-home")).toBeInTheDocument();
    expect(challengeIds).toEqual(["ch_1", "ch_2"]);
    expect(verifyBodies.map((body) => body.challengeId)).toEqual(["ch_1", "ch_2"]);
  });

  it("keeps the login button usable when the challenge request fails", async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValue(true);
    vi.mocked(startAuthentication).mockResolvedValue(authenticationResponse());

    let optionAttempts = 0;
    let authenticated = false;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);

        if (url.endsWith("/api/bootstrap")) {
          return jsonResponse(bootstrap());
        }
        if (url.endsWith("/api/auth/session")) {
          return authenticated ? jsonResponse(sessionData()) : unauthorised();
        }
        if (url.endsWith("/api/webauthn/authentication/options")) {
          optionAttempts += 1;

          if (optionAttempts === 1) {
            return jsonResponse(
              { error: { code: "INTERNAL", message: "challenge lookup failed" } },
              500,
            );
          }

          return jsonResponse({
            challengeId: "ch_2",
            options: {
              challenge: "challenge_2",
              rpId: "localhost",
              timeout: 60_000,
              userVerification: "required",
              allowCredentials: [],
            },
          });
        }
        if (url.endsWith("/api/webauthn/authentication/verify")) {
          authenticated = true;
          return jsonResponse(sessionData());
        }

        throw new Error(`unexpected request: ${url}`);
      }),
    );

    renderLogin();
    const user = userEvent.setup();
    const button = await screen.findByRole("button", { name: "使用 Passkey 登录" });
    expect(button).toBeEnabled();

    await user.click(button);

    expect(await screen.findByText("登录失败，请重试。")).toBeInTheDocument();
    expect(startAuthentication).not.toHaveBeenCalled();
    expect(button).toBeEnabled();

    await user.click(button);

    expect(await screen.findByText("workspace-home")).toBeInTheDocument();
    expect(optionAttempts).toBe(2);
  });
});
