import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";
import {
  authBootstrapData,
  defaultFetchHandler,
  installAppShellFixture,
  jsonResponse,
  renderAppShellFixture,
  sessionData,
  setFetchHandler,
} from "@/test/appShellFixture";

const MARKER = "INTERNAL_DIAGNOSTIC_156_SECRET";

function authorize(eventsHandler: () => Response | Promise<Response>) {
  setFetchHandler((path, init, url) => {
    if (path === "/api/bootstrap") {
      return jsonResponse(authBootstrapData({ authenticated: true }));
    }
    if (path === "/api/auth/session") return jsonResponse(sessionData());
    if (path === "/api/sessions/ses_fixture/events") return eventsHandler();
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

describe("conversation load failure recovery", () => {
  it("hides raw server errors, marks the area failed, preserves drafts and retries safely", async () => {
    let fail = true;
    authorize(() =>
      fail
        ? jsonResponse({ error: { code: "INTERNAL", message: MARKER } }, 500)
        : jsonResponse({ items: [], nextSeq: 0, hasMore: false }),
    );
    renderAppShellFixture();
    await screen.findByTestId("workspace-home");
    const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
    fireEvent.click(trigger);
    const errorRegion = await screen.findByRole("dialog", { name: "会话异常" });
    expect(errorRegion).toHaveTextContent("服务暂时不可用，请稍后重试。");
    expect(document.body.textContent).not.toContain(MARKER);
    expect(screen.queryByTestId("session-load-error")).toBeNull();
    expect(localStorage.getItem("larness.draft")).toBeNull();
    expect(screen.queryByText(/空闲/)).toBeNull();
    expect(document.querySelector(".ws321-conv-status")).toHaveTextContent("Larness · 加载失败");

    // Draft and accepted local attachments stay untouched across the error.
    useComposerStore.getState().setDraft("失败时保留草稿");
    const file = new File(["keep me"], "keep.txt", { type: "text/plain" });
    useComposerStore
      .getState()
      .addTrayItems("ses_fixture", [{ key: "keep", file, status: "ready" }]);
    expect(await screen.findByText("keep.txt")).toBeInTheDocument();

    fail = false;
    fireEvent.click(within(errorRegion).getByRole("button", { name: "重试加载" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "会话异常" })).toBeNull());
    await waitFor(() => expect(screen.queryByText("服务暂时不可用，请稍后重试。")).toBeNull());
    expect(useTimelineStore.getState().loading).toBe(false);
    expect(useTimelineStore.getState().loadError).toBeNull();
    expect(screen.getByText("keep.txt")).toBeInTheDocument();
    expect(useComposerStore.getState().drafts.ses_fixture).toBe("失败时保留草稿");
  });

  it.each([
    [403, "FORBIDDEN", "没有权限查看该会话。"],
    [404, "NOT_FOUND", "会话不存在或已被归档。"],
    [409, "CONFLICT", "状态已变化，请刷新后重试。"],
  ])("shows stable copy for HTTP %s", async (status, code, expected) => {
    authorize(() => jsonResponse({ error: { code, message: MARKER } }, status));
    renderAppShellFixture();
    const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
    fireEvent.click(trigger);
    const errorRegion = await screen.findByRole("dialog", { name: "会话异常" });
    expect(errorRegion).toHaveTextContent(expected);
    expect(document.body.textContent).not.toContain(MARKER);
  });

  it("treats a non-JSON failure as an internal error without exposing the body", async () => {
    authorize(
      () =>
        new Response(`<html>${MARKER}</html>`, {
          status: 500,
          headers: { "content-type": "text/html" },
        }),
    );
    renderAppShellFixture();
    const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
    fireEvent.click(trigger);
    const errorRegion = await screen.findByRole("dialog", { name: "会话异常" });
    expect(errorRegion).toHaveTextContent("服务暂时不可用，请稍后重试。");
    expect(document.body.textContent).not.toContain(MARKER);
  });

  it("handles a dropped network request without leaking exception text", async () => {
    authorize(() => Promise.reject(new TypeError(`Failed to fetch ${MARKER}`)));
    renderAppShellFixture();
    const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
    fireEvent.click(trigger);
    const errorRegion = await screen.findByRole("dialog", { name: "会话异常" });
    expect(errorRegion).toHaveTextContent("无法连接到服务器，请检查网络后重试。");
    expect(document.body.textContent).not.toContain(MARKER);
  });
});
