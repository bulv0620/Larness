import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  authBootstrapData,
  callsTo,
  defaultFetchHandler,
  fixtureProject,
  fixtureSession,
  fixtureSessionDetail,
  installAppShellFixture,
  jsonResponse,
  renderAppShellFixture,
  sessionData,
  setFetchHandler,
} from "@/test/appShellFixture";

const catalog = {
  provider: "deepseek",
  credentialProfileId: "cred_fixture",
  credentialLabel: "fixture Key",
  syncedAt: null,
  stale: false,
  lastRefreshError: null,
  models: [
    {
      id: "deepseek-chat",
      label: "DeepSeek Chat",
      contextWindow: 128_000,
      thinking: { supported: false, levels: [] },
      default: true,
    },
  ],
  defaultSelection: null,
};

type Handler = (
  path: string,
  init: { method: string; headers: Record<string, string>; body: unknown },
  url: URL,
) => Response | Promise<Response | null> | null;

function authorize(custom: Handler = () => null) {
  setFetchHandler(async (path, init, url) => {
    const handled = await custom(path, init, url);
    if (handled) return handled;
    if (path === "/api/bootstrap") {
      return jsonResponse(authBootstrapData({ authenticated: true }));
    }
    if (path === "/api/auth/session") return jsonResponse(sessionData());
    if (path === "/api/models/catalog") return jsonResponse(catalog);
    if (path === "/api/models/catalog/refresh" || path === "/api/models/default") {
      return jsonResponse({ ok: true });
    }
    if (path === "/api/projects/prj_fixture") return jsonResponse(fixtureProject());
    if (path === "/api/jobs/summary") {
      return jsonResponse({ total: 0, enabled: 0, running: 0, failedLast24h: 0 });
    }
    if (path === "/api/processes") return jsonResponse({ items: [] });
    if (path === "/api/system/host") {
      return jsonResponse({ hostname: "fixture-host", platform: "macos", arch: "arm64" });
    }
    if (path === "/api/web-search/settings") {
      return jsonResponse({
        activeConnectionId: null,
        maxResults: 5,
        maxSearchesPerTurn: 6,
        maxFetchesPerTurn: 4,
        connections: [],
      });
    }
    if (path === "/api/sessions/ses_fixture") return jsonResponse(fixtureSessionDetail());
    if (path === "/api/sessions/ses_fixture/events") {
      return jsonResponse({ items: [], nextSeq: 0, hasMore: false });
    }
    if (path === "/api/sessions/ses_fixture/usage") {
      return jsonResponse({
        sessionId: "ses_fixture",
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        cacheReadTokens: null,
        noCacheTokens: null,
        cache: {
          hitRate: null,
          readTokens: 0,
          missTokens: 0,
          knownRequests: 0,
          unknownRequests: 0,
        },
        turns: 0,
        missingTurns: 0,
        partial: false,
        updatedAt: null,
      });
    }
    return defaultFetchHandler(path, init, url);
  });
}

function openDraft(projectId: string) {
  useNavigationStore.setState({ projectId, sessionId: "" });
  useNavigationStore.getState().startDraft(projectId);
}

beforeEach(() => {
  installAppShellFixture();
});

it("shows loading states without mislabelling the target and preserves the draft after recovery", async () => {
  let releaseSessions!: () => void;
  const sessionsGate = new Promise<void>((resolve) => {
    releaseSessions = resolve;
  });
  authorize(async (path) => {
    if (path === "/api/sessions") {
      await sessionsGate;
      return jsonResponse({ sessions: [] });
    }
    return null;
  });
  openDraft("prj_fixture");
  renderAppShellFixture();
  await screen.findByTestId("workspace-home");
  const sidebar = screen.getByRole("complementary", { name: "项目与会话导航" });
  expect(within(sidebar).getByTestId("sidebar-workspace-loading")).toHaveTextContent(
    "正在加载项目与会话…",
  );
  expect(within(sidebar).queryByText(/还没有登记项目/)).toBeNull();
  const loadingTargets = screen.getAllByRole("button", { name: "目标项目：正在加载项目…" });
  expect(loadingTargets.length).toBeGreaterThan(0);
  expect(loadingTargets.every((button) => button.hasAttribute("disabled"))).toBe(true);
  expect(screen.queryByRole("button", { name: "目标项目：独立会话" })).toBeNull();
  const input = screen.getByLabelText("对话输入");
  fireEvent.change(input, { target: { value: "加载失败前输入的草稿" } });
  expect(screen.getByTestId("composer-workspace-status")).toHaveTextContent("正在加载工作区…");
  expect(screen.getByRole("button", { name: "发送消息" })).toBeDisabled();

  await act(async () => {
    releaseSessions();
  });
  await waitFor(() =>
    expect(
      screen.getAllByRole("button", { name: "目标项目：fixture-project" }).length,
    ).toBeGreaterThan(0),
  );
  expect(input).toHaveValue("加载失败前输入的草稿");
});

