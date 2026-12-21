import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { registerPasskey } from "./support";

test.setTimeout(120_000);

interface ApiResult<T> {
  status: number;
  body: T;
}

async function api<T>(
  page: import("@playwright/test").Page,
  pathname: string,
  method: string,
  body?: unknown,
): Promise<ApiResult<T>> {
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
  ) as Promise<ApiResult<T>>;
}

async function seedMemoryProject(page: import("@playwright/test").Page): Promise<{
  projectDir: string;
  projectId: string;
  memoryA: string;
  memoryB: string;
}> {
  const projectDir = mkdtempSync(path.join(tmpdir(), "larness-memory-nav-"));
  const createdProject = await api<{ id: string }>(page, "/api/projects", "POST", {
    name: "记忆历史验收",
    rootPath: projectDir,
  });
  expect(createdProject.status).toBe(201);
  const projectId = createdProject.body.id;
  const memoryA = await api<{ id: string }>(page, `/api/projects/${projectId}/memories`, "POST", {
    kind: "fact",
    key: "nav.memory.a",
    title: "浏览器记忆 A",
    body: "body-a",
  });
  expect(memoryA.status).toBe(201);
  const memoryB = await api<{ id: string }>(page, `/api/projects/${projectId}/memories`, "POST", {
    kind: "fact",
    key: "nav.memory.b",
    title: "浏览器记忆 B",
    body: "body-b",
  });
  expect(memoryB.status).toBe(201);
  return {
    projectDir,
    projectId,
    memoryA: memoryA.body.id,
    memoryB: memoryB.body.id,
  };
}

async function cleanupMemoryProject(
  page: import("@playwright/test").Page,
  projectId: string,
  projectDir: string,
): Promise<void> {
  await api(page, `/api/projects/${projectId}`, "DELETE").catch(() => undefined);
  rmSync(projectDir, { recursive: true, force: true });
}

async function historyIndex(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => {
    const state = window.history.state as { idx?: number } | null;
    return typeof state?.idx === "number" ? state.idx : -1;
  });
}

