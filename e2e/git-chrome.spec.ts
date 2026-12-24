import { expect, type Page, test } from "@playwright/test";

async function openGit(page: Page) {
  await page.goto("/");
  const aside = page.getByLabel("项目资源", { exact: true });
  await aside
    .getByRole("tablist", { name: "工作空间视图" })
    .getByRole("tab", { name: "Git" })
    .click();
  return aside;
}

test.describe("WP-8 Git changes workspace", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("shows two segments, both change groups and a single-line commit bar fixed under the list", async ({
    page,
  }) => {
    const aside = await openGit(page);
    const tabs = aside.getByRole("tablist", { name: "Git 视图" });
    await expect(tabs.getByRole("tab")).toHaveCount(2);
    await expect(tabs.getByRole("tab", { name: "更改" })).toHaveAttribute("aria-selected", "true");
    await expect(tabs.getByRole("tab", { name: "暂存区" })).toHaveCount(0);
    await expect(tabs.getByRole("tab", { name: "历史" })).toBeVisible();

    const summaries = aside.locator(".res321-git-group-summary");
    await expect(summaries).toHaveCount(2);
    await expect(summaries.nth(0)).toContainText("已暂存");
    await expect(summaries.nth(0)).toContainText("2");
    await expect(summaries.nth(1)).toContainText("未暂存");
    await expect(summaries.nth(1)).toContainText("3");
    await expect(aside.locator(".res321-git-scroll")).toContainText("events.ts");
    await expect(aside.locator(".res321-git-scroll")).toContainText("Composer.tsx");

    const input = aside.getByLabel("提交信息");
    await expect(input).toBeVisible();
    await expect(input).toHaveAttribute("rows", "1");
    const button = aside.getByRole("button", { name: "提交已暂存 (2)", exact: true });
    await expect(button).toBeVisible();
    await expect(button).toBeDisabled();
    await input.fill("demo commit");
    await expect(button).toBeEnabled();

    // Scrolling the list never moves the commit bar out of the pane bottom.
    const commit = aside.locator(".res321-git-commit");
    const before = await commit.boundingBox();
    await aside.locator(".res321-git-scroll").evaluate((element) => {
      element.scrollTop = 120;
    });
    const after = await commit.boundingBox();
    expect(after?.y).toBeCloseTo(before?.y ?? -1, 0);
    const scrollBox = await aside.locator(".res321-git-scroll").boundingBox();
    expect((scrollBox?.y ?? 0) + (scrollBox?.height ?? 0)).toBeLessThanOrEqual((after?.y ?? 0) + 1);

    // A long branch still leaves the header with a single line and no overflow.
    const header = aside.locator(".res321-head");
    const separator = page.getByRole("separator", { name: "调整对话与工作空间宽度" });
    await separator.focus();
    for (let index = 0; index < 40; index += 1) await page.keyboard.press("ArrowRight");
    await expect(aside).toHaveAttribute("data-resource-layout", "split");
    const overflow = await header.evaluate((element) => [element.scrollWidth, element.clientWidth]);
    expect(overflow[0]).toBeLessThanOrEqual(overflow[1] + 1);
    await expect(aside.locator(".res321-git-branchbar-header")).toContainText("↓0 ↑0");
    await expect(aside.locator(".res321-git-branchbar-header")).toContainText("feat/agent-runtime");
    await expect(tabs.getByRole("tab")).toHaveCount(2);
  });

  test("keeps both groups and the compact commit bar on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    await aside
      .getByRole("navigation", { name: "工作空间资源" })
      .getByRole("tab", { name: "Git" })
      .click();
    const tabs = aside.getByRole("tablist", { name: "Git 视图" });
    await expect(tabs.getByRole("tab")).toHaveCount(2);
    await expect(tabs.getByRole("tab", { name: "暂存区" })).toHaveCount(0);
    await expect(aside.locator(".res321-git-group-summary")).toHaveCount(2);
    await expect(aside.getByLabel("提交信息")).toHaveAttribute("rows", "1");
    await expect(aside.getByRole("button", { name: "提交已暂存 (2)", exact: true })).toBeVisible();
    await expect(aside.locator(".res321-git-branchbar-mobile .res321-git-sync-chip")).toContainText(
      "↓0 ↑0",
    );
    const scroll = aside.locator(".res321-git-scroll");
    await expect(scroll).toBeVisible();
    const scrollBox = await scroll.boundingBox();
    const commitBox = await aside.locator(".res321-git-commit").boundingBox();
    expect((scrollBox?.y ?? 0) + (scrollBox?.height ?? 0)).toBeLessThanOrEqual(
      (commitBox?.y ?? 0) + 1,
    );
    await expect(scroll).toContainText("Composer.tsx");
  });
});
