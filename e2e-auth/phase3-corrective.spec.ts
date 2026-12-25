import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  chooseApprovalPolicy,
  expectApprovalPolicy,
  openSessionAnomalies,
  registerPasskey,
  selectResourceTab,
} from "./support";

test.setTimeout(180_000);
test.beforeEach(({ page }) => {
  page.setDefaultTimeout(15_000);
});

const LONG_PROJECT = "超长项目名称测试工作空间开发版本0123456789";

interface ProjectFixture {
  id: string;
  root: string;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function clickElementCenter(page: Page, locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no bounding box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function createProject(page: Page, name: string): Promise<ProjectFixture> {
  const root = mkdtempSync(path.join(tmpdir(), "larness-corr-"));
  writeFileSync(path.join(root, "note.txt"), "seed\n");
  const id = await page.evaluate(
    async ({ root, name }) => {
      const session = await (await fetch("/api/auth/session")).json();
      const created = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": session.csrfToken },
        body: JSON.stringify({ name, rootPath: root }),
      });
      if (!created.ok) throw new Error(`project create failed: ${created.status}`);
      return (await created.json()).id as string;
    },
    { root, name },
  );
  return { id, root };
}

async function createSessionInProject(
  page: Page,
  projectId: string,
  title: string,
): Promise<{ id: string; title: string }> {
  return page.evaluate(
    async ({ projectId, title }) => {
      const session = await (await fetch("/api/auth/session")).json();
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": session.csrfToken },
        body: JSON.stringify({ projectId, title }),
      });
      if (!response.ok) throw new Error(`session create failed: ${response.status}`);
      return (await response.json()) as { id: string; title: string };
    },
    { projectId, title },
  );
}

async function patchNav(page: Page, patch: Record<string, unknown>) {
  await page.evaluate((next) => {
    const raw = localStorage.getItem("larness.nav.v1");
    const parsed = raw ? JSON.parse(raw) : { state: {}, version: 1 };
    parsed.state = { ...(parsed.state ?? {}), ...next };
    localStorage.setItem("larness.nav.v1", JSON.stringify(parsed));
  }, patch);
  await page.reload();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
  await page.waitForFunction(
    () => document.querySelector(".ws321-model-name")?.textContent?.trim() !== "选择模型",
    undefined,
    { timeout: 25_000 },
  );
}

async function apiEvents(page: Page, sessionId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch(`/api/sessions/${id}/events?after=0&limit=200`);
    if (!response.ok) throw new Error(`events failed ${response.status}`);
    return (await response.json()).items as Array<{
      type: string;
      payload: Record<string, unknown>;
    }>;
  }, sessionId);
}

async function latestSession(page: Page, projectId: string) {
  return page.evaluate(async (pid) => {
    const response = await fetch("/api/sessions?limit=100");
    const body = await response.json();
    const sessions = (body.sessions ?? []) as Array<{
      id: string;
      projectId: string | null;
      title: string;
      updatedAt: number;
    }>;
    return sessions
      .filter((entry) => entry.projectId === pid)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  }, projectId);
}

async function newDraftInProject(page: Page, projectName: string) {
  const openNav = page.getByRole("button", { name: "打开导航" });
  if (await openNav.isVisible().catch(() => false)) {
    await openNav.click();
    const drawer = page.getByRole("dialog", { name: "导航" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: `在 ${projectName} 中新建会话` }).click();
    await expect(drawer).toHaveCount(0);
  } else {
    const expand = page.getByRole("button", { name: "展开导航" });
    if (await expand.isVisible().catch(() => false)) await expand.click();
    const add = page.getByRole("button", { name: `在 ${projectName} 中新建会话` });
    await add.locator("xpath=..").hover();
    await add.click();
  }
  await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "center");
  await expect(page.getByRole("heading", { level: 1, name: "今天想做什么？" })).toBeVisible();
}

async function composerState(page: Page) {
  return page.evaluate(() => {
    const surface = document.querySelector<HTMLElement>('[data-testid="composer-surface"]');
    const tools = surface?.querySelector<HTMLElement>(".ws321-composer-tools");
    if (!surface || !tools) throw new Error("composer missing");
    const box = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2,
      };
    };
    const visible = (element: Element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        style.display !== "none" &&
        style.visibility !== "hidden"
      );
    };
    const controls = Array.from(tools.querySelectorAll<HTMLElement>("button"))
      .filter(visible)
      .map((element) => {
        const rect = box(element);
        const hit = document.elementFromPoint(rect.cx, rect.cy);
        return {
          label:
            element.getAttribute("aria-label") ?? element.textContent?.trim() ?? element.className,
          ...rect,
          hit: hit !== null && (hit === element || element.contains(hit)),
        };
      });
    const surfaceBox = box(surface);
    const log = document.querySelector<HTMLElement>('[role="log"][aria-label="会话时间线"]');
    const pendingZone = document.querySelector<HTMLElement>('[data-testid="pending-zone"]');
    const pendingCard = document.querySelector<HTMLElement>(".ws321-pending-card");
    return {
      surface: surfaceBox,
      controls,
      canScrollPending:
        pendingZone !== null
          ? {
              scrollHeight: pendingZone.scrollHeight,
              clientHeight: pendingZone.clientHeight,
              overflowY: getComputedStyle(pendingZone).overflowY,
            }
          : null,
      pending: pendingCard ? box(pendingCard) : null,
      log: log ? box(log) : null,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      horizontalOverflow:
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      html: document.documentElement.scrollWidth,
    };
  });
}

