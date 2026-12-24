import { expect, test } from "@playwright/test";

test.describe("WP-9 mobile workspace bottom spacing", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("removes the extra bottom band on all five workspaces without covering the tab bar", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    const nav = aside.getByRole("navigation", { name: "工作空间资源" });

    // A simulated safe-area inset is still honoured by both the tab bar and the
    // section's bottom reservation (no hard-coded safe area).
    await page.evaluate(() =>
      document.documentElement.style.setProperty("--ds-safe-bottom", "24px"),
    );
    await page.waitForTimeout(50);
    const safe = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>('[data-testid="resource-panel-files"]');
      const bar = document.querySelector(".res321-mobile-tabbar")?.getBoundingClientRect();
      return {
        padding: panel ? Number.parseFloat(getComputedStyle(panel).paddingBottom) : -1,
        barTop: bar?.top ?? -1,
        panelBottom: panel?.getBoundingClientRect().bottom ?? -1,
      };
    });
    expect(safe.padding).toBeCloseTo(66 + 24, 0);
    expect(safe.panelBottom - safe.padding).toBeCloseTo(safe.barTop, 0);
    await page.evaluate(() => document.documentElement.style.removeProperty("--ds-safe-bottom"));
    await page.waitForTimeout(50);

    const metrics = async (id: string) =>
      page.evaluate((tab) => {
        const section = document.querySelector(`[data-testid="resource-panel-${tab}"]`);
        const tabbar = document.querySelector(".res321-mobile-tabbar");
        if (!section || !tabbar) throw new Error("missing mobile workspace chrome");
        const panel = section.getBoundingClientRect();
        const bar = tabbar.getBoundingClientRect();
        const padding = Number.parseFloat(getComputedStyle(section).paddingBottom);
        return {
          padding,
          tabbarTop: bar.top,
          tabbarHeight: bar.height,
          bottomInset: window.innerHeight - bar.bottom,
          contentBottom: panel.bottom - padding,
          panelBottom: panel.bottom,
          viewport: window.innerHeight,
        };
      }, id);

    for (const [label, id] of [
      ["文件", "files"],
      ["Git", "git"],
      ["终端", "terminal"],
      ["预览", "preview"],
      ["服务", "services"],
    ] as const) {
      await nav.getByRole("tab", { name: label }).click();
      await expect(aside).toHaveAttribute("data-resource-tab", id);
      const value = await metrics(id);
      // The reserved bottom is exactly the floating tab bar and its bottom gap:
      // no extra 28px band below the content on any workspace page.
      expect(value.padding, `${id} panel bottom padding`).toBeCloseTo(
        value.tabbarHeight + value.bottomInset,
        1,
      );
      expect(value.contentBottom, `${id} content ends at the tab bar top`).toBeCloseTo(
        value.tabbarTop,
        0,
      );
      expect(value.padding, `${id} no extra bottom band`).toBeLessThanOrEqual(66.5);
    }

    // The last file row is reachable and clickable at the scroll end.
    await nav.getByRole("tab", { name: "文件" }).click();
    await expect(aside).toHaveAttribute("data-resource-tab", "files");
    const treeScroll = aside.locator(".res321-tree-scroll");
    await treeScroll.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    const readme = aside.getByRole("button", { name: "README.md", exact: true });
    const readmeBox = await readme.boundingBox();
    const tabbarTop = (await page.locator(".res321-mobile-tabbar").boundingBox())?.y ?? -1;
    expect((readmeBox?.y ?? 999) + (readmeBox?.height ?? 0)).toBeLessThanOrEqual(tabbarTop);
    expect(readmeBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await readme.click();
    await expect(readme).toHaveAttribute("aria-current", "true");
    await expect(treeScroll).toBeVisible();

    // Git: the single-line commit bar stays visible just above the tab bar and
    // remains reachable when a keyboard-sized viewport reduces the height.
    await nav.getByRole("tab", { name: "Git" }).click();
    await expect(aside).toHaveAttribute("data-resource-tab", "git");
    const input = aside.getByLabel("提交信息");
    await expect(input).toBeVisible();
    await input.fill("keyboard reachable");
    await expect(aside.getByRole("button", { name: "提交已暂存 (2)", exact: true })).toBeEnabled();
    await page.setViewportSize({ width: 390, height: 520 });
    await expect(input).toBeVisible();
    const shrunk = await page.evaluate(() => {
      const bar = document.querySelector(".res321-mobile-tabbar")?.getBoundingClientRect();
      const input = document
        .querySelector<HTMLElement>('[aria-label="提交信息"]')
        ?.getBoundingClientRect();
      return {
        barTop: bar?.top ?? -1,
        inputBottom: input ? input.bottom : -1,
        viewport: innerHeight,
      };
    });
    expect(shrunk.barTop).toBeGreaterThan(0);
    expect(shrunk.inputBottom).toBeGreaterThan(0);
    expect(shrunk.inputBottom).toBeLessThanOrEqual(shrunk.barTop);
  });
});
