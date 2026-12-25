import { expect, type Locator, type Page, test } from "@playwright/test";

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no bounding box");
  return box;
}

async function openMockFile(page: Page, name: string) {
  const aside = page.getByLabel("项目资源", { exact: true });
  await aside.getByText(name, { exact: true }).dblclick();
  await expect(aside.getByRole("tab", { name, exact: true })).toBeVisible();
}

test.describe("WP-7 file tabs and tree toolbar", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("puts file tabs at the top of the editor and leaves only the tree toolbar", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const aside = page.getByLabel("项目资源", { exact: true });
    await openMockFile(page, "AppShell.tsx");
    await openMockFile(page, "README.md");
    await expect(page.locator(".monaco-editor")).toBeVisible();

    const header = aside.locator(".res321-head");
    const head = aside.locator(".res321-file-editor-head");
    await expect(head).toBeVisible();
    await expect(header.getByRole("tablist", { name: "窗口 Tab" })).toHaveCount(0);
    const tabs = head.getByRole("tablist", { name: "窗口 Tab" });
    await expect(tabs).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "AppShell.tsx", exact: true })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "README.md", exact: true })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "README.md", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    const headBox = await boxOf(head);
    const editorBox = await boxOf(page.locator(".monaco-editor"));
    expect(headBox.y).toBeGreaterThanOrEqual((await boxOf(header)).y + 44);
    expect(headBox.y + headBox.height).toBeLessThanOrEqual(editorBox.y + 1);
    expect(Math.abs(headBox.x - (await boxOf(page.locator(".res321-editor-pane"))).x)).toBeLessThan(
      2,
    );
    const headerOverflow = await header.evaluate((element) => [
      element.scrollWidth,
      element.clientWidth,
    ]);
    expect(headerOverflow[0]).toBeLessThanOrEqual(headerOverflow[1] + 1);

    // Selecting another tab and closing it from the tab row keeps working.
    await tabs.getByRole("tab", { name: "AppShell.tsx", exact: true }).click();
    await expect(tabs.getByRole("tab", { name: "AppShell.tsx", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await head.getByRole("button", { name: "关闭 AppShell.tsx", exact: true }).click();
    await expect(tabs.getByRole("tab", { name: "AppShell.tsx", exact: true })).toHaveCount(0);
    await expect(tabs.getByRole("tab", { name: "README.md", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // The tree top is the toolbar only: no scope caption or selected-path text.
    const treeHead = aside.getByTestId("file-tree-header");
    await expect(treeHead).toBeVisible();
    expect(await treeHead.getByRole("button").count()).toBeGreaterThan(1);
    const treeScroll = aside.locator("[data-file-tree-scroll]");
    const treeHeadWrap = aside.locator(".res321-tree-head");
    const treeHeadBox = await boxOf(treeHead);
    const treeHeadWrapBox = await boxOf(treeHeadWrap);
    const treeScrollBox = await boxOf(treeScroll);
    expect(treeHeadWrapBox.y - treeScrollBox.y).toBeLessThanOrEqual(1);
    expect(treeHeadBox.y - treeHeadWrapBox.y).toBeGreaterThanOrEqual(3);
    await expect(treeHeadWrap).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(aside.getByTestId("file-tree-scope")).toHaveCount(0);
    await expect(aside.getByRole("navigation", { name: "当前路径" })).toHaveCount(0);
    await expect(aside.locator("[data-file-tree-scroll]")).not.toContainText("larness-web");
    await aside.getByText("AppShell.tsx", { exact: true }).click();
    await expect(treeHead).not.toContainText("AppShell.tsx");
  });

  test("keeps many and long file names switchable in a narrow split", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    for (const name of [
      "AppShell.tsx",
      "ThemeProvider.tsx",
      "Composer.tsx",
      "Timeline.tsx",
      "README.md",
    ]) {
      await openMockFile(page, name);
    }
    const aside = page.getByLabel("项目资源", { exact: true });
    const separator = page.getByRole("separator", { name: "调整对话与工作空间宽度" });
    await separator.focus();
    for (let index = 0; index < 30; index += 1) await page.keyboard.press("ArrowRight");
    await expect(aside).toHaveAttribute("data-resource-layout", "split");

    const head = aside.locator(".res321-file-editor-head");
    const tabs = head.getByRole("tablist", { name: "窗口 Tab" });
    const widths = await tabs.evaluate((element) => [element.scrollWidth, element.clientWidth]);
    expect(widths[0]).toBeGreaterThan(widths[1]);
    const left = head.getByRole("button", { name: "向左滚动 Tab" });
    const right = head.getByRole("button", { name: "向右滚动 Tab" });
    await expect(left).toBeVisible();
    await expect(right).toBeVisible();

    // The active long-name tab stays reachable and the strip scrolls to it.
    const last = tabs.getByRole("tab", { name: "README.md", exact: true });
    await last.click();
    await expect(last).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".monaco-editor")).toBeVisible();
    await last.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.getByRole("tab", { name: "Timeline.tsx", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // Arrow navigation moves DOM focus too.
    await expect(tabs.getByRole("tab", { name: "Timeline.tsx", exact: true })).toBeFocused();

    const editor = await boxOf(aside.locator(".res321-editor-pane"));
    const editorBody = await boxOf(aside.locator(".res321-file-editor-body"));
    expect(editorBody.width).toBeCloseTo(editor.width, 0);
    expect(editorBody.height).toBeGreaterThan(700);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    await expect(head.getByRole("button", { name: "保存文件", exact: true })).toHaveCount(0);
    await expect(head.getByRole("tab")).toHaveCount(5);
  });

  test("keeps mobile tree and editor navigation without path rows or desktop tabs", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside).toBeVisible();
    await expect(aside.getByRole("navigation", { name: "当前路径" })).toHaveCount(0);
    await expect(aside.getByTestId("file-tree-scope")).toHaveCount(0);
    await expect(aside.getByRole("toolbar", { name: "文件操作" })).toBeVisible();
    await expect(aside.locator(".res321-file-editor-head")).toHaveCount(0);
    const treeRow = aside.locator(".res321-tree-row").first();
    await expect(treeRow).toHaveCSS("height", "52px");
    await expect(treeRow).toHaveCSS("font-size", "15px");

    await aside.getByText("AppShell.tsx", { exact: true }).dblclick();
    await expect(aside.getByTestId("open-files-strip")).toBeVisible();
    await expect(aside.getByTestId("open-files-strip")).toContainText("AppShell.tsx");
    await expect(aside.locator(".res321-file-editor-head")).toHaveCount(0);
    await expect(aside.getByRole("button", { name: "返回文件" })).toBeVisible();
    await aside.getByRole("button", { name: "返回文件" }).click();
    await expect(aside.getByRole("button", { name: "AppShell.tsx", exact: true })).toBeVisible();
    await expect(aside.getByTestId("open-files-strip")).toBeVisible();
    await expect(aside.getByRole("navigation", { name: "当前路径" })).toHaveCount(0);
    await aside.getByRole("button", { name: "返回对话" }).click();
    await expect(aside).toBeHidden();
  });
});