function expectComposerControlsReachable(
  observed: Awaited<ReturnType<typeof composerState>>,
  minAction = 32,
) {
  expect(observed.horizontalOverflow).toBe(false);
  expect(observed.controls.length).toBe(3);
  const labels = observed.controls.map((control) => control.label).join(" | ");
  expect(labels).toContain("消息选项");
  expect(labels).toMatch(/模型与思考/);
  expect(labels).toMatch(/发送消息|停止执行/);
  expect(labels).not.toMatch(/审批策略|联网搜索/);
  for (const control of observed.controls) {
    expect(control.left, `${control.label} left`).toBeGreaterThanOrEqual(observed.surface.left - 1);
    expect(control.right, `${control.label} right`).toBeLessThanOrEqual(observed.surface.right + 1);
    expect(control.top, `${control.label} top`).toBeGreaterThanOrEqual(observed.surface.top - 1);
    expect(control.bottom, `${control.label} bottom`).toBeLessThanOrEqual(
      observed.surface.bottom + 1,
    );
    expect(control.right, `${control.label} viewport right`).toBeLessThanOrEqual(
      observed.viewport.width + 0.5,
    );
    expect(control.bottom, `${control.label} viewport bottom`).toBeLessThanOrEqual(
      observed.viewport.height + 0.5,
    );
    expect(control.hit, `${control.label} center hit`).toBe(true);
  }
  const action = observed.controls.find((control) => /发送消息|停止执行/.test(control.label));
  expect(action?.width ?? 0).toBeGreaterThanOrEqual(minAction);
  expect(action?.height ?? 0).toBeGreaterThanOrEqual(minAction);
  const model = observed.controls.find((control) => /模型与思考/.test(control.label));
  expect(model?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(model?.height ?? 0).toBeGreaterThanOrEqual(minAction);
  for (let first = 0; first < observed.controls.length; first += 1) {
    for (let second = first + 1; second < observed.controls.length; second += 1) {
      const a = observed.controls[first];
      const b = observed.controls[second];
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      expect(overlapX > 0.5 && overlapY > 0.5, `controls overlap: ${a.label} vs ${b.label}`).toBe(
        false,
      );
    }
  }
}

test("P1-01 long project/model stay reachable across sidebar widths and real send works", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await registerPasskey(page);
    await page.route("**/api/models/catalog", async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        groups?: Array<{ models?: Array<{ label?: string }> }>;
        models?: Array<{ label?: string }>;
      };
      const patch = (model: { label?: string }) => {
        if (typeof model.label === "string") {
          model.label = `超长模型名称用于验证收缩与省略的显示测试 ${model.label}`;
        }
      };
      if (body.groups) {
        for (const group of body.groups) {
          for (const model of group.models ?? []) patch(model);
        }
      }
      for (const model of body.models ?? []) patch(model);
      await route.fulfill({ response, json: body });
    });
    fixture = await createProject(page, LONG_PROJECT);
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, LONG_PROJECT);
    await expect(page.getByRole("button", { name: /模型与思考：超长模型名称/ })).toBeVisible();

    const scenarios: Array<{
      name: string;
      width: number;
      height: number;
      nav: Record<string, unknown>;
    }> = [
      {
        name: "768 wide sidebar 360",
        width: 768,
        height: 1024,
        nav: { sidebarWidth: 360, sidebarCollapsed: false, resourceCollapsed: false },
      },
      {
        name: "1024 wide sidebar 360",
        width: 1024,
        height: 768,
        nav: { sidebarWidth: 360, sidebarCollapsed: false },
      },
      {
        name: "1280 sidebar 360 + resource 460",
        width: 1280,
        height: 800,
        nav: {
          sidebarWidth: 360,
          sidebarCollapsed: false,
          resourceWidth: 460,
          resourceCollapsed: false,
        },
      },
      {
        name: "1440 default widths",
        width: 1440,
        height: 900,
        nav: { sidebarWidth: 272, resourceWidth: 340, resourceCollapsed: false },
      },
      {
        name: "768 collapsed rail",
        width: 768,
        height: 1024,
        nav: { sidebarWidth: 360, sidebarCollapsed: true },
      },
    ];
    for (const scenario of scenarios) {
      await page.setViewportSize({ width: scenario.width, height: scenario.height });
      await patchNav(page, scenario.nav);
      await newDraftInProject(page, LONG_PROJECT);
      const observed = await composerState(page);
      expectComposerControlsReachable(observed);
      const projectControl = await page
        .getByTestId("composer-dock")
        .getByRole("button", { name: /^目标项目：/ })
        .first()
        .boundingBox();
      expect(projectControl, `${scenario.name} project control`).toBeTruthy();
      expect(projectControl?.height ?? 0).toBeGreaterThanOrEqual(31.5);
      expect(projectControl?.x ?? 0).toBeGreaterThanOrEqual(0);
      expect((projectControl?.x ?? 0) + (projectControl?.width ?? 0)).toBeLessThanOrEqual(
        scenario.width + 0.5,
      );
    }

    // Final narrow scenario: attachment + text + real mouse send.
    await page.setViewportSize({ width: 768, height: 1024 });
    await patchNav(page, {
      sidebarWidth: 360,
      sidebarCollapsed: false,
      resourceCollapsed: false,
    });
    await newDraftInProject(page, LONG_PROJECT);
    const fileInput = page.locator('[data-testid="composer-surface"] input[type="file"]');
    await fileInput.setInputFiles({
      name: "long-project-attachment.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("attachment"),
    });
    await expect(
      page.getByRole("button", { name: "long-project-attachment.txt", exact: true }),
    ).toBeVisible();
    await page.getByLabel("对话输入").fill("长项目名称下的真实发送");
    const beforeSend = await composerState(page);
    expectComposerControlsReachable(beforeSend);
    const send = page.getByRole("button", { name: "发送消息", exact: true });
    const sendBox = await send.boundingBox();
    if (!sendBox) throw new Error("send button missing");
    await page.mouse.click(sendBox.x + sendBox.width / 2, sendBox.y + sendBox.height / 2);
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByLabel("对话输入")).toHaveValue("");
    const session = await latestSession(page, fixture.id);
    expect(session?.projectId).toBe(fixture.id);
    const events = await apiEvents(page, session.id);
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining(["user.message", "assistant.message", "turn.completed"]),
    );
    expect(session.title.length).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("P1-02 short viewports keep pending cards, stop and history reachable", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    await registerPasskey(page);
    fixture = await createProject(page, "短视口工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "短视口工作区");
    await page.getByLabel("对话输入").fill("question multi");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const question = page.getByRole("region", { name: "需要你的选择" });
    await expect(question).toBeVisible({ timeout: 20_000 });
    await expect(question).toHaveCSS("font-size", "13px");
    await expect(question.locator(".ws321-pending-title")).toHaveCSS("font-size", "15px");
    await expect(question.locator(".ws321-q-option-label").first()).toHaveCSS("font-size", "14px");
    await expect(question.locator(".ws321-q-option-hint").first()).toHaveCSS("font-size", "12px");
    await page.waitForTimeout(350);
    const session = await latestSession(page, fixture.id);
    expect(session).toBeTruthy();

    const viewports = [
      [320, 320],
      [320, 568],
      [390, 420],
      [390, 844],
      [720, 450],
      [767, 700],
      [768, 700],
      [844, 390],
      [1024, 768],
    ] as const;
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      const stop = page.getByRole("button", { name: "停止执行" });
      await expect(stop).toBeVisible();
      const observed = await composerState(page);
      expect(observed.horizontalOverflow, `${width}x${height} overflow`).toBe(false);
      const stopBox = await stop.boundingBox();
      if (!stopBox) throw new Error("stop button missing");
      expect(stopBox.y, `${width}x${height} stop top`).toBeGreaterThanOrEqual(0);
      expect(stopBox.y + stopBox.height, `${width}x${height} stop bottom`).toBeLessThanOrEqual(
        height + 0.5,
      );
      expect(stopBox.x + stopBox.width, `${width}x${height} stop right`).toBeLessThanOrEqual(
        width + 0.5,
      );
      expect(observed.surface.bottom, `${width}x${height} composer bottom`).toBeLessThanOrEqual(
        height + 0.5,
      );
      expect(observed.surface.top, `${width}x${height} composer top`).toBeGreaterThanOrEqual(0);
      const hit = await page.evaluate(
        ({ x, y }) => {
          const element = document.elementFromPoint(x, y);
          const button = element?.closest('button[aria-label="停止执行"]');
          return button !== null && button !== undefined;
        },
        { x: stopBox.x + stopBox.width / 2, y: stopBox.y + stopBox.height / 2 },
      );
      expect(hit, `${width}x${height} stop center hit`).toBe(true);
      expect(observed.log?.height ?? 0, `${width}x${height} timeline height`).toBeGreaterThan(0);
      // The pending card lives in the timeline scroll region (VA-3): scroll the
      // timeline and the card itself to their actions, then verify the card,
      // composer split and primary action stay reachable at short viewports.
      const pendingZone = page.getByTestId("pending-zone");
      const pendingCard = page.locator(".ws321-pending-card");
      await page.evaluate(async () => {
        const log = document.querySelector<HTMLElement>('[role="log"][aria-label="会话时间线"]');
        const card = document.querySelector<HTMLElement>(".ws321-pending-card");
        for (let pass = 0; pass < 2; pass += 1) {
          if (log) log.scrollTop = log.scrollHeight;
          if (card) card.scrollTop = card.scrollHeight;
          await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
        }
      });
      const zoneBox = await pendingZone.boundingBox();
      expect(zoneBox, `${width}x${height} pending zone`).not.toBeNull();
      expect(zoneBox?.y ?? -1, `${width}x${height} pending top`).toBeGreaterThanOrEqual(0);
      expect(zoneBox?.y ?? 0, `${width}x${height} pending top below header`).toBeGreaterThan(0);
      expect(
        (zoneBox?.y ?? 0) + (zoneBox?.height ?? 0),
        `${width}x${height} pending bottom`,
      ).toBeLessThanOrEqual((observed.surface.top ?? 0) + 1);
      const nextOrSubmit = question.getByRole("button", { name: /下一个|提交/ });
      await expect(nextOrSubmit).toBeVisible();
      const actionBox = await nextOrSubmit.boundingBox();
      const cardBox = await pendingCard.boundingBox();
      if (!actionBox || !cardBox) throw new Error("pending primary action missing");
      expect(actionBox.y, `${width}x${height} action top`).toBeGreaterThanOrEqual(cardBox.y - 0.5);
      expect(
        actionBox.y + actionBox.height,
        `${width}x${height} action bottom`,
      ).toBeLessThanOrEqual(Math.min(cardBox.y + cardBox.height, height) + 0.5);
      const actionHit = await page.evaluate(
        ({ x, y }) => {
          const element = document.elementFromPoint(x, y);
          return element !== null && element.closest("button") !== null;
        },
        { x: actionBox.x + actionBox.width / 2, y: actionBox.y + actionBox.height / 2 },
      );
      expect(actionHit, `${width}x${height} action center hit`).toBe(true);
    }

    // Real interaction: horizontal 844x390 arrow + Space + next question + submit.
    await page.setViewportSize({ width: 844, height: 390 });
    const pnpm = question.getByRole("button", { name: /pnpm/ });
    await pnpm.focus();
    await page.keyboard.press("ArrowDown");
    await expect(question.getByRole("button", { name: /^npm/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(question.getByRole("button", { name: /^npm/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await question.getByRole("button", { name: "下一个" }).click();
    await expect(question.getByText("还要改哪些？")).toBeVisible();
    await question.getByRole("button", { name: "api", exact: true }).click();
    await question.getByRole("button", { name: "提交" }).click();
    await expect(page.getByText("已按选择继续。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    const events = await apiEvents(page, session.id);
    const answered = events.find((event) => event.type === "input.resolved");
    expect(answered?.payload.answers).toEqual([
      { questionIndex: 0, selected: ["npm"] },
      { questionIndex: 1, selected: ["api"] },
    ]);
    await expect(page.locator(".ws321-conv-status")).toContainText("已完成");

    // Short viewport stop: start a long turn and stop it with a real click.
    await page.setViewportSize({ width: 320, height: 320 });
    const input = page.getByLabel("对话输入");
    await input.fill("cancel");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const stop = page.getByRole("button", { name: "停止执行" });
    await expect(stop).toBeVisible({ timeout: 20_000 });
    const stopBox = await stop.boundingBox();
    if (!stopBox) throw new Error("stop missing");
    expect(stopBox.y + stopBox.height).toBeLessThanOrEqual(320.5);
    await stop.click();
    await expect(page.locator(".ws321-conv-status")).toContainText("已停止", { timeout: 20_000 });
    await expect(page.getByText("已停止当前执行。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    expect(pageErrors).toEqual([]);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("P1-03 stalled subscription keeps recovering banner and manual retry restores real sync", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await page.addInitScript(() => {
      const Native = window.WebSocket;
      const sockets: WebSocket[] = [];
      (window as unknown as { __agentSockets: WebSocket[] }).__agentSockets = sockets;
      class TrackedWebSocket extends Native {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          const originalSend = this.send.bind(this);
          this.send = (data: string | ArrayBufferLike | Blob | ArrayBufferView) => {
            if (String(data).includes('"topic":"agent"') && !sockets.includes(this)) {
              sockets.push(this);
            }
            return originalSend(data);
          };
        }
      }
      TrackedWebSocket.CONNECTING = Native.CONNECTING;
      TrackedWebSocket.OPEN = Native.OPEN;
      TrackedWebSocket.CLOSING = Native.CLOSING;
      TrackedWebSocket.CLOSED = Native.CLOSED;
      window.WebSocket = TrackedWebSocket;
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets = () => {
        let closed = 0;
        for (const socket of sockets) {
          if (socket.readyState === Native.OPEN) {
            socket.close(4001, "fault injection");
            closed += 1;
          }
        }
        return closed;
      };
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await registerPasskey(page);
    fixture = await createProject(page, "网络恢复工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "网络恢复工作区");
    await page.getByLabel("对话输入").fill("question");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const question = page.getByRole("region", { name: "需要你的选择" });
    await expect(question).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(350);
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");
    // Wait until the initial subscription is really live before injecting the fault.
    await expect(page.getByRole("button", { name: /^会话异常/ })).toHaveCount(0);

    // HTTP stays healthy, but no further WebSocket can subscribe.
    let blockWebSocket = true;
    await page.routeWebSocket("**/ws", (ws) => {
      if (blockWebSocket) {
        ws.onMessage(() => undefined);
        return;
      }
      ws.connectToServer();
    });
    await page.evaluate(() =>
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets(),
    );
    const banner = await openSessionAnomalies(page);
    await page.waitForTimeout(1_300);
    await banner.getByRole("button", { name: "重试" }).click();
    await page.waitForTimeout(700);
    await expect(banner).toBeVisible();
    await expect(page.locator("[data-conversation-surface]")).not.toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );
    // The mobile anomaly panel is a modal sheet; close it before operating on
    // the page underneath, as a user would.
    await page.keyboard.press("Escape");
    await expect(banner).toHaveCount(0);

    // Stale pending actions stay disabled while disconnected; the old page must
    // send zero expired POSTs even though the selection remains editable.
    let stalePosts = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        /\/api\/(?:input-requests|approvals)\//.test(request.url())
      ) {
        stalePosts += 1;
      }
    });
    await question.getByRole("button", { name: /pnpm/ }).click();
    await expect(question.getByRole("button", { name: /pnpm/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(question.getByRole("button", { name: "提交" })).toBeDisabled();
    await expect(question.getByRole("button", { name: "跳过" })).toBeDisabled();
    await expect(question).toContainText("正在同步最新状态，暂不能提交回答。");

    // A second client advances the real request; HTTP success must not clear
    // the original page's reconnect prompt before it confirms subscription.
    const second = await page.context().newPage();
    try {
      await second.addInitScript(
        (nav) => localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 })),
        { projectId: fixture?.id, sessionId: session.id },
      );
      await second.goto("/");
      const secondQuestion = second.getByRole("region", { name: "需要你的选择" });
      await expect(secondQuestion).toBeVisible({ timeout: 20_000 });
      await secondQuestion.getByRole("button", { name: /pnpm/ }).click();
      await secondQuestion.getByRole("button", { name: "提交" }).click();
      await expect(second.getByText("已按选择继续。", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await second.close();
    }
    await openSessionAnomalies(page);
    await expect(banner).toBeVisible();
    await expect(page.locator("[data-conversation-surface]")).not.toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );
    await page.keyboard.press("Escape");
    await expect(banner).toHaveCount(0);
    await expect(question.getByRole("button", { name: "提交" })).toBeDisabled();
    expect(stalePosts).toBe(0);
    await expect
      .poll(
        async () => {
          const events = await apiEvents(page, session.id);
          return events.map((event) => event.type);
        },
        { timeout: 20_000 },
      )
      .toEqual(expect.arrayContaining(["input.resolved", "assistant.message", "turn.completed"]));

    // Original page still shows recovery; manual retry after network recovery rejoins and backfills.
    blockWebSocket = false;
    await openSessionAnomalies(page);
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText("已按选择继续。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".ws321-conv-status")).toContainText("已完成");
    await expect(page.getByText("已按选择继续。", { exact: true })).toHaveCount(1);
    await expect(page.getByRole("region", { name: "需要你的选择" })).toHaveCount(0);
    expect(stalePosts).toBe(0);
    const serverEvents = await apiEvents(page, session.id);
    expect(serverEvents.filter((event) => event.type === "assistant.message")).toHaveLength(1);
    expect(serverEvents.filter((event) => event.type === "turn.completed")).toHaveLength(1);

    // Normal reconnect still preserves a draft and allows continuing to send.
    const input = page.getByLabel("对话输入");
    await input.fill("断线草稿保留");
    await page.evaluate(() =>
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets(),
    );
    const autoTrigger = page.getByRole("button", { name: /^会话异常/ });
    await expect(autoTrigger).toBeVisible({ timeout: 10_000 });
    await expect(autoTrigger).toHaveCount(0, { timeout: 10_000 });
    await expect(input).toHaveValue("断线草稿保留");
    await input.fill("恢复后继续发送");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".ws321-conv-status")).toContainText("已完成");
    const afterRecovery = await apiEvents(page, session.id);
    expect(afterRecovery.filter((event) => event.type === "user.message")).toHaveLength(2);
    expect(afterRecovery.filter((event) => event.type === "turn.completed")).toHaveLength(2);
    expect(pageErrors).toEqual([]);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("P2-01 load failure is sanitized and retry loads the session without losing input", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  let duplicateFixture: ProjectFixture | null = null;
  const marker = "INTERNAL_DIAGNOSTIC_156";
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "加载失败工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "加载失败工作区");
    await page.getByLabel("对话输入").fill("list");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");
    // Keep an identically titled session in another project so only the exact
    // project + session identity can select the target.
    duplicateFixture = await createProject(page, "同名会话干扰项目");
    await createSessionInProject(page, duplicateFixture.id, session.title);
    await page.getByLabel("对话输入").fill("失败时保留的草稿");
    const fileInput = page.locator('[data-testid="composer-surface"] input[type="file"]');
    await fileInput.setInputFiles({
      name: "keep-draft.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("keep"),
    });
    await expect(page.getByRole("button", { name: "keep-draft.txt", exact: true })).toBeVisible();
    // Switch away and back with an injected events failure so the same in-memory
    // draft and accepted attachment must survive while loading fails.
    await newDraftInProject(page, "加载失败工作区");
    await page.route("**/api/sessions/*/events?**", async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: marker } }),
      });
    });
    const sidebar = page.getByRole("complementary", { name: "项目与会话导航" });
    const target = sidebar
      .locator(`[data-project-id="${fixture.id}"]`)
      .locator(`[data-session-id="${session.id}"]`);
    await expect(target).toHaveCount(1);
    await target.click();
    const loadAnomaly = await openSessionAnomalies(page);
    await expect(loadAnomaly).toContainText("服务暂时不可用，请稍后重试。");
    await expect(page.getByLabel("对话输入")).toHaveValue("失败时保留的草稿");
    await expect(page.getByRole("button", { name: "keep-draft.txt", exact: true })).toBeVisible();
    const body = (await page.locator("body").textContent()) ?? "";
    expect(body).not.toContain(marker);
    expect(body).not.toMatch(/Larness · 空闲/);
    await expect(page.locator(".ws321-conv-status")).toContainText("加载失败");
    const stored = await page.evaluate(() => ({
      local: Object.values(localStorage).join("\n"),
      session: JSON.stringify(Object.values(sessionStorage)),
      url: location.href,
      history: JSON.stringify(history.state),
    }));
    expect(JSON.stringify(stored)).not.toContain(marker);
    await page.unroute("**/api/sessions/*/events?**");
    await loadAnomaly.getByRole("button", { name: "重试加载" }).click();
    await expect(page.getByRole("dialog", { name: "会话异常" })).toHaveCount(0, {
      timeout: 20_000,
    });
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".ws321-conv-status")).not.toContainText("加载失败");
    await expect(page.getByLabel("对话输入")).toHaveValue("失败时保留的草稿");
    await expect(page.getByRole("button", { name: "keep-draft.txt", exact: true })).toBeVisible();
  } finally {
    if (duplicateFixture) rmSync(duplicateFixture.root, { recursive: true, force: true });
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("P2-02 drawer history, pending focus, settings round trip and responsive release", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await registerPasskey(page);
    fixture = await createProject(page, "抽屉生命周期");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await page.getByTestId("composer-dock").waitFor({ state: "visible" });
    const initial = await page.evaluate(() => ({
      length: history.length,
      idx: typeof history.state?.idx === "number" ? history.state.idx : null,
    }));
    for (let round = 0; round < 3; round += 1) {
      await page.getByRole("button", { name: "打开导航" }).click();
      const drawer = page.getByRole("dialog", { name: "导航" });
      await expect(drawer).toBeVisible();
      await drawer.getByRole("button", { name: `在 抽屉生命周期 中新建会话` }).click();
      await expect(drawer).toHaveCount(0);
      await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "center");
      await expect
        .poll(async () =>
          page.evaluate(() => (typeof history.state?.idx === "number" ? history.state.idx : null)),
        )
        .toBe(initial.idx);
      const now = await page.evaluate(() => history.length);
      expect(now).toBeLessThanOrEqual(initial.length + 1);
    }

    // System back closes an open drawer without changing the URL.
    await page.getByRole("button", { name: "打开导航" }).click();
    await expect(page.getByRole("dialog", { name: "导航" })).toBeVisible();
    const urlBefore = page.url();
    await page.waitForFunction(() => history.state?.usr?.__larnessOverlay === true);
    await page.evaluate(() => history.back());
    await expect(page.getByRole("dialog", { name: "导航" })).toHaveCount(0);
    expect(page.url()).toBe(urlBefore);

    // Pending navigation moves focus into the real pending control, not the menu button.
    await newDraftInProject(page, "抽屉生命周期");
    await page.getByLabel("对话输入").fill("question");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByRole("region", { name: "需要你的选择" })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "打开导航" }).click();
    const drawer = page.getByRole("dialog", { name: "导航" });
    await drawer.getByRole("button", { name: /待处理/ }).click();
    await expect(drawer).toHaveCount(0);
    await page.waitForTimeout(450);
    const activeInfo = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return {
        inPending: active !== null && active.closest('[data-testid="pending-zone"]') !== null,
        label: active?.getAttribute("aria-label") ?? active?.textContent?.trim() ?? "",
      };
    });
    expect(activeInfo.inPending).toBe(true);
    expect(activeInfo.label).not.toBe("打开导航");

    // Settings round trip consumes the guard without accumulating entries.
    const beforeSettings = await page.evaluate(() => history.length);
    await page.getByRole("button", { name: "打开导航" }).click();
    await page.getByRole("dialog", { name: "导航" }).getByRole("button", { name: "设置" }).click();
    await expect(page).toHaveURL(/view=settings/);
    const afterSettings = await page.evaluate(() => history.length);
    expect(afterSettings).toBeLessThanOrEqual(beforeSettings + 1);
    await page.goBack();
    await expect(page.getByTestId("workspace-home")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("用哪个包管理器？")).toBeVisible({ timeout: 15_000 });

    // Mobile -> desktop releases modal, focus trap and shortcut blocking; going back does not resurrect it.
    await page.getByRole("button", { name: "打开导航" }).click();
    await expect(page.getByRole("dialog", { name: "导航" })).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "导航" })).toHaveCount(0);
    const sidebar = page.getByRole("complementary", { name: "项目与会话导航" });
    await page.keyboard.press("Control+b");
    await expect(sidebar).toHaveAttribute("data-collapsed", "true");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("dialog", { name: "导航" })).toHaveCount(0);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("P2-03 touch targets and all safe-area insets apply to real controls", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: "zh-CN",
  });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await registerPasskey(page);
    fixture = await createProject(page, "触控安全区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await page.addStyleTag({
      content:
        ":root{--ds-safe-top:47px !important;--ds-safe-bottom:34px !important;--ds-safe-left:24px !important;--ds-safe-right:24px !important;}",
    });
    await page.getByTestId("composer-dock").waitFor({ state: "visible" });
    await expect(page.getByRole("button", { name: /模型与思考：/ })).toBeVisible();

    const checkControl = async (
      locator: ReturnType<Page["locator"]>,
      label: string,
      minimum = 44,
    ) => {
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      if (!box) throw new Error(`${label} missing`);
      expect(box.width, `${label} width`).toBeGreaterThanOrEqual(minimum - 0.5);
      expect(box.height, `${label} height`).toBeGreaterThanOrEqual(minimum - 0.5);
      expect(box.x, `${label} safe-left`).toBeGreaterThanOrEqual(24 - 0.5);
      expect(box.x + box.width, `${label} safe-right`).toBeLessThanOrEqual(390 - 24 + 0.5);
      expect(box.y, `${label} safe-top`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${label} safe-bottom`).toBeLessThanOrEqual(844 - 34 + 0.5);
      const hit = await page.evaluate(
        ({ x, y }) => {
          const element = document.elementFromPoint(x, y);
          return element !== null;
        },
        { x: box.x + box.width / 2, y: box.y + box.height / 2 },
      );
      expect(hit, `${label} hit`).toBe(true);
    };

    // New chat controls.
    await checkControl(page.getByRole("button", { name: "打开导航" }), "open nav");
    await checkControl(page.getByRole("button", { name: /^目标项目：/ }), "project chip");
    await checkControl(page.getByRole("button", { name: "消息选项" }), "message options");
    await checkControl(page.getByRole("button", { name: /模型与思考：/ }), "model");
    await checkControl(page.getByRole("button", { name: "发送消息", exact: true }), "send");
    await page.getByRole("button", { name: "消息选项" }).tap();
    const optionsSheet = page.getByRole("dialog", { name: "消息选项" });
    for (const label of ["上传文件", "审批策略：标准审批"]) {
      const option = optionsSheet.getByRole("button", { name: label });
      const box = await option.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    const searchSwitch = optionsSheet.getByRole("switch", { name: "联网搜索" });
    const searchBox = await searchSwitch.boundingBox();
    expect(searchBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Escape");
    await expect(optionsSheet).toHaveCount(0);
    const composerBox = await page.getByTestId("composer-surface").boundingBox();
    expect(composerBox?.x ?? 0).toBeGreaterThanOrEqual(24);
    expect((composerBox?.x ?? 0) + (composerBox?.width ?? 0)).toBeLessThanOrEqual(390 - 24 + 0.5);

    // Real touch: tap model control center opens the menu; tap outside closes.
    const model = page.getByRole("button", { name: /模型与思考：/ });
    const modelBox = await model.boundingBox();
    if (!modelBox) throw new Error("model missing");
    await page.touchscreen.tap(modelBox.x + modelBox.width / 2, modelBox.y + modelBox.height / 2);
    await expect(page.getByRole("dialog", { name: "模型与思考" })).toBeVisible();
    await page.keyboard.press("Escape");

    // Drawer controls and safe insets.
    await page.getByRole("button", { name: "打开导航" }).tap();
    const drawer = page.getByRole("dialog", { name: "导航" });
    await expect(drawer).toBeVisible();
    for (const [label, locator] of [
      ["drawer close", drawer.getByRole("button", { name: "关闭导航" })],
      ["drawer new", drawer.getByRole("button", { name: "新建对话" })],
      ["drawer pending", drawer.getByRole("button", { name: /待处理/ })],
      ["drawer add project", drawer.getByRole("button", { name: "添加项目" })],
      ["drawer logout", drawer.getByRole("button", { name: "退出登录" })],
      ["drawer project", drawer.getByRole("button", { name: "触控安全区", exact: true })],
      ["drawer new in project", drawer.getByRole("button", { name: "在 触控安全区 中新建会话" })],
    ] as const) {
      await checkControl(locator, label);
    }
    await drawer.getByRole("button", { name: "关闭导航" }).tap();
    await expect(drawer).toHaveCount(0);
    await page.getByRole("button", { name: "打开导航" }).tap();
    const reopened = page.getByRole("dialog", { name: "导航" });
    await expect(reopened).toBeVisible();
    await reopened.getByRole("button", { name: "在 触控安全区 中新建会话" }).tap();
    await expect(reopened).toHaveCount(0);

    // Completed conversation: result chip, process row, copy and pending controls.
    await chooseApprovalPolicy(page, /严格审批/);
    await page.getByLabel("对话输入").fill("approve");
    await page.getByRole("button", { name: "发送消息", exact: true }).tap();
    const approval = page.getByRole("region", { name: "待处理审批" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    await checkControl(approval.getByRole("button", { name: "批准执行" }), "approval primary");
    await checkControl(
      approval.getByRole("button", { name: "拒绝", exact: true }),
      "approval reject",
    );
    await checkControl(approval.locator("summary"), "approval details");
    await approval.getByRole("button", { name: "批准执行" }).tap();
    await expect(page.getByText("补丁已应用。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await checkControl(
      page.getByRole("button", { name: "查看文件 · note.txt", exact: true }),
      "file result",
    );
    await checkControl(page.locator(".ws321-process-row").last(), "process row");
    await checkControl(page.getByRole("button", { name: "复制答复" }).last(), "copy reply");
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toContain("approved");
    expect(pageErrors).toEqual([]);
  } finally {
    await context.close();
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("P2-04C rejecting an approval leaves the file untouched, replies honestly and allows follow-up", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "拒绝审批工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "拒绝审批工作区");
    await chooseApprovalPolicy(page, /严格审批/);
    await expectApprovalPolicy(page, "严格审批");
    await page.getByLabel("对话输入").fill("approve");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const approval = page.getByRole("region", { name: "待处理审批" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    await approval.getByRole("button", { name: "拒绝", exact: true }).click();
    await expect(page.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");
    await expect(
      page.getByRole("button", { name: "查看文件 · note.txt", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText("补丁已应用。", { exact: true })).toHaveCount(0);
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");
    const events = await apiEvents(page, session.id);
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining([
        "tool.approval.required",
        "tool.approval.resolved",
        "tool.failed",
        "turn.completed",
      ]),
    );
    const resolved = events.find((event) => event.type === "tool.approval.resolved");
    expect(resolved?.payload.decision).toBe("denied");
    const failed = events.find((event) => event.type === "tool.failed");
    expect(failed?.payload.errorCode).toBe("APPROVAL_DENIED");
    const completed = events.find((event) => event.type === "turn.completed");
    expect(JSON.stringify(completed?.payload ?? {})).not.toContain("补丁已应用");
    // Follow-up conversation still works after a rejected approval.
    await page.getByLabel("对话输入").fill("list");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("R1 mobile draft hides empty session menu while real session keeps it, and statuses are Chinese", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await registerPasskey(page);
    fixture = await createProject(page, "移动菜单文案");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "移动菜单文案");
    await expect(page.locator(".ws321-mtopbar-capsule.is-placeholder")).toBeVisible();
    await expect(
      page.locator(".ws321-mtopbar").getByRole("button", { name: "会话操作" }),
    ).toHaveCount(0);
    const titleBox = await page.locator(".ws321-mtopbar-title h1").boundingBox();
    if (!titleBox) throw new Error("topbar missing");
    const titleCenter = titleBox.x + titleBox.width / 2;
    expect(Math.abs(titleCenter - 195)).toBeLessThanOrEqual(2);
    await page.getByLabel("对话输入").fill("list");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.locator(".ws321-mtopbar-capsule").getByRole("button", { name: "会话操作" }),
    ).toBeVisible();
    await expect(page.locator(".ws321-mtopbar-status")).toContainText("已完成");
    const processToggle = page.getByRole("button", { name: /执行过程 · 已完成/ }).last();
    await expect(processToggle).toBeVisible();
    await expect(page.getByText("Waiting for", { exact: false })).toHaveCount(0);
    await expect(page.getByText("Completed", { exact: false })).toHaveCount(0);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("P1-03 additional fault matrix: unsubscribed socket, backfill failure and other-client progress", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await page.addInitScript(() => {
      const Native = window.WebSocket;
      const sockets: WebSocket[] = [];
      (window as unknown as { __agentSockets: WebSocket[] }).__agentSockets = sockets;
      class TrackedWebSocket extends Native {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          const originalSend = this.send.bind(this);
          this.send = (data: string | ArrayBufferLike | Blob | ArrayBufferView) => {
            if (String(data).includes('"topic":"agent"') && !sockets.includes(this)) {
              sockets.push(this);
            }
            return originalSend(data);
          };
        }
      }
      TrackedWebSocket.CONNECTING = Native.CONNECTING;
      TrackedWebSocket.OPEN = Native.OPEN;
      TrackedWebSocket.CLOSING = Native.CLOSING;
      TrackedWebSocket.CLOSED = Native.CLOSED;
      window.WebSocket = TrackedWebSocket;
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets = () => {
        let closed = 0;
        for (const socket of sockets) {
          if (socket.readyState === Native.OPEN) {
            socket.close(4002, "fault injection");
            closed += 1;
          }
        }
        return closed;
      };
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "故障矩阵工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "故障矩阵工作区");
    await page.getByLabel("对话输入").fill("question");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const question = page.getByRole("region", { name: "需要你的选择" });
    await expect(question).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: /^会话异常/ })).toHaveCount(0);
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");
    const postJson = async (path: string, body: unknown) =>
      page.evaluate(
        async ({ path, body }) => {
          const auth = await (await fetch("/api/auth/session")).json();
          const response = await fetch(path, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-csrf-token": auth.csrfToken,
            },
            body: JSON.stringify(body),
          });
          return response.status;
        },
        { path, body },
      );

    let allowWebSocket = true;
    await page.routeWebSocket("**/ws", (socket) => {
      if (!allowWebSocket) {
        socket.onMessage(() => {});
        return;
      }
      socket.connectToServer();
    });

    // 1) Open-but-unsubscribed socket + manual retry that still cannot recover.
    allowWebSocket = false;
    await page.evaluate(() =>
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets(),
    );
    let banner = await openSessionAnomalies(page);
    await banner.getByRole("button", { name: "重试" }).click();
    await page.waitForTimeout(700);
    await expect(banner).toBeVisible();
    await expect(page.locator("[data-conversation-surface]")).not.toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );

    // 2) Another client advances the waiting question while this page is disconnected.
    const before = await apiEvents(page, session.id);
    const requested = before.find((event) => event.type === "input.requested");
    const inputRequestId = requested?.payload.inputRequestId;
    expect(typeof inputRequestId).toBe("string");
    expect(
      await postJson(`/api/input-requests/${String(inputRequestId)}`, {
        action: "answer",
        answers: [{ questionIndex: 0, selected: ["npm"] }],
      }),
    ).toBe(200);
    await expect
      .poll(async () => (await apiEvents(page, session.id)).map((event) => event.type), {
        timeout: 20_000,
      })
      .toEqual(expect.arrayContaining(["input.resolved", "assistant.message", "turn.completed"]));
    await expect(banner).toBeVisible();
    await expect(page.locator("[data-conversation-surface]")).not.toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );

    allowWebSocket = true;
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText("已按选择继续。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".ws321-conv-status")).toContainText("已完成");
    await expect(page.getByRole("region", { name: "需要你的选择" })).toHaveCount(0);
    await expect(page.getByText("已按选择继续。", { exact: true })).toHaveCount(1);

    // 3) Subscribed reconnect with a failing backfill; retries are bounded and manual retry recovers.
    allowWebSocket = false;
    await page.evaluate(() =>
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets(),
    );
    banner = await openSessionAnomalies(page);
    expect(await postJson(`/api/sessions/${session.id}/turns`, { input: "list" })).toBe(202);
    await expect
      .poll(
        async () =>
          (await apiEvents(page, session.id)).filter((e) => e.type === "turn.completed").length,
        {
          timeout: 20_000,
        },
      )
      .toBe(2);
    await page.route("**/api/sessions/*/events?**", async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get("after") === "0") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "BACKFILL_FAIL_156" } }),
      });
    });
    allowWebSocket = true;
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "sync_failed",
      { timeout: 15_000 },
    );
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "重试" }).click();
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toBeVisible();
    await page.unroute("**/api/sessions/*/events?**");
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".ws321-conv-status")).toContainText("已完成");
    await expect(page.getByText("项目文件已列出。", { exact: true })).toHaveCount(1);

    const finalEvents = await apiEvents(page, session.id);
    // The list turn emits a lead-in message plus the final answer; the
    // question turn emitted one final answer.
    expect(finalEvents.filter((event) => event.type === "assistant.message")).toHaveLength(3);
    expect(finalEvents.filter((event) => event.type === "turn.completed")).toHaveLength(2);
    expect(finalEvents.filter((event) => event.type === "turn.failed")).toHaveLength(0);
    expect(pageErrors).toEqual([]);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S1 attachment preview modal traps focus/history, isolates background and preserves drafts", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await registerPasskey(page);
    fixture = await createProject(page, "预览模态工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "预览模态工作区");
    const input = page.getByLabel("对话输入");
    await input.fill("预览时的草稿");
    const fileInput = page.locator('[data-testid="composer-surface"] input[type="file"]');
    await fileInput.setInputFiles([
      { name: "sample.txt", mimeType: "text/plain", buffer: Buffer.from("example") },
      { name: "sample.png", mimeType: "image/png", buffer: Buffer.from("not-a-real-png") },
    ]);
    await expect(page.getByRole("button", { name: "sample.txt", exact: true })).toBeVisible();

    let writes = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        /\/(?:api\/sessions(?:\/[^/]+)?(?:\/(?:turns|attachments))?)$/.test(
          new URL(request.url()).pathname,
        )
      ) {
        writes += 1;
      }
    });

    const textChip = page.getByRole("button", { name: "sample.txt", exact: true });
    await textChip.click();
    const textDialog = page.getByRole("dialog", { name: "附件预览：sample.txt" });
    await expect(textDialog).toBeVisible();
    await expect(page.getByTestId("local-preview-text")).toHaveText("example");
    for (let index = 0; index < 8; index += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(
        () => document.activeElement?.closest('[role="dialog"]') !== null,
      );
      expect(inside).toBe(true);
    }
    await page.keyboard.press("Shift+Tab");
    await expect(textDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(textDialog).toHaveCount(0);
    await expect(input).toHaveValue("预览时的草稿");
    await expect(page.getByRole("button", { name: "sample.txt", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "sample.txt", exact: true })).toBeFocused();

    const imageChip = page.getByRole("button", { name: "sample.png", exact: true });
    await imageChip.click();
    const imageDialog = page.getByRole("dialog", { name: "附件预览：sample.png" });
    await expect(imageDialog).toBeVisible();
    await page.keyboard.press("Tab");
    const imageFocusInside = await page.evaluate(
      () => document.activeElement?.closest('[role="dialog"]') !== null,
    );
    expect(imageFocusInside).toBe(true);
    await page.keyboard.press("Enter");
    await expect(imageDialog).toHaveCount(0);
    expect(writes).toBe(0);
    await expect(input).toHaveValue("预览时的草稿");

    await imageChip.click();
    await expect(imageDialog).toBeVisible();
    const urlBeforeBack = page.url();
    await page.goBack();
    await expect(imageDialog).toHaveCount(0);
    expect(page.url()).toBe(urlBeforeBack);
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(input).toHaveValue("预览时的草稿");
    await expect(page.getByRole("button", { name: "sample.txt", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "sample.png", exact: true })).toBeVisible();

    // Send once with the local attachment, then preview the server-side copy.
    const sendRequests: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") sendRequests.push(new URL(request.url()).pathname);
    });
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });
    const timelineChip = page
      .locator('[role="log"] [data-testid="attachment-chip"] button')
      .first();
    await expect(timelineChip).toBeVisible();
    const beforePreviewRequests = sendRequests.length;
    await timelineChip.click();
    const serverDialog = page.getByRole("dialog", { name: /附件预览：/ });
    await expect(serverDialog).toBeVisible();
    for (let index = 0; index < 6; index += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(
        () => document.activeElement?.closest('[role="dialog"]') !== null,
      );
      expect(inside).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(serverDialog).toHaveCount(0);
    await expect(page.getByText("收到。", { exact: true })).toBeVisible();
    expect(sendRequests.length).toBe(beforePreviewRequests);
    expect(pageErrors).toEqual([]);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S2 workspace snapshot failure blocks wrong target/send, retries and recovers exact project+policy", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "归属确认工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "归属确认工作区");
    await page.route("**/api/sessions?limit=100", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "LIST_FAIL_MARKER" } }),
      }),
    );
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(page.getByTestId("workspace-home")).toHaveAttribute(
      "data-workspace-status",
      "error",
    );
    await expect(page.getByTestId("sidebar-workspace-error")).toContainText("项目与会话加载失败");
    await expect(page.getByTestId("sidebar-workspace-error")).not.toContainText("LIST_FAIL_MARKER");
    await expect(page.getByText("还没有登记项目")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "目标项目：项目加载失败" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "目标项目：独立会话" })).toHaveCount(0);
    const input = page.getByLabel("对话输入");
    await input.fill("恢复后仍保留的草稿");
    await expect(page.getByRole("button", { name: "发送消息", exact: true })).toBeDisabled();
    let createsWhileFailed = 0;
    let uploadsWhileFailed = 0;
    let turnsWhileFailed = 0;
    page.on("request", (request) => {
      if (request.method() !== "POST") return;
      const path = new URL(request.url()).pathname;
      if (path.endsWith("/api/sessions")) createsWhileFailed += 1;
      if (/\/api\/sessions\/[^/]+\/attachments$/.test(path)) uploadsWhileFailed += 1;
      if (/\/api\/sessions\/[^/]+\/turns$/.test(path)) turnsWhileFailed += 1;
    });
    await input.press("Enter");
    await page.locator('[data-testid="composer-surface"] input[type="file"]').setInputFiles({
      name: "blocked-while-failed.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("blocked"),
    });
    await expect(page.getByRole("button", { name: "消息选项" })).toBeDisabled();
    expect(createsWhileFailed).toBe(0);
    expect(uploadsWhileFailed).toBe(0);
    expect(turnsWhileFailed).toBe(0);
    await expect(input).toHaveValue("恢复后仍保留的草稿");

    await page.unroute("**/api/sessions?limit=100");
    await page
      .getByTestId("workspace-load-error")
      .getByRole("button", { name: "重试加载" })
      .click();
    await expect(page.getByTestId("workspace-home")).toHaveAttribute(
      "data-workspace-status",
      "ready",
    );
    await expect(page.getByRole("button", { name: "目标项目：归属确认工作区" })).toBeVisible();
    await expect(page.getByText("归属确认工作区", { exact: true }).first()).toBeVisible();
    await expect(input).toHaveValue("恢复后仍保留的草稿");

    await chooseApprovalPolicy(page, /严格审批/);
    await expectApprovalPolicy(page, "严格审批");
    const creates: Array<{ projectId?: string }> = [];
    const policies: Array<{ approvalPolicyId?: string }> = [];
    let turns = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/sessions")) {
        creates.push(request.postDataJSON() as { projectId?: string });
      }
      if (
        request.method() === "PATCH" &&
        /\/api\/sessions\/[^/]+$/.test(new URL(request.url()).pathname)
      ) {
        policies.push(request.postDataJSON() as { approvalPolicyId?: string });
      }
      if (
        request.method() === "POST" &&
        /\/api\/sessions\/[^/]+\/turns$/.test(new URL(request.url()).pathname)
      ) {
        turns += 1;
      }
    });
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });
    expect(creates).toHaveLength(1);
    expect(creates[0]?.projectId).toBe(fixture.id);
    expect(policies.some((entry) => entry.approvalPolicyId === "strict")).toBe(true);
    expect(turns).toBe(1);
    expect(pageErrors).toEqual([]);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S2 existing session keeps its real title and blocks send under list failure", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "既有会话工作区");
    const created = await page.evaluate(async (projectId) => {
      const session = await (await fetch("/api/auth/session")).json();
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": session.csrfToken,
        },
        body: JSON.stringify({ projectId, title: "已有真实标题" }),
      });
      if (!response.ok) throw new Error(`create failed ${response.status}`);
      return (await response.json()) as { id: string };
    }, fixture.id);
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    const sidebar = page.getByRole("complementary", { name: "项目与会话导航" });
    await sidebar.getByRole("button", { name: "已有真实标题", exact: true }).click();
    await expect(page.locator(".ws321-conv-title h1")).toHaveText("已有真实标题");
    await page.route("**/api/sessions?limit=100", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "LIST_FAIL_MARKER" } }),
      }),
    );
    let turns = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname.endsWith(`/api/sessions/${created.id}/turns`)
      ) {
        turns += 1;
      }
    });
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(page.getByTestId("workspace-home")).toHaveAttribute(
      "data-workspace-status",
      "error",
    );
    await expect(page.locator(".ws321-conv-title h1")).toHaveText("已有真实标题");
    await expect(page.locator(".ws321-conv-title h1")).not.toHaveText(/新会话|新对话/);
    await openSessionAnomalies(page);
    await page.getByLabel("对话输入").fill("列表失败时不可发送");
    await expect(page.getByRole("button", { name: "发送消息", exact: true })).toBeDisabled();
    expect(turns).toBe(0);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S2 workspace failure disables attachments, keeps drafts and restores files without crossing projects", async ({
  page,
}) => {
  let fixtureA: ProjectFixture | null = null;
  let fixtureB: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixtureA = await createProject(page, "附件目标项目");
    fixtureB = await createProject(page, "附件另一项目");
    const session = await createSessionInProject(page, fixtureA.id, "已有附件会话");
    await page.evaluate(
      ({ projectId, sessionId }) => {
        localStorage.setItem(
          "larness.nav.v1",
          JSON.stringify({ state: { projectId, sessionId }, version: 1 }),
        );
      },
      { projectId: fixtureA.id, sessionId: session.id },
    );
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(page.locator(".ws321-conv-title h1")).toHaveText("已有附件会话");

    await page.route("**/api/sessions?limit=100", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "LIST_FAIL_MARKER" } }),
      }),
    );
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(page.getByTestId("workspace-home")).toHaveAttribute(
      "data-workspace-status",
      "error",
    );
    await expect(page.locator(".ws321-conv-title h1")).toHaveText("已有附件会话");
    const uploads: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() === "POST" && /\/api\/sessions\/[^/]+\/attachments$/.test(path)) {
        uploads.push(path);
      }
    });
    const attach = page.getByRole("button", { name: "消息选项" });
    await expect(attach).toBeDisabled();
    await expect(attach).toHaveAttribute("title", expect.stringContaining("工作区加载失败"));
    const input = page.getByLabel("对话输入");
    await input.fill("恢复后保留的草稿");
    await page.locator('[data-testid="composer-surface"] input[type="file"]').setInputFiles({
      name: "blocked-attach.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("blocked"),
    });
    await expect(page.locator("[data-larness-toast-layer]").getByRole("alert")).toContainText(
      "工作区加载失败",
    );
    expect(uploads).toEqual([]);
    await expect(page.getByRole("button", { name: "blocked-attach.txt", exact: true })).toHaveCount(
      0,
    );
    await expect(input).toHaveValue("恢复后保留的草稿");

    await page.unroute("**/api/sessions?limit=100");
    const workspaceAnomaly = await openSessionAnomalies(page);
    await expect(workspaceAnomaly).toContainText("项目与会话加载失败");
    await workspaceAnomaly.getByRole("button", { name: "重试加载" }).click();
    await expect(page.getByTestId("workspace-home")).toHaveAttribute(
      "data-workspace-status",
      "ready",
    );
    await expect(input).toHaveValue("恢复后保留的草稿");
    await expect(attach).toBeEnabled();
    await page.locator('[data-testid="composer-surface"] input[type="file"]').setInputFiles({
      name: "recovered.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("recovered"),
    });
    await expect(page.getByRole("button", { name: "recovered.txt", exact: true })).toBeVisible();
    await expect.poll(() => uploads).toEqual([`/api/sessions/${session.id}/attachments`]);

    const sidebar = page.getByRole("complementary", { name: "项目与会话导航" });
    await sidebar
      .locator(`[data-project-id="${fixtureB.id}"]`)
      .getByRole("button", { name: "在 附件另一项目 中新建会话" })
      .click();
    await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "center");
    await expect(input).toHaveValue("");
    await expect(page.getByRole("button", { name: "recovered.txt", exact: true })).toHaveCount(0);
    await page.locator('[data-testid="composer-surface"] input[type="file"]').setInputFiles({
      name: "b-draft.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("b"),
    });
    await expect(page.getByRole("button", { name: "b-draft.txt", exact: true })).toBeVisible();
    await input.fill("项目B草稿");

    await sidebar
      .locator(`[data-project-id="${fixtureA.id}"]`)
      .locator(`[data-session-id="${session.id}"]`)
      .click();
    await expect(input).toHaveValue("恢复后保留的草稿");
    await expect(page.getByRole("button", { name: "recovered.txt", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "b-draft.txt", exact: true })).toHaveCount(0);
    expect(uploads).toEqual([`/api/sessions/${session.id}/attachments`]);
  } finally {
    if (fixtureA) rmSync(fixtureA.root, { recursive: true, force: true });
    if (fixtureB) rmSync(fixtureB.root, { recursive: true, force: true });
  }
});

test("S4 stale pending approval and question are blocked while disconnected and recover after sync", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await page.addInitScript(() => {
      const Native = window.WebSocket;
      const sockets: WebSocket[] = [];
      (window as unknown as { __agentSockets: WebSocket[] }).__agentSockets = sockets;
      class TrackedWebSocket extends Native {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          const originalSend = this.send.bind(this);
          this.send = (data: string | ArrayBufferLike | Blob | ArrayBufferView) => {
            if (String(data).includes('"topic":"agent"') && !sockets.includes(this)) {
              sockets.push(this);
            }
            return originalSend(data);
          };
        }
      }
      TrackedWebSocket.CONNECTING = Native.CONNECTING;
      TrackedWebSocket.OPEN = Native.OPEN;
      TrackedWebSocket.CLOSING = Native.CLOSING;
      TrackedWebSocket.CLOSED = Native.CLOSED;
      window.WebSocket = TrackedWebSocket;
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets = () => {
        let closed = 0;
        for (const socket of sockets) {
          if (socket.readyState === Native.OPEN) {
            socket.close(4003, "stale approval fault");
            closed += 1;
          }
        }
        return closed;
      };
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "过期审批工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "过期审批工作区");
    await chooseApprovalPolicy(page, /严格审批/);
    await expectApprovalPolicy(page, "严格审批");
    await page.getByLabel("对话输入").fill("approve");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const approval = page.getByRole("region", { name: "待处理审批" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");

    let approvalPosts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && /\/api\/approvals\//.test(request.url())) {
        approvalPosts += 1;
      }
    });

    let allowWebSocket = true;
    await page.routeWebSocket("**/ws", (socket) => {
      if (!allowWebSocket) {
        socket.onMessage(() => undefined);
        return;
      }
      socket.connectToServer();
    });
    allowWebSocket = false;
    await page.evaluate(() =>
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets(),
    );
    const banner = await openSessionAnomalies(page);
    await page.getByRole("button", { name: "设置" }).click();
    await expect(page.getByTestId("settings-root")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await openSessionAnomalies(page);
    await expect(banner).toBeVisible();
    await expect(approval).toContainText("正在同步最新状态，暂不能提交审批。");
    await expect(approval.getByRole("button", { name: "批准执行" })).toBeDisabled();
    await expect(approval.getByRole("button", { name: "拒绝", exact: true })).toBeDisabled();

    const second = await page.context().newPage();
    try {
      await second.setViewportSize({ width: 1280, height: 800 });
      await second.addInitScript(
        (nav) => localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 })),
        { projectId: fixture?.id, sessionId: session.id },
      );
      await second.goto("/");
      const secondApproval = second.getByRole("region", { name: "待处理审批" });
      await expect(secondApproval).toBeVisible({ timeout: 20_000 });
      await secondApproval.getByRole("button", { name: "拒绝", exact: true }).click();
      await expect(second.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await second.close();
    }
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");
    await expect(banner).toBeVisible();
    await expect(approval.getByRole("button", { name: "批准执行" })).toBeDisabled();
    expect(approvalPosts).toBe(0);

    allowWebSocket = true;
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(approval).toHaveCount(0);
    expect(approvalPosts).toBe(0);
    const events = await apiEvents(page, session.id);
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining(["tool.approval.resolved", "turn.completed"]),
    );
    const resolved = events.find((event) => event.type === "tool.approval.resolved");
    expect(resolved?.payload.decision).toBe("denied");
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");
    expect(pageErrors).toEqual([]);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S4 approval 409 race refreshes to the effective rejection instead of retrying a stale card", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "审批竞态工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "审批竞态工作区");
    await chooseApprovalPolicy(page, /严格审批/);
    await expectApprovalPolicy(page, "严格审批");
    await page.getByLabel("对话输入").fill("approve");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const approval = page.getByRole("region", { name: "待处理审批" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");

    let dropEvents = false;
    await page.routeWebSocket("**/ws", (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        if (dropEvents && String(message).includes('"kind":"event"')) return;
        socket.send(message);
      });
    });
    // Reconnect so the filtered route is active before the other page decides.
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );
    dropEvents = true;

    const second = await page.context().newPage();
    try {
      await second.setViewportSize({ width: 1280, height: 800 });
      await second.addInitScript(
        (nav) => localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 })),
        { projectId: fixture?.id, sessionId: session.id },
      );
      await second.goto("/");
      const secondApproval = second.getByRole("region", { name: "待处理审批" });
      await expect(secondApproval).toBeVisible({ timeout: 20_000 });
      await secondApproval.getByRole("button", { name: "拒绝", exact: true }).click();
      await expect(second.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await second.close();
    }

    let approvalPosts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && /\/api\/approvals\//.test(request.url())) {
        approvalPosts += 1;
      }
    });
    await expect(approval.getByRole("button", { name: "批准执行" })).toBeEnabled();
    await approval.getByRole("button", { name: "批准执行" }).click();
    await expect(page.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(approval).toHaveCount(0);
    expect(approvalPosts).toBe(1);
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");
    const events = await apiEvents(page, session.id);
    const resolved = events.find((event) => event.type === "tool.approval.resolved");
    expect(resolved?.payload.decision).toBe("denied");
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S4 approval 409 stays locked through failed backfill retries and sends no second POST", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "审批补拉失败工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "审批补拉失败工作区");
    await chooseApprovalPolicy(page, /严格审批/);
    await expectApprovalPolicy(page, "严格审批");
    await page.getByLabel("对话输入").fill("approve");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const approval = page.getByRole("region", { name: "待处理审批" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");

    let dropEvents = false;
    await page.routeWebSocket("**/ws", (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        if (dropEvents && String(message).includes('"kind":"event"')) return;
        socket.send(message);
      });
    });
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );
    dropEvents = true;

    const second = await page.context().newPage();
    try {
      await second.setViewportSize({ width: 1280, height: 800 });
      await second.addInitScript(
        (nav) => localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 })),
        { projectId: fixture.id, sessionId: session.id },
      );
      await second.goto("/");
      const secondApproval = second.getByRole("region", { name: "待处理审批" });
      await expect(secondApproval).toBeVisible({ timeout: 20_000 });
      await secondApproval.getByRole("button", { name: "拒绝", exact: true }).click();
      await expect(second.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await second.close();
    }
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");
    await expect(approval).toBeVisible();
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );

    let approvalPosts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && /\/api\/approvals\//.test(request.url())) {
        approvalPosts += 1;
      }
    });
    let failEvents = true;
    let eventRequests = 0;
    let releaseSecondBackfill: (() => void) | null = null;
    let signalSecondBackfill!: () => void;
    const secondBackfillStarted = new Promise<void>((resolve) => {
      signalSecondBackfill = resolve;
    });
    await page.route("**/api/sessions/*/events?**", async (route) => {
      if (!failEvents) {
        await route.continue();
        return;
      }
      eventRequests += 1;
      if (eventRequests === 2) {
        signalSecondBackfill();
        await new Promise<void>((resolve) => {
          releaseSecondBackfill = resolve;
        });
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "BACKFILL_FAIL_156" } }),
      });
    });

    await approval.getByRole("button", { name: "批准执行" }).click();
    await expect(page.locator("[data-larness-toast-layer]")).toContainText("操作已过期或未获批准");
    await secondBackfillStarted;
    await expect(approval.getByRole("button", { name: "批准执行" })).toBeDisabled();
    await expect(approval.getByRole("button", { name: "拒绝", exact: true })).toBeDisabled();
    await approval
      .getByRole("button", { name: "批准执行" })
      .evaluate((element) => (element as HTMLButtonElement).click());
    expect(approvalPosts).toBe(1);
    expect(eventRequests).toBeGreaterThanOrEqual(2);

    releaseSecondBackfill?.();
    releaseSecondBackfill = null;
    const banner = await openSessionAnomalies(page);
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "sync_failed",
      { timeout: 10_000 },
    );
    await expect(approval.getByRole("button", { name: "批准执行" })).toBeDisabled();
    await approval
      .getByRole("button", { name: "批准执行" })
      .evaluate((element) => (element as HTMLButtonElement).click());
    expect(approvalPosts).toBe(1);
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");

    failEvents = false;
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(approval).toHaveCount(0);
    expect(approvalPosts).toBe(1);
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");
    const events = await apiEvents(page, session.id);
    const resolved = events.find((event) => event.type === "tool.approval.resolved");
    expect(resolved?.payload.decision).toBe("denied");
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S4 question 409 stays locked through failed backfill retries and preserves editable input", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "问答补拉失败工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "问答补拉失败工作区");
    await page.getByLabel("对话输入").fill("question");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const question = page.getByRole("region", { name: "需要你的选择" });
    await expect(question).toBeVisible({ timeout: 20_000 });
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");

    let dropEvents = false;
    await page.routeWebSocket("**/ws", (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        if (dropEvents && String(message).includes('"kind":"event"')) return;
        socket.send(message);
      });
    });
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(question).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );
    dropEvents = true;

    const second = await page.context().newPage();
    try {
      await second.setViewportSize({ width: 1280, height: 800 });
      await second.addInitScript(
        (nav) => localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 })),
        { projectId: fixture.id, sessionId: session.id },
      );
      await second.goto("/");
      const secondQuestion = second.getByRole("region", { name: "需要你的选择" });
      await expect(secondQuestion).toBeVisible({ timeout: 20_000 });
      await secondQuestion.getByRole("button", { name: /pnpm/ }).click();
      await secondQuestion.getByRole("button", { name: "提交" }).click();
      await expect(second.getByText("已按选择继续。", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await second.close();
    }
    await expect(question).toBeVisible();
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );

    let questionPosts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && /\/api\/input-requests\//.test(request.url())) {
        questionPosts += 1;
      }
    });
    let failEvents = true;
    let eventRequests = 0;
    let releaseSecondBackfill: (() => void) | null = null;
    let signalSecondBackfill!: () => void;
    const secondBackfillStarted = new Promise<void>((resolve) => {
      signalSecondBackfill = resolve;
    });
    await page.route("**/api/sessions/*/events?**", async (route) => {
      if (!failEvents) {
        await route.continue();
        return;
      }
      eventRequests += 1;
      if (eventRequests === 2) {
        signalSecondBackfill();
        await new Promise<void>((resolve) => {
          releaseSecondBackfill = resolve;
        });
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "BACKFILL_FAIL_156" } }),
      });
    });

    await question.getByRole("button", { name: /^npm/ }).click();
    await expect(question.getByRole("button", { name: /^npm/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await question.getByRole("button", { name: "提交" }).click();
    await expect(page.locator("[data-larness-toast-layer]")).toContainText("提交回答失败");
    await secondBackfillStarted;
    await expect(question.getByRole("button", { name: "提交" })).toBeDisabled();
    await expect(question.getByRole("button", { name: "跳过" })).toBeDisabled();
    await expect(question.getByRole("button", { name: /^npm/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await question
      .getByRole("button", { name: "提交" })
      .evaluate((element) => (element as HTMLButtonElement).click());
    expect(questionPosts).toBe(1);

    releaseSecondBackfill?.();
    releaseSecondBackfill = null;
    const banner = await openSessionAnomalies(page);
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "sync_failed",
      { timeout: 10_000 },
    );
    await expect(question.getByRole("button", { name: "提交" })).toBeDisabled();
    await question.getByRole("button", { name: /^npm/ }).click();
    await expect(question.getByRole("button", { name: /^npm/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await question.getByRole("button", { name: /^npm/ }).click();
    await question
      .getByRole("button", { name: "提交" })
      .evaluate((element) => (element as HTMLButtonElement).click());
    expect(questionPosts).toBe(1);

    failEvents = false;
    await openSessionAnomalies(page);
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText("已按选择继续。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(question).toHaveCount(0);
    expect(questionPosts).toBe(1);
    const events = await apiEvents(page, session.id);
    const resolved = events.find((event) => event.type === "input.resolved");
    expect(resolved?.payload.answers).toEqual([{ questionIndex: 0, selected: ["pnpm"] }]);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("Q1 turn.failed redacts internal/provider detail for live, replay and backfill paths", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  const marker = "AUDIT_MARKER_156_INTERNAL";
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await registerPasskey(page);
    fixture = await createProject(page, "失败事件脱敏工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "失败事件脱敏工作区");
    await page.getByLabel("对话输入").fill("retry once");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const settle = page.getByTestId("timeline-error");
    await expect(settle).toBeVisible({ timeout: 20_000 });
    await expect(settle).toContainText("PROVIDER_UNAVAILABLE");
    await expect(settle).toContainText("模型服务暂时不可用");
    await expect(settle).not.toContainText("fixture temporary failure");
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");

    // REST replay with a synthetic unknown uppercase code and internal
    // diagnostic must fall back to INTERNAL and stay sanitized.
    const unknownCode = "AUDIT_PRIVATE_DIAGNOSTIC";
    await page.route("**/api/sessions/*/events?**", async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        items?: Array<{ type?: string; payload?: Record<string, unknown> }>;
      };
      for (const event of body.items ?? []) {
        if (event.type === "turn.failed" && event.payload) {
          event.payload.errorCode = unknownCode;
          event.payload.message = marker;
        }
      }
      await route.fulfill({ response, json: body });
    });
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(settle).toBeVisible({ timeout: 20_000 });
    await expect(settle).toContainText("INTERNAL");
    await expect(settle).toContainText("执行失败，请稍后重试。");
    await expect(settle).not.toContainText(unknownCode);
    const bodyText = (await page.locator("body").textContent()) ?? "";
    expect(bodyText).not.toContain(marker);
    expect(bodyText).not.toContain(unknownCode);
    expect(
      (await page.locator("[data-larness-toast-layer]").allTextContents()).join(" "),
    ).not.toContain(marker);
    expect(
      (await page.locator("[data-larness-toast-layer]").allTextContents()).join(" "),
    ).not.toContain(unknownCode);
    const storage = await page.evaluate(() => ({
      local: Object.values(localStorage).join("\n"),
      session: JSON.stringify(Object.values(sessionStorage)),
      url: location.href,
      history: JSON.stringify(history.state),
    }));
    expect(JSON.stringify(storage)).not.toContain(marker);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("Q2 touch targets cover failed retry, local preview close and coarse-pointer desktop stop", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: "zh-CN",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  let fixture: ProjectFixture | null = null;
  try {
    await registerPasskey(page);
    fixture = await createProject(page, "触控补齐工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "触控补齐工作区");
    const fileInput = page.locator('[data-testid="composer-surface"] input[type="file"]');
    await fileInput.setInputFiles({
      name: "touch-preview.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("touch"),
    });
    await page.getByRole("button", { name: "touch-preview.txt", exact: true }).click();
    const close = page.getByRole("button", { name: "关闭预览" });
    await expect(page.getByRole("dialog", { name: "附件预览：touch-preview.txt" })).toBeVisible();
    const closeBox = await close.boundingBox();
    if (!closeBox) throw new Error("close button missing");
    expect(closeBox.width).toBeGreaterThanOrEqual(44);
    expect(closeBox.height).toBeGreaterThanOrEqual(44);
    const closeHit = await page.evaluate(
      ({ x, y }) => {
        const element = document.elementFromPoint(x, y);
        return element?.closest('button[aria-label="关闭预览"]') !== null;
      },
      { x: closeBox.x + closeBox.width / 2, y: closeBox.y + closeBox.height / 2 },
    );
    expect(closeHit).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.getByLabel("对话输入").fill("retry once");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const settle = page.getByTestId("timeline-error");
    await expect(settle).toBeVisible({ timeout: 20_000 });
    const retry = settle.getByRole("button", { name: "重试" });
    const retryBox = await retry.boundingBox();
    if (!retryBox) throw new Error("retry button missing");
    expect(retryBox.width).toBeGreaterThanOrEqual(44);
    expect(retryBox.height).toBeGreaterThanOrEqual(44);
    const retryHit = await page.evaluate(
      ({ x, y }) => {
        const element = document.elementFromPoint(x, y);
        return element?.closest("button")?.textContent?.trim() === "重试";
      },
      { x: retryBox.x + retryBox.width / 2, y: retryBox.y + retryBox.height / 2 },
    );
    expect(retryHit).toBe(true);

    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByLabel("对话输入").fill("cancel");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const stop = page.getByRole("button", { name: "停止执行" });
    await expect(stop).toBeVisible({ timeout: 20_000 });
    const stopBox = await stop.boundingBox();
    if (!stopBox) throw new Error("stop button missing");
    expect(stopBox.width).toBeGreaterThanOrEqual(44);
    expect(stopBox.height).toBeGreaterThanOrEqual(44);
    const stopHit = await page.evaluate(
      ({ x, y }) => {
        const element = document.elementFromPoint(x, y);
        return element?.closest('button[aria-label="停止执行"]') !== null;
      },
      { x: stopBox.x + stopBox.width / 2, y: stopBox.y + stopBox.height / 2 },
    );
    expect(stopHit).toBe(true);
    await stop.click();
    await expect(page.locator(".ws321-conv-status")).toContainText("已停止", { timeout: 20_000 });
  } finally {
    await context.close();
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S4 calibration lock survives same-sequence socket replacement after failed approval retries", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "换连接校准工作区");
    let agentSocket: {
      close: (options?: { code?: number; reason?: string }) => Promise<void>;
    } | null = null;
    const subscribedSequences: number[] = [];
    await page.routeWebSocket("**/ws", (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        const text = String(message);
        if (text.includes('"kind":"subscribed"') && text.includes('"topic":"agent"')) {
          agentSocket = socket;
          const parsed = JSON.parse(text) as { currentSequence?: number };
          if (typeof parsed.currentSequence === "number") {
            subscribedSequences.push(parsed.currentSequence);
          }
        }
        socket.send(message);
      });
    });
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "换连接校准工作区");
    await chooseApprovalPolicy(page, /严格审批/);
    await expectApprovalPolicy(page, "严格审批");
    await page.getByLabel("对话输入").fill("approve");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const approval = page.getByRole("region", { name: "待处理审批" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );

    let approvalPosts = 0;
    let eventReads = 0;
    await page.route("**/api/approvals/**", (route) => {
      approvalPosts += 1;
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "APPROVAL_FAIL_156" } }),
      });
    });
    await page.route("**/api/sessions/*/events?**", (route) => {
      eventReads += 1;
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "BACKFILL_FAIL_156" } }),
      });
    });
    const submit = approval.getByRole("button", { name: "批准执行" });
    await submit.click();
    const banner = await openSessionAnomalies(page);
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "sync_failed",
      { timeout: 10_000 },
    );
    await expect(submit).toBeDisabled();
    await expect(approval.getByRole("button", { name: "拒绝", exact: true })).toBeDisabled();
    expect(approvalPosts).toBe(1);
    expect(eventReads).toBeGreaterThanOrEqual(3);

    const previousSocket = agentSocket;
    expect(previousSocket).not.toBeNull();
    const sequenceBefore = subscribedSequences.at(-1);
    const sequenceCountBefore = subscribedSequences.length;
    await previousSocket?.close({ code: 4004, reason: "test replace" });
    await expect
      .poll(() => subscribedSequences.length, { timeout: 10_000 })
      .toBeGreaterThan(sequenceCountBefore);
    expect(subscribedSequences.at(-1)).toBe(sequenceBefore);
    await expect.poll(() => eventReads, { timeout: 10_000 }).toBeGreaterThanOrEqual(6);
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "sync_failed",
      { timeout: 10_000 },
    );
    await expect(submit).toBeDisabled();
    await submit.evaluate((element) => (element as HTMLButtonElement).click());
    expect(approvalPosts).toBe(1);
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");

    await page.unroute("**/api/sessions/*/events?**");
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await expect(submit).toBeEnabled();
    expect(approvalPosts).toBe(1);

    // Finish the real turn so later tests in the shared auth server do not
    // leave a waiting approval occupying a scheduler slot.
    await page.unroute("**/api/approvals/**");
    await approval.getByRole("button", { name: "拒绝", exact: true }).click();
    await expect(page.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(approval).toHaveCount(0);
    expect(approvalPosts).toBe(1);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S4 delayed approval 409 after switching to a new draft does not lock or fetch the draft", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "延迟审批隔离工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "延迟审批隔离工作区");
    await chooseApprovalPolicy(page, /严格审批/);
    await expectApprovalPolicy(page, "严格审批");
    await page.getByLabel("对话输入").fill("approve");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const approval = page.getByRole("region", { name: "待处理审批" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");

    let dropEvents = false;
    await page.routeWebSocket("**/ws", (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        if (dropEvents && String(message).includes('"kind":"event"')) return;
        socket.send(message);
      });
    });
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );
    dropEvents = true;
    const second = await page.context().newPage();
    try {
      await second.setViewportSize({ width: 1280, height: 800 });
      await second.addInitScript(
        (nav) => localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 })),
        { projectId: fixture.id, sessionId: session.id },
      );
      await second.goto("/");
      const secondApproval = second.getByRole("region", { name: "待处理审批" });
      await expect(secondApproval).toBeVisible({ timeout: 20_000 });
      await secondApproval.getByRole("button", { name: "拒绝", exact: true }).click();
      await expect(second.getByText("审批已拒绝，note.txt 未修改。", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await second.close();
    }
    expect(readFileSync(path.join(fixture.root, "note.txt"), "utf8")).toBe("seed\n");
    await expect(approval).toBeVisible();

    const gotStatus = deferred<number>();
    const release = deferred<void>();
    await page.route("**/api/approvals/**", async (route) => {
      const response = await route.fetch();
      gotStatus.resolve(response.status());
      await release.promise;
      await route.fulfill({ response });
    });
    const draftEventRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/sessions/draft_") && request.url().includes("/events?")) {
        draftEventRequests.push(request.url());
      }
    });
    await approval.getByRole("button", { name: "批准执行" }).click();
    expect(await gotStatus.promise).toBe(409);

    await newDraftInProject(page, "延迟审批隔离工作区");
    const input = page.getByLabel("对话输入");
    await input.fill("新的草稿");
    release.resolve();
    await expect.poll(() => draftEventRequests, { timeout: 2_000 }).toEqual([]);
    await page.waitForTimeout(2_000);
    expect(draftEventRequests).toEqual([]);
    await expect(input).toHaveValue("新的草稿");
    await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "center");
    await expect(page.getByRole("button", { name: /^会话异常/ })).toHaveCount(0);
    await expect(page.getByTestId("timeline-error")).toHaveCount(0);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S4 delayed question 409 after switching to a new draft does not lock or fetch the draft", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "延迟问答隔离工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "延迟问答隔离工作区");
    await page.getByLabel("对话输入").fill("question");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const question = page.getByRole("region", { name: "需要你的选择" });
    await expect(question).toBeVisible({ timeout: 20_000 });
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");

    let dropEvents = false;
    await page.routeWebSocket("**/ws", (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        if (dropEvents && String(message).includes('"kind":"event"')) return;
        socket.send(message);
      });
    });
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await expect(question).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );
    dropEvents = true;
    const second = await page.context().newPage();
    try {
      await second.setViewportSize({ width: 1280, height: 800 });
      await second.addInitScript(
        (nav) => localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 })),
        { projectId: fixture.id, sessionId: session.id },
      );
      await second.goto("/");
      const secondQuestion = second.getByRole("region", { name: "需要你的选择" });
      await expect(secondQuestion).toBeVisible({ timeout: 20_000 });
      await secondQuestion.getByRole("button", { name: /pnpm/ }).click();
      await secondQuestion.getByRole("button", { name: "提交" }).click();
      await expect(second.getByText("已按选择继续。", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
    } finally {
      await second.close();
    }
    await expect(question).toBeVisible();

    const gotStatus = deferred<number>();
    const release = deferred<void>();
    await page.route("**/api/input-requests/**", async (route) => {
      const response = await route.fetch();
      gotStatus.resolve(response.status());
      await release.promise;
      await route.fulfill({ response });
    });
    const draftEventRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/sessions/draft_") && request.url().includes("/events?")) {
        draftEventRequests.push(request.url());
      }
    });
    await question.getByRole("button", { name: /^npm/ }).click();
    await question.getByRole("button", { name: "提交" }).click();
    expect(await gotStatus.promise).toBe(409);

    await newDraftInProject(page, "延迟问答隔离工作区");
    const input = page.getByLabel("对话输入");
    await input.fill("新的草稿");
    release.resolve();
    await expect.poll(() => draftEventRequests, { timeout: 2_000 }).toEqual([]);
    await page.waitForTimeout(2_000);
    expect(draftEventRequests).toEqual([]);
    await expect(input).toHaveValue("新的草稿");
    await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "center");
    await expect(page.getByRole("button", { name: /^会话异常/ })).toHaveCount(0);
    await expect(page.getByTestId("timeline-error")).toHaveCount(0);
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S3 long input, attachment, safe area and reconnect keep pending actions and stop reachable", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: "zh-CN",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let fixture: ProjectFixture | null = null;
  try {
    await page.addInitScript(() => {
      const Native = window.WebSocket;
      const sockets: WebSocket[] = [];
      (window as unknown as { __agentSockets: WebSocket[] }).__agentSockets = sockets;
      class TrackedWebSocket extends Native {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          const originalSend = this.send.bind(this);
          this.send = (data: string | ArrayBufferLike | Blob | ArrayBufferView) => {
            if (String(data).includes('"topic":"agent"') && !sockets.includes(this)) {
              sockets.push(this);
            }
            return originalSend(data);
          };
        }
      }
      TrackedWebSocket.CONNECTING = Native.CONNECTING;
      TrackedWebSocket.OPEN = Native.OPEN;
      TrackedWebSocket.CLOSING = Native.CLOSING;
      TrackedWebSocket.CLOSED = Native.CLOSED;
      window.WebSocket = TrackedWebSocket;
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets = () => {
        let closed = 0;
        for (const socket of sockets) {
          if (socket.readyState === Native.OPEN) {
            socket.close(4004, "layout fault");
            closed += 1;
          }
        }
        return closed;
      };
    });
    await registerPasskey(page);
    fixture = await createProject(page, "短视口组合工作区");
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await newDraftInProject(page, "短视口组合工作区");
    await page.locator('[data-testid="composer-surface"] input[type="file"]').setInputFiles({
      name: "long-input-draft.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("attached with the question"),
    });
    await expect(
      page.getByRole("button", { name: "long-input-draft.txt", exact: true }),
    ).toBeVisible();
    await page.getByLabel("对话输入").fill("question multi");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const question = page.getByRole("region", { name: "需要你的选择" });
    await expect(question).toBeVisible({ timeout: 20_000 });
    await page.waitForFunction(() => {
      const composer = document.querySelector<HTMLElement>("[data-composer-motion]");
      return (
        composer === null ||
        composer.getAnimations().every((animation) => animation.playState === "finished")
      );
    });
    const session = await latestSession(page, fixture.id);
    if (!session) throw new Error("session missing");
    await page.getByLabel("对话输入").fill("行\n".repeat(8));

    let blockWebSocket = true;
    await page.routeWebSocket("**/ws", (socket) => {
      if (blockWebSocket) {
        socket.onMessage(() => undefined);
        return;
      }
      socket.connectToServer();
    });
    await page.evaluate(() =>
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets(),
    );
    const anomalyTrigger = page.getByRole("button", { name: /^会话异常/ });
    await expect(anomalyTrigger).toBeVisible({ timeout: 10_000 });

    const setSafeArea = async (enabled: boolean) =>
      page.evaluate((on) => {
        const root = document.documentElement;
        const values: Record<string, string> = {
          "--ds-safe-top": on ? "47px" : "0px",
          "--ds-safe-bottom": on ? "34px" : "0px",
          "--ds-safe-left": on ? "24px" : "0px",
          "--ds-safe-right": on ? "24px" : "0px",
        };
        for (const [name, value] of Object.entries(values)) {
          root.style.setProperty(name, value, "important");
        }
      }, enabled);

    const visibleMetrics = async (locator: ReturnType<Page["locator"]>) =>
      locator.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        let left = Math.max(rect.left, 0);
        let top = Math.max(rect.top, 0);
        let right = Math.min(rect.right, window.innerWidth);
        let bottom = Math.min(rect.bottom, window.innerHeight);
        let ancestor: Element | null = element.parentElement;
        while (ancestor !== null && ancestor !== document.documentElement) {
          const style = getComputedStyle(ancestor);
          const clipsX = ["hidden", "auto", "scroll", "clip"].includes(style.overflowX);
          const clipsY = ["hidden", "auto", "scroll", "clip"].includes(style.overflowY);
          if (clipsX || clipsY) {
            const box = ancestor.getBoundingClientRect();
            if (clipsX) {
              left = Math.max(left, box.left);
              right = Math.min(right, box.right);
            }
            if (clipsY) {
              top = Math.max(top, box.top);
              bottom = Math.min(bottom, box.bottom);
            }
          }
          ancestor = ancestor.parentElement;
        }
        const width = Math.max(0, right - left);
        const height = Math.max(0, bottom - top);
        const cx = left + width / 2;
        const cy = top + height / 2;
        const hit = width > 0 && height > 0 ? document.elementFromPoint(cx, cy) : null;
        return {
          width: rect.width,
          height: rect.height,
          visibleWidth: width,
          visibleHeight: height,
          cx,
          cy,
          hitLabel:
            hit instanceof HTMLElement
              ? `${hit.tagName}.${hit.className}:${hit.getAttribute("aria-label") ?? hit.textContent?.trim().slice(0, 20) ?? ""}`
              : String(hit),
          stack: (width > 0 && height > 0 ? document.elementsFromPoint(cx, cy) : [])
            .slice(0, 5)
            .map(
              (node) => `${node.tagName}.${(node as HTMLElement).className?.slice?.(0, 40) ?? ""}`,
            )
            .join(" | "),
          centerHit:
            hit !== null &&
            (hit === element || element.contains(hit) || hit.closest("button") === element),
        };
      });

    const scrollPendingToBottom = async () =>
      page.evaluate(async () => {
        const log = document.querySelector<HTMLElement>('[role="log"][aria-label="会话时间线"]');
        const card = document.querySelector<HTMLElement>(".ws321-pending-card");
        for (let pass = 0; pass < 2; pass += 1) {
          if (log) log.scrollTop = log.scrollHeight;
          if (card) card.scrollTop = card.scrollHeight;
          await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
        }
      });
    const clickCenter = async (locator: ReturnType<Page["locator"]>) => {
      const box = await locator.boundingBox();
      if (!box) throw new Error("control is not visible");
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    const expectCenterHit = async (
      locator: ReturnType<Page["locator"]>,
      label: string,
      min = 44,
    ) => {
      const metrics = await visibleMetrics(locator);
      expect(metrics.width, `${label} width`).toBeGreaterThanOrEqual(min);
      expect(metrics.height, `${label} height`).toBeGreaterThanOrEqual(min);
      expect(metrics.visibleWidth, `${label} visible width`).toBeGreaterThanOrEqual(min);
      expect(metrics.visibleHeight, `${label} visible height`).toBeGreaterThanOrEqual(min);
      expect(metrics.centerHit, `${label} center hit ${JSON.stringify(metrics)}`).toBe(true);
    };

    const scenarios: Array<[number, number, boolean]> = [
      [320, 320, true],
      [390, 420, true],
      [844, 390, true],
    ];
    for (const [width, height, safe] of scenarios) {
      await page.setViewportSize({ width, height });
      await setSafeArea(safe);
      const layout = await page.evaluate(() => {
        const log = document.querySelector<HTMLElement>('[role="log"][aria-label="会话时间线"]');
        const input = document.querySelector<HTMLTextAreaElement>(
          'textarea[aria-label="对话输入"]',
        );
        const zone = document.querySelector<HTMLElement>('[data-testid="pending-zone"]');
        const card = document.querySelector<HTMLElement>(".ws321-pending-card");
        const surface = document.querySelector<HTMLElement>('[data-testid="composer-surface"]');
        let bannerBox: HTMLElement | null = null;
        const isVisible = (element: Element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            style.display !== "none" &&
            style.visibility !== "hidden"
          );
        };
        bannerBox =
          Array.from(
            document.querySelectorAll<HTMLElement>('[data-testid="session-anomaly-trigger"]'),
          ).find((element) => isVisible(element)) ?? null;
        const overlaps = (
          a: { left: number; right: number; top: number; bottom: number },
          b: { left: number; right: number; top: number; bottom: number },
        ) =>
          a.left < b.right - 0.5 &&
          a.right > b.left + 0.5 &&
          a.top < b.bottom - 0.5 &&
          a.bottom > b.top + 0.5;
        const bannerRect = bannerBox?.getBoundingClientRect() ?? null;
        const visibleRect = (element: Element | null) => {
          if (element === null) return null;
          const rect = element.getBoundingClientRect();
          let left = Math.max(rect.left, 0);
          let top = Math.max(rect.top, 0);
          let right = Math.min(rect.right, window.innerWidth);
          let bottom = Math.min(rect.bottom, window.innerHeight);
          let ancestor: Element | null = element.parentElement;
          while (ancestor !== null && ancestor !== document.documentElement) {
            const style = getComputedStyle(ancestor);
            const clipsX = ["hidden", "auto", "scroll", "clip"].includes(style.overflowX);
            const clipsY = ["hidden", "auto", "scroll", "clip"].includes(style.overflowY);
            if (clipsX || clipsY) {
              const box = ancestor.getBoundingClientRect();
              if (clipsX) {
                left = Math.max(left, box.left);
                right = Math.min(right, box.right);
              }
              if (clipsY) {
                top = Math.max(top, box.top);
                bottom = Math.min(bottom, box.bottom);
              }
            }
            ancestor = ancestor.parentElement;
          }
          return {
            left,
            top,
            right,
            bottom,
            width: Math.max(0, right - left),
            height: Math.max(0, bottom - top),
          };
        };
        const pendingVisible = visibleRect(zone);
        const avoidRect = (selector: string) => {
          const elements = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
            isVisible,
          );
          return elements.some((element) => {
            const rect = element.getBoundingClientRect();
            return bannerRect !== null && overlaps(bannerRect, rect);
          });
        };
        return {
          logHeight: log?.getBoundingClientRect().height ?? 0,
          logScrollable: log ? log.scrollHeight > log.clientHeight : false,
          inputHeight: input?.getBoundingClientRect().height ?? 0,
          inputScrollHeight: input?.scrollHeight ?? 0,
          inputClientHeight: input?.clientHeight ?? 0,
          zoneHeight: zone?.getBoundingClientRect().height ?? 0,
          zoneScrollable: zone ? zone.scrollHeight > zone.clientHeight : false,
          cardScrollable: card ? card.scrollHeight > card.clientHeight : false,
          surfaceBottom: surface?.getBoundingClientRect().bottom ?? 0,
          surfaceTop: surface?.getBoundingClientRect().top ?? 0,
          surfaceHeight: surface?.getBoundingClientRect().height ?? 0,
          bannerBottom: bannerBox?.getBoundingClientRect().bottom ?? 0,
          bannerTop: bannerBox?.getBoundingClientRect().top ?? 0,
          zoneTop: zone?.getBoundingClientRect().top ?? 0,
          zoneBottom: zone?.getBoundingClientRect().bottom ?? 0,
          zoneVisibleTop: pendingVisible?.top ?? 0,
          bannerOverlapsNav: avoidRect('button[aria-label="打开导航"]'),
          bannerOverlapsMenu: avoidRect('button[aria-label="会话操作"]'),
          bannerOverlapsPending:
            bannerRect !== null &&
            pendingVisible !== null &&
            pendingVisible.width > 0 &&
            pendingVisible.height > 0 &&
            overlaps(bannerRect, pendingVisible),
          bannerOverlapsComposer: avoidRect('[data-testid="composer-surface"]'),
        };
      });
      expect(layout.logHeight, `${width}x${height} timeline`).toBeGreaterThan(0);
      expect(layout.inputHeight, `${width}x${height} input cap`).toBeLessThanOrEqual(
        height <= 390 ? 27 : 53,
      );
      expect(layout.inputScrollHeight, `${width}x${height} input internal scroll`).toBeGreaterThan(
        layout.inputClientHeight,
      );
      expect(layout.zoneHeight, `${width}x${height} pending zone`).toBeGreaterThanOrEqual(40);
      expect(
        layout.zoneScrollable || layout.cardScrollable || layout.logScrollable,
        `${width}x${height} pending scrollable`,
      ).toBe(true);
      expect(layout.surfaceBottom, `${width}x${height} composer visible`).toBeLessThanOrEqual(
        height - 34 + 1,
      );
      expect(layout.bannerOverlapsNav, `${width}x${height} banner overlaps nav`).toBe(false);
      expect(layout.bannerOverlapsMenu, `${width}x${height} banner overlaps menu`).toBe(false);
      expect(
        layout.bannerOverlapsComposer,
        `${width}x${height} banner overlaps composer ${JSON.stringify(layout)}`,
      ).toBe(false);

      await expectCenterHit(
        anomalyTrigger,
        `${width}x${height} anomaly trigger`,
        width < 768 ? 44 : 24,
      );
      const sessionMenu = page.getByRole("button", { name: "会话操作" });
      await expectCenterHit(sessionMenu, `${width}x${height} session menu`, width < 768 ? 44 : 32);
      if (width < 768) {
        await expectCenterHit(
          page.getByRole("button", { name: "打开导航" }),
          `${width}x${height} open nav`,
        );
      }
      const stop = page.getByRole("button", { name: "停止执行" });
      await expectCenterHit(stop, `${width}x${height} stop`);

      await scrollPendingToBottom();
      const primary = question.getByRole("button", { name: "下一个" });
      await primary.scrollIntoViewIfNeeded();
      const primaryMetrics = await visibleMetrics(primary);
      expect(
        primaryMetrics.visibleWidth,
        `${width}x${height} primary visible width`,
      ).toBeGreaterThan(0);
      expect(
        primaryMetrics.visibleHeight,
        `${width}x${height} primary visible height`,
      ).toBeGreaterThan(0);
      expect(primaryMetrics.centerHit, `${width}x${height} primary center hit`).toBe(true);

      if (width === 320) {
        await clickCenter(page.getByRole("button", { name: "打开导航" }));
        const drawer = page.getByRole("dialog", { name: "导航" });
        await expect(drawer).toBeVisible();
        await drawer.getByRole("button", { name: "关闭导航" }).click();
        await expect(drawer).toHaveCount(0);
        await expect(page.getByLabel("对话输入")).toHaveValue("行\n".repeat(8));
      } else if (width === 390) {
        await clickCenter(sessionMenu);
        const menu = page.getByRole("menu");
        await expect(menu).toBeVisible();
        await expect(menu.getByRole("menuitem", { name: "重命名会话" })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
      } else {
        await anomalyTrigger.click();
        const dialog = page.getByRole("dialog", { name: "会话异常" });
        await expect(dialog).toBeVisible();
        await page.waitForTimeout(120);
        const retry = dialog.getByRole("button", { name: "重试" });
        await expectCenterHit(retry, `${width}x${height} anomaly retry`, width < 768 ? 44 : 32);
        await clickCenter(retry);
        await expect(dialog).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
      }
    }

    // Recover at the landscape short viewport with the same safe area, then
    // complete the whole multi-question flow with real center clicks.
    await page.setViewportSize({ width: 844, height: 390 });
    await setSafeArea(true);
    blockWebSocket = false;
    await anomalyTrigger.click();
    const recoveryDialog = page.getByRole("dialog", { name: "会话异常" });
    await expect(recoveryDialog).toBeVisible();
    await page.waitForTimeout(120);
    const retry = recoveryDialog.getByRole("button", { name: "重试" });
    await expectCenterHit(retry, "844x390 recovery retry", 32);
    await clickCenter(retry);
    await expect(recoveryDialog).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: "停止执行" })).toBeVisible();
    const pnpm = question.getByRole("button", { name: /pnpm/ });
    await pnpm.scrollIntoViewIfNeeded();
    await pnpm.click();
    await scrollPendingToBottom();
    const next = question.getByRole("button", { name: "下一个" });
    await expectCenterHit(next, "844x390 next");
    await clickCenter(next);
    await expect(question.getByText("还要改哪些？")).toBeVisible();
    const api = question.getByRole("button", { name: "api", exact: true });
    await api.scrollIntoViewIfNeeded();
    await api.click();
    await expect(api).toHaveAttribute("aria-pressed", "true");
    await scrollPendingToBottom();
    const submit = question.getByRole("button", { name: "提交" });
    await expectCenterHit(submit, "844x390 submit");
    await clickCenter(submit);
    await expect(page.getByText("已按选择继续。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".ws321-conv-status")).toContainText("已完成");
    const answeredEvents = await apiEvents(page, session.id);
    const answered = answeredEvents.find((event) => event.type === "input.resolved");
    expect(answered?.payload.answers).toEqual([
      { questionIndex: 0, selected: ["pnpm"] },
      { questionIndex: 1, selected: ["api"] },
    ]);

    const input = page.getByLabel("对话输入");
    await input.fill("cancel");
    const sendAction = page.getByRole("button", { name: "发送消息", exact: true });
    await expectCenterHit(sendAction, "844x390 send");
    await clickCenter(sendAction);
    const stop = page.getByRole("button", { name: "停止执行" });
    await expect(stop).toBeVisible({ timeout: 20_000 });
    await expectCenterHit(stop, "844x390 stop before cancel");
    await clickCenter(stop);
    await expect(page.locator(".ws321-conv-status")).toContainText("已停止", { timeout: 20_000 });

    // Attachment tray + long input in the bottom dock at the tightest safe area.
    await page.setViewportSize({ width: 320, height: 320 });
    await setSafeArea(true);
    await page.locator('[data-testid="composer-surface"] input[type="file"]').setInputFiles({
      name: "short-tray.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("tray"),
    });
    const trayAttachment = page.getByRole("button", { name: "short-tray.txt", exact: true });
    await expect(trayAttachment).toBeVisible();
    await expect(trayAttachment).toBeEnabled({ timeout: 15_000 });
    await page.getByLabel("对话输入").fill("行\n".repeat(8));
    const trayMetrics = await visibleMetrics(trayAttachment);
    expect(trayMetrics.visibleHeight).toBeGreaterThanOrEqual(44);
    expect(trayMetrics.centerHit).toBe(true);
    const sendActionAfterTray = page.getByRole("button", { name: "发送消息", exact: true });
    const sendMetrics = await visibleMetrics(sendActionAfterTray);
    expect(sendMetrics.width).toBeGreaterThanOrEqual(44);
    expect(sendMetrics.height).toBeGreaterThanOrEqual(44);
    expect(sendMetrics.visibleHeight).toBeGreaterThanOrEqual(44);
    expect(sendMetrics.centerHit).toBe(true);
    expect(pageErrors).toEqual([]);
  } finally {
    await context.close();
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

for (const kind of ["missing", "list"] as const) {
  test(`S5 historical failure retry stays blocked on ${kind} target failure and recovers once`, async ({
    page,
  }) => {
    let fixture: ProjectFixture | null = null;
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await registerPasskey(page);
      fixture = await createProject(page, `归属重试S5${kind}`);
      await page.reload();
      await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
      await newDraftInProject(page, `归属重试S5${kind}`);
      const input = page.getByLabel("对话输入");
      const surface = page.getByTestId("composer-surface");
      await input.fill("retry once");
      await surface.getByRole("button", { name: "发送消息" }).click();
      const card = page.getByTestId("timeline-error");
      await expect(card).toContainText("PROVIDER_UNAVAILABLE", { timeout: 30_000 });
      const session = await latestSession(page, fixture.id);
      if (!session) throw new Error("session missing");

      if (kind === "missing") {
        await page.route("**/api/projects", async (route) => {
          const response = await route.fetch();
          const json = await response.json();
          json.projects = json.projects.filter(
            (project: { id: string }) => project.id !== fixture?.id,
          );
          await route.fulfill({ response, json });
        });
      } else {
        await page.route("**/api/sessions?limit=100", (route) =>
          route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "INTERNAL", message: "SYNTH_LIST" } }),
          }),
        );
      }
      await page.reload();
      await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
      await expect(card).toContainText("PROVIDER_UNAVAILABLE");
      const expectedReason = kind === "missing" ? /目标项目不可用/ : /工作区加载失败/;
      const add = surface.getByRole("button", { name: "消息选项" });
      await expect(add).toHaveAttribute("title", expectedReason);
      await input.fill("独立验证草稿");
      await expect(surface.getByRole("button", { name: "发送消息" })).toBeDisabled();
      const retry = card.getByRole("button", { name: "重试" });
      await expect(retry).toBeDisabled();
      await expect(retry).toHaveAttribute("title", expectedReason);
      await expect(card).toContainText(kind === "missing" ? "目标项目不可用" : "工作区加载失败");

      const posted: string[] = [];
      page.on("request", (request) => {
        if (
          request.method() === "POST" &&
          /\/api\/sessions\/[^/]+\/turns$/.test(new URL(request.url()).pathname)
        ) {
          posted.push(new URL(request.url()).pathname);
        }
      });
      const unexpected = page
        .waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().includes(`/api/sessions/${session.id}/turns`),
          { timeout: 800 },
        )
        .catch(() => null);
      await clickElementCenter(page, retry);
      expect(await unexpected).toBeNull();
      expect(posted).toEqual([]);
      await expect(input).toHaveValue("独立验证草稿");

      if (kind === "missing") {
        await page.unroute("**/api/projects");
        await page.reload();
        await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
        await expect(card).toContainText("PROVIDER_UNAVAILABLE");
      } else {
        await page.unroute("**/api/sessions?limit=100");
        const snapshotAnomaly = await openSessionAnomalies(page);
        await snapshotAnomaly.getByRole("button", { name: "重试加载" }).click();
        await expect(page.getByTestId("workspace-home")).toHaveAttribute(
          "data-workspace-status",
          "ready",
        );
      }
      await expect(card.getByRole("button", { name: "重试" })).toBeEnabled();
      if (kind === "list") await expect(input).toHaveValue("独立验证草稿");
      const retried = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname === `/api/sessions/${session.id}/turns`,
        { timeout: 15_000 },
      );
      await card.getByRole("button", { name: "重试" }).click();
      expect((await retried).status()).toBe(202);
      await expect(page.getByText("重试成功。", { exact: true })).toBeVisible({ timeout: 20_000 });
      expect(posted).toEqual([`/api/sessions/${session.id}/turns`]);
      if (kind === "list") await expect(input).toHaveValue("独立验证草稿");
    } finally {
      if (fixture) rmSync(fixture.root, { recursive: true, force: true });
    }
  });
}

test("S5 failed snapshot retry stays blocked on session load failure across same-titled sessions", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "重试边界turnS5");
    const session = await createSessionInProject(page, fixture.id, "重试原会话");
    const duplicate = await createSessionInProject(page, fixture.id, "重试原会话");
    await patchNav(page, { projectId: fixture.id, sessionId: session.id });
    const input = page.getByLabel("对话输入");
    const surface = page.getByTestId("composer-surface");
    await expect(page.locator(".ws321-conv-title h1")).toHaveText("重试原会话");
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );

    const path = `/api/sessions/${session.id}/turns`;
    const release = deferred<void>();
    const started = deferred<void>();
    const posted: Array<{ path: string; status: number }> = [];
    page.on("response", (response) => {
      if (
        response.request().method() === "POST" &&
        /\/api\/sessions\/[^/]+\/turns$/.test(new URL(response.url()).pathname)
      ) {
        posted.push({ path: new URL(response.url()).pathname, status: response.status() });
      }
    });
    await page.route(
      `**${path}`,
      async (route) => {
        started.resolve();
        await release.promise;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "INTERNAL", message: "SYNTH" } }),
        });
      },
      { times: 1 },
    );
    await input.fill("list");
    await expect(surface.getByRole("button", { name: "发送消息", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await started.promise;
    await input.fill("新输入");
    release.resolve();
    const retry = surface.getByRole("button", { name: "重试上一条", exact: true });
    await expect(retry).toBeVisible();

    const sidebar = page.getByRole("complementary", { name: "项目与会话导航" });
    const originalItem = sidebar.locator(
      `[data-project-id="${fixture.id}"] [data-session-id="${session.id}"]`,
    );
    const duplicateItem = sidebar.locator(
      `[data-project-id="${fixture.id}"] [data-session-id="${duplicate.id}"]`,
    );
    await duplicateItem.click();
    await expect(page.locator(".ws321-conv-title h1")).toHaveText("重试原会话");
    await expect(input).toHaveValue("");
    await expect(surface.getByRole("button", { name: "重试上一条", exact: true })).toHaveCount(0);

    await newDraftInProject(page, "重试边界turnS5");
    await page.route("**/api/sessions/*/events?**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "SYNTH" } }),
      }),
    );
    await originalItem.click();
    const error = await openSessionAnomalies(page);
    await expect(input).toHaveValue("新输入");
    await expect(surface.getByRole("button", { name: "消息选项" })).toBeDisabled();
    await expect(surface.getByRole("button", { name: "发送消息", exact: true })).toBeDisabled();
    const blockedRetry = surface.getByRole("button", { name: "重试上一条", exact: true });
    await expect(blockedRetry).toBeDisabled();
    await expect(blockedRetry).toHaveAttribute("title", expect.stringContaining("会话加载失败"));
    await expect(surface.getByText(/上一条消息发送失败/)).toContainText("会话加载失败");
    const unexpected = page
      .waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().includes(`/api/sessions/${session.id}/turns`),
        { timeout: 800 },
      )
      .catch(() => null);
    await clickElementCenter(page, blockedRetry);
    expect(await unexpected).toBeNull();
    expect(posted).toEqual([{ path, status: 500 }]);
    await expect(input).toHaveValue("新输入");

    await page.unroute("**/api/sessions/*/events?**");
    await openSessionAnomalies(page);
    await error.getByRole("button", { name: "重试加载" }).click();
    await expect(error).toHaveCount(0, { timeout: 20_000 });
    await expect(blockedRetry).toBeEnabled();
    const retried = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && new URL(response.url()).pathname === path,
      { timeout: 15_000 },
    );
    await blockedRetry.click();
    expect((await retried).status()).toBe(202);
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    expect(posted).toEqual([
      { path, status: 500 },
      { path, status: 202 },
    ]);
    await expect(input).toHaveValue("新输入");
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S5 attachment tray retry stays blocked on session load failure and uploads once after recovery", async ({
  page,
}) => {
  let fixture: ProjectFixture | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await registerPasskey(page);
    fixture = await createProject(page, "重试边界附件S5");
    const session = await createSessionInProject(page, fixture.id, "重试附件会话");
    await patchNav(page, { projectId: fixture.id, sessionId: session.id });
    const input = page.getByLabel("对话输入");
    const surface = page.getByTestId("composer-surface");
    await expect(page.locator(".ws321-conv-title h1")).toHaveText("重试附件会话");
    await expect(page.locator("[data-conversation-surface]")).toHaveAttribute(
      "data-timeline-connection",
      "connected",
    );

    const path = `/api/sessions/${session.id}/attachments`;
    const release = deferred<void>();
    const started = deferred<void>();
    const posted: Array<{ path: string; status: number }> = [];
    page.on("response", (response) => {
      if (
        response.request().method() === "POST" &&
        /\/api\/sessions\/[^/]+\/attachments$/.test(new URL(response.url()).pathname)
      ) {
        posted.push({ path: new URL(response.url()).pathname, status: response.status() });
      }
    });
    await page.route(
      `**${path}`,
      async (route) => {
        started.resolve();
        await release.promise;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "INTERNAL", message: "SYNTH" } }),
        });
      },
      { times: 1 },
    );
    await surface.locator('input[type="file"]').setInputFiles({
      name: "retry.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("retry"),
    });
    await started.promise;
    await input.fill("新输入");
    release.resolve();
    const retry = surface.getByRole("button", { name: "重试", exact: true });
    await expect(retry).toBeVisible();
    await expect(surface.getByRole("button", { name: "retry.txt", exact: true })).toBeVisible();

    await newDraftInProject(page, "重试边界附件S5");
    await page.route("**/api/sessions/*/events?**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "SYNTH" } }),
      }),
    );
    const sidebar = page.getByRole("complementary", { name: "项目与会话导航" });
    await sidebar
      .locator(`[data-project-id="${fixture.id}"] [data-session-id="${session.id}"]`)
      .click();
    const error = await openSessionAnomalies(page);
    await expect(input).toHaveValue("新输入");
    await expect(surface.getByRole("button", { name: "消息选项" })).toBeDisabled();
    await expect(surface.getByRole("button", { name: "发送消息", exact: true })).toBeDisabled();
    const blockedRetry = surface.getByRole("button", { name: "重试", exact: true });
    await expect(blockedRetry).toBeDisabled();
    await expect(blockedRetry).toHaveAttribute("title", expect.stringContaining("会话加载失败"));
    await expect(surface.getByTestId("composer-workspace-status")).toContainText("会话加载失败");
    await expect(surface.getByRole("button", { name: "retry.txt", exact: true })).toBeVisible();
    const unexpected = page
      .waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().includes(`/api/sessions/${session.id}/attachments`),
        { timeout: 800 },
      )
      .catch(() => null);
    await clickElementCenter(page, blockedRetry);
    expect(await unexpected).toBeNull();
    expect(posted).toEqual([{ path, status: 500 }]);
    await expect(input).toHaveValue("新输入");
    await expect(surface.getByRole("button", { name: "retry.txt", exact: true })).toBeVisible();

    await page.unroute("**/api/sessions/*/events?**");
    await openSessionAnomalies(page);
    await error.getByRole("button", { name: "重试加载" }).click();
    await expect(error).toHaveCount(0, { timeout: 20_000 });
    await expect(blockedRetry).toBeEnabled();
    const retried = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && new URL(response.url()).pathname === path,
      { timeout: 15_000 },
    );
    await blockedRetry.click();
    expect((await retried).status()).toBe(201);
    await expect(surface.getByRole("button", { name: "重试", exact: true })).toHaveCount(0, {
      timeout: 15_000,
    });
    expect(posted).toEqual([
      { path, status: 500 },
      { path, status: 201 },
    ]);
    await expect(surface.getByRole("button", { name: "retry.txt", exact: true })).toBeEnabled();
    await expect(input).toHaveValue("新输入");
  } finally {
    if (fixture) rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("S5 approval and question decisions at the expiry boundary never post before the next tick", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await registerPasskey(page);
  for (const kind of ["approval", "question"] as const) {
    const name = `过期边界S5${kind}`;
    const fixture = await createProject(page, name);
    try {
      await page.reload();
      await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
      await newDraftInProject(page, name);
      if (kind === "approval") {
        await chooseApprovalPolicy(page, /严格审批/);
      }
      await page.getByLabel("对话输入").fill(kind === "approval" ? "approve" : "question");
      await page.getByRole("button", { name: "发送消息", exact: true }).click();
      const card = page.getByRole("region", {
        name: kind === "approval" ? "待处理审批" : "需要你的选择",
      });
      await expect(card).toBeVisible({ timeout: 20_000 });

      let until = 0;
      const posts: number[] = [];
      await page.route("**/api/sessions/*/events?**", async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        for (const event of json.items) {
          if (event.type === (kind === "approval" ? "tool.approval.required" : "input.requested")) {
            until = Date.now() + 650;
            event.payload.expiresAt = until;
          }
        }
        await route.fulfill({ response, json });
      });
      await page.route(
        kind === "approval" ? "**/api/approvals/**" : "**/api/input-requests/**",
        async (route) => {
          if (route.request().method() === "POST") posts.push(Date.now() - until);
          await route.fulfill({
            status: 409,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "INTERNAL", message: "SYNTH" } }),
          });
        },
      );
      await page.reload();
      await expect(card).toBeVisible();
      if (kind === "question") await card.getByRole("button", { name: /^npm/ }).click();
      const button = card.getByRole("button", { name: kind === "approval" ? "批准执行" : "提交" });
      await expect(button).toBeEnabled();
      expect(until).toBeGreaterThan(Date.now());
      await page.waitForFunction((target) => Date.now() >= target + 150, until);
      await expect(button).toBeEnabled();
      await clickElementCenter(page, button);
      await expect(button).toBeDisabled();
      await expect(
        card.getByText(
          kind === "approval" ? "审批已过期，等待任务更新。" : "已超时，Agent 将继续。",
          { exact: true },
        ),
      ).toBeVisible();
      expect(posts).toEqual([]);
      await page.unroute("**/api/sessions/*/events?**");
      await page.unroute(kind === "approval" ? "**/api/approvals/**" : "**/api/input-requests/**");
      await page.getByRole("button", { name: "停止执行" }).click();
      await expect(card).toHaveCount(0);
      await expect(page.locator(".ws321-conv-status")).toContainText("已停止", {
        timeout: 20_000,
      });
    } finally {
      rmSync(fixture.root, { recursive: true, force: true });
    }
  }
});

test("S5 terminal late lease preserves rename, editor and hidden workspace focus", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const root = mkdtempSync(path.join(tmpdir(), "larness-focus-s5-"));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await page.getByRole("button", { name: "添加项目" }).click();
    await page.getByLabel("项目目录").fill(root);
    await page.getByRole("dialog").getByRole("button", { name: "添加项目" }).click();
    await page.getByRole("button", { name: `在 ${path.basename(root)} 中新建会话` }).click();
    await selectResourceTab(page, "终端");
    await page.getByRole("button", { name: "新建终端", exact: true }).click();
    await page.getByRole("button", { name: "确认创建" }).click();
    const terminal = page.getByTestId("live-terminal");
    await expect(terminal).toHaveAttribute("data-terminal-id", /^term_/);
    await expect(terminal).toHaveAttribute("data-input-state", "active");
    await expect(terminal.locator(".xterm-helper-textarea")).toBeFocused();
    const id = (await terminal.getAttribute("data-terminal-id")) ?? "";
    const terminalTab = page.getByRole("tab", { name: `Shell ${id.slice(-6)}`, exact: true });

    const openMenu = async (name: string) => {
      if (
        !(await page
          .getByRole("menu")
          .isVisible()
          .catch(() => false))
      ) {
        await page.getByRole("button", { name: "终端操作", exact: true }).click();
      }
      return page.getByRole("menuitem", { name, exact: true });
    };
    const releaseLease = async () => {
      const released = page.waitForResponse((response) => {
        if (new URL(response.url()).pathname !== `/api/terminals/${id}/lease`) return false;
        if (response.request().method() !== "POST") return false;
        try {
          return response.request().postDataJSON().action === "release";
        } catch {
          return false;
        }
      });
      await (await openMenu("释放输入权")).click();
      await released;
      await expect(terminal).not.toHaveAttribute("data-input-state", "active");
    };
    const holdNextAcquire = async () => {
      const seen = deferred<void>();
      const hold = deferred<void>();
      await page.route(
        "**/api/terminals/*/lease",
        async (route) => {
          const response = await route.fetch();
          seen.resolve();
          await hold.promise;
          await route.fulfill({ response });
        },
        { times: 1 },
      );
      return { seen, hold };
    };

    // Rename field keeps focus and typed text when the manual lease response lands.
    await releaseLease();
    const renameLease = await holdNextAcquire();
    await (await openMenu("获取输入权")).click();
    await renameLease.seen.promise;
    await terminalTab.dblclick();
    const rename = page.getByLabel("终端名称", { exact: true });
    await expect(rename).toBeFocused();
    await rename.fill("开发终端 4 · frontend watch");
    renameLease.hold.resolve();
    await expect(terminal).toHaveAttribute("data-input-state", "active");
    expect(await rename.evaluate((element) => element === document.activeElement)).toBe(true);
    await expect(rename).toHaveValue("开发终端 4 · frontend watch");
    await expect(terminal.locator(".xterm-helper-textarea")).not.toBeFocused();
    await rename.press("Enter");
    await expect(
      page.getByRole("tab", { name: "开发终端 4 · frontend watch", exact: true }),
    ).toBeVisible();

    // Another editor control keeps focus as well.
    await releaseLease();
    const editorLease = await holdNextAcquire();
    await (await openMenu("获取输入权")).click();
    await editorLease.seen.promise;
    const composerInput = page.getByLabel("对话输入");
    await composerInput.focus();
    await expect(composerInput).toBeFocused();
    editorLease.hold.resolve();
    await expect(terminal).toHaveAttribute("data-input-state", "active");
    await expect(composerInput).toBeFocused();
    await expect(terminal.locator(".xterm-helper-textarea")).not.toBeFocused();

    // A hidden workspace presentation disconnects the terminal, releases its
    // input lease, stops status polling and never lets a late lease steal focus.
    let terminalStatusReads = 0;
    page.on("request", (request) => {
      if (request.method() !== "GET") return;
      if (new URL(request.url()).pathname === `/api/terminals/${id}`) terminalStatusReads++;
    });
    await releaseLease();
    const hiddenLease = await holdNextAcquire();
    await (await openMenu("获取输入权")).click();
    await hiddenLease.seen.promise;
    await page.getByRole("button", { name: "设置", exact: true }).click({ force: true });
    await expect(page.getByTestId("manage-shell")).toBeVisible();
    await expect(page.getByTestId("workspace-home")).toHaveAttribute("hidden", "");
    await expect(terminal).toHaveAttribute("data-input-state", "inactive");
    await expect
      .poll(async () =>
        page.evaluate(async (terminalId) => {
          const response = await fetch(`/api/terminals/${terminalId}`);
          if (!response.ok) return "request-failed";
          const row = (await response.json()) as { lease?: { ownerConnectionId?: string } | null };
          return row.lease?.ownerConnectionId ?? null;
        }, id),
      )
      .toBeNull();
    const settingsControl = page.getByTestId("manage-side").getByRole("button", {
      name: "外观",
      exact: true,
    });
    await settingsControl.focus();
    await expect(settingsControl).toBeFocused();
    await page.waitForTimeout(150);
    const readsWhileHidden = terminalStatusReads;
    await page.waitForTimeout(2300);
    expect(terminalStatusReads).toBe(readsWhileHidden);
    hiddenLease.hold.resolve();
    await expect(terminal).toHaveAttribute("data-input-state", "inactive");
    expect(await settingsControl.evaluate((element) => element === document.activeElement)).toBe(
      true,
    );
    await expect(terminal.locator(".xterm-helper-textarea")).not.toBeFocused();

    // Returning reconnects the same terminal and restores input; the PTY was not terminated.
    await page.getByTestId("manage-side").getByRole("button", { name: "返回工作空间" }).click();
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(terminal).toHaveAttribute("data-terminal-id", id);
    await expect(terminal).toHaveAttribute("data-input-state", "active", { timeout: 15_000 });
  } finally {
    const cleaned = await page
      .evaluate(async (rootPath) => {
        const auth = await (await fetch("/api/auth/session")).json();
        const headers = { "content-type": "application/json", "x-csrf-token": auth.csrfToken };
        const projects = await (await fetch("/api/projects")).json();
        const project = projects.projects.find(
          (item: { rootPath: string }) => item.rootPath === rootPath,
        );
        if (!project) return true;
        const rows = await (await fetch(`/api/terminals?projectId=${project.id}&limit=200`)).json();
        for (const row of rows.items) {
          await fetch(`/api/terminals/${row.id}/terminate`, {
            method: "POST",
            headers,
            body: JSON.stringify({ confirmed: true }),
          });
        }
        return (await fetch(`/api/projects/${project.id}`, { method: "DELETE", headers })).ok;
      }, root)
      .catch(() => false);
    if (cleaned) rmSync(root, { recursive: true, force: true });
  }
});
