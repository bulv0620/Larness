import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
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

  it("keeps a single workspace full-width entry in the resource header", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    const resource = await screen.findByLabelText("项目资源");
    expect(within(resource).getByRole("button", { name: "工作空间全宽" })).toBeVisible();
    expect(screen.getAllByRole("button", { name: "工作空间全宽" })).toHaveLength(1);
    const conversation = document.querySelector("[data-conversation-surface]");
    expect(
      conversation?.querySelector('[aria-label="工作空间全宽"], [aria-label="返回分栏"]'),
    ).toBeNull();

    fireEvent.click(within(resource).getByRole("button", { name: "工作空间全宽" }));
    expect(screen.getAllByRole("button", { name: "返回分栏" })).toHaveLength(1);
    expect(
      document.querySelector('[data-conversation-surface] [aria-label="返回分栏"]'),
    ).toBeNull();
    fireEvent.click(within(resource).getByRole("button", { name: "返回分栏" }));
    expect(screen.getAllByRole("button", { name: "工作空间全宽" })).toHaveLength(1);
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
    expect(screen.getAllByRole("button", { name: "目标项目：fixture-project" })).toHaveLength(1);
    // Centered new chats collapse the resource workspace by default like the
    // V3.2.1 home; the toggle re-expands it visibly for this draft.
    const resource = screen.getByLabelText("项目资源");
    expect(resource).toHaveAttribute("hidden");
    expect(resource).toHaveAttribute("inert");
    expect(resource).toHaveAttribute("aria-hidden", "true");
    expect(resource).toHaveAttribute("data-resource-visible", "false");
    const toggle = screen.getByRole("button", { name: "展开项目资源" });
    expect(toggle).toBeVisible();
    fireEvent.click(toggle);
    expect(resource).not.toHaveAttribute("hidden");
    expect(resource).not.toHaveAttribute("inert");
    expect(resource).not.toHaveAttribute("aria-hidden");
    expect(resource).toHaveAttribute("data-resource-visible", "true");
    expect(screen.getByRole("button", { name: "折叠项目资源" })).toBeVisible();
    expect(useResourceWorkspaceStore.getState().centeredWorkspaceOpen).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "折叠项目资源" }));
    expect(resource).toHaveAttribute("hidden");
    expect(resource).toHaveAttribute("data-resource-visible", "false");
    expect(useResourceWorkspaceStore.getState().centeredWorkspaceOpen).toBe(false);
  });

  it("keeps the centered composer toolbar to plus, model and send with the project above the box", async () => {
    authorize();
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "" });
    useNavigationStore.getState().startDraft("prj_fixture");
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await screen.findByRole("button", { name: "目标项目：fixture-project" });
    const surface = screen.getByTestId("composer-surface");
    const toolbar = surface.querySelector(".ws321-composer-tools");
    if (!(toolbar instanceof HTMLElement)) throw new Error("composer toolbar missing");
    const labels = Array.from(toolbar.querySelectorAll("button")).map(
      (button) => button.getAttribute("aria-label") ?? "",
    );
    const indexOf = (prefix: string) => labels.findIndex((label) => label.startsWith(prefix));
    const plus = indexOf("消息选项");
    const model = indexOf("模型与思考：");
    const send = indexOf("发送消息");
    expect(plus).toBe(0);
    expect(model).toBeGreaterThan(plus);
    expect(send).toBeGreaterThan(model);
    expect(indexOf("审批策略：")).toBe(-1);
    expect(indexOf("联网搜索")).toBe(-1);
    expect(indexOf("目标项目：")).toBe(-1);
    const dock = screen.getByTestId("composer-dock");
    const project = screen.getByRole("button", { name: "目标项目：fixture-project" });
    expect(dock.contains(project)).toBe(true);
    expect(surface.contains(project)).toBe(false);
    expect(project.parentElement?.closest(".ws321-newchat-head")).not.toBeNull();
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
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) =>
      ({
        matches: query === "(max-width: 767px)",
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList) as typeof window.matchMedia;
    try {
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
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it("shows only the known pending count and focuses the pending zone from the navigation", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      expect(useTimelineStore.getState().sessionId).toBe("ses_fixture");
      expect(useTimelineStore.getState().loading).toBe(false);
    });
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

  it("collects transport loss into the title anomaly entry and clears it after resubscription", async () => {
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
    const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "会话异常" });
    expect(dialog).toHaveTextContent("连接已断开，正在同步最新进度…");
    expect(screen.queryByTestId("reconnect-banner")).toBeNull();
    await waitFor(() => expect(useTimelineStore.getState().connection).toBe("reconnecting"));

    fireEvent.click(within(dialog).getByRole("button", { name: "重试" }));
    await waitFor(() => expect(MockWebSocket.instances.length).toBeGreaterThan(1));
    const next = MockWebSocket.instances.at(-1);
    if (!next) throw new Error("missing retry socket");
    act(() => {
      next.serverOpen();
      next.serverMessage({ kind: "subscribed", currentSequence: 0 });
    });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "会话异常" })).toBeNull());
    await waitFor(() =>
      expect(screen.queryAllByRole("button", { name: /会话异常/ })).toHaveLength(0),
    );
    expect(useTimelineStore.getState().connection).toBe("connected");
  });

  it("returns focus to the pending primary action after retrying the reconnect anomaly", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      expect(useTimelineStore.getState().sessionId).toBe("ses_fixture");
      expect(useTimelineStore.getState().loading).toBe(false);
    });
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
    await waitFor(() => {
      openAllSockets();
      expect(useTimelineStore.getState().connection).toBe("connected");
    });
    const primary = await screen.findByRole("button", { name: "批准执行" });
    expect(primary).toBeVisible();
    const socket = MockWebSocket.instances.find((candidate) =>
      candidate.subscriptions().some((item) => item.topic === "agent"),
    );
    if (!socket) throw new Error("missing agent socket");
    act(() => {
      socket.serverClose(1006);
    });
    await waitFor(() => expect(useTimelineStore.getState().connection).toBe("reconnecting"));
    const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "会话异常" });
    const retry = within(dialog).getByRole("button", { name: "重试" });
    retry.focus();
    fireEvent.click(retry);
    await waitFor(() => expect(MockWebSocket.instances.length).toBeGreaterThan(1));
    const next = MockWebSocket.instances.at(-1);
    if (!next) throw new Error("missing retry socket");
    act(() => {
      next.serverOpen();
      next.serverMessage({ kind: "subscribed", currentSequence: 0 });
    });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "会话异常" })).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "批准执行" })).toHaveFocus());
  });
});

