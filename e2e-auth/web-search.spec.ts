import { expect, type Page, test } from "@playwright/test";
import { registerPasskey } from "./support";

test.setTimeout(120_000);

async function openWebSearchSettings(page: Page) {
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByTestId("manage-side").getByRole("button", { name: "联网搜索" }).click();
  await expect(page).toHaveURL(/\/\?view=settings&section=web-search$/);
}

async function openConnectionActions(page: Page, label: string) {
  await page.getByRole("button", { name: `${label} 操作` }).click();
  await expect(page.getByRole("menu")).toBeVisible();
}

test("manages real web search keys, quota, active state and settings summary", async ({ page }) => {
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await openWebSearchSettings(page);
  await expect(page.getByRole("heading", { level: 1, name: "联网搜索" })).toBeVisible();
  await expect(page.getByText("还没有搜索 Key")).toBeVisible();
  const toggle = page.getByRole("switch", { name: "启用联网搜索" });
  await expect(toggle).toBeDisabled();

  await page.getByRole("button", { name: "添加搜索 Key" }).click();
  const add = page.getByRole("dialog", { name: "添加搜索 Key" });
  await add.getByLabel("名称").fill("E2E 搜索");
  await add.getByLabel("API Key").fill("sk-e2e-search-secret");
  await add.getByRole("button", { name: "保存" }).click();
  await expect(add).toBeHidden();
  await expect(page.getByText("E2E 搜索", { exact: true })).toBeVisible();
  await expect(page.getByText("••••••", { exact: true })).toBeVisible();
  await expect(page.getByText("当前：E2E 搜索")).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("sk-e2e-search-secret")).toHaveCount(0);
  await expect(page).not.toHaveURL(/sk-e2e-search-secret/);
  const stored = await page.evaluate(() => Object.values(localStorage).join("\n"));
  expect(stored).not.toContain("sk-e2e-search-secret");

  await openConnectionActions(page, "E2E 搜索");
  await page.getByRole("menuitem", { name: "测试连接 E2E 搜索" }).click();
  await expect(page.getByText("「E2E 搜索」连接可用：1 条结果 · 0 ms")).toBeVisible({
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "调整每轮配额" }).click();
  const quota = page.getByRole("dialog", { name: "每轮配额" });
  await quota.getByLabel("每轮搜索次数").fill("3");
  await quota.getByLabel("每轮抓取次数").fill("2");
  await quota.getByRole("button", { name: "结果数" }).click();
  await page.getByRole("menuitemradio", { name: "8 条" }).click();
  await quota.getByRole("button", { name: "保存" }).click();
  await expect(quota).toBeHidden();
  await expect(page.getByText("8 条", { exact: true })).toBeVisible();
  await expect(page.getByText("3 次", { exact: true })).toBeVisible();
  await expect(page.getByText("2 次", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText("E2E 搜索", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("3 次", { exact: true })).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  await openConnectionActions(page, "E2E 搜索");
  await page.getByRole("menuitem", { name: "编辑 E2E 搜索" }).click();
  const edit = page.getByRole("dialog", { name: "编辑搜索 Key" });
  await expect(edit.getByRole("button", { name: "服务商" })).toBeDisabled();
  await expect(edit.getByLabel("API Key")).toHaveValue("");
  await edit.getByLabel("名称").fill("E2E 搜索 已改");
  await edit.getByRole("button", { name: "保存" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByText("E2E 搜索 已改", { exact: true })).toBeVisible();
  await openConnectionActions(page, "E2E 搜索 已改");
  await page.getByRole("menuitem", { name: "测试连接 E2E 搜索 已改" }).click();
  await expect(page.getByText("「E2E 搜索 已改」连接可用：1 条结果 · 0 ms")).toBeVisible({
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "返回工作空间" }).click();
  await expect(page.getByTestId("workspace-home")).toBeVisible();
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=settings$/);
  const root = page.getByTestId("settings-root");
  const summaryRow = root.getByRole("button", { name: /联网搜索/ });
  await expect(summaryRow).toContainText("已配置");
  await summaryRow.click();
  await expect(page.getByText("E2E 搜索 已改", { exact: true })).toBeVisible();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("已停用", { exact: true })).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("当前：E2E 搜索 已改")).toBeVisible();

  await openConnectionActions(page, "E2E 搜索 已改");
  await page.getByRole("menuitem", { name: "删除 E2E 搜索 已改" }).click();
  const confirm = page.getByRole("alertdialog", { name: "删除搜索 Key？" });
  await expect(confirm).toContainText("下一轮失败关闭");
  await confirm.getByRole("button", { name: "取消" }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByText("E2E 搜索 已改", { exact: true })).toBeVisible();

  await openConnectionActions(page, "E2E 搜索 已改");
  await page.getByRole("menuitem", { name: "删除 E2E 搜索 已改" }).click();
  const confirmDelete = page.getByRole("alertdialog", { name: "删除搜索 Key？" });
  await confirmDelete.getByRole("button", { name: "删除" }).click();
  await expect(confirmDelete).toBeHidden();
  await expect(page.getByText("还没有搜索 Key")).toBeVisible();
  await page.reload();
  await expect(page.getByText("还没有搜索 Key")).toBeVisible({ timeout: 15_000 });
  expect(pageErrors).toEqual([]);
});
