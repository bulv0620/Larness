import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { registerPasskey } from "./support";

test.setTimeout(120_000);

async function api<T>(
  page: Page,
  pathname: string,
  method: string,
  body?: unknown,
): Promise<{ status: number; body: T }> {
  return page.evaluate(
    async ({ pathname, method, body }) => {
      const session = await fetch("/api/auth/session");
      const { csrfToken } = (await session.json()) as { csrfToken: string };
      const response = await fetch(pathname, {
        method,
        headers: {
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          "x-csrf-token": csrfToken,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      let parsed: unknown = null;
      if (text.length > 0) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
      }
      return { status: response.status, body: parsed };
    },
    { pathname, method, body },
  ) as Promise<{ status: number; body: T }>;
}

async function box(page: Page, selector: string) {
  const locator = page.locator(selector).first();
  const value = await locator.boundingBox();
  if (value === null) throw new Error(`missing box for ${selector}`);
  return value;
}

async function textBox(page: Page, name: string) {
  const locator = page.getByRole("button", { name, exact: true }).first();
  const value = await locator.boundingBox();
  if (value === null) throw new Error(`missing box for button ${name}`);
  return value;
}

async function styleOf(page: Page, selector: string, property: string) {
  return page
    .locator(selector)
    .first()
    .evaluate(
      (element, propertyName) => getComputedStyle(element).getPropertyValue(propertyName),
      property,
    );
}

test("VA-9 desktop settings hierarchy, forms, dialogs and logout", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const credentialIds: string[] = [];

  try {
    for (let index = 1; index <= 14; index += 1) {
      const label = `VA9 滚动验收 ${String(index).padStart(2, "0")}`;
      const created = await api<{ id: string }>(page, "/api/credentials", "POST", {
        provider: "deepseek",
        label,
        apiKey: `sk-va9-scroll-${index}`,
      });
      expect(created.status).toBe(201);
      credentialIds.push(created.body.id);
    }

    await page.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("manage-side").getByRole("button", { name: "模型与凭据" }).click();
    await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
    await expect(page.getByRole("button", { name: /VA9 滚动验收 14/ })).toBeVisible();

    const scroller = page.locator('[data-testid="manage-scroll"]');
    await scroller.evaluate((element) => {
      element.scrollTop = 220;
    });
    const scrollBefore = await scroller.evaluate((element) => element.scrollTop);
    expect(scrollBefore).toBeGreaterThan(100);

    // P3: detail is an independent desktop page; back restores list scroll and focus.
    const targetRow = page.getByRole("button", { name: /VA9 滚动验收 06/ });
    await targetRow.evaluate((element) => (element as HTMLElement).click());
    await expect(page).toHaveURL(/\/\?view=settings&section=models&connection=/);
    const detail = page.getByTestId("connection-detail");
    await expect(detail).toBeVisible();
    await expect(page.getByTestId("models-page")).toHaveAttribute("data-layout", "detail");
    await expect(page.getByTestId("manage-side")).toBeVisible();
    const detailTitle = page.getByRole("heading", { level: 1, name: "连接详情" });
    await expect(detailTitle).toBeVisible();
    expect(
      await detailTitle.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.fontSize}/${style.lineHeight}`;
      }),
    ).toBe("18px/24px");
    await expect(
      page.getByTestId("manage-main").getByRole("button", { name: "模型与凭据", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "模型与凭据" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /VA9 滚动验收 06/ })).toHaveCount(0);
    const mainBox = await box(page, '[data-testid="manage-main"]');
    const detailBox = await box(page, '[data-testid="connection-detail"]');
    // The settings column is centered in the right pane; its inner text stays
    // left aligned inside the 32px horizontal padding.
    expect(detailBox.x - mainBox.x).toBeCloseTo((mainBox.width - detailBox.width) / 2, 0);
    expect(detailBox.width).toBeCloseTo(736, 0);
    expect(await scroller.evaluate((element) => element.scrollTop)).toBe(0);

    await page
      .getByTestId("manage-main")
      .getByRole("button", { name: "模型与凭据", exact: true })
      .click();
    await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
    await expect(page.getByRole("button", { name: /VA9 滚动验收 06/ })).toBeVisible();
    await expect
      .poll(async () => scroller.evaluate((element) => element.scrollTop))
      .toBeCloseTo(scrollBefore, 0);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.textContent ?? ""))
      .toContain("VA9 滚动验收 06");

    // Add connection is an independent page; cancel returns to list source and focus.
    const addButton = page.getByRole("button", { name: "添加连接", exact: true });
    await addButton.scrollIntoViewIfNeeded();
    const addScroll = await scroller.evaluate((element) => element.scrollTop);
    await addButton.click();
    await expect(page).toHaveURL(/\/\?view=settings&section=models&connection=new$/);
    const addPage = page.getByTestId("add-connection-page");
    await expect(addPage).toBeVisible();
    const addTitle = page.getByRole("heading", { level: 1, name: "添加连接" });
    await expect(addTitle).toBeVisible();
    expect(
      await addTitle.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.fontSize}/${style.lineHeight}`;
      }),
    ).toBe("18px/24px");
    await expect(page.getByRole("heading", { level: 1, name: "模型与凭据" })).toHaveCount(0);
    await expect(page.getByText("用于区分同一提供方的不同凭据。")).toBeVisible();
    await expect(
      page.getByText("保存后仅显示掩码；离开或取消时清空输入，不写入日志或草稿。"),
    ).toBeVisible();
    const apiKeyInput = page.getByLabel("API Key");
    await expect(apiKeyInput).toHaveAttribute("type", "password");
    await expect(apiKeyInput).toHaveAttribute("placeholder", "粘贴新凭据");
    const inputBox = await apiKeyInput.boundingBox();
    const inputStyle = await apiKeyInput.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        height: Math.round(element.getBoundingClientRect().height),
        radius: style.borderTopLeftRadius,
        borderWidth: style.borderTopWidth,
        borderStyle: style.borderTopStyle,
      };
    });
    expect(inputBox?.width ?? 0).toBeGreaterThan(300);
    expect(inputStyle).toEqual({
      height: 40,
      radius: "12px",
      borderWidth: "1px",
      borderStyle: "solid",
    });
    const primaryStyle = await page
      .getByRole("button", { name: "保存连接" })
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          height: Math.round(element.getBoundingClientRect().height),
          background: style.backgroundColor,
          color: style.color,
        };
      });
    expect(primaryStyle.height).toBeGreaterThanOrEqual(32);
    expect(primaryStyle.background).toBe("rgb(32, 33, 36)");
    const saveBox = await textBox(page, "保存连接");
    const cancelBox = await textBox(page, "取消");
    expect(Math.abs(saveBox.y - cancelBox.y)).toBeLessThanOrEqual(2);
    expect(saveBox.x).toBeLessThan(cancelBox.x);
    expect(
      await page
        .getByTestId("add-connection-page")
        .getByRole("button", { name: "取消" })
        .evaluate((element) => getComputedStyle(element).color),
    ).toBe("rgb(53, 80, 143)");
    await page.getByTestId("add-connection-page").getByRole("button", { name: "取消" }).click();
    await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
    await expect
      .poll(async () => scroller.evaluate((element) => element.scrollTop))
      .toBeCloseTo(addScroll, 0);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.textContent ?? ""))
      .toContain("添加连接");

    // Direct add route still cancels back to the models list.
    await page.goto("/?view=settings&section=models&connection=new");
    await expect(page.getByText("用于区分同一提供方的不同凭据。")).toBeVisible();
    await page.getByTestId("add-connection-page").getByRole("button", { name: "取消" }).click();
    await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
    await expect(page.getByRole("heading", { level: 1, name: "模型与凭据" })).toBeVisible();

    // Replace-key dialog spacing, masking and primary-first actions.
    await page.getByRole("button", { name: /E2E Key/ }).click();
    await page.getByTestId("connection-detail").waitFor();
    const replaceTrigger = page.getByRole("button", { name: "更换凭据" });
    await replaceTrigger.click();
    const replace = page.getByRole("dialog", { name: "更换凭据" });
    await expect(replace).toBeVisible();
    const replaceBox = await replace.boundingBox();
    expect(replaceBox?.width).toBeCloseTo(440, 0);
    expect(await styleOf(page, '[role="dialog"]', "border-radius")).toBe("22px");
    expect(await styleOf(page, '[role="dialog"]', "padding-top")).toBe("18px");
    expect(await styleOf(page, '[role="dialog"]', "padding-bottom")).toBe("20px");
    const closeButton = replace.getByRole("button", { name: "关闭更换凭据" });
    const closeBox = await closeButton.boundingBox();
    expect(closeBox?.width).toBeCloseTo(44, 0);
    expect(closeBox?.height).toBeCloseTo(44, 0);
    await expect(replace).toContainText("E2E Key");
    await expect(replace).toContainText("••");
    await expect(page.locator("body")).not.toContainText("sk-e2e");
    await expect(replace.getByText("取消或离开时清空输入，不写入日志、草稿或截图。")).toBeVisible();
    const replaceInput = replace.getByLabel("新 API Key");
    await expect(replaceInput).toHaveAttribute("type", "password");
    await expect(replaceInput).toHaveAttribute("placeholder", "粘贴新凭据");
    const replaceSave = await replace.getByRole("button", { name: "保存新凭据" }).boundingBox();
    const replaceCancel = await replace.getByRole("button", { name: "取消" }).boundingBox();
    if (!replaceSave || !replaceCancel) throw new Error("missing replace key actions");
    expect(Math.abs(replaceSave.y - replaceCancel.y)).toBeLessThanOrEqual(2);
    expect(replaceSave.x).toBeLessThan(replaceCancel.x);
    expect(replaceSave.height).toBeGreaterThanOrEqual(32);
    await replaceInput.fill("sk-va9-cancel-secret");
    await replace.getByRole("button", { name: "取消" }).click();
    await expect(replace).toBeHidden();
    await expect(page.locator("body")).not.toContainText("sk-va9-cancel-secret");
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
      "sk-va9-cancel-secret",
    );
    await expect
      .poll(() => replaceTrigger.evaluate((el) => el === document.activeElement))
      .toBe(true);
    await replaceTrigger.click();
    await expect(replace.getByLabel("新 API Key")).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(replace).toBeHidden();
    await expect(page.locator("body")).not.toContainText("sk-va9-cancel-secret");

    // Login and About preserve real information rows.
    await page.getByTestId("manage-side").getByRole("button", { name: "当前登录" }).click();
    const loginTitle = page.getByRole("heading", { level: 1, name: "当前登录" });
    await expect(loginTitle).toBeVisible();
    expect(
      await loginTitle.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.fontSize}/${style.lineHeight}`;
      }),
    ).toBe("22px/28px");
    await expect(page.getByText("当前来源")).toBeVisible();
    const loginRows = await page
      .getByTestId("login-page")
      .locator("dl > div")
      .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
    expect(loginRows.length).toBeGreaterThanOrEqual(3);
    expect(Math.min(...loginRows)).toBeGreaterThanOrEqual(35.5);

    await page.getByTestId("manage-side").getByRole("button", { name: "关于 Larness" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "关于 Larness" })).toBeVisible();
    const aboutRows = await page
      .getByTestId("about-page")
      .locator("dl > div")
      .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
    expect(aboutRows.length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...aboutRows)).toBeGreaterThanOrEqual(35.5);

    // Logout confirmation geometry, button proportions and unblurred scrim.
    const sidebarLogout = page.getByTestId("manage-side").getByRole("button", { name: "退出登录" });
    await sidebarLogout.click();
    const logout = page.getByRole("alertdialog", { name: "退出登录？" });
    await expect(logout).toBeVisible();
    const logoutBox = await logout.boundingBox();
    expect(logoutBox?.width).toBeCloseTo(380, 0);
    expect(await logout.evaluate((element) => getComputedStyle(element).borderTopLeftRadius)).toBe(
      "22px",
    );
    expect(await logout.evaluate((element) => getComputedStyle(element).padding)).toBe(
      "22px 22px 18px",
    );
    const logoutActions = logout.locator("button").last().locator("..");
    expect(await logoutActions.evaluate((element) => getComputedStyle(element).marginTop)).toBe(
      "18px",
    );
    const cancelAction = await logout.getByRole("button", { name: "取消" }).boundingBox();
    const confirmAction = await logout.getByRole("button", { name: "退出登录" }).boundingBox();
    if (!cancelAction || !confirmAction) throw new Error("missing logout actions");
    expect(cancelAction.x).toBeLessThan(confirmAction.x);
    expect(Math.round(cancelAction.height)).toBe(32);
    expect(Math.round(confirmAction.height)).toBe(32);
    expect(Math.abs(cancelAction.width - confirmAction.width)).toBeLessThanOrEqual(1);
    const overlayBackdrop = await page.evaluate(() => {
      const overlays = Array.from(document.querySelectorAll("div")).filter((element) =>
        element.classList.contains("z-[300]"),
      );
      return overlays.map((element) => getComputedStyle(element).backdropFilter);
    });
    expect(overlayBackdrop.length).toBeGreaterThan(0);
    expect(overlayBackdrop.every((value) => value === "none")).toBe(true);
    await logout.getByRole("button", { name: "取消" }).click();
    await expect(logout).toBeHidden();
    await expect
      .poll(() => sidebarLogout.evaluate((element) => element === document.activeElement))
      .toBe(true);

    expect(pageErrors).toEqual([]);
  } finally {
    for (const id of credentialIds) {
      await api(page, `/api/credentials/${id}`, "DELETE").catch(() => undefined);
    }
  }
});

test("VA-9 mobile appearance, connection pages, web search, memory and logout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const fixtureRoot = mkdtempSync(path.join(tmpdir(), "larness-va9-mobile-"));
  const projectDir = path.join(fixtureRoot, "project");
  mkdirSync(projectDir, { recursive: true });
  let projectId: string | undefined;
  const searchIds: string[] = [];
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );

  try {
    const project = await api<{ id: string }>(page, "/api/projects", "POST", {
      name: "验收项目",
      rootPath: projectDir,
    });
    expect(project.status).toBe(201);
    projectId = project.body.id;
    await api(page, `/api/projects/${projectId}/memories`, "POST", {
      kind: "command",
      key: "va9.memory.command",
      title: "本地测试与构建命令",
      body: "日常检查使用 pnpm check。",
    });
    await api(page, `/api/projects/${projectId}/memories`, "POST", {
      kind: "fact",
      key: "va9.memory.stack",
      title: "项目技术栈与约束",
      body: "前端使用 React 与 TypeScript。",
    });
    const searchMain = await api<{ id: string }>(page, "/api/web-search/connections", "POST", {
      provider: "deepseek",
      label: "VA9 搜索主连接",
      apiKey: "sk-va9-search-secret",
    });
    expect(searchMain.status).toBe(201);
    searchIds.push(searchMain.body.id);
    const secondSearch = await api<{ id: string }>(page, "/api/web-search/connections", "POST", {
      provider: "glm",
      region: "cn",
      label: "VA9 备用搜索连接",
      apiKey: "sk-va9-glm-secret",
    });
    expect(secondSearch.status).toBe(201);
    searchIds.push(secondSearch.body.id);
    await api(page, "/api/web-search/settings", "PUT", {
      activeConnectionId: searchMain.body.id,
      maxResults: 8,
      maxSearchesPerTurn: 3,
      maxFetchesPerTurn: 2,
    });

    await page.goto("/?view=settings");
    await expect(page.getByTestId("settings-root")).toBeVisible();
    const rootTitle = page.getByRole("heading", { level: 1, name: "设置" });
    expect(
      await rootTitle.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.fontSize}/${style.lineHeight}`;
      }),
    ).toBe("32px/38px");
    expect(await overflow()).toBeLessThanOrEqual(1);

    // M29: appearance sheet uses radio dots, subtitle and no inner section heading.
    const appearanceRow = page.getByTestId("settings-root").getByRole("button", { name: /外观/ });
    await appearanceRow.click();
    const appearance = page.getByRole("dialog", { name: "外观" });
    await expect(appearance).toBeVisible();
    const appearanceBox = await appearance.boundingBox();
    expect(appearanceBox?.width).toBeCloseTo(390, 0);
    expect(appearanceBox?.y).toBeLessThanOrEqual(570);
    expect(
      await appearance.evaluate((element) => getComputedStyle(element).borderTopLeftRadius),
    ).toBe("26px");
    await expect(appearance.getByText("主题作用于对话、菜单、编辑器、终端与弹层。")).toBeVisible();
    await expect(appearance.getByRole("heading", { name: "主题" })).toHaveCount(0);
    const radioDots = appearance.getByTestId("appearance-radio");
    await expect(radioDots).toHaveCount(3);
    await expect(
      appearance.locator('[data-selected="true"] [data-testid="appearance-radio"]'),
    ).toHaveCount(1);
    await appearance.getByRole("radio", { name: "深色", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(appearance.locator("label[data-selected='true']")).toContainText("深色");
    await page.keyboard.press("Escape");
    await expect(appearance).toBeHidden();
    await expect
      .poll(() => appearanceRow.evaluate((element) => element === document.activeElement))
      .toBe(true);
    await page.evaluate(() => {
      localStorage.setItem("larness.theme", "light");
      document.documentElement.dataset.theme = "light";
      document.documentElement.style.colorScheme = "light";
    });

    // Mobile model list, add page and detail hierarchy with horizontal actions.
    await page.goto("/?view=settings&section=models");
    await expect(page.getByRole("heading", { level: 1, name: "模型与凭据" })).toBeVisible();
    const mobileAdd = page.getByRole("button", { name: "添加连接", exact: true });
    await mobileAdd.scrollIntoViewIfNeeded();
    await mobileAdd.click();
    await expect(page).toHaveURL(/\/\?view=settings&section=models&connection=new$/);
    await expect(page.getByText("用于区分同一提供方的不同凭据。")).toBeVisible();
    const mobileAddTitle = page.getByRole("heading", { level: 1, name: "添加连接" });
    await expect(mobileAddTitle).toBeVisible();
    expect(
      await mobileAddTitle.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.fontSize}/${style.lineHeight}`;
      }),
    ).toBe("17px/22px");
    const mobileSave = await textBox(page, "保存连接");
    const mobileCancel = await textBox(page, "取消");
    expect(Math.abs(mobileSave.y - mobileCancel.y)).toBeLessThanOrEqual(2);
    expect(mobileSave.x).toBeLessThan(mobileCancel.x);
    expect(mobileSave.height).toBeGreaterThanOrEqual(44);
    expect(mobileCancel.height).toBeGreaterThanOrEqual(44);
    expect(await overflow()).toBeLessThanOrEqual(1);
    await page.getByTestId("add-connection-page").getByRole("button", { name: "取消" }).click();
    await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.textContent ?? ""))
      .toContain("添加连接");

    await page.getByRole("button", { name: /E2E Key/ }).click();
    await expect(page.getByTestId("connection-detail")).toBeVisible();
    const mobileDetailTitle = page.getByRole("heading", { level: 1, name: "连接详情" });
    await expect(mobileDetailTitle).toBeVisible();
    expect(
      await mobileDetailTitle.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.fontSize}/${style.lineHeight}`;
      }),
    ).toBe("17px/22px");
    const mobileBack = page
      .getByTestId("manage-main")
      .getByRole("button", { name: "模型与凭据", exact: true });
    const mobileBackBox = await mobileBack.boundingBox();
    expect(mobileBackBox?.height).toBeCloseTo(44, 0);
    expect(await overflow()).toBeLessThanOrEqual(1);
    await mobileBack.click();
    await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.textContent ?? ""))
      .toContain("E2E Key");

    // D18/M34: web search compact enable row, note, masked keys and row action menu.
    await page.goto("/?view=settings&section=web-search");
    await expect(page.getByRole("heading", { level: 1, name: "联网搜索" })).toBeVisible();
    await expect(page.getByText("在会话中启用联网搜索")).toBeVisible();
    await expect(page.getByText("会话内的开关只影响当前会话，并在下一轮生效。")).toHaveCount(0);
    await expect(page.getByText("当前：VA9 搜索主连接")).toBeVisible();
    await expect(page.getByText("••••••", { exact: true }).first()).toBeVisible();
    await expect(page.locator("body")).not.toContainText("sk-va9-search-secret");
    await expect(page.getByRole("button", { name: "编辑 VA9 搜索主连接" })).toHaveCount(0);
    const menuTrigger = page.getByRole("button", { name: "VA9 搜索主连接 操作" });
    await expect(menuTrigger).toBeVisible();
    await menuTrigger.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    const menuBox = await menu.boundingBox();
    expect(menuBox?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((menuBox?.x ?? 0) + (menuBox?.width ?? 0)).toBeLessThanOrEqual(390);
    await expect(menu.getByRole("menuitem", { name: "设为当前 VA9 搜索主连接" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(menu.getByRole("menuitem", { name: "测试连接 VA9 搜索主连接" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "编辑 VA9 搜索主连接" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "删除 VA9 搜索主连接" })).toBeVisible();
    await menu.getByRole("menuitem", { name: "编辑 VA9 搜索主连接" }).click();
    await expect(page.getByRole("dialog", { name: "编辑搜索 Key" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "编辑搜索 Key" })).toBeHidden();
    expect(await overflow()).toBeLessThanOrEqual(1);

    // D19/M35: memory filters and budget share one compact card on a single mobile row.
    await page.goto(`/?view=settings&section=memory&scope=project&project=${projectId}`);
    await expect(page.getByRole("heading", { level: 1, name: "记忆与偏好" })).toBeVisible();
    await expect(page.getByText("本地测试与构建命令", { exact: true })).toBeVisible();
    await expect(page.getByTestId("memory-budget")).toBeVisible();
    const memoryCardContainsFilters = await page.evaluate(() => {
      const budget = document.querySelector('[data-testid="memory-budget"]');
      const card = budget?.closest(".rounded-ds-group");
      if (!card) return false;
      return (
        card.contains(
          Array.from(document.querySelectorAll("button")).find(
            (button) => button.textContent?.trim() === "项目记忆",
          ) ?? null,
        ) &&
        card.contains(document.querySelector('button[aria-label="项目"]')) &&
        card.contains(document.querySelector('button[aria-label="状态"]'))
      );
    });
    expect(memoryCardContainsFilters).toBe(true);
    const filterBoxes = await page.evaluate(() => {
      const buttons = [
        Array.from(document.querySelectorAll("button")).find(
          (button) => button.textContent?.trim() === "项目记忆",
        ),
        document.querySelector('button[aria-label="项目"]'),
        document.querySelector('button[aria-label="状态"]'),
      ];
      return buttons.map((element) => {
        const rect = element?.getBoundingClientRect();
        return rect ? { top: rect.top, bottom: rect.bottom } : null;
      });
    });
    expect(filterBoxes.every((entry) => entry !== null)).toBe(true);
    const tops = filterBoxes.map((entry) => entry?.top ?? 0);
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(4);
    expect(await overflow()).toBeLessThanOrEqual(1);

    // Login and About remain readable on mobile without horizontal overflow.
    await page.goto("/?view=settings&section=login");
    await expect(page.getByRole("heading", { level: 1, name: "当前登录" })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);
    await page.goto("/?view=settings&section=about");
    await expect(page.getByRole("heading", { level: 1, name: "关于 Larness" })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);

    // M38: mobile logout confirmation proportions, order and unblurred scrim.
    await page.goto("/?view=settings");
    const rootLogout = page.getByTestId("settings-root").getByRole("button", { name: "退出登录" });
    await rootLogout.click();
    const logout = page.getByRole("alertdialog", { name: "退出登录？" });
    await expect(logout).toBeVisible();
    const logoutBox = await logout.boundingBox();
    expect(logoutBox?.width).toBeCloseTo(340, 0);
    expect(await logout.evaluate((element) => getComputedStyle(element).borderTopLeftRadius)).toBe(
      "24px",
    );
    expect(await logout.evaluate((element) => getComputedStyle(element).padding)).toBe(
      "22px 20px 18px",
    );
    const mobileConfirm = await logout.getByRole("button", { name: "退出登录" }).boundingBox();
    const mobileCancelButton = await logout.getByRole("button", { name: "取消" }).boundingBox();
    if (!mobileConfirm || !mobileCancelButton) throw new Error("missing mobile logout actions");
    expect(Math.round(mobileConfirm.width)).toBe(300);
    expect(Math.round(mobileConfirm.height)).toBe(46);
    expect(mobileConfirm.y).toBeLessThan(mobileCancelButton.y);
    expect(Math.round(mobileCancelButton.height)).toBe(46);
    const mobileOverlay = await page.evaluate(() => {
      const overlays = Array.from(document.querySelectorAll("div")).filter((element) =>
        element.classList.contains("z-[300]"),
      );
      return overlays.map((element) => getComputedStyle(element).backdropFilter);
    });
    expect(mobileOverlay.length).toBeGreaterThan(0);
    expect(mobileOverlay.every((value) => value === "none")).toBe(true);
    await logout.getByRole("button", { name: "取消" }).click();
    await expect(logout).toBeHidden();
    await expect
      .poll(() => rootLogout.evaluate((element) => element === document.activeElement))
      .toBe(true);

    // A13: 320px key settings pages never overflow horizontally.
    await page.setViewportSize({ width: 320, height: 568 });
    const credentials = await api<{ credentials: Array<{ id: string; label: string }> }>(
      page,
      "/api/credentials",
      "GET",
    );
    const e2eCredentialId = credentials.body.credentials.find(
      (credential) => credential.label === "E2E Key",
    )?.id;
    if (!e2eCredentialId) throw new Error("missing E2E Key credential");
    for (const [url, selector, readyText] of [
      ["/?view=settings&section=models", '[data-testid="models-page"]', "E2E Key"],
      [
        `/?view=settings&section=models&connection=${e2eCredentialId}`,
        '[data-testid="connection-detail"]',
        "连接测试",
      ],
      [
        "/?view=settings&section=models&connection=new",
        '[data-testid="add-connection-page"]',
        "用于区分同一提供方的不同凭据。",
      ],
      [
        "/?view=settings&section=web-search",
        '[data-testid="web-search-page"]',
        "在会话中启用联网搜索",
      ],
      [
        `/?view=settings&section=memory&scope=project&project=${projectId}`,
        '[data-testid="memory-page"]',
        "本地测试与构建命令",
      ],
    ] as const) {
      await page.goto(url);
      await expect(page.locator(selector).first()).toBeVisible();
      await expect(page.getByText(readyText, { exact: false }).first()).toBeVisible();
      expect(await overflow()).toBeLessThanOrEqual(1);
    }

    expect(pageErrors).toEqual([]);
  } finally {
    if (projectId) {
      await api(page, `/api/projects/${projectId}`, "DELETE").catch(() => undefined);
    }
    for (const id of searchIds) {
      await api(page, `/api/web-search/connections/${id}`, "DELETE").catch(() => undefined);
    }
    rmSync(fixtureRoot, { recursive: true, force: true });
  }
});
