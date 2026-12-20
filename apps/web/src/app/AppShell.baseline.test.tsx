import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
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

function workspaceCalls() {
  return ["/api/projects", "/api/sessions", "/api/models"].flatMap((path) => callsTo(path));
}

beforeEach(() => {
  installAppShellFixture();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("AppShell baseline auth and access boundaries", () => {
  it("A8: an unauthenticated entry shows auth without workspace subscriptions or resource requests", async () => {
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      return defaultFetchHandler(path, init, url);
    });

    renderAppShellFixture();

    expect(await screen.findByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(MockWebSocket.instances).toHaveLength(0);
    expect(workspaceCalls()).toHaveLength(0);
    expect(callsTo("/api/auth/session")).toHaveLength(1);
  });

  it("A8: an invalid access source shows only the notice and never queries session or workspace", async () => {
    setFetchHandler((path) =>
      path === "/api/bootstrap"
        ? jsonResponse(
            authBootstrapData({
              pairingEnabled: false,
              passkeyEnabled: false,
              passkeyRegistered: false,
            }),
          )
        : apiError("UNEXPECTED", 500),
    );

    renderAppShellFixture();

    expect(
      await screen.findByRole("heading", { name: /需要 HTTPS 域名|请使用 localhost 访问/ }),
    ).toBeVisible();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(callsTo("/api/auth/session")).toHaveLength(0);
    expect(workspaceCalls()).toHaveLength(0);
    expect(MockWebSocket.instances).toHaveLength(0);
  });
});

describe("AppShell baseline authorized lifecycle", () => {
  function authorizeWithSelectedSession() {
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
  }

  it("mounts one system monitor and one selected-session subscription, then releases both on unmount", async () => {
    authorizeWithSelectedSession();
    const view = renderAppShellFixture();

    expect(await screen.findByTestId("workspace-home")).toBeInTheDocument();
    await waitFor(() => {
      openAllSockets();
      const subscriptions = MockWebSocket.instances.flatMap((socket) => socket.subscriptions());
      expect(subscriptions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ topic: "system", resourceId: "system" }),
          expect.objectContaining({ topic: "agent", resourceId: "ses_fixture" }),
        ]),
      );
    });

    const agentSockets = MockWebSocket.instances.filter((socket) =>
      socket.subscriptions().some((item) => item.topic === "agent"),
    );
    expect(agentSockets).toHaveLength(1);
    expect(agentSockets[0]?.subscriptions()).toEqual([
      { topic: "agent", resourceId: "ses_fixture" },
    ]);
    expect(workspaceCalls().length).toBeGreaterThanOrEqual(3);

    view.unmount();
    expect(MockWebSocket.instances.every((socket) => socket.closedByClient)).toBe(true);
  });

  it("A7 baseline: an unauthorized broadcast unmounts the workspace and releases listeners", async () => {
    authorizeWithSelectedSession();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      openAllSockets();
      expect(
        MockWebSocket.instances.some((socket) =>
          socket.subscriptions().some((item) => item.topic === "agent"),
        ),
      ).toBe(true);
    });

    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: false, passkeyRegistered: false }));
      }
      if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
      return defaultFetchHandler(path, init, url);
    });
    window.dispatchEvent(new Event("larness:unauthenticated"));

    expect(await screen.findByRole("button", { name: "注册 Passkey" })).toBeInTheDocument();
    expect(screen.queryByTestId("workspace-home")).not.toBeInTheDocument();
    expect(MockWebSocket.instances.every((socket) => socket.closedByClient)).toBe(true);
  });

  it("ignores workspace business shortcuts while the presentation is hidden", async () => {
    authorizeWithSelectedSession();
    renderAppShellFixture();
    const home = await screen.findByTestId("workspace-home");
    home.setAttribute("hidden", "");
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(useNavigationStore.getState().sessionId).toBe("ses_fixture");

    home.removeAttribute("hidden");
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(useNavigationStore.getState().sessionId).toMatch(/^draft_/);
  });

  it("supports explicit logout without leaving cached private queries", async () => {
    authorizeWithSelectedSession();
    const replace = vi.fn();
    const original = window.location.replace;
    Object.defineProperty(window.location, "replace", { configurable: true, value: replace });
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      if (path === "/api/auth/logout") return jsonResponse({});
      return defaultFetchHandler(path, init, url);
    });

    try {
      renderAppShellFixture();
      await screen.findByTestId("workspace-home");
      const user = userEvent.setup();
      await user.click(screen.getByTestId("logout-button"));

      await waitFor(() => expect(callsTo("/api/auth/logout")).toHaveLength(1));
      expect(callsTo("/api/auth/logout")[0]).toMatchObject({
        method: "POST",
        headers: { "x-csrf-token": "csrf_fixture" },
      });
      expect(queryClient.getQueryData(["session"])).toBeUndefined();
      expect(replace).toHaveBeenCalledWith("/");
    } finally {
      Object.defineProperty(window.location, "replace", { configurable: true, value: original });
    }
  });
});
