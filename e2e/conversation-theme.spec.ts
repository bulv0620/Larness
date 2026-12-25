import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { setThemeThroughSettings } from "./theme";

test("keeps the autonomous confirmation readable on hover and keyboard focus", async ({ page }) => {
  await page.goto("/");
  for (const theme of ["浅色", "深色"] as const) {
    await setThemeThroughSettings(page, theme);
    await page.getByRole("button", { name: "消息选项" }).click();
    const options = page.getByRole("dialog", { name: "消息选项" });
    await options.getByRole("button", { name: "审批策略：标准审批" }).click();
    await options.getByRole("menuitemradio", { name: /完全自主/ }).click();

    const dialog = page.getByRole("alertdialog", { name: "启用完全自主？" });
    const confirm = dialog.getByRole("button", { name: "确认启用" });
    await expect(confirm).toBeVisible();
    const background = await confirm.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    const dangerInk = await page.evaluate(() => {
      const sample = document.createElement("span");
      sample.style.backgroundColor = "var(--ds-danger-ink)";
      document.body.append(sample);
      const color = getComputedStyle(sample).backgroundColor;
      sample.remove();
      return color;
    });
    await confirm.hover();
    await expect(confirm).toHaveCSS("filter", "brightness(0.95)");
    await expect(confirm).toHaveCSS("background-color", background);
    await expect(confirm).toHaveCSS("color", dangerInk);

    await dialog.getByRole("heading").hover();
    await dialog.getByRole("button", { name: "取消" }).press("Tab");
    await expect(confirm).toBeFocused();
    await expect(confirm).toHaveCSS("background-color", background);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("conversation actions follow the outer light/dark theme without expanding the compact layout", async ({
  page,
}) => {
  await page.goto("/");
  const panel = page.getByRole("region", { name: "待处理审批" });
  await expect(panel).toBeVisible();
  for (const theme of ["浅色", "深色"] as const) {
    await setThemeThroughSettings(page, theme);
    const actionPrimary = await page.evaluate(() => {
      const sample = document.createElement("span");
      sample.style.backgroundColor = "var(--ds-action-primary)";
      document.body.append(sample);
      const color = getComputedStyle(sample).backgroundColor;
      sample.remove();
      return color;
    });
    await expect(panel.getByRole("button", { name: "批准部署" })).toHaveCSS(
      "background-color",
      actionPrimary,
    );
    const input = page.getByLabel("对话输入");
    const approvalBox = await panel.boundingBox();
    const inputBox = await input.boundingBox();
    expect(
      approvalBox && inputBox && approvalBox.y + approvalBox.height <= inputBox.y,
    ).toBeTruthy();
    await expect(page.getByLabel("项目窗口", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("tablist", { name: "工作空间视图" })).toBeVisible();
    await page.screenshot({
      path: path.join(tmpdir(), `larness-m2-16-${theme === "浅色" ? "light" : "dark"}.png`),
    });
  }
  await panel.getByRole("button", { name: "批准部署" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByText("部署成功", { exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(tmpdir(), "larness-ui-f8-completed.png") });
  await page.getByLabel("对话输入").fill("保留当前对话结构");
  const expected = await page.evaluate(() => {
    const sample = document.createElement("span");
    sample.style.backgroundColor = "var(--ds-accent)";
    document.body.append(sample);
    const color = getComputedStyle(sample).backgroundColor;
    sample.remove();
    return color;
  });
  const sendButton = page.getByRole("button", { name: "发送消息" });
  await expect(sendButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect
    .poll(() =>
      sendButton.evaluate((element) => getComputedStyle(element, "::before").backgroundColor),
    )
    .toBe(expected);
  await expect(page.getByText(/正在执行，可先编辑|工作区上下文/)).toHaveCount(0);
  await page.getByRole("button", { name: "发送消息" }).click();
  await expect(page.getByRole("button", { name: "停止执行" })).toBeVisible();
  const process = page.getByRole("button", { name: /执行过程/ }).last();
  await expect(process).toBeVisible();
  await process.click();
  await expect(page.getByRole("list", { name: /计划 ·/ }).last()).toBeVisible();
  await page.getByRole("button", { name: "停止执行" }).click();
  await expect(page.getByRole("button", { name: "发送消息" })).toBeVisible();
  for (const width of [736, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
  await page.screenshot({ path: path.join(tmpdir(), "larness-m2-16-mobile.png") });
});

test("user prompts use the light accent band while replies stay plain markdown", async ({
  page,
}) => {
  await page.goto("/");
  const bubble = page.getByTestId("final-answer-bubble");
  await expect(bubble).toHaveCount(0);
  await page.getByRole("button", { name: "批准部署" }).click();
  await expect(bubble).toContainText("已批准部署");
  await expect(bubble.getByText("部署成功", { exact: true })).toHaveCount(0);
  await expect(bubble.getByRole("button", { name: "复制答复" })).toHaveCount(0);
  await expect(bubble.getByRole("time")).toHaveCount(0);
  await page.getByRole("button", { name: /执行过程/ }).click();
  await expect(page.getByText(/我先检查项目结构/)).toBeVisible();
  await expect(bubble.getByText(/我先检查项目结构/)).toHaveCount(0);
  const userBand = page.locator(".ws321-msg-user").first();
  await expect(userBand).toBeVisible();
  await expect(userBand).toHaveCSS("border-top-left-radius", "14px");
  await expect(userBand).not.toHaveCSS("width", "100%");
  for (const theme of ["浅色", "深色"] as const) {
    await setThemeThroughSettings(page, theme);
    const token = await page.evaluate(() => {
      const sample = document.createElement("span");
      sample.style.backgroundColor =
        "color-mix(in srgb, var(--ds-accent-soft) 52%, var(--ds-bg-content))";
      document.body.append(sample);
      const color = getComputedStyle(sample).backgroundColor;
      sample.remove();
      return color;
    });
    await expect(userBand).toHaveCSS("background-color", token);
    await expect(bubble).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(bubble).toHaveCSS("border-top-width", "0px");
  }
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(bubble).toBeVisible();
  const box = await bubble.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 320).toBeTruthy();
});
