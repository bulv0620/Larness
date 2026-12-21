import { expect, type Page } from "@playwright/test";

/**
 * Navigates from the workspace to Settings → Appearance, selects a theme via
 * the real settings page and returns to the same workspace presentation.
 */
export async function setThemeThroughSettings(
  page: Page,
  theme: "浅色" | "深色" | "跟随系统",
): Promise<void> {
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await expect(page.getByTestId("manage-shell")).toBeVisible();
  const side = page.getByTestId("manage-side");
  await side.getByRole("button", { name: "外观", exact: true }).click();
  await expect(page.getByTestId("appearance-page")).toBeVisible();
  await page.getByRole("radio", { name: theme, exact: true }).click();
  if (theme === "深色") {
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  } else if (theme === "浅色") {
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  }
  await side.getByRole("button", { name: "返回工作空间" }).click();
  await expect(page.getByTestId("workspace-home")).toBeVisible();
  await expect(page.getByTestId("manage-shell")).toHaveCount(0);
}
