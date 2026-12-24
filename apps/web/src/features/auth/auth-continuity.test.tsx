import { startAuthentication } from "@simplewebauthn/browser";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFileDraftStore } from "@/features/files/drafts";
import { apiFetch } from "@/lib/api";
import { queryClient } from "@/lib/queries";
import {
  guardNavigation,
  hasPendingLeaveGuard,
  registerLeaveGuard,
  resetLeaveGuardForTests,
} from "@/navigation/unsavedGuard";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore } from "@/stores/windowStore";
import {
  apiError,
  authBootstrapData,
  callsTo,
  defaultFetchHandler,
  installAppShellFixture,
  jsonResponse,
  MockWebSocket,
  openAllSockets,
  recordedCalls,
  renderAppShellFixture,
  sessionData,
  setFetchHandler,
} from "@/test/appShellFixture";

vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: vi.fn(() => true),
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
}));

const CONNECTION_MESSAGE = "无法连接本机服务，请检查网络连接后重试。";

beforeEach(() => {
  installAppShellFixture();
  vi.mocked(startAuthentication).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("P1-01 initial bootstrap and session failures", () => {
  it("shows a safe service error on initial bootstrap failure, skips session/workspace, and retries into auth", async () => {
    let bootstrapFails = true;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        if (bootstrapFails) {
          return Promise.reject(new Error("SECRET_INTERNAL_STACK /api/bootstrap 127.0.0.1:9999"));
        }
        return jsonResponse(authBootstrapData({ passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      return defaultFetchHandler(path, init, url);
    });

    renderAppShellFixture();
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" }),
    ).toBeInTheDocument();
    expect(screen.getByText("请确认 Larness 正在运行。")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("SECRET_INTERNAL_STACK");
    expect(document.body.textContent).not.toContain("127.0.0.1:9999");
    expect(callsTo("/api/auth/session")).toHaveLength(0);
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(MockWebSocket.instances).toHaveLength(0);
    expect(callsTo("/api/projects")).toHaveLength(0);
    expect(callsTo("/api/sessions")).toHaveLength(0);

    bootstrapFails = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(callsTo("/api/auth/session")).toHaveLength(1);
    expect(MockWebSocket.instances).toHaveLength(0);
  });

  it("shows a safe service error on initial session failure, never mounts workspace, and retries into auth", async () => {
    let sessionMode: "fail" | "unauthenticated" = "fail";
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ passkeyRegistered: true }));
      }
      if (path === "/api/auth/session") {
        if (sessionMode === "fail") {
          return Promise.reject(new Error("SECRET_SESSION_TOKEN_LEAK"));
        }
        return apiError("UNAUTHENTICATED", 401);
      }
      return defaultFetchHandler(path, init, url);
    });

    renderAppShellFixture();
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" }),
    ).toBeInTheDocument();
    expect(screen.getByText("请确认 Larness 正在运行。")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("SECRET_SESSION_TOKEN_LEAK");
    expect(screen.queryByRole("button", { name: "使用 Passkey 登录" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "注册 Passkey" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(MockWebSocket.instances).toHaveLength(0);
    expect(callsTo("/api/auth/session")).toHaveLength(1);
    expect(callsTo("/api/projects")).toHaveLength(0);

    sessionMode = "unauthenticated";
    await userEvent.setup().click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
    expect(callsTo("/api/auth/session")).toHaveLength(2);
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(MockWebSocket.instances).toHaveLength(0);
  });

  it("retries an initial session failure into the workspace when the session is valid", async () => {
    let sessionFails = true;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") {
        return sessionFails
          ? Promise.reject(new Error("network down"))
          : jsonResponse(sessionData());
      }
      return defaultFetchHandler(path, init, url);
    });

    renderAppShellFixture();
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(MockWebSocket.instances).toHaveLength(0);

    sessionFails = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByTestId("workspace-home")).toBeInTheDocument();
    expect(callsTo("/api/auth/session")).toHaveLength(2);
  });
});

