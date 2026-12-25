import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  chooseApprovalPolicy,
  e2eIpc,
  execFileSync,
  expectApprovalPolicy,
  hideResourceWorkspace,
  registerPasskey,
  selectResourceTab,
  showResourceWorkspace,
} from "./support";

test.setTimeout(180_000);

interface DeviceList {
  devices: Array<{
    id: string;
    credentials: Array<{ id: string; revokedAt: number | null }>;
  }>;
}

function credentialKey(deviceId: string, credentialId: string): string {
  return `${deviceId}:${credentialId}`;
}

function activeCredentialKeys(): Set<string> {
  const listed = e2eIpc<DeviceList>("devices");
  return new Set(
    listed.devices.flatMap((device) =>
      device.credentials
        .filter((credential) => credential.revokedAt === null)
        .map((credential) => credentialKey(device.id, credential.id)),
    ),
  );
}

// The shared e2e server keeps passkeys across tests. Chromium caps
// excludeCredentials at 64 entries, so these added tests retire only the
// fresh passkeys they created and keep the aggregate credential set stable.
let credentialsBeforeTest = new Set<string>();
test.beforeEach(() => {
  credentialsBeforeTest = activeCredentialKeys();
});
test.afterEach(() => {
  const listed = e2eIpc<DeviceList>("devices");
  for (const device of listed.devices) {
    for (const credential of device.credentials) {
      if (credential.revokedAt !== null) continue;
      if (credentialsBeforeTest.has(credentialKey(device.id, credential.id))) continue;
      e2eIpc("revoke", device.id, credential.id);
    }
  }
});

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        server.close();
        reject(new Error("missing port address"));
        return;
      }
      const port = address.port;
      server.close(() => resolve(port));
    });
  });
}

async function replaceEditor(page: Page, text: string) {
  await page.getByRole("textbox", { name: "文件内容", exact: true }).focus();
  const modifier = await page.evaluate(() =>
    navigator.userAgent.includes("Macintosh") ? "Meta" : "Control",
  );
  await page.keyboard.press(`${modifier}+A`);
  await page.keyboard.insertText(text);
}

async function addProject(page: Page, root: string) {
  await page.getByRole("button", { name: "添加项目" }).click();
  await page.getByLabel("项目目录").fill(root);
  await page.getByRole("dialog").getByRole("button", { name: "添加项目" }).click();
  await expect(page.getByText(path.basename(root)).first()).toBeVisible();
}

async function projectIdForRoot(page: Page, root: string): Promise<string> {
  return page.evaluate(async (rootPath) => {
    const result = await fetch("/api/projects");
    const data = (await result.json()) as {
      projects: { id: string; rootPath: string; realPath: string }[];
    };
    const project = data.projects.find(
      (item) => item.rootPath === rootPath || item.realPath === rootPath,
    );
    if (!project) throw new Error("project missing");
    return project.id;
  }, root);
}

interface ProcessRow {
  id: string;
  name: string | null;
  status: string;
  port: number | null;
  previewEligible: boolean;
}

async function listProcesses(page: Page, projectId: string): Promise<ProcessRow[]> {
  return page.evaluate(async (id) => {
    const result = await fetch(`/api/processes?projectId=${encodeURIComponent(id)}`);
    if (!result.ok) throw new Error(`processes ${result.status}`);
    return ((await result.json()) as { items: ProcessRow[] }).items;
  }, projectId);
}

async function cleanupProject(page: Page, root: string) {
  await page
    .evaluate(async (rootPath) => {
      const session = await fetch("/api/auth/session")
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      if (!session?.csrfToken) return;
      const headers = { "content-type": "application/json", "x-csrf-token": session.csrfToken };
      const projects = await fetch("/api/projects")
        .then((response) => response.json())
        .catch(() => ({ projects: [] }));
      const project = projects.projects.find(
        (item: { rootPath: string; realPath: string }) =>
          item.rootPath === rootPath || item.realPath === rootPath,
      );
      if (!project) return;
      const processes = await fetch(`/api/processes?projectId=${project.id}`)
        .then((response) => response.json())
        .catch(() => ({ items: [] }));
      for (const row of processes.items ?? [])
        await fetch(`/api/processes/${row.id}/stop`, {
          method: "POST",
          headers,
          body: "{}",
        }).catch(() => undefined);
      const terminals = await fetch(`/api/terminals?projectId=${project.id}&limit=200`)
        .then((response) => response.json())
        .catch(() => ({ items: [] }));
      for (const row of terminals.items ?? [])
        await fetch(`/api/terminals/${row.id}/terminate`, {
          method: "POST",
          headers,
          body: JSON.stringify({ confirmed: true }),
        }).catch(() => undefined);
      await fetch(`/api/projects/${project.id}`, { method: "DELETE", headers }).catch(
        () => undefined,
      );
    }, root)
    .catch(() => undefined);
}

async function enableAutonomous(page: Page) {
  await chooseApprovalPolicy(page, /完全自主/);
  const dialog = page.getByRole("alertdialog", { name: "启用完全自主？" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "确认启用" }).click();
  await expect(dialog).toBeHidden();
  await expectApprovalPolicy(page, "完全自主");
}

