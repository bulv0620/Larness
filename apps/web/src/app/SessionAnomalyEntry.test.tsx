import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";
import {
  authBootstrapData,
  defaultFetchHandler,
  fixtureSessionDetail,
  installAppShellFixture,
  jsonResponse,
  MockWebSocket,
  openAllSockets,
  renderAppShellFixture,
  sessionData,
  setFetchHandler,
} from "@/test/appShellFixture";

async function settleConnected() {
  await waitFor(() => {
    openAllSockets();
    expect(useTimelineStore.getState().connection).toBe("connected");
  });
}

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

describe("session title anomaly entry", () => {
  it("lists independent faults separately even when their copy matches, with one row per source", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      expect(useTimelineStore.getState().sessionId).toBe("ses_fixture");
      expect(useTimelineStore.getState().loading).toBe(false);
    });

    act(() => {
      useTimelineStore.setState({
        connection: "sync_failed",
        loadError: "同步失败，请重试。",
      });
    });
    const trigger = (await screen.findAllByRole("button", { name: "会话异常，2 项" }))[0];
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "会话异常" });
    const items = within(dialog).getAllByTestId("session-anomaly-item");
    expect(items.map((item) => item.getAttribute("data-anomaly-source"))).toEqual([
      "realtime",
      "session-load",
    ]);
    expect(within(items[0]).getByText("同步失败，请重试。")).toBeVisible();
    expect(within(items[1]).getByText("同步失败，请重试。")).toBeVisible();
    expect(within(items[0]).getByText("实时通道")).toBeVisible();
    expect(within(items[1]).getByText("会话内容")).toBeVisible();
    expect(within(dialog).getAllByText("同步失败，请重试。")).toHaveLength(2);
    expect(within(items[0]).getByRole("button", { name: "重试" })).toBeVisible();
    expect(within(items[1]).getByRole("button", { name: "重试加载" })).toBeVisible();
    // No old full-width banners or inline cards duplicate the same sources.
    expect(screen.queryByTestId("reconnect-banner")).toBeNull();
    expect(screen.queryByTestId("session-load-error")).toBeNull();
    expect(screen.queryByTestId("workspace-load-error")).toBeNull();
  });

  it("closes on Escape back to the title trigger and forgets the fault after switching sessions", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      expect(useTimelineStore.getState().sessionId).toBe("ses_fixture");
      expect(useTimelineStore.getState().loading).toBe(false);
    });
    await settleConnected();
    act(() => {
      useTimelineStore.setState({ loadError: "服务暂时不可用，请稍后重试。" });
    });
    const trigger = (await screen.findAllByRole("button", { name: "会话异常，1 项" }))[0];
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "会话异常" });
    expect(dialog).toHaveTextContent("服务暂时不可用，请稍后重试。");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "会话异常" })).toBeNull();
    expect(trigger).toHaveFocus();

    act(() => {
      useNavigationStore.getState().selectSession("ses_other", "prj_fixture");
    });
    await waitFor(() =>
      expect(screen.queryAllByRole("button", { name: /会话异常/ })).toHaveLength(0),
    );
  });

  it("recovers the session-load fault from the anomaly row and closes the panel", async () => {
    authorize();
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      expect(useTimelineStore.getState().sessionId).toBe("ses_fixture");
      expect(useTimelineStore.getState().loading).toBe(false);
    });
    await settleConnected();
    act(() => {
      useTimelineStore.setState({ loadError: "服务暂时不可用，请稍后重试。" });
    });
    const trigger = (await screen.findAllByRole("button", { name: "会话异常，1 项" }))[0];
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "会话异常" });
    fireEvent.click(within(dialog).getByRole("button", { name: "重试加载" }));
    await waitFor(() => expect(useTimelineStore.getState().loadError).toBeNull());
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "会话异常" })).toBeNull());
    expect(screen.queryByText("服务暂时不可用，请稍后重试。")).toBeNull();
  });

  it("stays hidden during a session handshake and remains visible while a real fault retries", async () => {
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") return jsonResponse(sessionData());
      if (path === "/api/sessions/ses_other") {
        return jsonResponse(fixtureSessionDetail({ id: "ses_other", title: "另一个会话" }));
      }
      if (path === "/api/sessions/ses_other/events") {
        return jsonResponse({ items: [], nextSeq: 0, hasMore: false });
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await waitFor(() => {
      expect(useTimelineStore.getState().sessionId).toBe("ses_fixture");
      expect(useTimelineStore.getState().loading).toBe(false);
    });
    await waitFor(() => expect(useTimelineStore.getState().connection).toBe("connecting"));
    expect(screen.queryByRole("button", { name: /会话异常/ })).toBeNull();
    const first = MockWebSocket.instances.at(-1);
    if (!first) throw new Error("missing initial socket");
    act(() => first.serverOpen());
    expect(useTimelineStore.getState().connection).toBe("awaiting_subscribe");
    expect(screen.queryByRole("button", { name: /会话异常/ })).toBeNull();
    act(() => first.serverMessage({ kind: "subscribed", currentSequence: 0 }));
    await waitFor(() => expect(useTimelineStore.getState().connection).toBe("connected"));

    act(() => {
      useNavigationStore.getState().selectSession("ses_other", "prj_fixture");
    });
    await waitFor(() => expect(useTimelineStore.getState().sessionId).toBe("ses_other"));
    await waitFor(() => expect(useTimelineStore.getState().loading).toBe(false));
    await waitFor(() => expect(useTimelineStore.getState().connection).toBe("connecting"));
    expect(screen.queryByRole("button", { name: /会话异常/ })).toBeNull();
    const second = MockWebSocket.instances.at(-1);
    if (!second || second === first) throw new Error("missing switched socket");
    act(() => second.serverMessage({ kind: "subscribed", currentSequence: 0 }));
    act(() => second.serverClose(1006));

    const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "会话异常" });
    fireEvent.click(within(dialog).getByRole("button", { name: "重试" }));
    expect(useTimelineStore.getState().connection).toBe("connecting");
    expect(screen.getAllByRole("button", { name: /会话异常/ })).toHaveLength(2);

    const third = MockWebSocket.instances.at(-1);
    if (!third || third === second) throw new Error("missing retry socket");
    act(() => third.serverOpen());
    act(() => third.serverMessage({ kind: "subscribed", currentSequence: 0 }));
    await waitFor(() => expect(useTimelineStore.getState().connection).toBe("connected"));
    await waitFor(() => expect(screen.queryByRole("button", { name: /会话异常/ })).toBeNull());
  });

  it("keeps the standalone auth notice on a centered new chat without a session title", async () => {
    let failSession = false;
    let sessionCalls = 0;
    setFetchHandler((path, init, url) => {
      if (path === "/api/bootstrap") {
        return jsonResponse(authBootstrapData({ authenticated: true }));
      }
      if (path === "/api/auth/session") {
        sessionCalls += 1;
        if (failSession) return Promise.reject(new Error("session network down"));
        return jsonResponse(sessionData());
      }
      return defaultFetchHandler(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "" });
    useNavigationStore.getState().startDraft("prj_fixture");
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    await screen.findByRole("heading", { level: 1, name: "今天想做什么？" });
    await waitFor(() => {
      openAllSockets();
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });
    expect(sessionCalls).toBeGreaterThan(0);
    failSession = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["session"], exact: true });
    });
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["session"], exact: true });
    });
    const alert = (await screen.findByText("无法连接本机服务，请检查网络连接后重试。")).closest(
      '[role="alert"]',
    );
    expect(alert).not.toBeNull();
  });
});