function installMobileMedia(initial: boolean) {
  const original = window.matchMedia;
  let matches = initial;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const media = {
    get matches() {
      return matches;
    },
    media: "(max-width: 767px)",
    onchange: null,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) =>
      listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) =>
      listeners.delete(listener),
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
  window.matchMedia = ((query: string) =>
    query === "(max-width: 767px)"
      ? media
      : {
          matches: false,
          media: query,
          onchange: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        }) as typeof window.matchMedia;
  return {
    setMobile(next: boolean) {
      matches = next;
      for (const listener of listeners)
        listener({ matches: next, media: media.media } as MediaQueryListEvent);
    },
    restore() {
      window.matchMedia = original;
    },
  };
}

describe("mobile drawer lifecycle", () => {
  it("hides the empty session actions menu in a draft and keeps a centered title placeholder", async () => {
    const media = installMobileMedia(true);
    try {
      authorize();
      useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "" });
      useNavigationStore.getState().startDraft("prj_fixture");
      renderAppShellFixture();
      await screen.findByTestId("workspace-home");
      expect(screen.getByRole("heading", { level: 1, name: "新对话" })).toBeVisible();
      expect(screen.queryByRole("button", { name: "会话操作" })).toBeNull();
      expect(document.querySelector(".ws321-mtopbar-capsule.is-placeholder")).not.toBeNull();
    } finally {
      media.restore();
    }
  });

  it("shows the session actions menu again once a real session exists", async () => {
    const media = installMobileMedia(true);
    try {
      authorize();
      renderAppShellFixture();
      await screen.findByTestId("workspace-home");
      const topbar = document.querySelector(".ws321-mtopbar");
      if (!(topbar instanceof HTMLElement)) throw new Error("mobile topbar missing");
      await waitFor(() =>
        expect(within(topbar).getByRole("button", { name: "会话操作" })).toBeVisible(),
      );
      await userEvent.setup().click(within(topbar).getByRole("button", { name: "会话操作" }));
      expect(await screen.findByRole("menuitem", { name: "重命名会话" })).toBeEnabled();
      expect(screen.getByRole("menuitem", { name: "归档会话" })).toBeEnabled();
    } finally {
      media.restore();
    }
  });

  it("moves focus to the pending card after navigating from the drawer", async () => {
    const media = installMobileMedia(true);
    try {
      authorize();
      renderAppShellFixture();
      await screen.findByTestId("workspace-home");
      await waitFor(() => {
        expect(useTimelineStore.getState().sessionId).toBe("ses_fixture");
        expect(useTimelineStore.getState().loading).toBe(false);
      });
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
      const menu = screen.getByRole("button", { name: "打开导航" });
      menu.focus();
      fireEvent.click(menu);
      const drawer = await screen.findByRole("dialog", { name: "导航" });
      fireEvent.click(within(drawer).getByRole("button", { name: /待处理/ }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "导航" })).toBeNull());
      const zone = screen.getByTestId("pending-zone");
      await waitFor(
        () => {
          expect(zone === document.activeElement || zone.contains(document.activeElement)).toBe(
            true,
          );
          expect(document.activeElement).not.toBe(menu);
        },
        { timeout: 1_500 },
      );
    } finally {
      media.restore();
    }
  });

  it("releases the modal, focus trap and shortcuts when resizing to desktop", async () => {
    const media = installMobileMedia(true);
    try {
      authorize();
      renderAppShellFixture();
      await screen.findByTestId("workspace-home");
      fireEvent.click(screen.getByRole("button", { name: "打开导航" }));
      expect(await screen.findByRole("dialog", { name: "导航" })).toBeVisible();
      act(() => media.setMobile(false));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "导航" })).toBeNull());
      expect(useNavigationStore.getState().mobileSidebarOpen).toBe(false);
      act(() => {
        fireEvent.keyDown(window, { key: "b", metaKey: true });
      });
      const sidebar = screen.getByRole("complementary", { name: "项目与会话导航" });
      expect(sidebar).toHaveAttribute("data-collapsed", "true");
      // Switching back to mobile must not resurrect the dismissed drawer.
      act(() => media.setMobile(true));
      expect(screen.queryByRole("dialog", { name: "导航" })).toBeNull();
    } finally {
      media.restore();
    }
  });
  it("closes the mobile workspace on Escape through overlay history without leaving a guard", async () => {
    const media = installMobileMedia(true);
    try {
      authorize();
      renderAppShellFixture("/", undefined, true);
      await screen.findByTestId("workspace-home");
      const state = () => screen.getByTestId("router-location-state").textContent ?? "";
      expect(state()).not.toContain("__larnessOverlay");
      fireEvent.click(screen.getByRole("button", { name: "工作空间" }));
      const aside = screen.getByLabelText("项目资源");
      expect(aside).toBeVisible();
      await waitFor(() => expect(state()).toContain("__larnessOverlay"));

      fireEvent.keyDown(window, { key: "Escape" });
      await waitFor(() => expect(aside).not.toBeVisible());
      expect(useResourceWorkspaceStore.getState().mobileWorkspaceOpen).toBe(false);
      await waitFor(() => expect(state()).not.toContain("__larnessOverlay"));
    } finally {
      media.restore();
    }
  });
});
