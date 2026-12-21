import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";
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

vi.mock("@/features/jobs/JobsDialog", () => ({ JobsDialog: () => null }));
vi.mock("@/features/serviceOps/ServiceOpsDialog", () => ({ ServiceOpsDialog: () => null }));

function authorize() {
  setFetchHandler((path, init, url) => {
    if (path === "/api/bootstrap") {
      return jsonResponse(authBootstrapData({ authenticated: true }));
    }
    if (path === "/api/auth/session") return jsonResponse(sessionData());
    return defaultFetchHandler(path, init, url);
  });
  useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
}

beforeEach(() => {
  installAppShellFixture();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("V3.2.1 workspace shell", () => {
  it("renders the desktop sidebar and rounded pane without the legacy top bar", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    const sidebar = screen.getByRole("complementary", { name: "项目与会话导航" });
    expect(sidebar).toHaveStyle({ width: "272px" });
    expect(within(sidebar).getByRole("button", { name: "新建对话" })).toBeVisible();
    expect(within(sidebar).getByRole("navigation", { name: "主导航" })).toBeVisible();
    expect(within(sidebar).getByRole("button", { name: "设置" })).toBeVisible();
    expect(screen.getByTestId("workspace-home").querySelector("header")).not.toBeNull();
    expect(screen.getByRole("button", { name: "折叠项目资源" })).toBeInTheDocument();
    expect(screen.getByRole("separator", { name: "调整项目侧栏宽度" })).toBeVisible();
  });

  it("renders the concise new-chat hero with project selection and no legacy backdrop", async () => {
    authorize();
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "" });
    useNavigationStore.getState().startDraft("prj_fixture");
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    expect(await screen.findByRole("heading", { level: 1, name: "今天想做什么？" })).toBeVisible();
    const dock = screen.getByTestId("composer-dock");
    expect(dock).toHaveAttribute("data-placement", "center");
    expect(screen.queryByTestId("welcome-backdrop")).toBeNull();
    expect(screen.getByTestId("composer-surface")).toHaveAttribute("data-layout", "centered");
    expect(screen.getAllByRole("button", { name: "目标项目：fixture-project" })).toHaveLength(2);
    // The legacy TopBar used to own the resource toggle; the centered layout
    // keeps it reachable while the full conversation header stays hidden.
    expect(screen.getByRole("button", { name: "折叠项目资源" })).toBeVisible();
  });

  it("collapses via Cmd+B into the 64px rail while keeping the workspace mounted", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    const input = screen.getByLabelText("对话输入");
    const home = screen.getByTestId("workspace-home");
    act(() => {
      fireEvent.keyDown(window, { key: "b", metaKey: true });
    });
    const sidebar = screen.getByRole("complementary", { name: "项目与会话导航" });
    expect(sidebar).toHaveAttribute("data-collapsed", "true");
    expect(sidebar).toHaveStyle({ width: "64px" });
    expect(screen.getByRole("button", { name: "展开导航" })).toBeVisible();
    expect(screen.getByTestId("workspace-home")).toBe(home);
    expect(screen.getByLabelText("对话输入")).toBe(input);
  });

  it("opens the mobile drawer with dialog semantics, traps focus and closes on Escape", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    const menu = screen.getByRole("button", { name: "打开导航" });
    menu.focus();
    fireEvent.click(menu);
    const drawer = await screen.findByRole("dialog", { name: "导航" });
    expect(drawer).toHaveAttribute("aria-modal", "true");
    const close = within(drawer).getByRole("button", { name: "关闭导航" });
    await waitFor(() => expect(close).toHaveFocus());
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "导航" })).toBeNull());
    expect(useNavigationStore.getState().mobileSidebarOpen).toBe(false);
    await waitFor(() => expect(menu).toHaveFocus());
  });

  it("shows only the known pending count and focuses the pending zone from the navigation", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => expect(useTimelineStore.getState().loading).toBe(false));
    act(() => {
      useTimelineStore.setState({
        sessionId: "ses_fixture",
        items: [
          {
            id: "apv_pending",
            kind: "approval",
            toolName: "run_command",
            status: "pending",
            summary: "pnpm check",
            createdAt: 1,
          },
        ],
      });
    });
    const pending = screen.getByRole("button", { name: "待处理，1 项" });
    fireEvent.click(pending);
    const zone = screen.getByTestId("pending-zone");
    await waitFor(() =>
      expect(zone === document.activeElement || zone.contains(document.activeElement)).toBe(true),
    );
    await waitFor(() => {
      openAllSockets();
      expect(screen.getByRole("button", { name: "批准执行" })).toBeVisible();
    });
  });

  it("shows the reconnect banner on transport loss and clears it after resubscription", async () => {
    authorize();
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
    const sockets = MockWebSocket.instances.filter((socket) =>
      socket.subscriptions().some((item) => item.topic === "agent"),
    );
    const socket = sockets[0];
    if (!socket) throw new Error("missing agent socket");
    act(() => {
      socket.serverClose(1006);
    });
    expect(await screen.findByTestId("reconnect-banner")).toHaveTextContent(
      "连接已断开，正在同步最新进度…",
    );
    await waitFor(() => expect(useTimelineStore.getState().connection).toBe("reconnecting"));

    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    await waitFor(() => expect(MockWebSocket.instances.length).toBeGreaterThan(1));
    const next = MockWebSocket.instances.at(-1);
    if (!next) throw new Error("missing retry socket");
    act(() => {
      next.serverOpen();
      next.serverMessage({ kind: "subscribed", currentSequence: 0 });
    });
    await waitFor(() => expect(screen.queryByTestId("reconnect-banner")).toBeNull());
    expect(useTimelineStore.getState().connection).toBe("connected");
  });
});
