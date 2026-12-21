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
