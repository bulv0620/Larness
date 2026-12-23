import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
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
  it("deactivates the resource workspace and its panels while settings are open", async () => {
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    useResourceWorkspaceStore.setState({
      activeTab: "terminal",
      initialized: true,
    });
    useWindowStore.getState().open({
      kind: "terminal",
      resourceId: "terminal:empty",
      title: "终端",
      projectId: "prj_fixture",
      source: "project",
    });
    const user = userEvent.setup();
    renderAppShellFixture("/");
    await screen.findByTestId("workspace-home");
    const region = screen.getByLabelText("项目资源");
    expect(region).toHaveAttribute("data-resource-visible", "true");
    const terminalPanel = screen.getByTestId("resource-panel-terminal");
    expect(terminalPanel).toHaveAttribute("data-resource-active", "true");
    expect(terminalPanel.querySelector(".res321-terminal-panel")).toHaveAttribute(
      "data-visible",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "设置" }));
    await screen.findByTestId("manage-shell");
    expect(region).toHaveAttribute("data-resource-visible", "false");
    expect(region).toHaveAttribute("hidden");
    expect(terminalPanel).toHaveAttribute("data-resource-active", "false");
    expect(terminalPanel.querySelector(".res321-terminal-panel")).toHaveAttribute(
      "data-visible",
      "false",
    );

    await user.click(screen.getByRole("button", { name: "返回工作空间" }));
    await waitFor(() => expect(screen.queryByTestId("manage-shell")).toBeNull());
    expect(region).toHaveAttribute("data-resource-visible", "true");
    expect(terminalPanel).toHaveAttribute("data-resource-active", "true");
    expect(terminalPanel.querySelector(".res321-terminal-panel")).toHaveAttribute(
      "data-visible",
      "true",
    );
  });

  it("clears the hidden preview ticket input while settings are open without re-resolving", async () => {
    const submit = vi
      .spyOn(HTMLFormElement.prototype, "submit")
      .mockImplementation(() => undefined);
    let resolves = 0;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      if (path === "/api/previews/resolve") {
        resolves += 1;
        return jsonResponse({
          origin: "http://preview-fixture.localhost:3740",
          bootstrapUrl: "http://preview-fixture.localhost:3740/__bootstrap",
          ticket: "ticket-settings-hidden",
          expiresAt: Date.now() + 30_000,
          mode: "embedded",
        });
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    useResourceWorkspaceStore.setState({
      activeTab: "preview",
      initialized: true,
      previewView: "browser",
    });
    useWindowStore.getState().open({
      kind: "browser",
      resourceId: "browser:svc_fixture:/",
      title: "预览 web",
      projectId: "prj_fixture",
      source: "project",
      browser: { serviceId: "svc_fixture", path: "/", targetKind: "process" },
    });
    const user = userEvent.setup();
    renderAppShellFixture("/");
    await screen.findByTestId("workspace-home");
    const ticketInput = () =>
      document.querySelector<HTMLInputElement>('input[name="ticket"]')?.value ?? null;
    await waitFor(() => expect(ticketInput()).toBe("ticket-settings-hidden"));
    expect(resolves).toBe(1);

    await user.click(screen.getByRole("button", { name: "设置" }));
    await screen.findByTestId("manage-shell");
    expect(screen.getByLabelText("项目资源")).toHaveAttribute("data-resource-visible", "false");
    expect(screen.getByTestId("resource-panel-preview")).toHaveAttribute(
      "data-resource-active",
      "false",
    );
    expect(document.querySelector(".res321-preview-browser")).toHaveAttribute(
      "data-preview-visible",
      "false",
    );
    expect(ticketInput()).toBe("");
    expect(resolves).toBe(1);

    await user.click(screen.getByRole("button", { name: "返回工作空间" }));
    await waitFor(() => expect(screen.queryByTestId("manage-shell")).toBeNull());
    expect(ticketInput()).toBe("ticket-settings-hidden");
    expect(resolves).toBe(1);
    submit.mockRestore();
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