test("phase 4 desktop workspace persists layout, edits files and opens transfers", async ({
  page,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-phase4-desktop-"));
  const note = path.join(root, "note.txt");
  writeFileSync(note, "seed\n");
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Phase 4");
  git("config", "user.email", "phase4@example.com");
  git("add", "note.txt");
  git("commit", "-q", "-m", "initial");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await addProject(page, root);
    await page.getByRole("button", { name: `在 ${path.basename(root)} 中新建会话` }).click();
    const resources = await showResourceWorkspace(page);
    const composer = page.getByLabel("对话输入");
    await composer.fill("list");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });

    const workspaceTabs = resources.getByRole("tablist", { name: "工作空间视图" });
    await expect(workspaceTabs.getByRole("tab")).toHaveCount(5);
    await expect(workspaceTabs.getByRole("tab", { name: "Git" })).toBeVisible();
    await expect(
      page.locator("[data-window-frame], [data-window-layer], [data-resource-dock]"),
    ).toHaveCount(0);
    await expect(page.getByLabel("项目窗口")).toHaveCount(0);

    // New layout preferences never rewrite the legacy navigation key.
    await page.evaluate(() => {
      const raw = localStorage.getItem("larness.nav.v1");
      const parsed = raw === null ? { state: {}, version: 1 } : JSON.parse(raw);
      parsed.state = {
        ...(parsed.state ?? {}),
        resourceCollapsed: true,
        resourceWidth: 411,
      };
      localStorage.setItem("larness.nav.v1", JSON.stringify(parsed));
    });
    const splitter = page.getByRole("separator", { name: "调整对话与工作空间宽度" });
    const initial = Number(await splitter.getAttribute("aria-valuenow"));
    expect(initial).toBe(440);
    await splitter.focus();
    await page.keyboard.press("ArrowRight");
    await expect(splitter).toHaveAttribute("aria-valuenow", String(initial + 16));
    const width = initial + 16;
    await resources.getByRole("button", { name: "隐藏文件树" }).click();
    await expect(resources.getByRole("button", { name: "显示文件树" })).toBeVisible();
    await resources.getByRole("button", { name: "工作空间全宽" }).click();
    await expect(resources.getByRole("button", { name: "返回分栏" })).toBeVisible();
    await expect(page.locator("[data-conversation-pane]")).toBeHidden();
    await resources.getByRole("button", { name: "返回分栏" }).click();
    await expect(page.locator("[data-conversation-pane]")).toBeVisible();
    await hideResourceWorkspace(page);
    await showResourceWorkspace(page);

    const prefs = await page.evaluate(() => {
      const raw = localStorage.getItem("larness.resource-layout.v1");
      const legacy = localStorage.getItem("larness.nav.v1");
      return {
        own: raw === null ? null : JSON.parse(raw),
        legacy: legacy === null ? null : JSON.parse(legacy),
      };
    });
    expect(prefs.own?.state).toMatchObject({
      workspaceCollapsed: false,
      workspaceExpanded: false,
      conversationWidth: width,
      treeVisible: false,
    });
    expect(prefs.legacy?.state).toMatchObject({
      resourceCollapsed: true,
      resourceWidth: 411,
    });

    await page.reload();
    const restored = await showResourceWorkspace(page);
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(page.getByRole("separator", { name: "调整对话与工作空间宽度" })).toHaveAttribute(
      "aria-valuenow",
      String(width),
    );
    await expect(restored.getByRole("button", { name: "显示文件树" })).toBeVisible();
    await restored.getByRole("button", { name: "显示文件树" }).click();
    await page.getByRole("separator", { name: "调整对话与工作空间宽度" }).dblclick();
    await expect(page.getByRole("separator", { name: "调整对话与工作空间宽度" })).toHaveAttribute(
      "aria-valuenow",
      String(initial),
    );

    // Real file editing and saving through the workspace editor.
    await expect(restored.getByRole("separator", { name: "调整文件树宽度" })).toBeVisible();
    await restored.getByRole("button", { name: "打开文件 note.txt", exact: true }).dblclick();
    await expect(page.getByRole("textbox", { name: "文件内容", exact: true })).toBeVisible({
      timeout: 30_000,
    });
    // WP-7: file tabs and their actions live at the top of the right editor
    // area, not in the 44px workspace header whose primary tabs stay uncrowded.
    await expect(
      page.locator(".res321-head").getByRole("tablist", { name: "窗口 Tab" }),
    ).toHaveCount(0);
    const editorHead = restored.locator(".res321-file-editor-head");
    await expect(editorHead).toBeVisible();
    await expect(editorHead.getByRole("tablist", { name: "窗口 Tab" })).toBeVisible();
    await expect(editorHead.getByRole("tab", { name: /^note\.txt/ })).toBeVisible();
    await expect(editorHead.getByRole("button", { name: "保存文件", exact: true })).toBeVisible();
    await expect(editorHead.getByRole("button", { name: "刷新文件" })).toBeVisible();
    await expect(editorHead.getByRole("button", { name: "在文件树中定位" })).toBeVisible();
    await expect(restored.getByRole("button", { name: "向左滚动 Tab" })).toHaveCount(0);
    await expect(restored.getByRole("button", { name: "向右滚动 Tab" })).toHaveCount(0);
    const va4 = await page.evaluate(() => {
      const rect = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      };
      const lines = document.querySelector(".monaco-editor .view-lines");
      const editor = document.querySelector(".monaco-editor");
      const lineNumbers = document.querySelector(".monaco-editor .margin");
      const workspace = document.querySelector("[data-project-resources]");
      const header = document.querySelector(".res321-head");
      return {
        conversation: rect("[data-conversation-pane]"),
        tree: rect(".res321-tree-pane"),
        editorPane: rect(".res321-editor-pane"),
        editorHead: rect(".res321-file-editor-head"),
        monaco: rect(".monaco-editor"),
        lines: rect(".monaco-editor .view-lines"),
        lineNumbers: lineNumbers
          ? {
              x: lineNumbers.getBoundingClientRect().x,
              width: lineNumbers.getBoundingClientRect().width,
            }
          : null,
        fontSize: lines ? getComputedStyle(lines).fontSize : null,
        lineHeight: lines ? getComputedStyle(lines).lineHeight : null,
        editorBackground: editor ? getComputedStyle(editor).backgroundColor : null,
        workspaceBackground: workspace ? getComputedStyle(workspace).backgroundColor : null,
        headerOverflow: header ? [header.scrollWidth, header.clientWidth] : null,
      };
    });
    expect(va4.conversation?.width).toBeCloseTo(440, 0);
    expect(va4.tree?.width).toBeCloseTo(236, 0);
    expect(va4.tree?.x).toBeCloseTo((va4.conversation?.x ?? 0) + 441, 0);
    expect(va4.editorPane?.x).toBeCloseTo((va4.tree?.x ?? 0) + 236 + 1, 0);
    expect(va4.editorHead?.x).toBeCloseTo(va4.editorPane?.x ?? 0, 0);
    expect(va4.editorHead?.width).toBeCloseTo(va4.editorPane?.width ?? 0, 0);
    expect(va4.editorHead?.y).toBeCloseTo(va4.editorPane?.y ?? 0, 0);
    expect(va4.editorHead?.height ?? 0).toBeLessThanOrEqual(44);
    expect(va4.monaco?.y ?? 0).toBeGreaterThanOrEqual(
      (va4.editorHead?.y ?? 0) + (va4.editorHead?.height ?? 0) - 1,
    );
    expect(va4.lines?.x).toBeCloseTo((va4.lineNumbers?.x ?? 0) + (va4.lineNumbers?.width ?? 0), 0);
    expect(va4.monaco?.y).toBeCloseTo(va4.lines?.y ?? 0, 0);
    expect(va4.fontSize).toBe("13px");
    expect(va4.lineHeight).toBe("21px");
    expect(va4.editorBackground).toBe(va4.workspaceBackground);
    expect(va4.headerOverflow?.[0]).toBeLessThanOrEqual((va4.headerOverflow?.[1] ?? 0) + 1);
    await replaceEditor(page, "phase 4 saved\n");
    await page.getByRole("button", { name: "保存文件", exact: true }).click();
    await expect.poll(() => readFileSync(note, "utf8")).toBe("phase 4 saved\n");

    // Closing the active dirty file from its tab uses the existing
    // save/discard/cancel confirmation and keeps it on save failure.
    await replaceEditor(page, "phase 4 dirty draft\n");
    const closeCurrent = restored.getByRole("button", { name: "关闭 note.txt", exact: true });
    await closeCurrent.click();
    const unsaved = page.getByRole("dialog", { name: "未保存的文件" });
    await expect(unsaved).toBeVisible();
    await unsaved.getByRole("button", { name: "取消", exact: true }).click();
    await expect(unsaved).toHaveCount(0);
    await expect(page.getByRole("tab", { name: /^note\.txt/ })).toBeVisible();
    await expect(page.locator(".view-lines").first()).toContainText("phase 4 dirty draft");

    await page.route("**/api/files", async (route) => {
      if (route.request().method() !== "PUT") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 503,
        json: { error: { code: "INTERNAL", message: "raw save failure" } },
      });
    });
    await closeCurrent.click();
    const unsavedRetry = page.getByRole("dialog", { name: "未保存的文件" });
    await unsavedRetry.getByRole("button", { name: "保存并关闭", exact: true }).click();
    await expect(unsavedRetry.getByRole("alert")).toContainText("本地草稿已保留");
    await expect(unsavedRetry).toBeVisible();
    await expect(page.locator('[role="tab"]').filter({ hasText: "note.txt" })).toHaveCount(1);
    expect(await page.locator("body").textContent()).not.toContain("raw save failure");
    await page.unroute("**/api/files");
    await unsavedRetry.getByRole("button", { name: "保存并关闭", exact: true }).click();
    await expect(unsavedRetry).toHaveCount(0);
    await expect(page.getByRole("tab", { name: /^note\.txt/ })).toHaveCount(0);
    await expect.poll(() => readFileSync(note, "utf8")).toBe("phase 4 dirty draft\n");

    // Transfer sub-view stays inside the files panel instead of a floating window.
    await restored.getByRole("button", { name: "打开文件 note.txt", exact: true }).click({
      button: "right",
    });
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "下载文件" }).click();
    await expect((await download).suggestedFilename()).toBe("note.txt");
    const status = restored.getByTestId("transfer-status");
    await expect(status).toBeVisible();
    await status.click();
    const transfers = restored.locator(".res321-transfers-pane");
    await expect(transfers).toBeVisible();
    await expect(
      transfers.getByTestId("transfer-row").filter({ hasText: "note.txt" }),
    ).toContainText("已完成");
    await transfers.getByRole("button", { name: "返回文件" }).click();
    await expect(restored.locator("[data-file-tree-scroll]")).toBeVisible();

    await selectResourceTab(page, "Git");
    await expect(resources.getByRole("tablist", { name: "历史" })).toHaveCount(0);
    const gitTabs = resources.getByRole("tablist", { name: "Git 视图" });
    await expect(gitTabs.getByRole("tab", { name: "更改" })).toBeVisible();
    await expect(gitTabs.getByRole("tab", { name: "历史" })).toBeVisible();
    await expect(page.getByTestId("git-panel")).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await cleanupProject(page, root);
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("phase 4 real services and isolated preview keep lifecycle boundaries", async ({ page }) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-phase4-services-"));
  const rootB = mkdtempSync(path.join(tmpdir(), "larness-phase4-services-b-"));
  const servePort = await freePort();
  const holdPort = await freePort();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const resolveRequests: string[] = [];
  let processRequests = 0;
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (pathname === "/api/previews/resolve") resolveRequests.push(request.method());
    if (pathname === "/api/processes" || pathname.startsWith("/api/processes/")) processRequests++;
  });
  let bootstrapRequest: { method: string; url: string; body: string | null } | null = null;
  page.context().on("request", (request) => {
    if (new URL(request.url()).pathname === "/__bootstrap") {
      bootstrapRequest = {
        method: request.method(),
        url: request.url(),
        body: request.postData(),
      };
    }
  });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await addProject(page, root);
    await page.getByRole("button", { name: `在 ${path.basename(root)} 中新建会话` }).click();
    await showResourceWorkspace(page);
    const services = await selectResourceTab(page, "服务");
    const servicePanel = services.getByTestId("resource-panel-services");
    await expect(servicePanel.getByText("当前项目暂无后台服务", { exact: true })).toBeVisible();
    await expect(servicePanel.getByRole("button", { name: /启动|登记|PM2/ })).toHaveCount(0);

    const listRoute = /\/api\/processes(\?|$)/;
    await page.route(listRoute, (route) =>
      route.fulfill({
        status: 503,
        json: { error: { code: "INTERNAL", message: "raw process failure detail" } },
      }),
    );
    await servicePanel.getByRole("button", { name: "刷新服务" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "服务读取失败" })).toBeVisible();
    expect(await page.locator("body").textContent()).not.toContain("raw process failure detail");
    await page.unroute(listRoute);
    await servicePanel.getByRole("button", { name: "刷新服务" }).click();
    await expect(servicePanel.getByText("当前项目暂无后台服务", { exact: true })).toBeVisible();

    await enableAutonomous(page);
    await page.getByLabel("对话输入").fill(`process serve ${servePort}`);
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("后台进程已启动。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByLabel("对话输入").fill(`process hold ${holdPort}`);
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("后台进程已启动。", { exact: true })).toHaveCount(2, {
      timeout: 20_000,
    });
    const projectId = await projectIdForRoot(page, root);
    let rows: ProcessRow[] = [];
    await expect
      .poll(async () => {
        rows = await listProcesses(page, projectId);
        return rows.length;
      })
      .toBe(2);
    const webProcess = rows.find((row) => row.name === "web-fixture");
    const workerProcess = rows.find((row) => row.name === "worker-fixture");
    expect(webProcess).toBeDefined();
    expect(workerProcess).toBeDefined();
    if (!webProcess || !workerProcess) throw new Error("process fixtures missing");

    await expect(servicePanel.getByRole("button", { name: /web-fixture/ })).toBeVisible({
      timeout: 15_000,
    });
    await expect(servicePanel.getByRole("button", { name: /worker-fixture/ })).toBeVisible();
    await expect(servicePanel.getByText(`127.0.0.1:${servePort}`)).toBeVisible();
    await servicePanel.getByRole("button", { name: /web-fixture/ }).click();
    await expect(servicePanel.getByRole("log", { name: "服务输出" })).toContainText(
      "SERVICE_READY",
      { timeout: 15_000 },
    );
    await expect(servicePanel.getByText(`127.0.0.1:${servePort}`)).toBeVisible();
    await expect(servicePanel.getByText("可预览")).toHaveCount(0);
    await servicePanel.getByRole("button", { name: "返回服务列表" }).click();

    const previews = await selectResourceTab(page, "预览");
    const previewPanel = previews.getByTestId("resource-panel-preview");
    await expect(previewPanel.getByRole("button", { name: "预览 web-fixture" })).toBeVisible();
    await expect(previewPanel.getByRole("button", { name: "预览 worker-fixture" })).toBeVisible();
    await expect(previewPanel.getByRole("textbox")).toHaveCount(0);
    expect(resolveRequests).toEqual([]);

    const workerResolve = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/previews/resolve" &&
        (response.request().postDataJSON() as { processId?: string }).processId ===
          workerProcess.id,
    );
    await previewPanel.getByRole("button", { name: "预览 worker-fixture" }).click();
    expect((await workerResolve).status()).toBeGreaterThanOrEqual(400);
    await expect(previewPanel.getByText("无法访问", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(previewPanel.getByRole("button", { name: "刷新", exact: true })).toBeVisible();
    await expect(previewPanel.locator(".res321-preview-browser-head")).toHaveCount(0);
    await expect(previewPanel.getByRole("button", { name: "返回预览列表" })).toBeVisible();
    await expect(previewPanel.getByText("已登记服务", { exact: true })).toBeVisible();
    const errorText = (await previewPanel.textContent()) ?? "";
    expect(errorText).not.toContain("Process is not available");
    expect(errorText).not.toContain("raw");
    const iframe = previewPanel.locator('iframe[title="项目预览"]');
    await expect(iframe).toHaveAttribute("sandbox", "allow-scripts allow-forms allow-same-origin");
    await expect(iframe).toHaveAttribute("referrerpolicy", "no-referrer");
    await expect(iframe).toHaveAttribute("src", "about:blank");
    await previewPanel.getByRole("button", { name: "返回预览列表" }).click();

    const webResolve = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/previews/resolve" &&
        (response.request().postDataJSON() as { processId?: string }).processId === webProcess.id,
    );
    await previewPanel.getByRole("button", { name: "预览 web-fixture" }).click();
    const resolved = await webResolve;
    expect(resolved.status()).toBe(200);
    await expect(previews.getByRole("tab", { name: "预览 web-fixture" })).toBeVisible();
    const form = previewPanel.locator("form");
    await expect(form).toHaveAttribute("method", "POST");
    await expect(form).toHaveAttribute("action", /\/__bootstrap$/);
    await expect.poll(() => bootstrapRequest?.method).toBe("POST");
    const ticket = new URLSearchParams(bootstrapRequest?.body ?? "").get("ticket") ?? "";
    expect(ticket.length).toBeGreaterThan(10);
    await expect(previewPanel.locator('input[name="ticket"]')).toHaveValue(ticket);
    expect(bootstrapRequest?.url).not.toContain(ticket);
    expect(bootstrapRequest?.url).not.toContain("?");
    expect(bootstrapRequest?.url).toBe(await form.getAttribute("action"));
    const frame = page.frameLocator('iframe[title="项目预览"]');
    await expect(frame.getByRole("heading", { name: "Preview Fixture" })).toBeVisible({
      timeout: 20_000,
    });
    const leaks = await page.evaluate(() => ({
      body: document.body.textContent ?? "",
      storage: `${Object.values(localStorage).join("\n")}\n${Object.values(sessionStorage).join("\n")}`,
      url: window.location.href,
    }));
    expect(leaks.body).not.toContain(ticket);
    expect(leaks.storage).not.toContain(ticket);
    expect(leaks.url).not.toContain(ticket);

    const signedCount = resolveRequests.length;
    await selectResourceTab(page, "服务");
    await expect(previewPanel).not.toBeVisible();
    await expect(previewPanel.locator('input[name="ticket"]')).toHaveValue("");
    expect(resolveRequests.length).toBe(signedCount);
    await selectResourceTab(page, "预览");
    await expect(frame.getByRole("heading", { name: "Preview Fixture" })).toBeVisible();
    expect(resolveRequests.length).toBe(signedCount);
    await hideResourceWorkspace(page);
    expect(resolveRequests.length).toBe(signedCount);
    await showResourceWorkspace(page);
    await expect(frame.getByRole("heading", { name: "Preview Fixture" })).toBeVisible();
    expect(resolveRequests.length).toBe(signedCount);

    // Settings hides the workspace root: preview clears the hidden ticket input
    // without re-resolving, and process/output polling stops until return.
    await page.getByRole("button", { name: "设置", exact: true }).click({ force: true });
    await expect(page.getByTestId("manage-shell")).toBeVisible();
    await expect(previewPanel).toBeHidden();
    await expect(previewPanel.locator('input[name="ticket"]')).toHaveValue("");
    expect(resolveRequests.length).toBe(signedCount);
    await page.waitForTimeout(150);
    const hiddenProcessRequests = processRequests;
    await page.waitForTimeout(2300);
    expect(processRequests).toBe(hiddenProcessRequests);
    await page.getByTestId("manage-side").getByRole("button", { name: "返回工作空间" }).click();
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(frame.getByRole("heading", { name: "Preview Fixture" })).toBeVisible();
    await expect(previewPanel.locator('input[name="ticket"]')).toHaveValue(ticket);
    expect(resolveRequests.length).toBe(signedCount);

    await previews.getByRole("button", { name: "关闭 预览 web-fixture", exact: true }).click();
    const workerTabClose = previews.getByRole("button", {
      name: "关闭 预览 worker-fixture",
      exact: true,
    });
    if (await workerTabClose.isVisible()) await workerTabClose.click();
    const stillRunning = await listProcesses(page, projectId);
    expect(stillRunning.find((row) => row.id === webProcess.id)?.status).toBe("RUNNING");

    const detailPanel = await selectResourceTab(page, "服务");
    const servicePane = detailPanel.getByTestId("resource-panel-services");
    await servicePane.getByRole("button", { name: /web-fixture/ }).click();
    await expect(servicePane.getByRole("log", { name: "服务输出" })).toContainText("SERVICE_READY");

    // Service detail list/log polling also pauses while settings hide the workspace.
    await page.getByRole("button", { name: "设置", exact: true }).click({ force: true });
    await expect(page.getByTestId("manage-shell")).toBeVisible();
    await expect(servicePane).toBeHidden();
    await page.waitForTimeout(150);
    const hiddenDetailRequests = processRequests;
    await page.waitForTimeout(2300);
    expect(processRequests).toBe(hiddenDetailRequests);
    await page.getByTestId("manage-side").getByRole("button", { name: "返回工作空间" }).click();
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(servicePane.getByRole("log", { name: "服务输出" })).toContainText("SERVICE_READY");

    await page.route("**/api/processes/*/stop", (route) =>
      route.fulfill({
        status: 503,
        json: { error: { code: "INTERNAL", message: "raw stop failure" } },
      }),
    );
    await servicePane.getByRole("button", { name: "停止", exact: true }).click();
    await page.getByRole("button", { name: "确认停止" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "停止服务失败，请重试。" }),
    ).toBeVisible();
    expect(await page.locator("body").textContent()).not.toContain("raw stop failure");
    await page.unroute("**/api/processes/*/stop");
    await servicePane.getByRole("button", { name: "停止", exact: true }).click();
    await page.getByRole("button", { name: "确认停止" }).click();
    await expect
      .poll(async () => {
        const current = await listProcesses(page, projectId);
        return current.find((row) => row.id === webProcess.id)?.status ?? "STOPPED";
      })
      .not.toBe("RUNNING");

    // Switching to project B never shows project A's selected process, logs or
    // preview targets (worker-fixture is still running in project A).
    await addProject(page, rootB);
    const nameB = path.basename(rootB);
    await page.getByRole("button", { name: `在 ${nameB} 中新建会话` }).click();
    const resourcesB = await showResourceWorkspace(page);
    const servicesB = resourcesB.getByTestId("resource-panel-services");
    await expect(servicesB.getByText("当前项目暂无后台服务", { exact: true })).toBeVisible();
    await expect(servicesB.getByText("web-fixture")).toHaveCount(0);
    await expect(servicesB.getByRole("log")).toHaveCount(0);
    await selectResourceTab(page, "预览");
    const previewB = resourcesB.getByTestId("resource-panel-preview");
    await expect(previewB.getByText("暂无已登记的服务", { exact: true })).toBeVisible();
    await expect(previewB.getByRole("button", { name: /预览 worker-fixture/ })).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await cleanupProject(page, root);
    await cleanupProject(page, rootB);
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(rootB, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("VA-8 mobile development services separate identity, actions, logs and stop; preview uses compact chrome", async ({
  page,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-va8-services-"));
  const rootName = path.basename(root);
  const servePort = await freePort();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await addProject(page, root);
    await page.getByRole("button", { name: `在 ${rootName} 中新建会话` }).click();
    await enableAutonomous(page);
    await page.getByLabel("对话输入").fill(`process serve ${servePort}`);
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("后台进程已启动。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    const projectId = await projectIdForRoot(page, root);
    await expect
      .poll(async () => {
        const rows = await listProcesses(page, projectId);
        return rows.find((row) => row.name === "web-fixture")?.status;
      })
      .toBe("RUNNING");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    const nav = aside.getByRole("navigation", { name: "工作空间资源" });
    await nav.getByRole("tab", { name: "服务" }).click();
    const services = aside.getByTestId("resource-panel-services");
    await expect(services.getByText("临时开发服务", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(services.getByText(`项目 ${rootName}`)).toBeVisible();
    const row = services.getByRole("button", { name: /web-fixture/ });
    await expect(row).toContainText("运行中");
    await row.click();

    await expect(services.getByText("服务详情")).toBeVisible();
    await expect(services.getByText("web-fixture")).toBeVisible();
    await expect(services.getByRole("button", { name: "打开预览" })).toBeEnabled();
    await expect(services.getByRole("button", { name: "查看日志" })).toBeVisible();
    await expect(services.getByRole("log", { name: "服务输出" })).toHaveCount(0);
    const stopRow = services.getByRole("button", { name: /停止开发服务/ });
    await expect(stopRow).toHaveClass("res321-service-danger-row");

    await services.getByRole("button", { name: "查看日志" }).click();
    await expect(services.getByText("实时日志")).toBeVisible();
    await expect(services.getByRole("log", { name: "服务输出" })).toContainText("SERVICE_READY", {
      timeout: 15_000,
    });
    await services.getByRole("button", { name: "返回服务详情" }).click();
    await expect(services.getByText("服务详情")).toBeVisible();

    await stopRow.click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("停止开发服务？");
    await expect(dialog).toContainText("web-fixture");
    await expect(dialog).toContainText(`127.0.0.1:${servePort}`);
    await dialog.getByRole("button", { name: "取消" }).click();
    expect(
      (await listProcesses(page, projectId)).find((item) => item.name === "web-fixture")?.status,
    ).toBe("RUNNING");

    await services.getByRole("button", { name: "打开预览" }).click();
    await expect(nav.getByRole("tab", { name: "预览" })).toHaveAttribute("aria-selected", "true");
    const preview = aside.getByTestId("resource-panel-preview");
    await expect(preview.locator(".res321-preview-browser-head")).toHaveCount(0);
    const chrome = preview.locator(".res321-preview-chrome");
    await expect(chrome.getByRole("button", { name: "返回预览列表" })).toBeVisible();
    await expect(chrome.getByRole("button", { name: "刷新预览" })).toBeVisible();
    await expect(chrome.getByRole("button", { name: "在独立来源打开" })).toBeVisible();
    const tabsButton = chrome.getByRole("button", { name: /预览标签/ });
    await expect(tabsButton).toBeVisible();
    await expect(preview.locator(".res321-preview-url")).toBeVisible();
    await expect(
      preview
        .frameLocator('iframe[title="项目预览"]')
        .getByRole("heading", { name: "Preview Fixture" }),
    ).toBeVisible({ timeout: 20_000 });

    await chrome.getByRole("button", { name: "返回预览列表" }).click();
    await expect(preview.getByRole("button", { name: "预览 web-fixture" })).toBeVisible();
    await expect(preview.getByText("已登记的服务")).toBeVisible();
    await preview.getByRole("button", { name: "预览 web-fixture" }).click();
    await expect(chrome).toBeVisible();
    await chrome.getByRole("button", { name: /预览标签/ }).click();
    await expect(page.getByRole("menuitem", { name: /预览 web-fixture/ })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "关闭当前预览" })).toBeVisible();
    await page.getByRole("menuitem", { name: "关闭当前预览" }).click();
    await expect(preview.getByRole("button", { name: "预览 web-fixture" })).toBeVisible();

    await nav.getByRole("tab", { name: "服务" }).click();
    await expect(services.getByText("服务详情")).toBeVisible();
    await expect(services.getByText("web-fixture")).toBeVisible();
    await services.getByRole("button", { name: /停止开发服务/ }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "确认停止" }).click();
    await expect
      .poll(async () => {
        const rows = await listProcesses(page, projectId);
        return rows.find((item) => item.name === "web-fixture")?.status;
      })
      .not.toBe("RUNNING");
    await expect(services.getByRole("button", { name: /停止开发服务/ })).toHaveCount(0);
    await services.getByRole("button", { name: "返回服务列表" }).click();
    await expect(services.getByText("临时开发服务", { exact: true })).toBeVisible();
    await expect(services.getByText("当前项目暂无后台服务", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await cleanupProject(page, root);
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("phase 4 mobile workspace round-trips drafts, files, terminal keys and open views", async ({
  page,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-phase4-mobile-"));
  writeFileSync(path.join(root, "memo.txt"), "mobile seed\n");
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await addProject(page, root);
    await page.getByRole("button", { name: `在 ${path.basename(root)} 中新建会话` }).click();
    await page.getByLabel("对话输入").fill("mobile note");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });
    const composer = page.getByLabel("对话输入");
    await composer.fill("保留的移动草稿");

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("button", { name: "工作空间", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => Boolean(window.history.state?.usr?.__larnessOverlay)))
      .toBe(true);
    await expect(aside.getByRole("heading", { level: 1, name: "文件" })).toBeVisible();
    await expect(aside.getByText("Larness · mobile note")).toBeVisible();
    await expect(aside.getByRole("button", { name: "返回对话" })).toBeVisible();
    const mobileTabs = aside.getByRole("navigation", { name: "工作空间资源" });
    await expect(mobileTabs.getByRole("tab")).toHaveCount(4);
    await expect(mobileTabs.getByRole("tab", { name: "Git" })).toHaveCount(0);

    // Escape closes the mobile workspace through overlay history, so the first
    // system/browser back is not consumed by a stale guard entry.
    await page.keyboard.press("Escape");
    await expect(aside).toBeHidden();
    await expect
      .poll(() => page.evaluate(() => Boolean(window.history.state?.usr?.__larnessOverlay)))
      .toBe(false);
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    await expect(aside).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => Boolean(window.history.state?.usr?.__larnessOverlay)))
      .toBe(true);
    const backBox = await aside.getByRole("button", { name: "返回对话" }).boundingBox();
    expect(backBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const memoRow = aside.getByRole("button", { name: "打开文件 memo.txt", exact: true });
    await memoRow.dblclick();
    await expect(page.getByRole("textbox", { name: "文件内容", exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(aside.getByRole("button", { name: "返回文件" })).toBeVisible();
    await aside.getByRole("button", { name: "返回文件" }).click();
    await expect(memoRow).toBeVisible();

    await aside.getByRole("button", { name: "已打开的视图" }).click();
    const sheet = page.getByRole("dialog", { name: "已打开的视图" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("button", { name: /memo\.txt/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);

    await mobileTabs.getByRole("tab", { name: "终端" }).click();
    await aside.getByRole("button", { name: "新建终端", exact: true }).click();
    await expect(page.getByRole("alertdialog", { name: "创建终端确认" })).toBeVisible();
    await page.getByRole("button", { name: "确认创建" }).click();
    const terminal = page.getByTestId("live-terminal");
    await expect(terminal).toHaveAttribute("data-terminal-id", /^term_/, { timeout: 20_000 });
    await expect(terminal).toHaveAttribute("data-input-state", "active");
    const quickKeys = terminal.getByRole("group", { name: "终端快捷键" });
    await expect(quickKeys).toBeVisible();
    for (const name of [
      "Esc",
      "Tab",
      "Ctrl+C",
      "Ctrl+D",
      "Ctrl+L",
      "↑",
      "↓",
      "←",
      "→",
      "复制",
      "粘贴",
    ]) {
      await expect(quickKeys.getByRole("button", { name, exact: true })).toBeVisible();
    }
    const escBox = await quickKeys.getByRole("button", { name: "Esc", exact: true }).boundingBox();
    expect(escBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(escBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    await quickKeys.getByRole("button", { name: "Ctrl+C", exact: true }).click();
    await page.getByRole("button", { name: "终端操作", exact: true }).click();
    await page.getByRole("menuitem", { name: "释放输入权", exact: true }).click();
    await expect(terminal).toHaveAttribute("data-input-state", "inactive");
    await expect(quickKeys.getByRole("button", { name: "Esc", exact: true })).toBeDisabled();
    await expect(quickKeys.getByRole("button", { name: "复制", exact: true })).toBeEnabled();

    await mobileTabs.getByRole("tab", { name: "服务" }).click();
    await expect(aside.getByText("当前项目暂无后台服务", { exact: true })).toBeVisible();
    await aside.getByRole("button", { name: "返回对话" }).click();
    await expect(aside).toBeHidden();
    await expect(page.getByLabel("对话输入")).toHaveValue("保留的移动草稿");

    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    await expect(aside).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => Boolean(window.history.state?.usr?.__larnessOverlay)))
      .toBe(true);
    const historyLength = await page.evaluate(() => window.history.length);
    await aside.getByRole("button", { name: "已打开的视图" }).click();
    await expect(page.getByRole("dialog", { name: "已打开的视图" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.history.length)).toBe(historyLength + 1);
    await page.goBack();
    await expect(page.getByRole("dialog", { name: "已打开的视图" })).toHaveCount(0);
    await expect(aside).toBeVisible();
    await aside.getByRole("button", { name: "返回对话" }).click();
    await expect(aside).toBeHidden();
    await expect(page.getByLabel("对话输入")).toHaveValue("保留的移动草稿");
  } finally {
    await cleanupProject(page, root);
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("VA-5 mobile files keep paths, opened items, long drafts and transfer actions separated", async ({
  page,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-va5-mobile-files-"));
  const projectName = path.basename(root);
  const longDir = "very-long-directory-name-for-mobile-navigation";
  const longName = "session-notes-with-a-very-long-file-name-for-mobile.ts";
  const longPath = `docs/guides/${longDir}/${longName}`;
  mkdirSync(path.join(root, "docs", "guides", longDir), { recursive: true });
  writeFileSync(path.join(root, longPath), "export const value = 1;\n");
  writeFileSync(path.join(root, "note.txt"), "seed\n");
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await addProject(page, root);
    await page.getByRole("button", { name: `在 ${projectName} 中新建会话` }).click();
    await page.getByLabel("对话输入").fill("mobile files");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside).toBeVisible();
    const files = aside.locator(".res321-files");
    await expect(files).toBeVisible();

    // WP-7: the tree top is only the toolbar; the old path breadcrumb is gone.
    await expect(aside.getByRole("navigation", { name: "当前路径" })).toHaveCount(0);
    await expect(aside.getByTestId("file-tree-scope")).toHaveCount(0);
    const toolbar = aside.getByRole("toolbar", { name: "文件操作" });
    await expect(toolbar.getByRole("button", { name: "快速打开文件" })).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "文件传输" })).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "更多文件操作" })).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "新建文件" })).toHaveCount(0);
    const folderRow = aside.getByRole("button", { name: "目录 docs", exact: true });
    const noteRow = aside.getByRole("button", { name: "打开文件 note.txt", exact: true });
    const rowHeight = async (locator: ReturnType<typeof page.locator>) => {
      const box = await locator.boundingBox();
      return box?.height ?? 0;
    };
    expect(Math.round(await rowHeight(folderRow))).toBe(52);
    expect(Math.round(await rowHeight(noteRow))).toBe(52);
    await expect(folderRow).toContainText("文件夹");
    const pageOverflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(await pageOverflow()).toBe(false);

    await toolbar.getByRole("button", { name: "更多文件操作" }).click();
    await expect(page.getByRole("menuitem", { name: "新建文件夹" })).toBeVisible();
    await page.keyboard.press("Escape");

    // Expand a long path, keep the breadcrumb scrolled in its own row and open the file.
    await folderRow.click();
    await aside.getByRole("button", { name: "目录 guides", exact: true }).click();
    await aside.getByRole("button", { name: `目录 ${longDir}`, exact: true }).click();
    await expect(aside.getByRole("navigation", { name: "当前路径" })).toHaveCount(0);
    const longRow = aside.getByRole("button", { name: `打开文件 ${longName}`, exact: true });
    await expect(longRow).toBeVisible();
    expect(Math.round(await rowHeight(longRow))).toBe(52);
    expect(await pageOverflow()).toBe(false);
    await longRow.dblclick();

    const editor = page.getByRole("textbox", { name: "文件内容", exact: true });
    await expect(editor).toBeVisible({ timeout: 30_000 });
    await expect(aside.locator(".res321-file-head-mobile")).toBeVisible();
    await expect(aside.locator(".res321-file-editor-head")).toHaveCount(0);
    await expect(aside.getByRole("button", { name: "返回文件" })).toBeVisible();
    const pathLine = aside.locator(".res321-file-mobile-path");
    await expect(pathLine).toHaveText(longPath);
    expect(await pageOverflow()).toBe(false);
    const openedStrip = aside.getByTestId("open-files-strip");
    await expect(openedStrip).toContainText("已打开");

    // Edit without saving, return to the list and reopen the dirty draft.
    await editor.focus();
    const modifier = await page.evaluate(() =>
      navigator.userAgent.includes("Macintosh") ? "Meta" : "Control",
    );
    await page.keyboard.press(`${modifier}+A`);
    await page.keyboard.insertText("export const value = 2;\n");
    await expect(aside.locator(".res321-unsaved-badge")).toHaveText("未保存");
    await aside.getByRole("button", { name: "返回文件" }).click();
    await expect(
      aside.getByRole("button", { name: `打开文件 ${longName}`, exact: true }),
    ).toHaveAttribute("aria-current", "true");
    await expect(aside.locator(".res321-mobile-file-meta", { hasText: "未保存" })).toBeVisible();
    await expect(
      openedStrip.getByRole("button", { name: new RegExp(longName) }),
    ).toHaveAccessibleName(/未保存/);
    await openedStrip.getByRole("button", { name: new RegExp(longName) }).click();
    await expect(editor).toBeVisible();
    await expect(aside.locator(".monaco-editor .view-lines").first()).toContainText("value = 2");
    await aside.getByRole("button", { name: "保存文件" }).click();
    await expect
      .poll(() => readFileSync(path.join(root, longPath), "utf8"))
      .toBe("export const value = 2;\n");
    await expect(aside.locator(".res321-unsaved-badge")).toHaveCount(0);

    // Open a same-name root file via quick open: its path line is not repeated.
    await aside.getByRole("button", { name: "返回文件" }).click();
    await toolbar.getByRole("button", { name: "快速打开文件" }).click();
    const quickOpen = page.getByRole("dialog", { name: "快速打开文件" });
    await quickOpen.getByRole("combobox", { name: "文件名或相对路径" }).fill("note.txt");
    await quickOpen.getByRole("option", { name: /^note\.txt / }).click();
    await expect(editor).toBeVisible();
    await expect(aside.locator(".res321-file-mobile-path")).toHaveCount(0);
    const editorTop = await aside.locator(".monaco-editor").first().boundingBox();
    expect(editorTop?.y ?? 999).toBeLessThan(180);

    // M06: transfer from the mobile row opens a titled queue with clear in the subhead.
    await aside.getByRole("button", { name: "返回文件" }).click();
    await noteRow.click({ button: "right" });
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "下载文件" }).click();
    await download;
    const status = aside.getByTestId("transfer-status");
    await expect(status).toBeVisible();
    await status.click();
    const transferPane = aside.locator(".res321-transfers-pane");
    await expect(transferPane).toBeVisible();
    await expect(transferPane.locator(".res321-mobile-subhead")).toContainText("传输");
    const transferRow = transferPane.getByTestId("transfer-row").filter({ hasText: "note.txt" });
    await expect(transferRow).toContainText("已完成");
    await expect(transferRow).toContainText("下载到浏览器");
    await expect(transferRow).toContainText("5 B");
    await expect(transferPane.locator(".res321-transfer-head")).toHaveCount(0);
    expect(await pageOverflow()).toBe(false);
    await transferPane.getByRole("button", { name: "清除已完成" }).click();
    await expect(transferPane.getByTestId("transfer-row")).toHaveCount(0);
    await transferPane.getByRole("button", { name: "返回文件" }).click();
    await expect(files).toBeVisible();
    await expect(openedStrip).toBeVisible();

    // M04: the open-views sheet names files and views with helper copy.
    await aside.getByRole("button", { name: "已打开的视图" }).click();
    const sheet = page.getByRole("dialog", { name: "已打开的视图" });
    await expect(sheet).toContainText("隐藏视图不会终止终端、服务或任务");
    await expect(sheet.getByRole("button", { name: /note\.txt/ })).toContainText("文件");
    await expect(sheet.getByRole("button", { name: "预览 · 已登记服务" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "临时开发服务" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: /终端/ })).toBeVisible();
  } finally {
    await cleanupProject(page, root);
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("phase 4 isolates project scopes and keeps drafts across settings", async ({ page }) => {
  const rootA = mkdtempSync(path.join(tmpdir(), "larness-phase4-scope-a-"));
  const rootB = mkdtempSync(path.join(tmpdir(), "larness-phase4-scope-b-"));
  writeFileSync(path.join(rootA, "alpha.txt"), "alpha seed\n");
  writeFileSync(path.join(rootB, "beta.txt"), "beta seed\n");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await addProject(page, rootA);
    const nameA = path.basename(rootA);
    await page.getByRole("button", { name: `在 ${nameA} 中新建会话` }).click();
    await showResourceWorkspace(page);
    await page.getByLabel("对话输入").fill("alpha task");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });
    const resourcesA = await showResourceWorkspace(page);
    await resourcesA.getByRole("button", { name: "打开文件 alpha.txt", exact: true }).dblclick();
    await expect(page.getByRole("textbox", { name: "文件内容", exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await replaceEditor(page, "alpha draft only");
    await expect(page.getByRole("tab", { name: /^alpha\.txt/ })).toBeVisible();

    await addProject(page, rootB);
    const nameB = path.basename(rootB);
    await page.getByRole("button", { name: `在 ${nameB} 中新建会话` }).click();
    const resourcesB = await showResourceWorkspace(page);
    await expect(
      resourcesB.getByRole("button", { name: "打开文件 beta.txt", exact: true }),
    ).toBeVisible();
    await expect(
      resourcesB.getByRole("button", { name: "打开文件 alpha.txt", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("tab", { name: /^alpha\.txt/ })).toHaveCount(0);
    await resourcesB.getByRole("button", { name: "打开文件 beta.txt", exact: true }).dblclick();
    await expect(page.locator(".view-lines").first()).toContainText("beta seed");

    if (
      !(await page
        .getByRole("button", { name: /alpha task/ })
        .first()
        .isVisible())
    ) {
      await page.getByRole("button", { name: nameA, exact: true }).click();
    }
    await page
      .getByRole("button", { name: /alpha task/ })
      .first()
      .click();
    await expect(page.getByRole("tab", { name: /^alpha\.txt/ })).toBeVisible();
    await expect(page.locator(".view-lines").first()).toContainText("alpha draft only");
    await expect(page.getByRole("tab", { name: /^beta\.txt/ })).toHaveCount(0);

    await page.getByRole("button", { name: "设置", exact: true }).click();
    await expect(page.getByTestId("manage-shell")).toBeVisible();
    await page.getByTestId("manage-side").getByRole("button", { name: "返回工作空间" }).click();
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(page.getByRole("tab", { name: /^alpha\.txt/ })).toBeVisible();
    await expect(page.locator(".view-lines").first()).toContainText("alpha draft only");
    const stored = await page.evaluate(() => Object.values(localStorage).join("\n"));
    expect(stored).not.toContain("alpha draft only");
    expect(errors).toEqual([]);
  } finally {
    await cleanupProject(page, rootA);
    await cleanupProject(page, rootB);
    rmSync(rootA, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(rootB, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
