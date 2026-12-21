import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { registerPasskey } from "./support";

test.setTimeout(180_000);
test.beforeEach(({ page }) => {
  page.setDefaultTimeout(15_000);
});

const LONG_PROJECT = "超长项目名称测试工作空间开发版本0123456789";

interface ProjectFixture {
  id: string;
  root: string;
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
  minAction = 36,
) {
  expect(observed.horizontalOverflow).toBe(false);
  expect(observed.controls.length).toBeGreaterThanOrEqual(6);
  const labels = observed.controls.map((control) => control.label).join(" | ");
  expect(labels).toContain("添加附件");
  expect(labels).toMatch(/模型与思考/);
  expect(labels).toMatch(/联网搜索/);
  expect(labels).toMatch(/审批策略/);
  expect(labels).toMatch(/发送消息|停止执行/);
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
  expect(model?.width ?? 0).toBeGreaterThanOrEqual(minAction === 36 ? 44 : 44);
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
      const projectControl = observed.controls.find((control) =>
        control.label.startsWith("目标项目："),
      );
      expect(projectControl, `${scenario.name} project control`).toBeTruthy();
      expect(projectControl?.height ?? 0).toBeGreaterThanOrEqual(34);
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
      // Pending card / zone must be scrollable when space is short; actions stay reachable.
      const pendingZone = page.getByTestId("pending-zone");
      const zoneBox = await pendingZone.boundingBox();
      expect(zoneBox, `${width}x${height} pending zone`).not.toBeNull();
      expect(zoneBox?.y ?? -1, `${width}x${height} pending top`).toBeGreaterThanOrEqual(0);
      expect(zoneBox?.y ?? 0, `${width}x${height} pending top below header`).toBeGreaterThan(0);
      expect(
        (zoneBox?.y ?? 0) + (zoneBox?.height ?? 0),
        `${width}x${height} pending bottom`,
      ).toBeLessThanOrEqual((observed.surface.top ?? 0) + 1);
      // Scroll the pending zone and the card itself to their actions, then verify
      // the submit button is visible inside both clips and hit-testable.
      await pendingZone.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
      const pendingCard = page.locator(".ws321-pending-card");
      await pendingCard.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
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
    expect(JSON.stringify(answered?.payload ?? {})).toContain("npm");
    expect(JSON.stringify(answered?.payload ?? {})).toContain("api");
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
    await expect(page.getByTestId("reconnect-banner")).toHaveCount(0);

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
    const banner = page.getByTestId("reconnect-banner");
    await expect(banner).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1_300);
    await banner.getByRole("button", { name: "重试" }).click();
    await page.waitForTimeout(700);
    await expect(banner).toBeVisible();
    await expect(banner).not.toHaveAttribute("data-connection", "connected");

    // Submitting the answer must not falsely clear the recovery prompt.
    await question.getByRole("button", { name: /pnpm/ }).click();
    await question.getByRole("button", { name: "提交" }).click();
    await page.waitForTimeout(600);
    await expect(banner).toBeVisible();
    await expect(banner).not.toHaveAttribute("data-connection", "connected");

    await expect
      .poll(
        async () => {
          const events = await apiEvents(page, session.id);
          return events.map((event) => event.type);
        },
        { timeout: 20_000 },
      )
      .toEqual(expect.arrayContaining(["input.resolved", "assistant.message", "turn.completed"]));

    // A fresh page proves the real server result exists and is complete.
    const fresh = await page.context().newPage();
    try {
      await fresh.addInitScript(
        (nav) => localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 })),
        { projectId: fixture?.id, sessionId: session.id },
      );
      await fresh.goto("/");
      await expect(fresh.getByText("已按选择继续。", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      await expect(fresh.locator(".ws321-conv-status")).toContainText("已完成");
    } finally {
      await fresh.close();
    }

    // Original page still shows recovery; manual retry after network recovery rejoins and backfills.
    blockWebSocket = false;
    await banner.getByRole("button", { name: "重试" }).click();
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText("已按选择继续。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".ws321-conv-status")).toContainText("已完成");
    await expect(page.getByText("已按选择继续。", { exact: true })).toHaveCount(1);
    const serverEvents = await apiEvents(page, session.id);
    expect(serverEvents.filter((event) => event.type === "assistant.message")).toHaveLength(1);
    expect(serverEvents.filter((event) => event.type === "turn.completed")).toHaveLength(1);

    // Normal reconnect still preserves a draft and allows continuing to send.
    const input = page.getByLabel("对话输入");
    await input.fill("断线草稿保留");
    await page.evaluate(() =>
      (window as unknown as { __closeAgentSockets: () => number }).__closeAgentSockets(),
    );
    await expect(banner).toBeVisible({ timeout: 10_000 });
    await expect(banner).toHaveCount(0, { timeout: 10_000 });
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
    await sidebar.getByRole("button", { name: session.title, exact: true }).first().click();
    await expect(page.getByTestId("session-load-error")).toContainText(
      "服务暂时不可用，请稍后重试。",
    );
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
    await page.getByRole("button", { name: "重试加载" }).click();
    await expect(page.getByTestId("session-load-error")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".ws321-conv-status")).not.toContainText("加载失败");
    await expect(page.getByLabel("对话输入")).toHaveValue("失败时保留的草稿");
    await expect(page.getByRole("button", { name: "keep-draft.txt", exact: true })).toBeVisible();
  } finally {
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
    await checkControl(page.getByRole("button", { name: "添加附件" }), "attach");
    await checkControl(page.getByRole("button", { name: /模型与思考：/ }), "model");
    await checkControl(page.getByRole("button", { name: /联网搜索：/ }), "web search");
    await checkControl(page.getByRole("button", { name: /审批策略：/ }), "policy");
    await checkControl(page.getByRole("button", { name: "发送消息", exact: true }), "send");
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
    await page.getByRole("button", { name: /审批策略：/ }).tap();
    await page.getByRole("menuitemradio", { name: /严格审批/ }).tap();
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
    await page.getByRole("button", { name: /审批策略：/ }).click();
    await page.getByRole("menuitemradio", { name: /严格审批/ }).click();
    await expect(page.getByRole("button", { name: "审批策略：严格审批" })).toBeEnabled();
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
    const banner = page.getByTestId("reconnect-banner");
    await expect(banner).toHaveCount(0);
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
    await expect(banner).toBeVisible({ timeout: 10_000 });
    await banner.getByRole("button", { name: "重试" }).click();
    await page.waitForTimeout(700);
    await expect(banner).toBeVisible();
    await expect(banner).not.toHaveAttribute("data-connection", "connected");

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
    await expect(banner).not.toHaveAttribute("data-connection", "connected");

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
    await expect(banner).toBeVisible({ timeout: 10_000 });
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
    await expect(banner).toHaveAttribute("data-connection", "sync_failed", { timeout: 15_000 });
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
