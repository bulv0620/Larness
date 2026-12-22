import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  authBootstrapData,
  defaultFetchHandler,
  installAppShellFixture,
  jsonResponse,
  MockWebSocket,
  openAllSockets,
  renderAppShellFixture,
  sessionData,
  setFetchHandler,
} from "@/test/appShellFixture";

beforeEach(() => {
  installAppShellFixture();
});

describe("workspace continuity across settings navigation", () => {
  it("hides the mounted workspace without unloading it, blocks shortcuts and restores the same DOM", async () => {
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    const user = userEvent.setup();
    renderAppShellFixture("/");

    const home = await screen.findByTestId("workspace-home");
    expect(home).toBeVisible();
    const input = screen.getByLabelText("对话输入");
    const initialSessionId = useNavigationStore.getState().sessionId;
    await waitFor(() => {
      openAllSockets();
      expect(
        MockWebSocket.instances.some((socket) =>
          socket.subscriptions().some((item) => item.topic === "agent"),
        ),
      ).toBe(true);
    });
    const socketCount = MockWebSocket.instances.length;

    await user.click(screen.getByRole("button", { name: "设置" }));
    const shell = await screen.findByTestId("manage-shell");
    expect(shell).toBeVisible();
    expect(home).toHaveAttribute("hidden");
    expect(home).toHaveAttribute("aria-hidden", "true");
    expect(home).toHaveProperty("inert", true);
    expect(input.isConnected).toBe(true);

    // Workspace shortcuts must not fire while the presentation is hidden.
    await user.keyboard("{Meta>}k{/Meta}");
    expect(useNavigationStore.getState().sessionId).toBe(initialSessionId);

    await user.click(screen.getByRole("button", { name: "返回工作空间" }));
    await waitFor(() => expect(screen.queryByTestId("manage-shell")).toBeNull());
    expect(screen.getByTestId("workspace-home")).toBeVisible();
    expect(screen.getByLabelText("对话输入")).toBe(input);
    expect(MockWebSocket.instances).toHaveLength(socketCount);
  });

  it("keeps the mounted workspace across automation and ops management routes", async () => {
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      if (path === "/api/jobs") return jsonResponse({ items: [] });
      if (path === "/api/service-ops/services") {
        return jsonResponse({ items: [], unassociated: [], pm2Home: "/tmp/pm2" });
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    const user = userEvent.setup();
    renderAppShellFixture("/");

    const home = await screen.findByTestId("workspace-home");
    const input = screen.getByLabelText("对话输入");
    await waitFor(() => {
      openAllSockets();
      expect(
        MockWebSocket.instances.some((socket) =>
          socket.subscriptions().some((item) => item.topic === "agent"),
        ),
      ).toBe(true);
    });
    const socketCount = MockWebSocket.instances.length;

    await user.click(screen.getByRole("button", { name: "自动化" }));
    expect(await screen.findByTestId("automation-workspace")).toBeVisible();
    expect(home).toHaveAttribute("hidden");
    expect(home).toHaveProperty("inert", true);
    expect(input.isConnected).toBe(true);

    await user.click(
      within(screen.getByTestId("manage-side")).getByRole("button", { name: "运维" }),
    );
    expect(await screen.findByTestId("ops-workspace")).toBeVisible();
    expect(home).toHaveAttribute("hidden");
    expect(input.isConnected).toBe(true);

    await user.click(screen.getByRole("button", { name: "返回工作空间" }));
    await waitFor(() => expect(screen.queryByTestId("manage-shell")).toBeNull());
    expect(screen.getByTestId("workspace-home")).toBeVisible();
    expect(screen.getByLabelText("对话输入")).toBe(input);
    expect(MockWebSocket.instances).toHaveLength(socketCount);
  });
});
