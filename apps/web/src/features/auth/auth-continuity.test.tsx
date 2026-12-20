import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFileDraftStore } from "@/features/files/drafts";
import { queryClient } from "@/lib/queries";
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
    expect(screen.getByText("请确认 Larness 正在运行后重试。")).toBeInTheDocument();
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
    expect(screen.getByText("请确认 Larness 正在运行后重试。")).toBeInTheDocument();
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

    // Second consecutive failure: one deduped v321 Toast, workspace untouched.
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["session"], exact: true });
    });
    const alert = (await screen.findByText(CONNECTION_MESSAGE)).closest('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(screen.getAllByText(CONNECTION_MESSAGE)).toHaveLength(1);
    expect(screen.getByRole("button", { name: "重试" })).toBeInTheDocument();
    assertStatePreserved();
    expect(sessionCalls).toBeGreaterThanOrEqual(3);

    // Background bootstrap failure also stays mounted; two failures keep one deduped Toast.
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
    expect(MockWebSocket.instances).toHaveLength(socketCount);
    expect(MockWebSocket.instances.every((socket) => socket.closedByClient)).toBe(true);
    expect(callsTo("/api/pairing/requests")).toHaveLength(0);
  });
});