it("blocks creation/send while sessions fail, shows Chinese retry and sends once with the exact project and policy after recovery", async () => {
  let failSessions = true;
  authorize((path, init) => {
    if (path === "/api/sessions" && init.method === "GET" && failSessions) {
      return jsonResponse({ error: { code: "INTERNAL", message: "MARKER_156" } }, 500);
    }
    if (path === "/api/sessions" && init.method === "POST") {
      return jsonResponse({ ...fixtureSession(), id: "ses_new", title: "新会话" });
    }
    if (path === "/api/sessions/ses_new" && init.method === "PATCH") {
      return jsonResponse({ ...fixtureSession(), id: "ses_new" });
    }
    if (path === "/api/sessions/ses_new/turns" && init.method === "POST") {
      return jsonResponse({ turnId: "trn_new", status: "QUEUED", sessionId: "ses_new" });
    }
    if (path === "/api/sessions/ses_new" || path === "/api/sessions/ses_new/events") {
      return jsonResponse({ items: [], nextSeq: 0, hasMore: false });
    }
    return null;
  });
  openDraft("prj_fixture");
  renderAppShellFixture();
  await screen.findByTestId("workspace-home");
  await waitFor(() =>
    expect(screen.getByTestId("workspace-home")).toHaveAttribute("data-workspace-status", "error"),
  );
  const sidebar = screen.getByRole("complementary", { name: "项目与会话导航" });
  const errorCard = within(sidebar).getByTestId("sidebar-workspace-error");
  expect(errorCard).toHaveTextContent("项目与会话加载失败，请稍后重试。");
  expect(errorCard.textContent).not.toContain("MARKER_156");
  expect(errorCard.textContent).not.toContain("还没有登记项目");
  expect(screen.queryByRole("button", { name: "目标项目：独立会话" })).toBeNull();
  const failedTargets = screen.getAllByRole("button", { name: "目标项目：项目加载失败" });
  expect(failedTargets.length).toBeGreaterThan(0);
  expect(failedTargets.every((button) => button.hasAttribute("disabled"))).toBe(true);
  expect(screen.getByTestId("workspace-load-error")).toHaveTextContent("项目与会话加载失败");
  expect(screen.getByTestId("composer-workspace-status")).toHaveTextContent("工作区加载失败");
  const input = screen.getByLabelText("对话输入");
  fireEvent.change(input, { target: { value: "恢复后仍保留的草稿" } });
  expect(screen.getByRole("button", { name: "发送消息" })).toBeDisabled();
  expect(callsTo("/api/sessions").filter((call) => call.method === "POST")).toHaveLength(0);

  failSessions = false;
  fireEvent.click(within(errorCard).getByRole("button", { name: "重试加载项目与会话" }));
  await waitFor(() =>
    expect(screen.getByTestId("workspace-home")).toHaveAttribute("data-workspace-status", "ready"),
  );
  await screen.findAllByRole("button", { name: "目标项目：fixture-project" });
  expect(screen.getByText("fixture-project", { selector: ".ws321-project-name" })).toBeVisible();
  expect(input).toHaveValue("恢复后仍保留的草稿");
  expect(screen.queryByTestId("workspace-load-error")).toBeNull();
  expect(screen.queryByTestId("composer-workspace-status")).toBeNull();

  const user = userEvent.setup();
  await screen.findByText("审批策略：标准审批");
  await user.click(screen.getByRole("button", { name: "消息选项" }));
  const options = screen.getByRole("dialog", { name: "消息选项" });
  await user.click(within(options).getByRole("button", { name: /^审批策略/ }));
  const menu = within(options).getByRole("menu", { name: "审批策略" });
  await user.click(within(menu).getByRole("menuitemradio", { name: /严格审批/ }));
  await waitFor(() => expect(screen.getByText("审批策略：严格审批")).toBeVisible());

  await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() =>
    expect(callsTo("/api/sessions").filter((call) => call.method === "POST")).toHaveLength(1),
  );
  const creates = callsTo("/api/sessions").filter((call) => call.method === "POST");
  expect(creates[0]?.body).toEqual({ projectId: "prj_fixture" });
  await waitFor(() =>
    expect(callsTo("/api/sessions/ses_new").some((call) => call.method === "PATCH")).toBe(true),
  );
  const patch = callsTo("/api/sessions/ses_new").find((call) => call.method === "PATCH");
  expect(patch?.body).toMatchObject({ approvalPolicyId: "strict" });
  await waitFor(() =>
    expect(
      callsTo("/api/sessions/ses_new/turns").filter((call) => call.method === "POST"),
    ).toHaveLength(1),
  );
});

it("keeps an existing session titled from its detail instead of presenting a new session under list failure", async () => {
  authorize((path, init) => {
    if (path === "/api/sessions" && init.method === "GET") {
      return jsonResponse({ error: { code: "INTERNAL", message: "MARKER_156" } }, 500);
    }
    if (path === "/api/sessions/ses_fixture") {
      return jsonResponse(fixtureSessionDetail({ title: "检查对话工作区" }));
    }
    if (path === "/api/sessions/ses_fixture/events") {
      return jsonResponse({
        items: [
          {
            kind: "event",
            protocolVersion: 1,
            topic: "agent",
            streamId: "ses_fixture",
            sessionId: "ses_fixture",
            eventId: "evt_1",
            sequence: 1,
            timestamp: 1,
            type: "turn.completed",
            payload: { turnId: "trn_1", outcome: "completed" },
          },
        ],
        nextSeq: 1,
        hasMore: false,
      });
    }
    return null;
  });
  useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
  renderAppShellFixture();
  await screen.findByTestId("workspace-home");
  await waitFor(() =>
    expect(screen.getByTestId("workspace-home")).toHaveAttribute("data-workspace-status", "error"),
  );
  const title = document.querySelector(".ws321-conv-title h1");
  expect(title?.textContent).toBe("检查对话工作区");
  expect(title?.textContent).not.toMatch(/新会话|新对话/);
  expect(screen.getByRole("button", { name: "发送消息" })).toBeDisabled();
  expect(screen.queryByTestId("workspace-load-error")).toBeNull();
  const trigger = (await screen.findAllByRole("button", { name: /会话异常/ }))[0];
  fireEvent.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: "会话异常" });
  expect(dialog).toHaveTextContent("项目与会话加载失败，请稍后重试。");
  expect(document.querySelector('[data-testid="sidebar-workspace-error"]')).toBeNull();
});
