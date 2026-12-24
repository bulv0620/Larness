import { expect, type Locator, test } from "@playwright/test";

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no bounding box");
  return box;
}

test.describe("WP-6 workspace chrome", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("keeps one workspace width entry in the resource header and no project chevrons", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByText("Larness", { exact: true }).first()).toBeVisible();

    const fullWidth = page.getByRole("button", { name: "工作空间全宽" });
    await expect(fullWidth).toHaveCount(1);
    const resources = page.getByLabel("项目资源", { exact: true });
    await expect(resources.getByRole("button", { name: "工作空间全宽" })).toBeVisible();
    await expect(
      page.locator("[data-conversation-surface]").getByRole("button", {
        name: /工作空间全宽|返回分栏/,
      }),
    ).toHaveCount(0);
    await expect(page.locator(".ws321-project-chev")).toHaveCount(0);

    // The project row is still a toggle, by pointer and by keyboard.
    const project = page.getByRole("button", { name: "larness-web", exact: true });
    await expect(project).toHaveAttribute("aria-expanded", "true");
    await project.focus();
    await page.keyboard.press("Enter");
    await expect(project).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press(" ");
    await expect(project).toHaveAttribute("aria-expanded", "true");

    // Expanding the workspace hides the conversation; only the resource
    // header then carries the return-to-split control.
    await fullWidth.click();
    await expect(resources.getByRole("button", { name: "返回分栏" })).toBeVisible();
    await expect(page.getByRole("button", { name: "返回分栏" })).toHaveCount(1);
    await expect(page.getByTestId("composer-dock")).toBeHidden();
    await resources.getByRole("button", { name: "返回分栏" }).click();
    await expect(page.getByRole("button", { name: "工作空间全宽" })).toHaveCount(1);
    await expect(page.getByTestId("composer-dock")).toBeVisible();
  });

  test("centers the settings column inside the right pane while text stays left aligned", async ({
    page,
  }) => {
    for (const width of [1440, 1280, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/?view=settings");
      const root = page.getByTestId("settings-root");
      await expect(root).toBeVisible();
      const main = await boxOf(page.getByTestId("manage-main"));
      const content = await boxOf(root);
      const leftGap = content.x - main.x;
      const rightGap = main.x + main.width - (content.x + content.width);
      expect(Math.abs(leftGap - rightGap), `${width} centered settings column`).toBeLessThanOrEqual(
        1.5,
      );
      expect(content.width, `${width} settings column max width`).toBeLessThanOrEqual(800);
      const padded = 32;

      const title = root.getByRole("heading", { level: 1, name: "设置" });
      const titleBox = await boxOf(title);
      const rowBox = await boxOf(root.locator(".ds-list-row").first());
      // Content internal alignment remains start-aligned: the column heading
      // and the rows begin at the inner padding, not at the centered edge.
      expect(titleBox.x).toBeLessThan(content.x + content.width / 2);
      expect(Math.abs(titleBox.x - (content.x + padded))).toBeLessThanOrEqual(1);
      expect(Math.abs(rowBox.x - (content.x + padded))).toBeLessThanOrEqual(1);
    }
  });

  test("keeps the mobile workspace free of the desktop-only width entry", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("composer-dock")).toBeVisible();
    await expect(page.getByRole("button", { name: /工作空间全宽|返回分栏/ })).toHaveCount(0);
    await expect(page.locator(".ws321-project-chev")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  });
});