describe("P1-01/Q15 logged-in background failures and revalidation", () => {
  it("keeps workspace and state on background session/bootstrap failures, dedupes Toast, and revalidates online", async () => {
    let failSession = false;
    let failBootstrap = false;
    let sessionCalls = 0;
    let bootstrapCalls = 0;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        bootstrapCalls += 1;
        if (failBootstrap) return Promise.reject(new Error("bootstrap network down"));
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") {
        sessionCalls += 1;
        if (failSession) return Promise.reject(new Error("session network down"));
        return jsonResponse(sessionData());
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });

    renderAppShellFixture();
    const workspace = await screen.findByTestId("workspace-home");
    await waitFor(() => {
      openAllSockets();
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });
    const socketCount = MockWebSocket.instances.length;
    const workspaceCallsBefore = callsTo("/api/sessions/ses_fixture/events").length;

    useComposerStore.getState().setDraft("草稿必须保留");
    useComposerStore.getState().addTrayItems("ses_fixture", [
      {
        key: "att_keep",
        file: new File(["pdf"], "keep.pdf", { type: "application/pdf" }),
        status: "pending",
      },
    ]);
    useFileDraftStore.getState().edit("file:README.md", "未保存的编辑内容", "v1");
    useWindowStore.getState().open({
      kind: "files",
      resourceId: "README.md",
      title: "README.md",
      projectId: "prj_fixture",
      sessionId: "ses_fixture",
    });
    expect(useWindowStore.getState().windows).toHaveLength(1);

    const assertStatePreserved = () => {
      expect(screen.getByTestId("workspace-home")).toBe(workspace);
      expect(useComposerStore.getState().draft).toBe("草稿必须保留");
      expect(useComposerStore.getState().trays.ses_fixture?.map((item) => item.file.name)).toEqual([
        "keep.pdf",
      ]);
      expect(useFileDraftStore.getState().drafts["file:README.md"]?.text).toBe("未保存的编辑内容");
      expect(useWindowStore.getState().windows).toHaveLength(1);
      expect(MockWebSocket.instances).toHaveLength(socketCount);
      expect(callsTo("/api/sessions/ses_fixture/events")).toHaveLength(workspaceCallsBefore);
      expect(callsTo("/api/pairing/requests")).toHaveLength(0);
    };

    // One transient background session failure: stay mounted, no noisy Toast.
    failSession = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["session"], exact: true });
    });
    assertStatePreserved();
    expect(screen.queryByText(CONNECTION_MESSAGE)).not.toBeInTheDocument();

    // Second consecutive failure: the title anomaly entry lists the auth
    // notice once, with no second toast or banner.
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["session"], exact: true });
    });
    const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "会话异常" });
    expect(dialog).toHaveTextContent(CONNECTION_MESSAGE);
    expect(screen.getAllByText(CONNECTION_MESSAGE)).toHaveLength(1);
    expect(within(dialog).getByRole("button", { name: "重试" })).toBeInTheDocument();
    assertStatePreserved();
    expect(sessionCalls).toBeGreaterThanOrEqual(3);

    // Background bootstrap failure also stays mounted; two failures keep one deduped entry.
    failBootstrap = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["bootstrap"], exact: true });
    });
    expect(screen.getAllByText(CONNECTION_MESSAGE)).toHaveLength(1);
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["bootstrap"], exact: true });
    });
    expect(screen.getAllByText(CONNECTION_MESSAGE)).toHaveLength(1);
    assertStatePreserved();

    // Recovery via online event: both auth queries rechecked once despite duplicate triggers.
    failSession = false;
    failBootstrap = false;
    const sessionBeforeOnline = sessionCalls;
    const bootstrapBeforeOnline = bootstrapCalls;
    await act(async () => {
      window.dispatchEvent(new Event("offline"));
      window.dispatchEvent(new Event("online"));
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(screen.queryByText(CONNECTION_MESSAGE)).not.toBeInTheDocument());
    await waitFor(() => expect(sessionCalls).toBe(sessionBeforeOnline + 1));
    expect(bootstrapCalls).toBe(bootstrapBeforeOnline + 1);
    assertStatePreserved();
    expect(MockWebSocket.instances.every((socket) => !socket.closedByClient)).toBe(true);
  });

  it("rechecks auth state online from a first session failure without replaying writes", async () => {
    let sessionFails = true;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ passkeyRegistered: true }));
      }
      if (path === "/api/auth/session") {
        return sessionFails
          ? Promise.reject(new Error("offline"))
          : apiError("UNAUTHENTICATED", 401);
      }
      return defaultFetchHandler(path, init, url);
    });
    renderAppShellFixture();
    await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" });
    const sessionBefore = callsTo("/api/auth/session").length;
    sessionFails = false;
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
    expect(callsTo("/api/auth/session").length).toBe(sessionBefore + 1);
    expect(callsTo("/api/pairing/requests")).toHaveLength(0);
    expect(callsTo("/api/auth/session").every((call) => call.method === "GET")).toBe(true);
  });

  it("clears the workspace immediately when session refetch returns explicit UNAUTHENTICATED", async () => {
    let unauth = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: !unauth }));
      }
      if (path === "/api/auth/session") {
        return unauth ? apiError("UNAUTHENTICATED", 401) : jsonResponse(sessionData());
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });

    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      openAllSockets();
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });
    const socketCount = MockWebSocket.instances.length;

    unauth = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["session"], exact: true });
    });
    expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(queryClient.getQueryData(["workspace"])).toBeUndefined();
    expect(MockWebSocket.instances).toHaveLength(socketCount);
    expect(MockWebSocket.instances.every((socket) => socket.closedByClient)).toBe(true);
    expect(callsTo("/api/pairing/requests")).toHaveLength(0);
  });

  it("clears unsaved leave protection when session refetch returns explicit UNAUTHENTICATED", async () => {
    resetLeaveGuardForTests();
    let unauth = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: !unauth }));
      }
      if (path === "/api/auth/session") {
        return unauth ? apiError("UNAUTHENTICATED", 401) : jsonResponse(sessionData());
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    const action = vi.fn();
    const cleanup = registerLeaveGuard(() => true);
    try {
      expect(guardNavigation(action)).toBe(false);
      expect(hasPendingLeaveGuard()).toBe(true);
      const dirtyUnload = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(dirtyUnload);
      expect(dirtyUnload.defaultPrevented).toBe(true);

      unauth = true;
      await act(async () => {
        await queryClient.refetchQueries({ queryKey: ["session"], exact: true });
      });
      expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
      expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
      expect(hasPendingLeaveGuard()).toBe(false);
      expect(action).not.toHaveBeenCalled();

      const cleanUnload = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(cleanUnload);
      expect(cleanUnload.defaultPrevented).toBe(false);
      expect(guardNavigation(action)).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
    } finally {
      cleanup();
      resetLeaveGuardForTests();
    }
  });

  it("treats an auth close on the system monitor socket as explicit loss even when session refetch fails", async () => {
    let loss = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(
          authBootstrapData(loss ? { authenticated: false } : { authenticated: true }),
        );
      }
      if (path === "/api/auth/session") {
        if (loss) return Promise.reject(new Error("session network down"));
        return jsonResponse(sessionData());
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      openAllSockets();
      expect(
        MockWebSocket.instances.some((socket) =>
          socket.subscriptions().some((item) => item.topic === "system"),
        ),
      ).toBe(true);
    });
    const systemSocket = MockWebSocket.instances.find((socket) =>
      socket.subscriptions().some((item) => item.topic === "system"),
    );
    expect(systemSocket).toBeTruthy();
    const socketCount = MockWebSocket.instances.length;
    const sessionBefore = callsTo("/api/auth/session").length;
    const bootstrapBefore = callsTo("/api/bootstrap").length;

    loss = true;
    await act(async () => {
      systemSocket?.serverClose(1008, "session revoked: tui");
    });
    await waitFor(() => expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument());
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" }),
    ).toBeVisible();
    expect(callsTo("/api/auth/session")).toHaveLength(sessionBefore + 1);
    expect(callsTo("/api/bootstrap")).toHaveLength(bootstrapBefore + 1);
    expect(MockWebSocket.instances).toHaveLength(socketCount);
    expect(callsTo("/api/pairing/requests")).toHaveLength(0);
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("P1-01 explicit authentication loss overrides workspace continuity", () => {
  it("keeps workspace on a transient background bootstrap 5xx", async () => {
    let failBootstrap = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        if (failBootstrap) return apiError("INTERNAL", 503);
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    const workspace = await screen.findByTestId("workspace-home");
    await waitFor(() => {
      openAllSockets();
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });

    failBootstrap = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["bootstrap"], exact: true });
    });
    expect(screen.getByTestId("workspace-home")).toBe(workspace);
    expect(queryClient.getQueryData(["session"])).toBeTruthy();
  });

  it("unmounts workspace immediately on an explicit business 401 and recovers safely when session refetch fails", async () => {
    let loss = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(
          authBootstrapData(loss ? { authenticated: false } : { authenticated: true }),
        );
      }
      if (path === "/api/auth/session") {
        if (loss) return Promise.reject(new Error("session network down"));
        return jsonResponse(sessionData());
      }
      if (path === "/api/projects" && loss) return apiError("UNAUTHENTICATED", 401);
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      openAllSockets();
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });
    const socketCount = MockWebSocket.instances.length;
    const bootstrapBefore = callsTo("/api/bootstrap").length;
    const sessionBefore = callsTo("/api/auth/session").length;
    const writesBefore = recordedCalls.filter((call) => call.method !== "GET").length;
    const pairingBefore = callsTo("/api/pairing/requests").length;

    loss = true;
    await act(async () => {
      await expect(apiFetch("/api/projects")).rejects.toMatchObject({
        code: "UNAUTHENTICATED",
        status: 401,
      });
    });

    await waitFor(() => expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument());
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" }),
    ).toBeVisible();
    expect(callsTo("/api/auth/session")).toHaveLength(sessionBefore + 1);
    expect(callsTo("/api/bootstrap")).toHaveLength(bootstrapBefore + 1);
    expect(queryClient.getQueryData(["session"])).toBeUndefined();
    expect(queryClient.getQueryData(["workspace"])).toBeUndefined();
    expect(MockWebSocket.instances).toHaveLength(socketCount);
    expect(MockWebSocket.instances.every((socket) => socket.closedByClient)).toBe(true);
    expect(recordedCalls.filter((call) => call.method !== "GET")).toHaveLength(writesBefore);
    expect(callsTo("/api/pairing/requests")).toHaveLength(pairingBefore);
    expect(document.body.textContent).not.toContain("fixture-project");
  });

  it("shows the safe recoverable state when bootstrap refetch fails after explicit auth loss", async () => {
    let loss = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        if (loss) return Promise.reject(new Error("bootstrap network down"));
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") {
        if (loss) return apiError("UNAUTHENTICATED", 401);
        return jsonResponse(sessionData());
      }
      if (path === "/api/projects" && loss) return apiError("UNAUTHENTICATED", 401);
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    const bootstrapBefore = callsTo("/api/bootstrap").length;
    const sessionBefore = callsTo("/api/auth/session").length;

    loss = true;
    await act(async () => {
      await expect(apiFetch("/api/projects")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    });

    await waitFor(() => expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument());
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" }),
    ).toBeVisible();
    expect(callsTo("/api/bootstrap")).toHaveLength(bootstrapBefore + 1);
    expect(callsTo("/api/auth/session")).toHaveLength(sessionBefore + 1);
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
  });

  it("hides cached private workspace immediately during pending revalidation, dedupes repeated loss events and confirms recovery", async () => {
    let loss = false;
    let injectUnauthorized = false;
    const pendingBootstrap = deferred<Response>();
    const pendingSession = deferred<Response>();
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return loss
          ? pendingBootstrap.promise
          : jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") {
        return loss ? pendingSession.promise : jsonResponse(sessionData());
      }
      if (path === "/api/projects" && injectUnauthorized) {
        injectUnauthorized = false;
        return apiError("UNAUTHENTICATED", 401);
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      openAllSockets();
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });
    const socketCount = MockWebSocket.instances.length;
    const bootstrapBefore = callsTo("/api/bootstrap").length;
    const sessionBefore = callsTo("/api/auth/session").length;
    const writesBefore = recordedCalls.filter((call) => call.method !== "GET").length;

    loss = true;
    injectUnauthorized = true;
    await act(async () => {
      await expect(apiFetch("/api/projects")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
      window.dispatchEvent(new Event("larness:unauthenticated"));
      window.dispatchEvent(new Event("larness:unauthenticated"));
    });
    await waitFor(() => expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument());
    expect(callsTo("/api/bootstrap")).toHaveLength(bootstrapBefore + 1);
    expect(callsTo("/api/auth/session")).toHaveLength(sessionBefore + 1);
    expect(MockWebSocket.instances).toHaveLength(socketCount);
    await waitFor(() =>
      expect(MockWebSocket.instances.every((socket) => socket.closedByClient)).toBe(true),
    );
    expect(document.body.textContent).not.toContain("fixture-project");

    pendingSession.resolve(jsonResponse(sessionData()));
    pendingBootstrap.resolve(jsonResponse(authBootstrapData({ authenticated: true })));
    expect(await screen.findByTestId("workspace-home")).toBeInTheDocument();
    expect(recordedCalls.filter((call) => call.method !== "GET")).toHaveLength(writesBefore);
    expect(callsTo("/api/pairing/requests")).toHaveLength(0);
  });

  it("ignores a late old session result that resolves after explicit authentication loss", async () => {
    type Mode = "initial" | "old-extra" | "after-loss";
    let mode: Mode = "initial";
    const oldSession = deferred<Response>();
    let oldSessionStarted = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        if (mode === "after-loss") {
          return jsonResponse(authBootstrapData({ authenticated: false, passkeyRegistered: true }));
        }
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") {
        if (mode === "after-loss") return Promise.reject(new Error("network down"));
        if (mode === "old-extra") {
          oldSessionStarted = true;
          return oldSession.promise;
        }
        return jsonResponse(sessionData());
      }
      if (path === "/api/projects" && mode === "after-loss") {
        return apiError("UNAUTHENTICATED", 401);
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      openAllSockets();
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });

    mode = "old-extra";
    const oldRefetch = queryClient.refetchQueries({ queryKey: ["session"], exact: true });
    await waitFor(() => expect(oldSessionStarted).toBe(true));

    mode = "after-loss";
    await act(async () => {
      await expect(apiFetch("/api/projects")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    });
    await waitFor(() => expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument());
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" }),
    ).toBeVisible();

    await act(async () => {
      oldSession.resolve(jsonResponse(sessionData({ clientSessionId: "bs_stale" })));
      await oldRefetch;
    });
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "无法连接本机服务" })).toBeVisible();
    expect(queryClient.getQueryData(["session"])).toBeUndefined();
  });

  it("revalidates the real authentication state after network recovery and never auto-creates pairing requests", async () => {
    let phase: "initial" | "lost" | "recovered" = "initial";
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        if (phase === "lost") return Promise.reject(new Error("bootstrap network down"));
        if (phase === "recovered") {
          return jsonResponse(
            authBootstrapData({ authenticated: false, passkeyRegistered: false }),
          );
        }
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") {
        if (phase === "lost") return Promise.reject(new Error("session network down"));
        if (phase === "recovered") return apiError("UNAUTHENTICATED", 401);
        return jsonResponse(sessionData());
      }
      if (path === "/api/projects" && phase === "lost") {
        return apiError("UNAUTHENTICATED", 401);
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    const phaseLost = "lost" as const;
    phase = phaseLost;
    await act(async () => {
      await expect(apiFetch("/api/projects")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "无法连接本机服务" }),
    ).toBeVisible();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    const sessionBefore = callsTo("/api/auth/session").length;
    const bootstrapBefore = callsTo("/api/bootstrap").length;

    phase = "recovered";
    await act(async () => {
      window.dispatchEvent(new Event("online"));
      window.dispatchEvent(new Event("online"));
    });
    expect(await screen.findByRole("heading", { level: 1, name: "注册 Passkey" })).toBeVisible();
    expect(screen.getByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    await waitFor(() => expect(callsTo("/api/auth/session")).toHaveLength(sessionBefore + 1));
    expect(callsTo("/api/bootstrap")).toHaveLength(bootstrapBefore + 1);
    expect(callsTo("/api/pairing/requests")).toHaveLength(0);
  });

  it("treats explicit source-access loss on a business endpoint as authentication loss", async () => {
    let loss = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(
          authBootstrapData(loss ? { authenticated: false } : { authenticated: true }),
        );
      }
      if (path === "/api/auth/session") {
        return loss ? apiError("UNAUTHENTICATED", 401) : jsonResponse(sessionData());
      }
      if (path === "/api/projects" && loss) return apiError("ORIGIN_INVALID", 403);
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");

    loss = true;
    await act(async () => {
      await expect(apiFetch("/api/projects")).rejects.toMatchObject({
        code: "ORIGIN_INVALID",
        status: 403,
      });
    });
    await waitFor(() => expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument());
    expect(await screen.findByRole("button", { name: "使用 Passkey 登录" })).toBeInTheDocument();
  });

  it("does not treat ordinary 403 business errors as authentication loss", async () => {
    let fail = false;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      if (path === "/api/projects" && fail) return apiError("FORBIDDEN", 403);
      if (path === "/api/sessions" && fail) return apiError("CSRF_INVALID", 403);
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    const workspace = await screen.findByTestId("workspace-home");
    const sessionBefore = callsTo("/api/auth/session").length;
    const bootstrapBefore = callsTo("/api/bootstrap").length;

    fail = true;
    await act(async () => {
      await expect(apiFetch("/api/projects")).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(apiFetch("/api/sessions")).rejects.toMatchObject({ code: "CSRF_INVALID" });
    });
    expect(screen.getByTestId("workspace-home")).toBe(workspace);
    expect(callsTo("/api/auth/session")).toHaveLength(sessionBefore);
    expect(callsTo("/api/bootstrap")).toHaveLength(bootstrapBefore);
  });

  it("does not trigger global authentication cleanup for Passkey login or auth-flow errors", async () => {
    let optionsCalls = 0;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: false, passkeyRegistered: true }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      if (path === "/api/webauthn/authentication/options") {
        optionsCalls += 1;
        if (optionsCalls === 1) return apiError("ORIGIN_INVALID", 403);
        return jsonResponse({
          challengeId: "ch_1",
          options: { challenge: "challenge_1", rpId: "localhost" },
        });
      }
      if (path === "/api/webauthn/authentication/verify") {
        return apiError("PASSKEY_AUTH_FAILED", 401);
      }
      return defaultFetchHandler(path, init, url);
    });
    vi.mocked(startAuthentication).mockResolvedValue({
      id: "cred_1",
      rawId: "cred_1",
      response: {
        clientDataJSON: "e30",
        authenticatorData: "e30",
        signature: "e30",
      },
      type: "public-key",
      clientExtensionResults: {},
    });
    const events = vi.fn();
    window.addEventListener("larness:unauthenticated", events);
    try {
      renderAppShellFixture();
      const user = userEvent.setup();
      const login = await screen.findByRole("button", { name: "使用 Passkey 登录" });
      expect(callsTo("/api/bootstrap")).toHaveLength(1);
      expect(callsTo("/api/auth/session")).toHaveLength(1);

      await user.click(login);
      await screen.findByText(/当前来源不能使用 Passkey/);
      expect(events).not.toHaveBeenCalled();
      expect(callsTo("/api/bootstrap")).toHaveLength(1);
      expect(callsTo("/api/auth/session")).toHaveLength(1);

      await user.click(screen.getByRole("button", { name: "重试" }));
      await screen.findByText(/没有找到可用 Passkey/);
      expect(callsTo("/api/webauthn/authentication/verify")).toHaveLength(1);
      expect(events).not.toHaveBeenCalled();
      expect(callsTo("/api/bootstrap")).toHaveLength(1);
      expect(callsTo("/api/auth/session")).toHaveLength(1);
      expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    } finally {
      window.removeEventListener("larness:unauthenticated", events);
    }
  });
});
