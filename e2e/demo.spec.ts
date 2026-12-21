import { expect, test } from "@playwright/test";
import { setThemeThroughSettings } from "./theme";

test.describe("Larness S0 视觉 Demo", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Larness", { exact: true }).first()).toBeVisible();
  });

  test("三栏布局与右侧资源分区", async ({ page }) => {
    await expect(page.getByLabel("项目与会话导航").last()).toBeVisible();
    await expect(page.getByLabel("项目资源", { exact: true })).toBeVisible();
    await expect(page.getByLabel("对话输入")).toBeVisible();
    await expect(page.getByRole("region", { name: "独立会话" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "主导航" })).toBeVisible();
    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside.getByRole("tab", { name: /^文件/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(aside.locator("#resource-files")).toBeVisible();
    await expect(page.getByText("AppShell.tsx", { exact: true })).toBeVisible();
  });

  test("切换资源分区 Tab 时仅显示当前面板", async ({ page }) => {
    const aside = page.getByLabel("项目资源", { exact: true });
    const changesTab = aside.getByRole("tab", { name: /^更改/ });
    await changesTab.click();
    await expect(changesTab).toHaveAttribute("aria-selected", "true");
    await expect(aside.getByRole("tab", { name: /^文件/ })).toHaveAttribute(
      "aria-selected",
      "false",
    );
    await expect(aside.locator("#resource-files")).toBeHidden();
    await expect(aside.locator("#resource-files")).toHaveCount(1);
    await expect(aside.locator("#resource-changes")).toBeVisible();
    await aside.getByRole("tab", { name: /^文件/ }).click();
    await expect(aside.locator("#resource-files")).toBeVisible();
    await expect(aside.locator("#resource-changes")).toBeHidden();
  });

  test("切换项目时资源栏与空态跟随", async ({ page }) => {
    await page.getByText("整理文档站首页导航", { exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "整理文档站首页导航" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "整理文档站首页导航", exact: true }).first(),
    ).toHaveAttribute("aria-current", "true");
    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside.getByText("当前项目暂无文件", { exact: true })).toBeVisible();
    // docs-site is not a Git repository: there is no segment row to switch.
    await expect(aside.getByRole("tablist")).toHaveCount(0);
    await expect(aside.locator("#resource-changes")).toHaveCount(0);
    await expect(aside.locator("#resource-history")).toHaveCount(0);

    // A repository project gets the segments back without a page reload.
    await page.getByText("实现 Agent 工具调用审批", { exact: true }).first().click();
    await expect(aside.getByRole("tablist")).toHaveCount(1);
    await expect(aside.getByRole("tab", { name: /^更改/ })).toBeVisible();
    await expect(aside.getByRole("tab", { name: /^历史/ })).toBeVisible();
    await aside.getByRole("tab", { name: /^历史/ }).click();
    await expect(
      aside.locator("#resource-history").getByText("示例模式不提供提交历史"),
    ).toBeVisible();
  });

  test("右侧资源区以 Tab 切换文件、更改与历史", async ({ page }) => {
    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside.getByRole("tablist")).toHaveCount(1);
    await expect(aside.getByRole("tab", { name: /^文件/ })).toBeVisible();
    await expect(aside.getByRole("tab", { name: /^更改/ })).toBeVisible();
    await expect(aside.getByRole("tab", { name: /^历史/ })).toBeVisible();
    await expect(aside.locator("#resource-files")).toBeVisible();
    await expect(aside.locator("#resource-changes")).toBeHidden();
    await expect(aside.locator("#resource-history")).toBeHidden();
    await expect(aside.getByText("AppShell.tsx", { exact: true })).toBeVisible();
    await expect(page.getByLabel("项目窗口")).toBeVisible();
  });

  test("文件树折叠可用且旧的上下文快捷入口已移除", async ({ page }) => {
    await expect(page.getByRole("button", { name: "添加上下文" })).toHaveCount(0);

    const tree = page.getByLabel("项目资源", { exact: true });
    // The toolbar now names the scope on the left instead of leaving it empty.
    const scope = tree.getByTestId("file-tree-scope");
    await expect(scope).toHaveText("larness-web");
    const toolbar = tree.getByTestId("file-tree-header");
    const toolbarBox = await toolbar.boundingBox();
    expect(Math.round(toolbarBox?.height ?? 0)).toBe(32);
    // The frosted glass is a rounded card: no sharp corners, and it must align
    // with the bar so the scroll container cannot clip a rounded side.
    const glass = await toolbar.evaluate((element) => {
      const style = getComputedStyle(element, "::before");
      return {
        radii: [
          style.borderTopLeftRadius,
          style.borderTopRightRadius,
          style.borderBottomLeftRadius,
          style.borderBottomRightRadius,
        ].map(Number.parseFloat),
        left: style.left,
      };
    });
    expect(glass.radii.every((radius) => radius >= 6)).toBe(true);
    expect(glass.left).toBe("0px");
    const apps = tree.getByRole("button", { name: "apps", exact: true });
    await apps.click();
    await expect(apps).toHaveAttribute("aria-current", "true");
    await expect(tree.getByText("AppShell.tsx", { exact: true })).toHaveCount(0);
    await apps.click();
    await expect(tree.getByText("AppShell.tsx", { exact: true })).toBeVisible();
    // 128: blank space clears the selected row and restores the scope label.
    // x=12 lands in the tree's own padding; the resize separator covers the
    // sidebar's 8px gutter.
    await tree.locator("#resource-files").click({ position: { x: 12, y: 120 } });
    await expect(apps).not.toHaveAttribute("aria-current");
    await expect(scope).toHaveText("larness-web");
  });

  test("切到更改后文件面板隐藏且更改填满右栏", async ({ page }) => {
    const aside = page.getByLabel("项目资源", { exact: true });
    await aside.getByRole("tab", { name: /^更改/ }).click();
    const changesPanel = aside.locator("#resource-changes");
    await expect(changesPanel).toBeVisible();
    await expect(aside.locator("#resource-files")).toBeHidden();

    const asideBox = await aside.boundingBox();
    const changesBox = await changesPanel.boundingBox();
    expect(asideBox).not.toBeNull();
    expect(changesBox).not.toBeNull();
    const gap =
      (asideBox?.y ?? 0) +
      (asideBox?.height ?? 0) -
      ((changesBox?.y ?? 0) + (changesBox?.height ?? 0));
    expect(gap).toBeLessThan(20);
  });

  test("历史分段在 Demo 中给空态且与更改互斥", async ({ page }) => {
    const aside = page.getByLabel("项目资源", { exact: true });
    const history = aside.getByRole("tab", { name: /^历史/ });
    await history.click();
    await expect(history).toHaveAttribute("aria-selected", "true");
    await expect(aside.locator("#resource-history")).toBeVisible();
    await expect(aside.locator("#resource-changes")).toBeHidden();
    await expect(aside.getByText("示例模式不提供提交历史", { exact: true })).toBeVisible();
    await aside.getByRole("tab", { name: /^更改/ }).click();
    await expect(aside.locator("#resource-changes")).toBeVisible();
    await expect(aside.locator("#resource-history")).toBeHidden();
  });

  test("项目窗口独立且没有 header 入口或项目筛选", async ({ page }) => {
    await expect(page.locator("header").getByRole("button", { name: "打开终端窗口" })).toHaveCount(
      0,
    );
    await page.getByRole("button", { name: "打开终端窗口" }).click();
    await expect(page.getByRole("tab", { name: "pnpm dev" })).toBeVisible();
    await expect(page.getByLabel("项目筛选")).toHaveCount(0);
    await page.getByText("整理文档站首页导航", { exact: true }).first().click();
    await expect(page.locator(".window-drag-handle")).toHaveCount(0);
    await page.getByRole("button", { name: "打开终端窗口" }).click();
    await expect(page.getByRole("tab", { name: "pnpm docs:dev" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "pnpm dev", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "关闭窗口", exact: true }).click();
    await page.getByRole("button", { name: "打开终端窗口" }).click();
    await expect(page.getByRole("tab", { name: "pnpm docs:dev" })).toBeVisible();
  });

  test("输入区停靠层使用柔和过渡而非硬分割线", async ({ page }) => {
    const dock = page.getByTestId("composer-dock");
    await expect(dock).toHaveAttribute("data-placement", "bottom");
    await expect(dock).toHaveCSS("border-top-width", "0px");
    await expect(dock).toHaveCSS("backdrop-filter", /blur\(/);
    await expect(dock).toHaveCSS("background-color", "color(srgb 1 1 1 / 0.86)");
  });

  test("左右侧栏可拖动调宽并双击复位", async ({ page }) => {
    const nav = page.getByLabel("项目与会话导航");
    const resources = page.getByLabel("项目资源", { exact: true });
    const leftHandle = page.getByRole("separator", { name: "调整项目侧栏宽度" });
    const rightHandle = page.getByRole("separator", { name: "调整资源侧栏宽度" });

    const leftBefore = (await nav.boundingBox())?.width ?? 0;
    const leftBox = await leftHandle.boundingBox();
    expect(leftBox).not.toBeNull();
    expect(leftBox?.width ?? 0).toBeLessThan(2);
    if (leftBox) {
      const x = leftBox.x + leftBox.width / 2;
      await page.mouse.move(x, leftBox.y + 300);
      await page.mouse.down();
      await page.mouse.move(x + 40, leftBox.y + 300);
      await page.mouse.up();
    }
    const leftAfter = (await nav.boundingBox())?.width ?? 0;
    expect(leftAfter).toBeGreaterThan(leftBefore + 20);
    await leftHandle.dblclick();
    await expect.poll(async () => Math.round((await nav.boundingBox())?.width ?? 0)).toBe(272);

    const rightBefore = (await resources.boundingBox())?.width ?? 0;
    const rightBox = await rightHandle.boundingBox();
    expect(rightBox).not.toBeNull();
    if (rightBox) {
      const x = rightBox.x + rightBox.width / 2;
      await page.mouse.move(x, rightBox.y + 300);
      await page.mouse.down();
      await page.mouse.move(x - 40, rightBox.y + 300);
      await page.mouse.up();
    }
    const rightAfter = (await resources.boundingBox())?.width ?? 0;
    expect(rightAfter).toBeGreaterThan(rightBefore + 20);
    await rightHandle.dblclick();
    await expect
      .poll(async () => Math.round((await resources.boundingBox())?.width ?? 0))
      .toBe(340);
  });

  test("主题切换并持久化", async ({ page }) => {
    await setThemeThroughSettings(page, "深色");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByLabel("项目资源", { exact: true })).toBeVisible();
  });

  test("窗口打开、隐藏、恢复、最大化与关闭", async ({ page }) => {
    await page.getByRole("button", { name: "打开终端窗口" }).click();
    const frame = page.locator("[data-window-frame]");
    const terminal = frame.locator(".xterm");
    await expect(terminal).toBeVisible();
    await terminal.evaluate((node) => node.setAttribute("data-original-screen", "true"));

    await page.getByRole("button", { name: "隐藏窗口" }).click();
    await expect(frame).toBeHidden();
    await expect(frame).toHaveCount(1);
    await expect(terminal).toHaveAttribute("data-original-screen", "true");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.getByRole("button", { name: "打开终端窗口" }).click();
    await expect(terminal).toBeVisible();
    await expect(terminal).toHaveAttribute("data-original-screen", "true");
    await page.getByRole("button", { name: "最大化窗口" }).click();
    await expect(page.getByRole("button", { name: "还原窗口" })).toBeVisible();
    await page.getByRole("button", { name: "还原窗口" }).click();
    await page.getByRole("button", { name: "关闭窗口" }).click();
    await expect(frame).toBeHidden();
  });

  test("点击窗口外同时最小化资源窗口，保留原有 Tab", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1080 });
    const dock = page.getByRole("navigation", { name: "项目窗口" });
    const frames = page.locator("[data-window-frame]:visible");
    await dock.getByRole("button", { name: "打开终端窗口" }).click();
    await dock.getByRole("button", { name: "打开服务窗口" }).click();
    await expect(frames).toHaveCount(2);
    // ADR-085 D4 moved theme controls out of the top bar; clicking the
    // composer still counts as clicking outside and minimizes the windows.
    await page.getByLabel("对话输入").click();
    await expect(frames).toHaveCount(0);
    await dock.getByRole("button", { name: "打开终端窗口" }).click();
    await expect(page.getByRole("tab", { name: "pnpm dev", selected: true })).toBeVisible();
    await expect(frames).toHaveCount(1);
  });

  test("点击外部保留置顶窗口，收起动画可从浮栏取消", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 1080 });
    const dock = page.getByRole("navigation", { name: "项目窗口" });
    const terminalButton = dock.getByRole("button", { name: "打开终端窗口" });
    const serviceButton = dock.getByRole("button", { name: "打开服务窗口" });
    await terminalButton.click();
    await serviceButton.click();
    const frames = page.locator("[data-window-frame]:visible");
    await expect(frames).toHaveCount(2);
    const terminal = frames.filter({ has: page.getByRole("tab", { name: "pnpm dev" }) });
    const service = page.getByRole("dialog", { name: "web-dev", exact: true });
    await service.getByRole("button", { name: "置顶窗口" }).click();

    // Hold the actual window animation midway to inspect hit testing and restore it.
    await terminal.evaluate((frame) => {
      document.addEventListener(
        "pointerdown",
        () => {
          for (const animation of frame.getAnimations()) {
            animation.pause();
            animation.currentTime = 100;
          }
        },
        { capture: true, once: true },
      );
    });
    const composer = page.getByLabel("对话输入");
    await composer.click();
    await expect(service.getByRole("button", { name: "取消置顶" })).toBeVisible();
    await expect(composer).toBeFocused();
    await expect(terminal).toHaveCSS("pointer-events", "none");
    await testInfo.attach("pinned-window-and-minimize", {
      body: await page.screenshot(),
      contentType: "image/png",
    });

    await terminalButton.click();
    await expect(terminal).toHaveCSS("pointer-events", "auto");
    await expect(terminal.getByRole("tab", { name: "pnpm dev", selected: true })).toBeVisible();
    await serviceButton.click();
    await service.getByRole("button", { name: "隐藏窗口" }).click();
    await expect(service).toHaveCount(0);
    await serviceButton.click();
    await service.getByRole("button", { name: "取消置顶" }).click();
    await composer.click();
    await expect(frames).toHaveCount(0);
  });

  test("最大化资源窗口盖住终端和服务浮栏", async ({ page }) => {
    const dock = page.getByRole("navigation", { name: "项目窗口" });
    await dock.getByRole("button", { name: "打开终端窗口" }).click();
    await page.getByRole("button", { name: "最大化窗口" }).click();
    await expect(page.getByRole("button", { name: "还原窗口" })).toBeVisible();
    await expect
      .poll(() =>
        dock.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          const target = document.elementFromPoint(x + width / 2, y + height / 2);
          return Boolean(target?.closest("[data-window-frame]"));
        }),
      )
      .toBe(true);
    await page.getByRole("button", { name: "关闭窗口", exact: true }).click();
    await dock.getByRole("button", { name: "打开服务窗口" }).click();
    await expect(page.locator("[data-window-frame]:visible")).toHaveCount(1);
    await expect(page.getByRole("dialog", { name: "web-dev", exact: true })).toBeVisible();
  });

  test("资源区切换文件时保留窗口和 Monaco 只读预览", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 1080 });
    const resources = page.getByLabel("项目资源", { exact: true });
    await resources.getByText("AppShell.tsx", { exact: true }).dblclick();
    await expect(page.locator(".monaco-editor")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".view-lines")).toContainText("ConversationWorkspace");
    await expect(page.getByText("只读预览")).toBeVisible();

    await page.getByRole("button", { name: "打开终端窗口" }).click();
    const terminal = page.getByRole("dialog", { name: "pnpm dev", exact: true });
    await expect(terminal).toBeVisible();
    const file = page.getByRole("dialog", { name: "AppShell.tsx", exact: true });
    // Opening another tab can cancel the window's animation before the click returns.
    await file.evaluate((frame) => {
      document.addEventListener(
        "pointerdown",
        () => {
          frame.dataset.animatingOnPointerDown = String(frame.getAnimations().length > 0);
        },
        { capture: true, once: true },
      );
    });
    await resources.getByText("README.md", { exact: true }).dblclick();
    const reopened = page.getByRole("dialog", { name: "README.md", exact: true });
    await expect(reopened.getByRole("tab", { name: "README.md", selected: true })).toBeVisible();
    await expect(reopened).toHaveAttribute("data-animating-on-pointer-down", "false");
    await expect(terminal).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("resource-panel-file-switch.png") });
  });

  test("发送消息、流式输出与部署审批", async ({ page }) => {
    await page.getByLabel("对话输入").fill("把开发服务启动起来，并给我一个预览。");
    await expect(page.getByLabel("发送消息")).toBeDisabled();
    await page.getByRole("button", { name: "批准部署" }).click();
    await expect(page.getByText("已批准部署", { exact: false })).toBeVisible();
    await expect(page.getByText("部署成功", { exact: true })).toBeVisible();
    await page.getByLabel("发送消息").click();
    const process = page.getByRole("button", { name: /执行过程/ }).last();
    await expect(process).toBeVisible();
    await process.click();
    await expect(page.getByRole("list", { name: /计划 ·/ }).last()).toBeVisible();
    await expect(page.getByText("开发服务器已启动", { exact: false })).toBeVisible({
      timeout: 10_000,
    });
  });

  test("键盘快捷键与窗口 Escape", async ({ page }) => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("heading", { name: "今天想做什么？" })).toBeVisible();
    await expect(page.getByLabel("对话输入")).toBeFocused();

    await page.keyboard.press("Control+b");
    // Collapsing keeps the sidebar mounted as the 64px icon rail instead of
    // removing it from the DOM.
    await expect(page.getByLabel("项目与会话导航")).toHaveAttribute("data-collapsed", "true");
    await expect(page.getByLabel("项目与会话导航")).toHaveCSS("width", "64px");
    await page.keyboard.press("Control+b");
    await expect(page.getByLabel("项目与会话导航")).not.toHaveAttribute("data-collapsed", "true");

    await page.getByRole("button", { name: "打开终端窗口" }).click();
    await expect(page.locator(".window-drag-handle")).toHaveCount(1);
    await page.locator(".window-drag-handle").click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".window-drag-handle")).toBeHidden();
  });

  test("窄屏隐藏资源栏并打开移动端导航", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await expect(page.getByLabel("项目资源", { exact: true })).toBeHidden();

    await page.setViewportSize({ width: 700, height: 900 });
    await expect(page.getByLabel("项目与会话导航").last()).toBeHidden();
    await page.getByRole("button", { name: "打开导航" }).click();
    await expect(page.getByLabel("项目与会话导航").last()).toBeVisible();
  });
});
