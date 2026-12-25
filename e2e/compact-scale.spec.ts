import { expect, type Locator, type Page, test } from "@playwright/test";

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no bounding box");
  return box;
}

async function openExistingConversation(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Larness", { exact: true }).first()).toBeVisible();
  await page.getByText("实现 Agent 工具调用审批", { exact: true }).first().click();
  await expect(page.getByLabel("项目资源", { exact: true })).toBeVisible();
}

test.describe("WP-1 desktop compact scale", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("matches the shared type scale, controls, icons and single-line list rows", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?view=settings");
    const root = page.getByTestId("settings-root");
    await expect(root).toBeVisible();

    const title = page.getByRole("heading", { level: 1, name: "设置" });
    await expect(title).toHaveCSS("font-size", "22px");
    await expect(title).toHaveCSS("line-height", "28px");

    const row = root.locator(".ds-list-row").first();
    expect(Math.round((await boxOf(row)).height)).toBe(48);
    await expect(row.locator(".ds-type-list")).toHaveCSS("font-size", "14px");
    await expect(root.locator(".ds-type-caption").first()).toHaveCSS("font-size", "12px");
    await expect(root.locator(".ds-type-group-label").first()).toHaveCSS("font-size", "12px");

    const side = page.getByTestId("manage-side");
    const sideRow = side.getByRole("button", { name: "外观", exact: true });
    expect(Math.round((await boxOf(sideRow)).height)).toBe(44);
    const sideIcon = sideRow.locator("svg").first();
    expect(Math.round((await boxOf(sideIcon)).width)).toBe(16);
    expect(Math.round((await boxOf(sideIcon)).height)).toBe(16);

    const body = await page.evaluate(() => ({
      fontSize: getComputedStyle(document.body).fontSize,
      zoom: (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom ?? "",
      transform: getComputedStyle(document.body).transform,
    }));
    expect(body.fontSize).toBe("14px");
    expect(body.zoom).toBe("");
    expect(body.transform).toBe("none");

    // Detail title hierarchy and regular button/input heights.
    await page.goto("/?view=appearance");
    await page.goto("/?view=settings&section=appearance");
    const appearanceTitle = page
      .getByTestId("appearance-page")
      .getByRole("heading", { level: 1, name: "外观" });
    await expect(appearanceTitle).toHaveCSS("font-size", "22px");
    await expect(appearanceTitle).toHaveCSS("line-height", "28px");
    const appearanceRow = page.getByTestId("appearance-page").locator(".ds-list-row").first();
    expect(Math.round((await boxOf(appearanceRow)).height)).toBe(48);
  });

  test("tightens workspace header, resource toolbar, buttons and list rows", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openExistingConversation(page);

    await expect(page.locator(".ws321-conv-head")).toHaveCSS("height", "44px");
    const navRow = page.locator(".ws321-row").first();
    expect(Math.round((await boxOf(navRow)).height)).toBe(36);
    await expect(navRow).toHaveCSS("font-size", "14px");
    const navIcon = navRow.locator("svg").first();
    expect(Math.round((await boxOf(navIcon)).width)).toBe(16);
    expect(Math.round((await boxOf(navIcon)).height)).toBe(16);

    const bubble = page.locator(".ws321-msg-user").first();
    if ((await bubble.count()) > 0) await expect(bubble).toHaveCSS("font-size", "15px");
    const ai = page.locator(".ws321-msg-ai").first();
    if ((await ai.count()) > 0) await expect(ai).toHaveCSS("font-size", "15px");
    const collapseIcon = page.locator(".ws321-nav-head .ws321-icon-btn svg").first();
    expect(Math.round((await boxOf(collapseIcon)).width)).toBe(16);
    const thinkLabel = page.locator(".ws321-think-label").first();
    if ((await thinkLabel.count()) > 0) await expect(thinkLabel).toHaveCSS("font-size", "12px");

    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside.locator(".res321-head")).toHaveCSS("height", "44px");
    const primaryTab = aside.getByRole("tab", { name: "文件" });
    expect(Math.round((await boxOf(primaryTab)).height)).toBe(32);
    const treeToolIcon = aside.locator(".res321-tree-tool svg").first();
    expect(Math.round((await boxOf(treeToolIcon)).width)).toBe(16);
    expect(Math.round((await boxOf(treeToolIcon)).height)).toBe(16);
    const treeRow = aside.locator(".res321-tree-row").first();
    expect(Math.round((await boxOf(treeRow)).height)).toBe(28);
    await expect(treeRow).toHaveCSS("font-size", "13px");

    const placeholder = aside.getByText("从文件树打开文件", { exact: true });
    await expect(placeholder).toHaveCSS("font-size", "14px");
    await expect(placeholder).toHaveCSS("font-weight", "400");

    const workspaceTabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await workspaceTabs.getByRole("tab", { name: "Git" }).click();
    const gitPanel = page.getByTestId("resource-panel-git");
    await expect(gitPanel).toBeVisible();
    const gitRow = gitPanel.locator(".res321-git-tree-row").first();
    if ((await gitRow.count()) > 0) {
      expect(Math.round((await boxOf(gitRow)).height)).toBe(28);
      await expect(gitRow).toHaveCSS("font-size", "13px");
    }
    const branchPill = aside.locator(".res321-git-branch-pill").first();
    expect(Math.round((await boxOf(branchPill)).height)).toBe(32);
    await expect(aside.locator(".res321-git-sync-chip").first()).toHaveCSS("font-size", "12px");
    const groupCount = aside.locator(".res321-git-group-count").first();
    if ((await groupCount.count()) > 0) await expect(groupCount).toHaveCSS("font-size", "12px");

    // Code and diff keep their own mono scale.
    const firstChange = gitPanel.locator('button[aria-label^="查看差异"]').first();
    if ((await firstChange.count()) > 0) {
      await firstChange.click();
      await expect(aside.locator(".res321-diff-code").first()).toHaveCSS("font-size", "12.5px");
    }
  });

  test("keeps pending approval card typography on the compact scale", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openExistingConversation(page);
    const card = page.locator(".ws321-pending-card.is-approval").first();
    await expect(card).toBeVisible();
    await expect(card).toHaveCSS("font-size", "13px");
    await expect(card.locator(".ws321-pending-title")).toHaveCSS("font-size", "15px");
    await expect(card.locator(".ws321-pending-title")).toHaveCSS("line-height", "22px");
    await expect(card.locator(".ws321-pending-kicker")).toHaveCSS("font-size", "12px");
    await expect(card.locator(".ws321-approval-command")).toHaveCSS("font-size", "12px");
    await expect(card.locator(".ws321-approval-facts > div").first()).toHaveCSS(
      "font-size",
      "13px",
    );
    await expect(card.locator(".ws321-approval-meta")).toHaveCSS("font-size", "12px");
    await expect(card.locator(".ws321-approval-details")).toHaveCSS("font-size", "12px");
  });

  test("removes persistent next-turn notes from model and policy panels but keeps risk copy", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("button", { name: "新建对话", exact: true }).click();
    await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "center");

    await page.getByRole("button", { name: /^模型与思考：/ }).click();
    const modelDialog = page.getByRole("dialog", { name: "模型与思考" });
    await expect(modelDialog).toBeVisible();
    await expect(modelDialog.getByText(/下一轮生效/)).toHaveCount(0);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "消息选项" }).click();
    const options = page.getByRole("dialog", { name: "消息选项" });
    await expect(options).toBeVisible();
    await expect(options.getByText(/下一轮生效/)).toHaveCount(0);
    await options.getByRole("button", { name: "审批策略：标准审批" }).click();
    const policyMenu = options.getByRole("menu", { name: "审批策略" });
    await expect(policyMenu).toBeVisible();
    await expect(policyMenu.getByText(/下一轮生效/)).toHaveCount(0);
    await policyMenu.getByRole("menuitemradio", { name: /完全自主/ }).click();
    const confirm = page.getByRole("alertdialog", { name: "启用完全自主？" });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("可自行修改或删除文件、执行命令、进行 Git 推送");
    await expect(confirm).toContainText("可访问项目外文件和网络");
    await expect(confirm).toContainText("完全自主");
    await expect(confirm.getByRole("button", { name: "取消" })).toHaveCSS("height", "32px");
    await confirm.getByRole("button", { name: "取消" }).click();
    await page.keyboard.press("Escape");
  });
});

