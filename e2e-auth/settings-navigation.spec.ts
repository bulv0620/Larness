import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
          "content-type": "application/json",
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

async function replaceEditor(page: Page, text: string): Promise<void> {
  await page.getByRole("textbox", { name: "文件内容", exact: true }).focus();
  const modifier = await page.evaluate(() =>
    navigator.userAgent.includes("Macintosh") ? "Meta" : "Control",
  );
  await page.keyboard.press(`${modifier}+A`);
  await page.keyboard.insertText(text);
}

test("keeps draft, attachment, file draft and running task across settings", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const projectDir = mkdtempSync(path.join(tmpdir(), "larness-settings-nav-"));
  writeFileSync(path.join(projectDir, "note.txt"), "seed\n");
  let projectId: string | undefined;

  try {
    const created = await api<{ id: string }>(page, "/api/projects", "POST", {
      name: "导航连续性",
      rootPath: projectDir,
    });
    expect(created.status).toBe(201);
    projectId = created.body.id;
    await page.reload();
    await page.getByRole("button", { name: "在 导航连续性 中新建会话" }).click({
      timeout: 15_000,
    });

    const input = page.getByLabel("对话输入");
    await expect(input).toBeVisible();
    await input.fill("保留的设置草稿");
    await input.evaluate((element) => {
      const png =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a44QAAAAASUVORK5CYII=";
      const bytes = Uint8Array.from(atob(png), (character) => character.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], "fixture.png", { type: "image/png" }));
      element.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
      );
    });
    const draftChip = page
      .getByTestId("attachment-chip")
      .getByRole("button", { name: "fixture.png", exact: true });
    await expect(draftChip).toBeVisible();

    const resources = page.getByLabel("项目资源", { exact: true });
    await resources.getByRole("button", { name: "打开文件 note.txt", exact: true }).dblclick();
    const editor = page.getByRole("textbox", { name: "文件内容", exact: true });
    await expect(editor).toBeVisible({ timeout: 30_000 });
    await replaceEditor(page, "settings draft\n");
    await expect(page.locator(".view-lines").first()).toContainText("settings draft");

    await page.getByRole("button", { name: "设置", exact: true }).click();
    await expect(page.getByTestId("manage-shell")).toBeVisible();
    await expect(page.getByTestId("workspace-home")).toHaveAttribute("hidden", "");
    const sidebar = await page.getByTestId("manage-side").elementHandle();
    if (sidebar === null) throw new Error("missing management sidebar");
    for (const section of [
      "外观",
      "模型与凭据",
      "联网搜索",
      "记忆与偏好",
      "当前登录",
      "关于 Larness",
    ]) {
      await page
        .getByTestId("manage-side")
        .getByRole("button", { name: section, exact: true })
        .click();
      expect(await sidebar.evaluate((element) => element.isConnected)).toBe(true);
    }
    await page.getByTestId("manage-side").getByRole("button", { name: "返回工作空间" }).click();
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(input).toHaveValue("保留的设置草稿");
    await expect(draftChip).toBeVisible();
    await expect(page.getByRole("button", { name: "恢复 note.txt" })).toBeVisible();
    await page.getByRole("button", { name: "恢复 note.txt" }).click();
    await expect(page.getByRole("tab", { name: /note\.txt/ })).toBeVisible();
    await expect(page.locator(".view-lines").first()).toContainText("settings draft");
    await page.getByRole("button", { name: "隐藏窗口", exact: true }).click();
    await expect(page.getByRole("button", { name: "恢复 note.txt" })).toBeVisible();

    await page.getByRole("button", { name: "移除 fixture.png" }).click();
    await input.fill("conversation plan cancel");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByRole("button", { name: "停止执行" })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("manage-side").getByRole("button", { name: "关于 Larness" }).click();
    await expect(page.getByRole("heading", { name: "关于 Larness" })).toBeVisible();
    await page.getByTestId("manage-side").getByRole("button", { name: "返回工作空间" }).click();
    await expect(page.getByRole("button", { name: "停止执行" })).toBeVisible();
    await expect(page.getByRole("button", { name: "恢复 note.txt" })).toBeVisible();
    await page.getByRole("button", { name: "停止执行" }).click();
    await expect(page.getByText("已停止当前执行。")).toBeVisible({ timeout: 20_000 });
    expect(pageErrors).toEqual([]);
  } finally {
    if (projectId) {
      await api(page, `/api/projects/${projectId}`, "DELETE").catch(() => undefined);
    }
    rmSync(projectDir, { recursive: true, force: true });
  }
});