test("protects unsaved memory edits across browser back, overlay, in-app back and save", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const seeded = await seedMemoryProject(page);
  const { projectId, memoryA, memoryB } = seeded;
  const listUrl = `/?view=settings&section=memory&scope=project&project=${projectId}`;
  const detailAUrl = `${listUrl}&memory=${memoryA}`;
  const detailBUrl = `${listUrl}&memory=${memoryB}`;

  try {
    await page.goto(listUrl);
    await expect(page.getByText("浏览器记忆 A", { exact: true })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("button", { name: /浏览器记忆 A/ }).click();
    await expect(page).toHaveURL(new RegExp(`memory=${memoryA}`));
    const detail = page.getByTestId("memory-detail");
    await expect(detail).toBeVisible();
    const title = detail.getByLabel("标题");
    await title.fill("浏览器后退草稿");
    const detailIdx = await historyIndex(page);
    const leave = page.getByRole("alertdialog", { name: "放弃未保存的更改？" });

    await page.goBack();
    await expect(leave).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`memory=${memoryA}`));
    await expect(title).toHaveValue("浏览器后退草稿");
    expect(await historyIndex(page)).toBe(detailIdx);
    await leave.getByRole("button", { name: "取消" }).click();
    await expect(leave).toBeHidden();
    await expect(page).toHaveURL(detailAUrl);
    await expect(title).toHaveValue("浏览器后退草稿");
    expect(await historyIndex(page)).toBe(detailIdx);

    // System/browser back closes the temporary forget overlay before unsaved leave protection.
    await detail.getByRole("button", { name: "忘记" }).click();
    const forget = page.getByRole("alertdialog", { name: "忘记这条记忆？" });
    await expect(forget).toBeVisible();
    await page.goBack();
    await expect(forget).toBeHidden();
    await expect(leave).toBeHidden();
    await expect(page).toHaveURL(detailAUrl);
    await expect(title).toHaveValue("浏览器后退草稿");
    expect(await historyIndex(page)).toBe(detailIdx);

    // Repeated back keeps one dialog and restores the history position each time.
    await page.goBack();
    await expect(leave).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("alertdialog", { name: "放弃未保存的更改？" })).toHaveCount(1);
    await expect(page).toHaveURL(detailAUrl);
    await expect(title).toHaveValue("浏览器后退草稿");
    expect(await historyIndex(page)).toBe(detailIdx);
    await leave.getByRole("button", { name: "取消" }).click();
    await expect(leave).toBeHidden();
    await expect(title).toHaveValue("浏览器后退草稿");

    await page.goBack();
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "放弃更改" }).click();
    await expect(page).toHaveURL(listUrl);
    await expect(leave).toBeHidden();
    await expect(page.getByTestId("memory-detail")).toHaveCount(0);
    expect(await historyIndex(page)).toBe(detailIdx - 1);

    // Saving clears the guard, so a real browser back leaves without confirmation.
    await page.getByRole("button", { name: /nav\.memory\.a/ }).click();
    await expect(page).toHaveURL(detailAUrl);
    const savedDetail = page.getByTestId("memory-detail");
    await expect(savedDetail).toBeVisible();
    const savedTitle = savedDetail.getByLabel("标题");
    await savedTitle.fill("已保存后离开");
    await savedDetail.getByRole("button", { name: "保存" }).click();
    await expect(page.getByText("记忆已保存")).toBeVisible();
    await expect(savedTitle).toHaveValue("已保存后离开");
    await page.goBack();
    await expect(page).toHaveURL(listUrl);
    await expect(leave).toBeHidden();

    // In-app detail back uses the same guard and executes the traversal only once.
    await page.getByRole("button", { name: /nav\.memory\.a/ }).click();
    await expect(page).toHaveURL(detailAUrl);
    const inAppDetail = page.getByTestId("memory-detail");
    const inAppTitle = inAppDetail.getByLabel("标题");
    await expect(inAppTitle).toHaveValue("已保存后离开");
    await inAppTitle.fill("应用内返回草稿");
    const backButton = page.getByTestId("manage-shell").locator('button[aria-label="记忆与偏好"]');
    await backButton.click();
    await expect(leave).toBeVisible();
    await expect(page).toHaveURL(detailAUrl);
    await expect(inAppTitle).toHaveValue("应用内返回草稿");
    await leave.getByRole("button", { name: "取消" }).click();
    await expect(leave).toBeHidden();
    await expect(page).toHaveURL(detailAUrl);
    await expect(inAppTitle).toHaveValue("应用内返回草稿");
    await backButton.click();
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "放弃更改" }).click();
    await expect(page).toHaveURL(listUrl);
    await expect(leave).toBeHidden();

    // Directly opened new-memory form is also protected on browser back.
    await page.getByRole("button", { name: "新建记忆" }).click();
    await expect(page).toHaveURL(/memory=new/);
    const create = page.getByTestId("memory-create");
    await create.getByLabel("key").fill("browser.new.draft");
    await create.getByLabel("标题").fill("新建浏览器草稿");
    await page.goBack();
    await expect(leave).toBeVisible();
    await expect(page).toHaveURL(/memory=new/);
    await expect(create.getByLabel("标题")).toHaveValue("新建浏览器草稿");
    await leave.getByRole("button", { name: "取消" }).click();
    await expect(leave).toBeHidden();
    await page.goBack();
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "放弃更改" }).click();
    await expect(page).toHaveURL(listUrl);

    // Create a real same-document forward entry to about, then guard page.goForward().
    await page.getByRole("button", { name: /浏览器记忆 B/ }).click();
    await expect(page).toHaveURL(detailBUrl);
    const forwardDetail = page.getByTestId("memory-detail");
    await expect(forwardDetail.getByLabel("标题")).toHaveValue("浏览器记忆 B");
    await page.evaluate(
      ({ target }) =>
        new Promise<void>((resolve) => {
          const onPop = () => {
            window.removeEventListener("popstate", onPop);
            resolve();
          };
          window.addEventListener("popstate", onPop);
          const state = window.history.state as Record<string, unknown> | null;
          const idx = typeof state?.idx === "number" ? state.idx : 0;
          window.history.pushState(
            { ...(state ?? {}), idx: idx + 1, key: "forward-about", usr: null },
            "",
            target,
          );
          window.history.back();
        }),
      { target: "/?view=settings&section=about" },
    );
    await expect(page).toHaveURL(detailBUrl);
    const forwardTitle = forwardDetail.getByLabel("标题");
    await forwardTitle.fill("前进保护草稿");
    const forwardIdx = await historyIndex(page);
    expect(forwardIdx).toBeGreaterThan(0);
    await page.goForward();
    await expect(leave).toBeVisible();
    await expect(page).toHaveURL(detailBUrl);
    await expect(forwardTitle).toHaveValue("前进保护草稿");
    expect(await historyIndex(page)).toBe(forwardIdx);
    await leave.getByRole("button", { name: "取消" }).click();
    await expect(leave).toBeHidden();
    await expect(forwardTitle).toHaveValue("前进保护草稿");
    await page.goForward();
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "放弃更改" }).click();
    await expect(page).toHaveURL(/section=about$/);
    await expect(page.getByRole("heading", { name: "关于 Larness" })).toBeVisible();
    await expect(leave).toBeHidden();
    expect(pageErrors).toEqual([]);
  } finally {
    await cleanupMemoryProject(page, projectId, seeded.projectDir);
  }
});

