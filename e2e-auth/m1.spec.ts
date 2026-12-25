import { mkdtempSync, readFileSync, realpathSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  chooseApprovalPolicy,
  expectApprovalPolicy,
  hideResourceWorkspace,
  registerPasskey,
  showResourceWorkspace,
} from "./support";

test.setTimeout(120_000);

async function openModelsSettings(page: Page) {
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByTestId("manage-side").getByRole("button", { name: "模型与凭据" }).click();
  await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
}

test("adds a browsed project directly from the directory picker", async ({ page }) => {
  await registerPasskey(page);

  const home = realpathSync(homedir());
  const projectDir = mkdtempSync(path.join(home, "larness-picker-"));
  let projectId: string | undefined;

  try {
    await page.getByRole("button", { name: "添加项目", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "添加项目" });
    const projectPath = dialog.getByLabel("项目目录");
    await expect(dialog.getByRole("button", { name: "添加项目", exact: true })).toBeDisabled();
    await dialog.getByRole("button", { name: "磁盘与卷" }).click();
    const root = path.parse(home).root;
    const disk = page.getByRole("menuitem", {
      name: process.platform === "win32" ? root.slice(0, 2) : root,
      exact: true,
    });
    await disk.click();
    await expect(projectPath).toHaveValue(root);
    await dialog.getByRole("button", { name: "主目录", exact: true }).click();
    await dialog.getByRole("button", { name: path.basename(projectDir), exact: true }).click();
    await expect(projectPath).toHaveValue(projectDir);
    await expect(dialog.getByRole("button", { name: "选择当前目录" })).toHaveCount(0);
    await dialog.getByLabel("显示名称（可选）").fill("目录选择验收");
    await dialog.screenshot({ path: test.info().outputPath("project-directory.png") });

    const created = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/projects" &&
        response.request().method() === "POST",
    );
    await dialog.getByLabel("显示名称（可选）").press("Enter");
    const response = await created;
    expect(response.status()).toBe(201);
    const project = await response.json();
    projectId = project.id;
    expect(project).toMatchObject({ name: "目录选择验收", rootPath: projectDir });
    await expect(dialog).toBeHidden();
  } finally {
    if (projectId) {
      await page.evaluate(async (id) => {
        const { csrfToken } = await (await fetch("/api/auth/session")).json();
        await fetch(`/api/projects/${id}`, {
          method: "DELETE",
          headers: { "x-csrf-token": csrfToken },
        });
      }, projectId);
    }
    rmdirSync(projectDir);
  }
});

test("shows the running version in About Larness", async ({ page }) => {
  await registerPasskey(page);

  const metadata = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  await page.goto("/?view=settings&section=about");
  const about = page.getByTestId("about-page");
  await expect(about).toBeVisible();
  await expect(about.getByText(metadata.version, { exact: true })).toBeVisible();

  await page.route("**/api/bootstrap", async (route) => {
    const response = await route.fetch();
    const bootstrap = await response.json();
    await route.fulfill({ response, json: { ...bootstrap, app: { name: "Larness" } } });
  });
  await page.reload();
  await expect(about.getByText("版本未知", { exact: true })).toBeVisible();
});