test.describe("WP-1 mobile touch and readable input", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("keeps readable 15px input text and 44px touch targets while tightening desktop only", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("composer-dock")).toBeVisible();
    const input = page.getByRole("textbox", { name: "对话输入" });
    await expect(input).toBeVisible();
    await expect(input).toHaveCSS("font-size", "15px");
    const plus = page.getByRole("button", { name: "消息选项" });
    expect((await boxOf(plus)).height).toBeGreaterThanOrEqual(44);
    await plus.click();
    const options = page.getByRole("dialog", { name: "消息选项" });
    await expect(options.getByRole("button", { name: "上传文件" })).toBeVisible();
    const upload = await boxOf(options.getByRole("button", { name: "上传文件" }));
    expect(upload.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Escape");
    const send = page.getByRole("button", { name: "发送消息" });
    const sendBox = await boxOf(send);
    expect(sendBox.width).toBeGreaterThanOrEqual(44);
    expect(sendBox.height).toBeGreaterThanOrEqual(44);

    await page.goto("/?view=settings");
    const row = page.getByTestId("settings-root").locator(".ds-list-row").first();
    expect((await boxOf(row)).height).toBeGreaterThanOrEqual(44);
    const title = page.getByRole("heading", { level: 1, name: "设置" });
    await expect(title).toHaveCSS("font-size", "32px");
    await expect(title).toHaveCSS("line-height", "38px");
  });
});