test("session loss and explicit logout bypass unsaved memory protection safely", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  const browserDialogs: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("dialog", async (dialog) => {
    browserDialogs.push(dialog.type());
    await dialog.dismiss();
  });
  const seeded = await seedMemoryProject(page);
  const { projectId, memoryA } = seeded;
  const listUrl = `/?view=settings&section=memory&scope=project&project=${projectId}`;
  const detailUrl = `${listUrl}&memory=${memoryA}`;
  const loginButton = page.getByRole("button", { name: "使用 Passkey 登录", exact: true });

  try {
    await page.goto(listUrl);
    await page.getByRole("button", { name: /浏览器记忆 A/ }).click();
    await expect(page).toHaveURL(detailUrl);
    const detail = page.getByTestId("memory-detail");
    await expect(detail).toBeVisible();
    await detail.getByLabel("标题").fill("认证失效草稿");
    const leave = page.getByRole("alertdialog", { name: "放弃未保存的更改？" });

    // Leave the unsaved confirmation open, then invalidate the server session.
    await page.goBack();
    await expect(leave).toBeVisible();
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
    await expect(loginButton).toBeVisible({ timeout: 15_000 });
    await expect(leave).toBeHidden();
    await expect(page.getByTestId("manage-shell")).toHaveCount(0);
    await expect(page.getByTestId("workspace-home")).toHaveCount(0);

    // Re-authenticate with the existing virtual authenticator for the logout case.
    await loginButton.click();
    await expect(page.getByTestId("manage-shell")).toBeVisible({ timeout: 15_000 });
    await expect(loginButton).toBeHidden();
    await page.goto(listUrl);
    await page.getByRole("button", { name: /浏览器记忆 A/ }).click();
    await expect(page).toHaveURL(detailUrl);
    const logoutDetail = page.getByTestId("memory-detail");
    await expect(logoutDetail).toBeVisible();
    await expect(logoutDetail.getByLabel("标题")).toHaveValue("浏览器记忆 A");
    await logoutDetail.getByLabel("标题").fill("退出登录草稿");

    const sidebar = page.getByTestId("manage-side");
    await sidebar.getByRole("button", { name: "退出登录" }).click();
    const logoutConfirm = page.getByRole("alertdialog", { name: "退出登录？" });
    await expect(logoutConfirm).toBeVisible();
    await logoutConfirm.getByRole("button", { name: "退出登录" }).click();
    await expect(loginButton).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("alertdialog", { name: "放弃未保存的更改？" })).toHaveCount(0);
    await expect(page.getByTestId("manage-shell")).toHaveCount(0);
    expect(browserDialogs).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    await loginButton.click({ timeout: 2_000 }).catch(() => undefined);
    await page
      .getByTestId("workspace-home")
      .waitFor({ state: "visible", timeout: 5_000 })
      .catch(() => undefined);
    await cleanupMemoryProject(page, projectId, seeded.projectDir);
  }
});

