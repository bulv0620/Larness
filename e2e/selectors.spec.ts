import { expect, type Locator, type Page, test } from "@playwright/test";

async function expectBounds(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no bounding box");
  return box;
}

async function stableBounds(locator: Locator) {
  let previous = "";
  await expect
    .poll(
      async () => {
        const box = await locator.boundingBox();
        const key = box
          ? [box.x, box.y, box.width, box.height].map((value) => Math.round(value)).join(",")
          : "null";
        const stable = box !== null && key === previous;
        previous = key;
        return stable;
      },
      { intervals: [30], timeout: 2000 },
    )
    .toBe(true);
  return expectBounds(locator);
}

async function expectDesktopPopoverBounds(locator: Locator) {
  await expect
    .poll(async () => {
      const box = await locator.boundingBox();
      return (
        box !== null &&
        box.x >= 8 &&
        box.y >= 8 &&
        box.x + box.width <= 1432 + 0.5 &&
        box.y + box.height <= 900 - 8 + 0.5
      );
    })
    .toBe(true);
  return expectBounds(locator);
}

async function openCenteredNewChat(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "新建对话", exact: true }).click();
  await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "center");
  await expect(page.getByRole("heading", { level: 1, name: "今天想做什么？" })).toBeVisible();
}

test.describe("VA-2 desktop selectors", () => {
  test("anchors project and model popovers with clear selected rows", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCenteredNewChat(page);

    const projectTrigger = page.getByRole("button", { name: "目标项目：larness-web" });
    const projectBox = await stableBounds(projectTrigger);
    await projectTrigger.click();
    const projectMenu = page.getByRole("menu").filter({ hasText: "目标项目" });
    await expect(projectMenu).toBeVisible();
    const projectMenuBox = await expectDesktopPopoverBounds(projectMenu);
    expect(projectMenuBox.width).toBeGreaterThanOrEqual(223);
    expect(projectMenuBox.width).toBeLessThanOrEqual(225);
    expect(projectMenuBox.y + projectMenuBox.height).toBeLessThanOrEqual(projectBox.y - 7);
    const selectedProject = projectMenu.getByRole("menuitem", { name: "larness-web" });
    await expect(selectedProject).toHaveAttribute("data-selected", "true");
    await expect(selectedProject).toHaveAttribute("aria-current", "true");
    await expect(selectedProject).toHaveCSS("background-color", "rgb(229, 236, 252)");
    const projectRowBox = await expectBounds(selectedProject);
    expect(projectRowBox.height).toBeGreaterThanOrEqual(45);
    await expect(projectMenu.getByRole("menuitem", { name: "docs-site" })).toBeVisible();
    await expect(projectMenu.getByText("2 个会话")).toBeVisible();
    await expect(projectMenu.getByText("1 个会话")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(projectMenu).toHaveCount(0);
    await expect(projectTrigger).toBeFocused();

    const modelTrigger = page.getByRole("button", { name: /^模型与思考：/ });
    const modelTriggerBox = await stableBounds(modelTrigger);
    await modelTrigger.click();
    const modelDialog = page.getByRole("dialog", { name: "模型与思考" });
    await expect(modelDialog).toBeVisible();
    const modelDialogBox = await expectDesktopPopoverBounds(modelDialog);
    expect(modelDialogBox.y).toBeGreaterThanOrEqual(modelTriggerBox.y + modelTriggerBox.height + 7);
    expect(modelDialogBox.width).toBeGreaterThanOrEqual(367);
    expect(modelDialogBox.width).toBeLessThanOrEqual(369);
    expect(modelDialogBox.x).toBeGreaterThanOrEqual(8);
    expect(modelDialogBox.x + modelDialogBox.width).toBeLessThanOrEqual(1432 + 0.5);
    await expect(modelDialog.getByRole("button", { name: "模型：DeepSeek V3.2" })).toBeFocused();
    await modelDialog.getByRole("button", { name: "模型：DeepSeek V3.2" }).click();
    const selectedModel = modelDialog.getByRole("button", { name: "DeepSeek V3.2" });
    await expect(selectedModel).toHaveAttribute("aria-pressed", "true");
    await expect(selectedModel).toHaveCSS("background-color", "rgb(229, 236, 252)");
    const modelRowBox = await expectBounds(selectedModel);
    expect(modelRowBox.height).toBeGreaterThanOrEqual(45);
    await expect(modelDialog.getByText("DeepSeek Key")).toBeVisible();
    await expect(modelDialog.getByText("128K 上下文 · DeepSeek").first()).toBeVisible();
    await modelDialog.getByRole("button", { name: "返回" }).click();
    await expect(modelDialog.getByRole("button", { name: "模型：DeepSeek V3.2" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(modelDialog).toHaveCount(0);
    await expect(modelTrigger).toBeFocused();
  });

  test("anchors the message options panel above the composer with a keyboard accessible policy subview", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "消息选项" });
    const triggerBox = await stableBounds(trigger);
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "消息选项" });
    await expect(dialog).toBeVisible();
    const dialogBox = await expectDesktopPopoverBounds(dialog);
    expect(dialogBox.y + dialogBox.height).toBeLessThanOrEqual(triggerBox.y - 7);
    await expect(dialog.getByRole("button", { name: "上传文件" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "联网搜索" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "上传文件" })).toBeFocused();

    await dialog.getByRole("button", { name: "审批策略：标准审批" }).click();
    const policyMenu = dialog.getByRole("menu", { name: "审批策略" });
    await expect(policyMenu).toBeVisible();
    const selectedPolicy = policyMenu.getByRole("menuitemradio", { name: /标准审批/ });
    await expect(selectedPolicy).toHaveAttribute("aria-checked", "true");
    await expect(selectedPolicy).toBeFocused();
    await expect(selectedPolicy).toHaveCSS("background-color", "rgb(229, 236, 252)");
    await expect(selectedPolicy).toContainText("L0/L1 自动，L2 询问");
    const policyRowBox = await expectBounds(selectedPolicy);
    expect(policyRowBox.height).toBeGreaterThanOrEqual(44);
    await expect(policyMenu.getByRole("menuitemradio", { name: /只读/ })).toBeVisible();
    await expect(policyMenu.getByRole("menuitemradio", { name: /完全自主/ })).toContainText(
      "所有工具免人工审批",
    );
    await expect(dialog.getByText(/下一轮生效/)).toHaveCount(0);

    await dialog.getByRole("button", { name: "返回" }).click();
    await expect(dialog.getByRole("button", { name: "审批策略：标准审批" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("flips the model and message options panels above the docked composer inside the viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "bottom");

    const modelTrigger = page.getByRole("button", { name: /^模型与思考：/ });
    const modelTriggerBox = await stableBounds(modelTrigger);
    await modelTrigger.click();
    const modelDialog = page.getByRole("dialog", { name: "模型与思考" });
    await expect(modelDialog).toBeVisible();
    const modelDialogBox = await expectDesktopPopoverBounds(modelDialog);
    expect(modelDialogBox.y + modelDialogBox.height).toBeLessThanOrEqual(modelTriggerBox.y - 7);
    expect(modelDialogBox.y).toBeGreaterThanOrEqual(8);
    expect(modelDialogBox.x).toBeGreaterThanOrEqual(8);
    expect(modelDialogBox.x + modelDialogBox.width).toBeLessThanOrEqual(1432 + 0.5);
    await page.keyboard.press("Escape");

    const optionsTrigger = page.getByRole("button", { name: "消息选项" });
    const optionsTriggerBox = await stableBounds(optionsTrigger);
    await optionsTrigger.click();
    const optionsDialog = page.getByRole("dialog", { name: "消息选项" });
    await expect(optionsDialog).toBeVisible();
    const optionsBox = await expectDesktopPopoverBounds(optionsDialog);
    expect(optionsBox.y + optionsBox.height).toBeLessThanOrEqual(optionsTriggerBox.y - 7);
    expect(optionsBox.x).toBeGreaterThanOrEqual(8);
    expect(optionsBox.x + optionsBox.width).toBeLessThanOrEqual(1432 + 0.5);

    await optionsDialog.getByRole("button", { name: "审批策略：标准审批" }).click();
    await expect(optionsDialog.getByRole("menu", { name: "审批策略" })).toBeVisible();
    await expectDesktopPopoverBounds(optionsDialog);
    await page.keyboard.press("Escape");
    await expect(optionsDialog).toHaveCount(0);
    await expect(optionsTrigger).toBeFocused();
  });

  test("keeps the draft and returns focus when autonomous confirmation is cancelled", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCenteredNewChat(page);
    const input = page.getByRole("textbox", { name: "对话输入" });
    await input.fill("保留草稿");
    const trigger = page.getByRole("button", { name: "消息选项" });
    await trigger.click();
    const options = page.getByRole("dialog", { name: "消息选项" });
    await options.getByRole("button", { name: "审批策略：标准审批" }).click();
    await options.getByRole("menuitemradio", { name: /完全自主/ }).click();
    const dialog = page.getByRole("alertdialog", { name: "启用完全自主？" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("composer-policy-summary")).toHaveText("审批策略：标准审批");
    await expect(trigger).toBeFocused();
    await expect(input).toHaveValue("保留草稿");
  });
});

test.describe("VA-2 mobile selectors", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("uses full-width bottom sheets, preserves secondary focus and returns trigger focus", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCenteredNewChat(page);
    const input = page.getByRole("textbox", { name: "对话输入" });
    await input.fill("移动草稿");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      document.documentElement.style.setProperty("--ds-safe-bottom", "34px");
    });

    const projectTrigger = page.getByRole("button", { name: "目标项目：larness-web" });
    await projectTrigger.click();
    const projectSheet = page.getByRole("dialog", { name: "目标项目" });
    await expect(projectSheet).toBeVisible();
    const projectBox = await expectBounds(projectSheet);
    expect(projectBox.x).toBeCloseTo(0, 0);
    expect(projectBox.width).toBeCloseTo(390, 0);
    expect(projectBox.y + projectBox.height).toBeCloseTo(844, 0);
    await expect(projectSheet).toHaveCSS("border-top-left-radius", "26px");
    await expect(projectSheet).toHaveCSS("border-top-right-radius", "26px");
    await expect(projectSheet).toHaveCSS("padding-bottom", "50px");
    const projectHeading = projectSheet.getByRole("heading", { name: "目标项目" });
    await expect(projectHeading).toHaveCSS("font-size", "17px");
    await expect(projectHeading).toHaveCSS("line-height", "22px");
    const close = projectSheet.getByRole("button", { name: "关闭" });
    const closeBox = await expectBounds(close);
    expect(closeBox.width).toBeGreaterThanOrEqual(44);
    expect(closeBox.height).toBeGreaterThanOrEqual(44);
    const selectedProject = projectSheet.getByRole("menuitem", { name: "larness-web" });
    await expect(selectedProject).toHaveAttribute("data-selected", "true");
    await expect(selectedProject).toBeFocused();
    await expect(selectedProject).toHaveCSS("background-color", "rgb(229, 236, 252)");
    const projectRow = await expectBounds(selectedProject);
    expect(projectRow.height).toBeGreaterThanOrEqual(52 - 0.5);
    await page.keyboard.press("Escape");
    await expect(projectSheet).toHaveCount(0);
    await expect(projectTrigger).toBeFocused();
    await expect(input).toHaveValue("移动草稿");

    await projectTrigger.click();
    const reopenedProject = page.getByRole("dialog", { name: "目标项目" });
    await reopenedProject.getByRole("menuitem", { name: /docs-site/ }).click();
    await expect(reopenedProject).toHaveCount(0);
    await expect(page.getByRole("button", { name: "目标项目：docs-site" })).toBeVisible();
    await expect(input).toBeFocused();
    await page.getByRole("button", { name: "目标项目：docs-site" }).click();
    await page
      .getByRole("dialog", { name: "目标项目" })
      .getByRole("menuitem", { name: "larness-web" })
      .click();
    await expect(page.getByRole("button", { name: "目标项目：larness-web" })).toBeVisible();
    await input.fill("移动草稿");

    const modelTrigger = page.getByRole("button", { name: /^模型与思考：/ });
    await modelTrigger.click();
    const modelSheet = page.getByRole("dialog", { name: "模型与思考" });
    await expect(modelSheet).toBeVisible();
    const modelBox = await expectBounds(modelSheet);
    expect(modelBox.x).toBeCloseTo(0, 0);
    expect(modelBox.width).toBeCloseTo(390, 0);
    expect(modelBox.y + modelBox.height).toBeCloseTo(844, 0);
    await expect(modelSheet).toHaveCSS("border-top-left-radius", "26px");
    expect(modelBox.height).toBeLessThan(800);
    await expect(modelSheet.getByRole("button", { name: "模型：DeepSeek V3.2" })).toBeFocused();
    await modelSheet.getByRole("button", { name: "模型：DeepSeek V3.2" }).click();
    const selectedModel = modelSheet.getByRole("button", { name: "DeepSeek V3.2" });
    await expect(selectedModel).toHaveAttribute("aria-pressed", "true");
    await expect(selectedModel).toBeFocused();
    await expect(selectedModel).toHaveCSS("background-color", "rgb(229, 236, 252)");
    const modelRow = await expectBounds(selectedModel);
    expect(modelRow.height).toBeGreaterThanOrEqual(52 - 0.5);
    await modelSheet.getByRole("button", { name: "返回" }).click();
    await expect(modelSheet.getByRole("button", { name: "模型：DeepSeek V3.2" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(modelSheet).toHaveCount(0);
    await expect(modelTrigger).toBeFocused();
    await expect(input).toHaveValue("移动草稿");

    const optionsTrigger = page.getByRole("button", { name: "消息选项" });
    await optionsTrigger.click();
    const optionsSheet = page.getByRole("dialog", { name: "消息选项" });
    await expect(optionsSheet).toBeVisible();
    const optionsBox = await expectBounds(optionsSheet);
    expect(optionsBox.x).toBeCloseTo(0, 0);
    expect(optionsBox.width).toBeCloseTo(390, 0);
    expect(optionsBox.y + optionsBox.height).toBeCloseTo(844, 0);
    await expect(optionsSheet).toHaveCSS("border-top-left-radius", "26px");
    await expect(optionsSheet).toHaveCSS("padding-bottom", "50px");
    const upload = optionsSheet.getByRole("button", { name: "上传文件" });
    await expect(upload).toBeVisible();
    await expect(upload).toBeFocused();
    expect((await expectBounds(upload)).height).toBeGreaterThanOrEqual(52 - 0.5);
    await optionsSheet.getByRole("button", { name: "审批策略：标准审批" }).click();
    const policyMenu = optionsSheet.getByRole("menu", { name: "审批策略" });
    const selectedPolicy = policyMenu.getByRole("menuitemradio", { name: /标准审批/ });
    await expect(selectedPolicy).toHaveAttribute("aria-checked", "true");
    await expect(selectedPolicy).toBeFocused();
    await expect(selectedPolicy).toHaveCSS("background-color", "rgb(229, 236, 252)");
    const policyRow = await expectBounds(selectedPolicy);
    expect(policyRow.height).toBeGreaterThanOrEqual(52 - 0.5);
    await expect(optionsSheet.getByText(/下一轮生效/)).toHaveCount(0);
    await expect(optionsSheet).toContainText("所有工具免人工审批");

    await optionsSheet.getByRole("menuitemradio", { name: /完全自主/ }).click();
    const confirm = page.getByRole("alertdialog", { name: "启用完全自主？" });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "取消" }).click();
    await expect(confirm).toHaveCount(0);
    await expect(page.getByTestId("composer-policy-summary")).toHaveText("审批策略：标准审批");
    await expect(optionsTrigger).toBeFocused();
    await expect(input).toHaveValue("移动草稿");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  });
});