test("synchronizes models after a Key is added", async ({ page }) => {
  await registerPasskey(page);

  await openModelsSettings(page);
  await page.getByRole("button", { name: "添加连接" }).click();
  await expect(page).toHaveURL(/\/\?view=settings&section=models&connection=new$/);
  const add = page.getByTestId("add-connection-page");
  await expect(add).toBeVisible();
  await add.getByLabel("连接名称").fill("目录同步测试");
  await add.getByLabel("API Key").fill("placeholder-key");
  await add.getByRole("button", { name: "保存连接" }).click();
  await expect(page).toHaveURL(/\/\?view=settings&section=models&connection=cred/);
  let detail = page.getByTestId("connection-detail");
  await expect(detail).toBeVisible();
  await expect(detail.getByRole("heading", { level: 2, name: "目录同步测试" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("model-settings.png") });
  await page
    .getByTestId("manage-main")
    .getByRole("button", { name: "模型与凭据", exact: true })
    .click();
  await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
  const syncedKey = page.getByRole("button", { name: /目录同步测试.*2 个模型/ });
  await expect(syncedKey).toBeVisible();
  await expect(syncedKey).not.toHaveAttribute("aria-current", "true");
  await syncedKey.click();
  detail = page.getByTestId("connection-detail");
  await expect(detail).toBeVisible();
  await expect(detail.getByRole("button", { name: "DeepSeek Flash", exact: true })).toBeVisible();

  await detail.getByRole("button", { name: "更换凭据" }).click();
  const replace = page.getByRole("dialog", { name: "更换凭据" });
  await expect(replace).toBeVisible();
  await expect(replace.getByLabel("新 API Key")).toHaveValue("");
  await expect(replace.getByLabel("新 API Key")).toHaveAttribute("type", "password");
  await expect(page.getByText("placeholder-key", { exact: true })).toHaveCount(0);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("The model settings test requires a fixed viewport");
  await replace.screenshot({ path: test.info().outputPath("manage-key-desktop.png") });
  await page.setViewportSize({ width: 375, height: 320 });
  await expect(replace).toHaveClass(/rounded-t-ds-sheet-mobile/);
  const cancel = replace.getByRole("button", { name: "取消" });
  await cancel.scrollIntoViewIfNeeded();
  await expect(cancel).toBeInViewport();
  await expect(replace.getByLabel("新 API Key")).toBeInViewport();
  await replace.screenshot({ path: test.info().outputPath("manage-key-mobile.png") });
  await page.setViewportSize(viewport);
  await cancel.click();
  await expect(replace).toBeHidden();
  await detail.getByRole("button", { name: "删除连接" }).click();
  const confirmDelete = page.getByRole("alertdialog", { name: "删除连接？" });
  await confirmDelete.getByRole("button", { name: "删除连接" }).click();
  await expect(confirmDelete).toBeHidden();
  await expect(page.getByRole("button", { name: /目录同步测试/ })).toHaveCount(0);
});

test("keeps a screenshot draft across model switches and replays the sent image", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("larness.theme", "dark"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "在 默认工作区 中新建会话" }).click({ timeout: 10_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  const input = page.getByLabel("对话输入");
  await input.evaluate((element) => {
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a44QAAAAASUVORK5CYII=";
    const bytes = Uint8Array.from(atob(png), (character) => character.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "fixture.png", { type: "image/png" }));
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  // 088 renders a pasted image as a one-line tag, not an inline <img>.
  const draftChip = page
    .getByTestId("attachment-chip")
    .getByRole("button", { name: "fixture.png", exact: true });
  await expect(draftChip).toBeVisible();
  const select = async (name: string) => {
    const trigger = page.getByRole("button", { name: /^模型与思考：/ });
    await expect(trigger).not.toContainText("E2E Key");
    await trigger.click();
    const picker = page.getByRole("dialog", { name: "模型与思考" });
    await expect(picker.getByRole("button", { name: /^思考强度：/ })).toBeVisible();
    if (name === "DeepSeek Chat") {
      await picker.screenshot({ path: test.info().outputPath("mobile-model-menu.png") });
    }
    await picker.getByRole("button", { name: /^模型：/ }).click();
    await expect(picker.getByText("E2E Key", { exact: true })).toBeVisible();
    await picker.getByRole("button", { name, exact: true }).click();
  };
  await select("DeepSeek Chat");
  // A text-only model no longer blocks the composer: 088 transcribes a raw
  // image before send, so the tag and the draft survive the switch.
  await expect(page.getByRole("button", { name: /^模型与思考：DeepSeek Chat/ })).toBeVisible();
  await expect(draftChip).toBeVisible();
  await select("DeepSeek Flash");
  await expect(draftChip).toBeVisible();
  await page.getByRole("button", { name: "发送消息" }).click();
  const timeline = page.getByRole("log", { name: "会话时间线" });
  const sentChip = timeline
    .getByTestId("attachment-chip")
    .getByRole("button", { name: "fixture.png", exact: true });
  await expect(sentChip).toBeVisible();
  await page.reload();
  // The tag survives the reload and opens the stored bytes: the preview decodes
  // the 1×1 PNG, so the image itself is still served after a refresh.
  await expect(sentChip).toBeVisible();
  await sentChip.click();
  const preview = page.getByRole("dialog", { name: "附件预览：fixture.png" });
  await expect(preview).toBeVisible();
  const screenshot = preview.getByRole("img", { name: "fixture.png" });
  await expect(screenshot).toBeVisible();
  await expect
    .poll(() => screenshot.evaluate((element) => (element as HTMLImageElement).naturalWidth))
    .toBe(1);
});

test("M1 runs a real turn, approves a patch, restores after refresh, switches model and cancels", async ({
  page,
  request,
}) => {
  await expect
    .poll(
      async () => {
        const response = await request.get("/api/bootstrap");
        const body = (await response.json()) as { initialized?: boolean };
        return body.initialized;
      },
      { timeout: 30_000 },
    )
    .toBe(true);

  await page.setViewportSize({ width: 1440, height: 900 });
  const projectDir = mkdtempSync(path.join(tmpdir(), "larness-m1-e2e-"));
  const noteFile = path.join(projectDir, "note.txt");
  let projectName = path.basename(projectDir);
  writeFileSync(noteFile, "seed\n");
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await registerPasskey(page);

    const resources = await showResourceWorkspace(page);
    // No project is selected yet, so there is no repository and no Git tab.
    const workspaceTabs = resources.getByRole("tablist", { name: "工作空间视图" });
    await expect(workspaceTabs.getByRole("tab", { name: "Git" })).toHaveCount(0);
    await expect(resources.locator("[data-file-tree-scroll]")).toBeVisible();

    await page.getByRole("main").getByRole("button", { name: "折叠项目资源" }).click();
    await expect(resources).toBeHidden();
    await page.getByRole("main").getByRole("button", { name: "展开项目资源" }).click();
    await expect(resources).toBeVisible();

    await page.getByRole("button", { name: "添加项目" }).click();
    const projectDialog = page.getByRole("dialog");
    await projectDialog.getByLabel("项目目录").fill(projectDir);
    await projectDialog.getByRole("button", { name: "添加项目" }).click();
    await expect(page.getByText(projectName).first()).toBeVisible({ timeout: 10_000 });

    await page.getByText(projectName).first().click({ button: "right" });
    await expect(page.getByRole("menu")).toBeVisible();
    await page.getByRole("menuitem", { name: "重命名项目" }).click();
    const projectRename = page.getByRole("dialog");
    await projectRename.getByLabel("项目名称").fill("E2E Renamed Project");
    await projectRename.getByRole("button", { name: "保存" }).click();
    await expect(page.getByText("E2E Renamed Project").first()).toBeVisible({ timeout: 10_000 });
    projectName = "E2E Renamed Project";

    await page.getByRole("button", { name: `在 ${projectName} 中新建会话` }).click();
    const composer = page.getByLabel("对话输入");
    await expect(composer).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("草稿")).toHaveCount(1);
    await page.getByRole("button", { name: "新建对话", exact: true }).click();
    await expect(page.getByText("草稿")).toHaveCount(1);

    await composer.fill("list");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("项目文件已列出。")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("我先看一下。")).toHaveCount(0);
    await page.getByRole("button", { name: /执行过程 · 已完成 · .*1 次调用/ }).click();
    await expect(page.getByText("我先看一下。")).toBeVisible();
    await page.getByRole("button", { name: /执行过程 · 已完成 · .*1 次调用/ }).click();
    await expect(page.getByRole("heading", { name: "list" })).toBeVisible();
    await expect(page.getByText("草稿")).toHaveCount(0);

    const sidebar = page.getByLabel("项目与会话导航");
    await sidebar
      .getByRole("button", { name: "list", exact: true })
      .first()
      .click({ button: "right" });
    await expect(page.getByRole("menu")).toBeVisible();
    await page.getByRole("menuitem", { name: "重命名会话" }).click();
    const sessionRename = page.getByRole("dialog");
    await sessionRename.getByLabel("会话标题").fill("Renamed chat");
    await sessionRename.getByRole("button", { name: "保存" }).click();
    await expect(sidebar.getByText("Renamed chat").first()).toBeVisible({ timeout: 10_000 });

    await chooseApprovalPolicy(page, /严格审批/);
    await expectApprovalPolicy(page, "严格审批");
    await page.reload();
    await expect(page.getByTestId("composer-policy-summary")).toHaveText("审批策略：严格审批", {
      timeout: 15_000,
    });

    await composer.fill("approve");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByRole("region", { name: "待处理审批" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "批准执行" }).click();
    await expect(page.getByText("补丁已应用。")).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(() => readFileSync(noteFile, "utf8"), { timeout: 10_000 })
      .toContain("approved");

    const fileCard = page.getByRole("button", { name: "查看文件 · note.txt", exact: true });
    await fileCard.click();
    await expect(page.getByRole("textbox", { name: "文件内容", exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await hideResourceWorkspace(page);
    await fileCard.click();
    await expect(page.getByRole("button", { name: "关闭 note.txt", exact: true })).toHaveCount(1);
    expect(readFileSync(noteFile, "utf8")).toBe("seed\napproved\n");
    await hideResourceWorkspace(page);

    await page.reload();
    await expect(page.getByTestId("workspace-home")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("补丁已应用。")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "批准执行" })).toHaveCount(0);
    // The usage row is gone from the composer, but the recorded statistics
    // remain queryable for the future stats dashboard.
    await expect(page.getByRole("progressbar", { name: "上下文用量" })).toHaveCount(0);
    await expect(page.getByRole("status", { name: "会话用量" })).toHaveCount(0);
    const recordedUsage = await page.evaluate(async () => {
      const sessions = (await (await fetch("/api/sessions")).json()) as {
        sessions: Array<{ id: string; title: string }>;
      };
      const session = sessions.sessions.find((item) => item.title === "Renamed chat");
      if (!session) throw new Error("missing renamed session");
      const response = await fetch(`/api/sessions/${session.id}/usage`);
      if (!response.ok) throw new Error(`usage failed: ${response.status}`);
      return (await response.json()) as {
        turns: number;
        inputTokens: number;
        totalTokens: number;
      };
    });
    expect(recordedUsage.turns).toBeGreaterThan(0);
    expect(recordedUsage.inputTokens).toBeGreaterThanOrEqual(12_000);
    expect(recordedUsage.totalTokens).toBeGreaterThan(0);

    await page.getByRole("button", { name: /模型与思考：/ }).click();
    const picker = page.getByRole("dialog", { name: "模型与思考" });
    await picker.getByRole("button", { name: /^模型：/ }).click();
    await picker.getByRole("button", { name: "DeepSeek Chat", exact: true }).click();
    await expect(picker).toBeHidden();
    await expect(page.getByRole("button", { name: "模型与思考：DeepSeek Chat" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: "模型与思考：DeepSeek Chat" })).toBeVisible({
      timeout: 15_000,
    });

    await composer.fill("list again");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("项目文件已列出。")).toHaveCount(2, { timeout: 20_000 });

    await composer.fill("cancel");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByRole("button", { name: /执行过程 ·/ }).last()).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "停止执行" }).click({ timeout: 10_000 });
    await expect(page.getByText("已停止当前执行。")).toBeVisible({ timeout: 20_000 });

    const enterModels = async () => {
      await openModelsSettings(page);
      await page.getByRole("button", { name: /E2E Key.*2 个模型/ }).click();
      await expect(page.getByTestId("connection-detail")).toBeVisible();
      return page.getByTestId("connection-detail");
    };
    const returnToWorkspace = async () => {
      await page.getByRole("button", { name: "返回工作空间" }).click();
      await expect(page.getByTestId("workspace-home")).toBeVisible();
    };

    let detail = await enterModels();
    const defaultModel = detail.getByRole("button", { name: "DeepSeek Flash", exact: true });
    const defaultStar = detail.getByLabel("新会话默认模型");
    await defaultModel.click();
    const actions = detail.getByRole("group", { name: "DeepSeek Flash 操作" });
    await expect(actions).toBeVisible();
    await actions.getByRole("button", { name: "详情", exact: true }).click();
    const details = page.getByRole("dialog", { name: "模型能力" });
    await expect(details).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(details).toBeHidden();
    await actions.getByRole("button", { name: "设为默认" }).click();
    await expect(defaultStar).toBeVisible();
    await returnToWorkspace();

    const modelControl = page.getByRole("button", { name: /^模型与思考：/ });
    await expect(modelControl).toHaveAccessibleName(/DeepSeek Chat/);
    await page.getByRole("button", { name: "新建对话", exact: true }).click();
    await expect(page.getByText("草稿")).toHaveCount(1);
    await expect(modelControl).toHaveAccessibleName(/DeepSeek Flash/);
    await sidebar.getByRole("button", { name: "Renamed chat", exact: true }).first().click();
    await expect(modelControl).toHaveAccessibleName(/DeepSeek Chat/);
    await expect(page.getByText("草稿")).toHaveCount(0);

    detail = await enterModels();
    const showFlash = detail.getByRole("switch", { name: "DeepSeek Flash 在会话中显示" });
    await showFlash.click();
    await expect(showFlash).toHaveAttribute("aria-checked", "false");
    await expect(defaultStar).toHaveCount(0);
    const flashRowButton = detail.getByRole("button", { name: "DeepSeek Flash", exact: true });
    if ((await detail.getByRole("group", { name: "DeepSeek Flash 操作" }).count()) === 0) {
      await flashRowButton.click();
    }
    const hiddenActions = detail.getByRole("group", { name: "DeepSeek Flash 操作" });
    await expect(hiddenActions.getByRole("button", { name: "设为默认" })).toBeDisabled();
    await returnToWorkspace();

    await page.getByRole("button", { name: "新建对话", exact: true }).click();
    await expect(modelControl).toHaveAccessibleName(/DeepSeek Chat/);
    await sidebar.getByRole("button", { name: "Renamed chat", exact: true }).first().click();

    detail = await enterModels();
    const restoredSwitch = detail.getByRole("switch", { name: "DeepSeek Flash 在会话中显示" });
    await restoredSwitch.click();
    await expect(restoredSwitch).toHaveAttribute("aria-checked", "true");
    await expect(detail.getByLabel("新会话默认模型")).toHaveCount(0);
    const flashRow = detail.getByRole("button", { name: "DeepSeek Flash", exact: true });
    await flashRow.focus();
    await page.keyboard.press("Enter");
    const visibleActions = detail.getByRole("group", { name: "DeepSeek Flash 操作" });
    await expect(visibleActions.getByRole("button", { name: "设为默认" })).toBeEnabled();
    await flashRow.click();
    await expect(visibleActions).toBeHidden();
    await returnToWorkspace();

    await openModelsSettings(page);
    await page.getByRole("button", { name: "添加连接" }).click();
    const add = page.getByTestId("add-connection-page");
    await add.getByLabel("连接名称").fill("E2E secret");
    await add.getByLabel("API Key").fill("sk-e2e-secret-value");
    await add.getByRole("button", { name: "保存连接" }).click();
    const newDetail = page.getByTestId("connection-detail");
    await expect(newDetail).toBeVisible();
    await expect(newDetail.getByRole("heading", { level: 2, name: "E2E secret" })).toBeVisible();
    await expect(page.getByText("sk-e2e-secret-value")).toHaveCount(0);
    await expect(page).not.toHaveURL(/sk-e2e-secret-value/);
    await newDetail.getByRole("button", { name: "更换凭据" }).click();
    const replace = page.getByRole("dialog", { name: "更换凭据" });
    await expect(replace.getByText(/•+/)).toBeVisible();
    await expect(replace.getByLabel("新 API Key")).toHaveValue("");
    await expect(replace.getByText("sk-e2e-secret-value")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(replace).toBeHidden();
    await expect(newDetail).toBeVisible();

    expect(pageErrors).toEqual([]);
  } finally {
    rmSync(projectDir, { recursive: true, force: true });
  }
});