test("manages real project and global memories with project settings and unsaved guard", async ({
  page,
}) => {
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const projectDir = mkdtempSync(path.join(tmpdir(), "larness-memory-e2e-"));
  let projectId: string | undefined;

  try {
    const createdProject = await api<{ id: string }>(page, "/api/projects", "POST", {
      name: "记忆验收",
      rootPath: projectDir,
    });
    expect(createdProject.status).toBe(201);
    projectId = createdProject.body.id;

    const seeded = await api<{ id: string }>(page, `/api/projects/${projectId}/memories`, "POST", {
      kind: "command",
      key: "e2e.command.memory",
      title: "E2E 命令记忆",
      body: "pnpm test",
    });
    expect(seeded.status).toBe(201);
    const memoryId = seeded.body.id;

    await page.goto(`/?view=settings&section=memory&scope=project&project=${projectId}`);
    await expect(page.getByRole("heading", { level: 1, name: "记忆与偏好" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("E2E 命令记忆", { exact: true })).toBeVisible();
    await expect(page.getByTestId("memory-budget")).toBeVisible();
    const projectToggle = page.getByRole("switch", { name: "启用项目记忆" });
    await expect(projectToggle).toHaveAttribute("aria-checked", "true");

    await projectToggle.click();
    await expect(page.getByText("项目记忆设置已更新")).toBeVisible();
    await page.reload();
    await expect(page.getByText("项目记忆已停用")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("switch", { name: "启用项目记忆" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await page.getByRole("switch", { name: "启用项目记忆" }).click();
    await expect(page.getByText("项目记忆设置已更新")).toBeVisible();
    await expect(page.getByText("E2E 命令记忆", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: /E2E 命令记忆/ }).click();
    await expect(page).toHaveURL(new RegExp(`memory=${memoryId}`));
    const detail = page.getByTestId("memory-detail");
    await expect(detail).toBeVisible();
    const titleInput = detail.getByLabel("标题");
    const bodyInput = detail.getByLabel("内容");
    await expect(titleInput).toHaveValue("E2E 命令记忆");
    await titleInput.fill("E2E 命令记忆 已改");
    await bodyInput.fill("pnpm test --run");
    await detail.getByRole("button", { name: "保存" }).click();
    await expect(page.getByText("记忆已保存")).toBeVisible();
    await expect(page).not.toHaveURL(/E2E|pnpm/);
    await page.reload();
    await expect(detail.getByLabel("标题")).toHaveValue("E2E 命令记忆 已改", {
      timeout: 15_000,
    });
    await expect(detail.getByLabel("内容")).toHaveValue("pnpm test --run");

    await detail.getByLabel("标题").fill("未保存标题");
    await page.getByRole("button", { name: "跨项目偏好" }).click();
    const leave = page.getByRole("alertdialog", { name: "放弃未保存的更改？" });
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "取消" }).click();
    await expect(leave).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`memory=${memoryId}`));
    await expect(detail.getByLabel("标题")).toHaveValue("未保存标题");

    await page.getByRole("button", { name: "跨项目偏好" }).click();
    const leaveAgain = page.getByRole("alertdialog", { name: "放弃未保存的更改？" });
    await leaveAgain.getByRole("button", { name: "放弃更改" }).click();
    await expect(page).toHaveURL(/scope=global/);
    await expect(page.getByRole("heading", { level: 1, name: "记忆与偏好" })).toBeVisible();

    await page.getByRole("button", { name: "新建记忆" }).click();
    const create = page.getByTestId("memory-create");
    await create.getByLabel("key").fill("e2e.global.preference");
    await create.getByLabel("标题").fill("E2E 全局偏好");
    await create.getByLabel("内容").fill("保持简洁");
    await create.getByRole("button", { name: "保存" }).click();
    await expect(page.getByText("记忆已创建")).toBeVisible();
    await expect(page).toHaveURL(/memory=mem_/);
    const globalDetail = page.getByTestId("memory-detail");
    await expect(globalDetail.getByLabel("标题")).toHaveValue("E2E 全局偏好");
    await globalDetail.getByRole("button", { name: "忘记" }).click();
    const forget = page.getByRole("alertdialog", { name: "忘记这条记忆？" });
    await expect(forget).toContainText("90 天内不会被重新学习");
    await forget.getByRole("button", { name: "忘记" }).click();
    await expect(page).toHaveURL(/scope=global$/);
    await expect(page.getByText("记忆已忘记")).toBeVisible();
    await expect(page.getByText("E2E 全局偏好", { exact: true })).toHaveCount(0);

    await page.goto(
      `/?view=settings&section=memory&scope=project&project=${projectId}&memory=${memoryId}`,
    );
    const projectDetail = page.getByTestId("memory-detail");
    await expect(projectDetail.getByLabel("标题")).toHaveValue("E2E 命令记忆 已改", {
      timeout: 15_000,
    });
    await projectDetail.getByRole("button", { name: "忘记" }).click();
    const forgetProject = page.getByRole("alertdialog", { name: "忘记这条记忆？" });
    await forgetProject.getByRole("button", { name: "忘记" }).click();
    await expect(page).toHaveURL(new RegExp(`project=${projectId}$`));
    await expect(page.getByText("E2E 命令记忆 已改", { exact: true })).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  } finally {
    if (projectId) {
      await api(page, `/api/projects/${projectId}`, "DELETE").catch(() => undefined);
    }
    rmSync(projectDir, { recursive: true, force: true });
  }
});
