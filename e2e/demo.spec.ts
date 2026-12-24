import { expect, type Page, test } from "@playwright/test";
import { setThemeThroughSettings } from "./theme";

function resourceWorkspace(page: Page) {
  return page.getByLabel("项目资源", { exact: true });
}

function panel(page: Page, name: "files" | "git" | "terminal" | "preview" | "services") {
  return resourceWorkspace(page).getByTestId(`resource-panel-${name}`);
}

test.describe("Larness S0 视觉 Demo", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Larness", { exact: true }).first()).toBeVisible();
  });

  test("主面板分栏与资源工作区", async ({ page }) => {
    await expect(page.getByLabel("项目与会话导航").last()).toBeVisible();
    const aside = resourceWorkspace(page);
    await expect(aside).toBeVisible();
    await expect(page.getByLabel("对话输入")).toBeVisible();
    await expect(page.getByRole("region", { name: "独立会话" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "主导航" })).toBeVisible();
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await expect(tabs.getByRole("tab", { name: "文件" })).toHaveAttribute("aria-selected", "true");
    await expect(panel(page, "files")).toBeVisible();
    await expect(panel(page, "git")).not.toBeVisible();
    await expect(aside.getByText("AppShell.tsx", { exact: true })).toBeVisible();
    await expect(
      page.locator("[data-window-frame], [data-window-layer], [data-resource-dock]"),
    ).toHaveCount(0);
    await expect(page.getByLabel("项目窗口")).toHaveCount(0);
  });

  test("切换资源主 Tab 时仅显示当前面板", async ({ page }) => {
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await tabs.getByRole("tab", { name: "Git" }).click();
    await expect(tabs.getByRole("tab", { name: "Git" })).toHaveAttribute("aria-selected", "true");
    await expect(tabs.getByRole("tab", { name: "文件" })).toHaveAttribute("aria-selected", "false");
    await expect(panel(page, "files")).not.toBeVisible();
    await expect(panel(page, "files")).toHaveCount(1);
    await expect(panel(page, "git")).toBeVisible();
    const gitTablist = aside.getByRole("tablist", { name: "Git 视图" });
    await expect(gitTablist.getByRole("tab", { name: "更改" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await gitTablist.getByRole("tab", { name: "历史" }).click();
    await expect(panel(page, "git")).toContainText("示例模式不提供提交历史");

    await tabs.getByRole("tab", { name: "文件" }).click();
    await expect(panel(page, "files")).toBeVisible();
    await expect(panel(page, "git")).not.toBeVisible();

    await tabs.getByRole("tab", { name: "终端" }).click();
    await expect(panel(page, "terminal")).toBeVisible();
    await expect(panel(page, "terminal").getByRole("tab", { name: "pnpm dev" })).toBeVisible();

    await tabs.getByRole("tab", { name: "预览" }).click();
    await expect(panel(page, "preview")).toBeVisible();
    await expect(panel(page, "preview").getByText("已登记的服务")).toBeVisible();
    await expect(
      panel(page, "preview").getByRole("button", { name: "预览 web-dev" }),
    ).toBeVisible();

    await tabs.getByRole("tab", { name: "服务" }).click();
    await expect(panel(page, "services")).toBeVisible();
    await expect(panel(page, "services").getByText("web-dev", { exact: true })).toBeVisible();
  });

  test("切换项目时资源工作区与空态跟随", async ({ page }) => {
    await page.getByText("整理文档站首页导航", { exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "整理文档站首页导航" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "整理文档站首页导航", exact: true }).first(),
    ).toHaveAttribute("aria-current", "true");
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await expect(aside.getByText("当前项目暂无文件", { exact: true })).toBeVisible();
    // docs-site is not a Git repository: the primary Git tab is absent.
    await expect(tabs.getByRole("tab", { name: "Git" })).toHaveCount(0);
    await expect(panel(page, "git")).not.toBeVisible();
    await expect(tabs.getByRole("tab", { name: "文件" })).toHaveAttribute("aria-selected", "true");

    // A repository project gets the Git tab back without a page reload.
    await page.getByText("实现 Agent 工具调用审批", { exact: true }).first().click();
    await expect(tabs.getByRole("tab", { name: "Git" })).toBeVisible();
    await tabs.getByRole("tab", { name: "Git" }).click();
    const gitTablist = aside.getByRole("tablist", { name: "Git 视图" });
    await expect(gitTablist.getByRole("tab", { name: "更改" })).toBeVisible();
    await gitTablist.getByRole("tab", { name: "历史" }).click();
    await expect(panel(page, "git").getByText("示例模式不提供提交历史")).toBeVisible();
  });

  test("资源工作区保留主 Tab、Git 分段与各面板挂载", async ({ page }) => {
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await expect(tabs.getByRole("tab")).toHaveCount(5);
    await expect(tabs.getByRole("tab", { name: "文件" })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "Git" })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "终端" })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "预览" })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "服务" })).toBeVisible();
    for (const name of ["files", "git", "terminal", "preview", "services"] as const) {
      await expect(panel(page, name)).toHaveCount(1);
    }
    await expect(panel(page, "files")).toBeVisible();
    await expect(panel(page, "git")).not.toBeVisible();
    await expect(panel(page, "terminal")).not.toBeVisible();
    await expect(panel(page, "preview")).not.toBeVisible();
    await expect(panel(page, "services")).not.toBeVisible();
    await expect(aside.getByText("AppShell.tsx", { exact: true })).toBeVisible();
    await expect(page.getByLabel("项目窗口")).toHaveCount(0);
  });

  test("文件树折叠可用且旧的上下文快捷入口已移除", async ({ page }) => {
    await expect(page.getByRole("button", { name: "添加上下文" })).toHaveCount(0);

    const tree = resourceWorkspace(page);
    // WP-7: the tree top is the toolbar only, without a scope or selected-path label.
    await expect(tree.getByTestId("file-tree-scope")).toHaveCount(0);
    await expect(tree.getByRole("navigation", { name: "当前路径" })).toHaveCount(0);
    await expect(tree.getByText("larness-web", { exact: true })).toHaveCount(0);
    const toolbar = tree.getByTestId("file-tree-header");
    const toolbarBox = await toolbar.boundingBox();
    expect(Math.round(toolbarBox?.height ?? 0)).toBe(32);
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
    // Blank space in the file panel clears the selected row; the toolbar stays the only header.
    await tree.locator("[data-file-tree-scroll]").click({ position: { x: 4, y: 200 } });
    await expect(apps).not.toHaveAttribute("aria-current");
    await expect(tree.getByTestId("file-tree-scope")).toHaveCount(0);
    await expect(toolbar).toBeVisible();
  });

  test("切到 Git 更改后文件面板隐藏且 Git 面板填满资源区", async ({ page }) => {
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await tabs.getByRole("tab", { name: "Git" }).click();
    const gitPanel = panel(page, "git");
    await expect(gitPanel).toBeVisible();
    await expect(panel(page, "files")).not.toBeVisible();

    const asideBox = await aside.boundingBox();
    const gitBox = await gitPanel.boundingBox();
    expect(asideBox).not.toBeNull();
    expect(gitBox).not.toBeNull();
    const gap =
      (asideBox?.y ?? 0) + (asideBox?.height ?? 0) - ((gitBox?.y ?? 0) + (gitBox?.height ?? 0));
    expect(gap).toBeLessThan(20);
    expect(Math.abs((asideBox?.x ?? 0) - (gitBox?.x ?? 0))).toBeLessThan(2);
    expect(Math.abs((asideBox?.width ?? 0) - (gitBox?.width ?? 0))).toBeLessThan(2);
  });

  test("历史分段在 Demo 中给空态且与更改互斥", async ({ page }) => {
    const aside = resourceWorkspace(page);
    await aside
      .getByRole("tablist", { name: "工作空间视图" })
      .getByRole("tab", { name: "Git" })
      .click();
    const gitTablist = aside.getByRole("tablist", { name: "Git 视图" });
    const history = gitTablist.getByRole("tab", { name: "历史" });
    await history.click();
    await expect(history).toHaveAttribute("aria-selected", "true");
    await expect(aside.getByText("示例模式不提供提交历史", { exact: true })).toBeVisible();
    await expect(panel(page, "git").locator("#git-segment-panel-history")).toBeVisible();
    await expect(panel(page, "git").locator("#git-segment-panel-changes")).not.toBeVisible();
    await gitTablist.getByRole("tab", { name: "更改" }).click();
    await expect(panel(page, "git").locator("#git-segment-panel-changes")).toBeVisible();
    await expect(panel(page, "git").locator("#git-segment-panel-history")).not.toBeVisible();
  });

  test("终端工作区按项目作用域恢复且没有 header 入口或项目筛选", async ({ page }) => {
    await expect(page.locator("header").getByRole("button", { name: "打开终端窗口" })).toHaveCount(
      0,
    );
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await tabs.getByRole("tab", { name: "终端" }).click();
    await expect(panel(page, "terminal").getByRole("tab", { name: "pnpm dev" })).toBeVisible();
    await expect(page.getByLabel("项目筛选")).toHaveCount(0);
    await expect(page.locator(".window-drag-handle")).toHaveCount(0);

    await page.getByText("整理文档站首页导航", { exact: true }).first().click();
    await expect(panel(page, "terminal").getByRole("tab", { name: "pnpm docs:dev" })).toBeVisible();
    await expect(
      panel(page, "terminal").getByRole("tab", { name: "pnpm dev", exact: true }),
    ).toHaveCount(0);
    await panel(page, "terminal").getByRole("button", { name: "关闭 pnpm docs:dev" }).click();
    await expect(panel(page, "terminal")).toBeVisible();
    await expect(
      panel(page, "terminal").getByRole("tab", { name: "pnpm dev", exact: true }),
    ).toHaveCount(0);
  });

  test("输入区停靠层与内容滚动区无边衔接", async ({ page }) => {
    const dock = page.getByTestId("composer-dock");
    await expect(dock).toHaveAttribute("data-placement", "bottom");
    await expect(dock).toHaveCSS("border-top-width", "0px");
    await expect(dock).toHaveCSS("box-shadow", "none");
    await expect(dock).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(dock).toHaveCSS("backdrop-filter", "none");
  });

  test("左右侧栏可拖动调宽并双击复位", async ({ page }) => {
    const nav = page.getByLabel("项目与会话导航");
    const splitter = page.getByRole("separator", { name: "调整对话与工作空间宽度" });
    const conversation = page.locator("[data-conversation-pane]");
    const leftHandle = page.getByRole("separator", { name: "调整项目侧栏宽度" });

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

    await expect(splitter).toBeVisible();
    const initial = Number(await splitter.getAttribute("aria-valuenow"));
    const widthBefore = (await conversation.boundingBox())?.width ?? 0;
    const splitBox = await splitter.boundingBox();
    expect(splitBox).not.toBeNull();
    if (splitBox) {
      const x = splitBox.x + splitBox.width / 2;
      await page.mouse.move(x, splitBox.y + 200);
      await page.mouse.down();
      await page.mouse.move(x + 40, splitBox.y + 200);
      await page.mouse.up();
    }
    await expect
      .poll(async () => Math.round((await conversation.boundingBox())?.width ?? 0))
      .toBeGreaterThan(widthBefore + 20);
    await splitter.focus();
    const resized = Number(await splitter.getAttribute("aria-valuenow"));
    await page.keyboard.press("ArrowLeft");
    await expect(splitter).toHaveAttribute("aria-valuenow", String(resized - 16));
    await page.keyboard.press("Shift+ArrowRight");
    await expect(splitter).toHaveAttribute("aria-valuenow", String(resized + 48));
    await splitter.dblclick();
    await expect(splitter).toHaveAttribute("aria-valuenow", String(initial));
    await expect
      .poll(async () => Math.round((await conversation.boundingBox())?.width ?? 0))
      .toBe(Math.round(widthBefore));
  });

  test("主题切换并持久化", async ({ page }) => {
    await setThemeThroughSettings(page, "深色");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(resourceWorkspace(page)).toBeVisible();
  });

  test("终端在折叠、恢复、全宽与返回分栏后保持挂载", async ({ page }) => {
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await tabs.getByRole("tab", { name: "终端" }).click();
    const terminalPanel = panel(page, "terminal");
    const terminal = terminalPanel.locator(".xterm");
    await expect(terminal).toBeVisible();
    await terminal.evaluate((node) => node.setAttribute("data-original-screen", "true"));

    await page.getByRole("button", { name: "折叠项目资源" }).first().click();
    await expect(aside).toBeHidden();
    await expect(terminalPanel.locator(".xterm")).toHaveAttribute("data-original-screen", "true");
    await expect(page.locator("[data-window-frame]")).toHaveCount(0);

    await page.getByRole("button", { name: "展开项目资源" }).first().click();
    await expect(aside).toBeVisible();
    await expect(terminalPanel.locator(".xterm")).toBeVisible();
    await expect(terminalPanel.locator(".xterm")).toHaveAttribute("data-original-screen", "true");

    await aside.getByRole("button", { name: "工作空间全宽" }).click();
    await expect(aside.getByRole("button", { name: "返回分栏" })).toBeVisible();
    await expect(page.locator("[data-conversation-pane]")).toBeHidden();
    await aside.getByRole("button", { name: "返回分栏" }).click();
    await expect(page.locator("[data-conversation-pane]")).toBeVisible();
    await expect(terminalPanel.locator(".xterm")).toBeVisible();
    await expect(terminalPanel.locator(".xterm")).toHaveAttribute("data-original-screen", "true");
  });

  test("切换主 Tab 保留终端屏幕且不重复创建", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1080 });
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await tabs.getByRole("tab", { name: "终端" }).click();
    const terminal = panel(page, "terminal").locator(".xterm");
    await expect(terminal).toBeVisible();
    await terminal.evaluate((node) => node.setAttribute("data-keep", "true"));

    await page.getByLabel("对话输入").click();
    await tabs.getByRole("tab", { name: "服务" }).click();
    await expect(panel(page, "services")).toContainText("web-dev");
    await expect(terminal).toBeHidden();
    await tabs.getByRole("tab", { name: "终端" }).click();
    await expect(terminal).toBeVisible();
    await expect(panel(page, "terminal").locator(".xterm")).toHaveAttribute("data-keep", "true");
  });

  test("工作空间全宽隐藏对话且保留服务面板", async ({ page }) => {
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await tabs.getByRole("tab", { name: "服务" }).click();
    await aside.getByRole("button", { name: "工作空间全宽" }).click();
    await expect(aside.getByRole("button", { name: "返回分栏" })).toBeVisible();
    await expect(page.locator("[data-conversation-pane]")).toBeHidden();
    const panelBox = await aside.boundingBox();
    const shellBox = await page.locator("[data-conversation-pane]").boundingBox();
    expect(shellBox).toBeNull();
    expect(panelBox?.width ?? 0).toBeGreaterThan(700);
    await expect(panel(page, "services")).toContainText("web-dev");
    await aside.getByRole("button", { name: "返回分栏" }).click();
    await expect(page.locator("[data-conversation-pane]")).toBeVisible();
    await expect(panel(page, "services")).toContainText("web-dev");
  });

  test("资源工作区打开文件显示只读预览并与终端并存", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 1080 });
    const aside = resourceWorkspace(page);
    const tabs = aside.getByRole("tablist", { name: "工作空间视图" });
    await aside.getByText("AppShell.tsx", { exact: true }).dblclick();
    await expect(page.locator(".monaco-editor")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".view-lines")).toContainText("ConversationWorkspace");
    await expect(page.getByText("只读预览")).toBeVisible();

    await tabs.getByRole("tab", { name: "终端" }).click();
    await expect(panel(page, "terminal").locator(".xterm")).toBeVisible();
    await tabs.getByRole("tab", { name: "文件" }).click();
    await aside.getByText("README.md", { exact: true }).dblclick();
    await expect(aside.getByRole("tab", { name: "README.md", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(aside.getByRole("tab", { name: "AppShell.tsx", exact: true })).toBeVisible();
    await tabs.getByRole("tab", { name: "终端" }).click();
    await expect(panel(page, "terminal").locator(".xterm")).toBeVisible();
    await tabs.getByRole("tab", { name: "文件" }).click();
    await expect(page.locator(".monaco-editor")).toBeVisible();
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

  test("键盘快捷键与单页 Escape 返回对话", async ({ page }) => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("heading", { name: "今天想做什么？" })).toBeVisible();
    await expect(page.getByLabel("对话输入")).toBeFocused();
    // Centered new chats stay full-width; the split workspace is one click away.
    await expect(resourceWorkspace(page)).toBeHidden();

    await page.keyboard.press("Control+b");
    await expect(page.getByLabel("项目与会话导航")).toHaveAttribute("data-collapsed", "true");
    await expect(page.getByLabel("项目与会话导航")).toHaveCSS("width", "64px");
    await page.keyboard.press("Control+b");
    await expect(page.getByLabel("项目与会话导航")).not.toHaveAttribute("data-collapsed", "true");

    await page.setViewportSize({ width: 1100, height: 900 });
    await expect(resourceWorkspace(page)).toBeHidden();
    await page.getByRole("button", { name: "展开项目资源" }).first().click();
    await expect(resourceWorkspace(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "返回对话" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(resourceWorkspace(page)).toBeHidden();
    await expect(page.getByRole("button", { name: "展开项目资源" }).first()).toBeVisible();
  });

  test("窄屏隐藏资源区并打开移动端导航与资源页", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await expect(resourceWorkspace(page)).toBeHidden();

    await page.setViewportSize({ width: 700, height: 900 });
    await expect(page.getByLabel("项目与会话导航").last()).toBeHidden();
    await expect(resourceWorkspace(page)).toBeHidden();
    await page.getByRole("button", { name: "打开导航" }).click();
    await expect(page.getByLabel("项目与会话导航").last()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "导航" })).toHaveCount(0);

    await page.getByRole("button", { name: "工作空间" }).click();
    const aside = resourceWorkspace(page);
    await expect(aside).toBeVisible();
    const mobileTabs = aside.getByRole("navigation", { name: "工作空间资源" });
    await expect(mobileTabs.getByRole("tab")).toHaveCount(5);
    await expect(aside.getByRole("button", { name: "返回对话" })).toBeVisible();
    await mobileTabs.getByRole("tab", { name: "服务" }).click();
    await expect(panel(page, "services")).toContainText("web-dev");
    await aside.getByRole("button", { name: "已打开的视图" }).click();
    const sheet = page.getByRole("dialog", { name: "已打开的视图" });
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await aside.getByRole("button", { name: "返回对话" }).click();
    await expect(aside).toBeHidden();
  });
});