test("keeps management shell across history, temporary failures and real section data", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.getByRole("button", { name: "设置", exact: true }).click();
  await expect(page.getByTestId("settings-root")).toBeVisible();
  let sidebar = await page.getByTestId("manage-side").elementHandle();
  if (sidebar === null) throw new Error("missing sidebar");
  await page.getByTestId("manage-side").getByRole("button", { name: "关于 Larness" }).click();
  await expect(page).toHaveURL(/section=about$/);
  await expect(page.getByRole("heading", { name: "关于 Larness" })).toBeVisible();
  await page.getByTestId("manage-side").getByRole("button", { name: "当前登录" }).click();
  await expect(page.getByRole("heading", { name: "当前登录" })).toBeVisible();
  await expect(page.getByText(`${process.env.LARNESS_E2E_PORT ?? "3210"}`)).toBeVisible();
  expect(await sidebar.evaluate((element) => element.isConnected)).toBe(true);

  await page.goBack();
  await expect(page.getByTestId("workspace-home")).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/section=login$/);
  await expect(page.getByRole("heading", { name: "当前登录" })).toBeVisible();
  sidebar = await page.getByTestId("manage-side").elementHandle();
  await page.getByTestId("manage-side").getByRole("button", { name: "返回工作空间" }).click();
  await expect(page.getByTestId("workspace-home")).toBeVisible();

  await page.route("**/api/credentials", (route) => route.abort());
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByTestId("manage-side").getByRole("button", { name: "模型与凭据" }).click();
  await expect(page.getByText("模型连接读取失败，请重试。")).toBeVisible();
  await expect(page.getByTestId("manage-shell")).toBeVisible();
  await expect(page.getByTestId("workspace-home")).toHaveAttribute("hidden", "");
  await page.unroute("**/api/credentials");
  await page.getByRole("button", { name: "重试" }).click();
  await expect(page.getByRole("button", { name: /E2E Key.*2 个模型/ })).toBeVisible();

  await page.goto("/?view=settings&section=models&connection=missing&extra=1");
  await expect(page).toHaveURL(/\/\?view=settings&section=models&connection=missing$/);
  await expect(page.getByText("找不到该连接")).toBeVisible();
  await page.getByRole("button", { name: "返回模型与凭据" }).click();
  await expect(page).toHaveURL(/\/\?view=settings&section=models$/);
  await expect(page.getByRole("button", { name: /E2E Key.*2 个模型/ })).toBeVisible();

  await page.goto("/?view=settings&section=unknown&foo=bar");
  await expect(page).toHaveURL(/\/\?view=settings$/);
  await expect(page.getByTestId("settings-root")).toBeVisible();

  await page.goto("/?view=settings&section=appearance");
  await page.getByRole("radio", { name: "深色", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark", { timeout: 15_000 });
  await page.getByRole("radio", { name: "浅色", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(pageErrors).toEqual([]);
});

test("supports mobile drawer navigation, appearance sheet back and overlay system back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerPasskey(page);
  await page.getByRole("button", { name: "打开导航" }).click();
  for (const label of ["新建对话", "待处理", "自动化", "运维"]) {
    await expect(page.getByRole("button", { name: label }).last()).toBeVisible();
  }
  await expect(page.getByRole("textbox", { name: "搜索项目或会话" })).toBeVisible();
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=settings$/);
  await expect(page.getByTestId("settings-root")).toBeVisible();

  await page.getByRole("button", { name: /^外观/ }).click();
  await expect(page).toHaveURL(/section=appearance$/);
  const sheet = page.getByRole("dialog", { name: "外观" });
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/\?view=settings$/);
  await expect(page.getByTestId("settings-root")).toBeVisible();
  await page.waitForTimeout(100);
  await expect(page.locator(":focus")).toContainText("外观");

  await page.getByRole("button", { name: /模型与凭据/ }).click();
  await expect(page).toHaveURL(/section=models$/);
  await page.getByRole("button", { name: /E2E Key.*2 个模型/ }).click();
  await expect(page.getByTestId("connection-detail")).toBeVisible();
  const detailUrl = page.url();
  await page.getByRole("button", { name: "更换凭据" }).click();
  await expect(page.getByRole("dialog", { name: "更换凭据" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "更换凭据" })).toBeHidden();
  await expect(page).toHaveURL(detailUrl);
  await expect(page.getByTestId("connection-detail")).toBeVisible();
  await page.getByRole("button", { name: "模型与凭据", exact: true }).last().click();
  await expect(page).toHaveURL(/section=models$/);
  await expect(page.getByRole("button", { name: /E2E Key.*2 个模型/ })).toBeVisible();
});

test("unmounts private management when a protected settings request loses authentication", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await registerPasskey(page);
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await expect(page.getByTestId("manage-shell")).toBeVisible();

  const logoutStatus = await page.evaluate(async () => {
    const session = await fetch("/api/auth/session");
    const { csrfToken } = (await session.json()) as { csrfToken: string };
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "x-csrf-token": csrfToken },
    });
    return response.status;
  });
  expect(logoutStatus).toBeLessThan(300);
  await page.evaluate(() => {
    const buttons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[data-testid="manage-side"] button'),
    );
    buttons.find((button) => button.textContent?.includes("模型与凭据"))?.click();
  });
  await expect(page.getByRole("button", { name: "使用 Passkey 登录", exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId("manage-shell")).toHaveCount(0);
  await expect(page.getByTestId("workspace-home")).toHaveCount(0);
});
