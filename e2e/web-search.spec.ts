import { expect, test } from "@playwright/test";

test("keeps web search inside the composer options panel with its disabled state", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByRole("button", { name: "添加上下文" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /联网搜索/ })).toHaveCount(0);

  await page.getByRole("button", { name: "消息选项" }).click();
  const options = page.getByRole("dialog", { name: "消息选项" });
  const search = options.getByRole("switch", { name: "联网搜索" });
  await expect(search).toBeVisible();
  await expect(search).toBeDisabled();
  await expect(search).toHaveAttribute("aria-checked", "false");
  await expect(search).toHaveAccessibleDescription(/未配置/);

  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(page.getByRole("button", { name: "消息选项" })).toBeFocused();
});
