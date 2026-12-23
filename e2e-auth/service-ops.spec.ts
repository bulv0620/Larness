import { expect, type Page, test } from "@playwright/test";
import { registerPasskey } from "./support";

test.setTimeout(120_000);

async function services(
  page: Page,
): Promise<Array<{ targetId: string; name: string; pm2Name: string; source: string }>> {
  return page.evaluate(async () => {
    const response = await fetch("/api/service-ops/services");
    const payload = (await response.json()) as {
      items: Array<{ targetId: string; name: string; pm2Name: string; source: string }>;
    };
    return payload.items;
  });
}

test("lists real services, inspects deployment history and logs, and controls services", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.getByRole("button", { name: "运维", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=ops$/);
  await expect(page.getByRole("heading", { level: 1, name: "运维", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^api/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /^worker/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^web/ })).toBeVisible();
  await expect(page.getByText("未关联项目的 PM2 服务")).toBeVisible();
  await expect(page.getByText("external-shared")).toBeVisible();
  await expect(page.getByText("命名空间不受 Larness 管理")).toBeVisible();
  await page.getByText("本机 PM2 查询命令").click();
  await expect(page.getByText(/PM2_HOME='.*' pm2 list/)).toBeVisible();

  // Deployment-sourced service shows real deployment metadata and logs.
  await page.getByRole("button", { name: /^web/ }).click();
  const webDetail = page.getByTestId("ops-detail");
  await expect(webDetail.getByRole("heading", { name: "web", exact: true })).toBeVisible();
  await expect(webDetail.getByLabel("应用信息").getByText("2.1.0")).toBeVisible();
  await expect(webDetail.getByText("部署历史", { exact: true })).toBeVisible();
  await expect(webDetail.getByRole("list", { name: "部署历史" }).getByText("成功")).toBeVisible();
  await expect(webDetail.getByText("deployment healthy")).toBeVisible();
  await expect(webDetail.getByText("端口", { exact: true })).toHaveCount(0);
  await expect(webDetail.getByText("CPU", { exact: true })).toHaveCount(0);

  // Switch to the PM2 CLI service and use the full logs page.
  await page.getByRole("button", { name: /^api/ }).click();
  const apiDetail = page.getByTestId("ops-detail");
  await expect(apiDetail.getByRole("heading", { name: "api", exact: true })).toBeVisible();
  await expect(apiDetail.getByText(/^larness:prj_/)).toBeVisible();
  await apiDetail.getByRole("button", { name: "查看全部", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=ops&app=tgt_.+&mode=logs$/);
  await expect(page.getByRole("heading", { name: "日志", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "应用日志" })).toContainText("api ready");
  const follow = page.getByRole("switch", { name: "跟随最新日志" });
  await expect(follow).toHaveAttribute("aria-checked", "true");
  await follow.click();
  await expect(follow).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("已暂停自动跟随", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "回到最新", exact: true }).click();
  await expect(page.getByText("已回到最新日志", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "详情", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/\\?view=ops&app=${await serviceId(page, "api")}$`));
  await expect(page.getByTestId("ops-detail").getByRole("heading", { name: "api" })).toBeVisible();
  await page
    .getByTestId("ops-detail")
    .getByRole("button", { name: "查看全部", exact: true })
    .click();
  await expect(page.getByRole("switch", { name: "跟随最新日志" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByRole("switch", { name: "跟随最新日志" }).click();
  await expect(page.getByRole("switch", { name: "跟随最新日志" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("button", { name: "详情", exact: true }).click();

  // Start is direct; stop and restart require confirmation and show real results.
  await page.getByRole("button", { name: /^worker/ }).click();
  const workerDetail = page.getByTestId("ops-detail");
  await expect(workerDetail.getByRole("heading", { name: "worker", exact: true })).toBeVisible();
  await workerDetail.getByRole("button", { name: "启动应用", exact: true }).click();
  await expect(page.getByText("已启动「worker」", { exact: true })).toBeVisible();
  await expect(workerDetail.getByText("运行中", { exact: true }).first()).toBeVisible({
    timeout: 10_000,
  });
  await workerDetail.getByRole("button", { name: "停止应用", exact: true }).click();
  const stopDialog = page.getByRole("alertdialog", { name: "停止服务？" });
  await expect(stopDialog).toContainText("worker");
  await expect(stopDialog).toContainText("交付服务项目");
  await expect(stopDialog).toContainText("larness:prj_");
  await stopDialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(stopDialog).toBeHidden();
  await expect(workerDetail.getByText("运行中", { exact: true }).first()).toBeVisible();
  await workerDetail.getByRole("button", { name: "停止应用", exact: true }).click();
  await page
    .getByRole("alertdialog", { name: "停止服务？" })
    .getByRole("button", { name: "确认停止", exact: true })
    .click();
  await expect(page.getByText("已停止「worker」", { exact: true })).toBeVisible();
  await expect(workerDetail.getByText("已停止", { exact: true }).first()).toBeVisible({
    timeout: 10_000,
  });

  await page.getByRole("button", { name: /^api/ }).click();
  await page
    .getByTestId("ops-detail")
    .getByRole("button", { name: "重启应用", exact: true })
    .click();
  const restartDialog = page.getByRole("alertdialog", { name: "重启服务？" });
  await expect(restartDialog).toContainText("api");
  await restartDialog.getByRole("button", { name: "确认重启", exact: true }).click();
  await expect(page.getByText("已重启「api」", { exact: true })).toBeVisible();
  await expect(
    page.getByTestId("ops-detail").getByText("运行中", { exact: true }).first(),
  ).toBeVisible({ timeout: 10_000 });

  // A control failure is reported in a stable toast without leaking raw errors.
  await page.getByRole("button", { name: /^fragile/ }).click();
  const fragileDetail = page.getByTestId("ops-detail");
  await expect(fragileDetail.getByRole("heading", { name: "fragile" })).toBeVisible();
  await fragileDetail.getByRole("button", { name: "停止应用", exact: true }).click();
  await page
    .getByRole("alertdialog", { name: "停止服务？" })
    .getByRole("button", { name: "确认停止", exact: true })
    .click();
  await expect(page.getByText("操作失败，请刷新状态和日志后再试。", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("raw lock details")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

async function serviceId(page: Page, name: string): Promise<string> {
  const items = await services(page);
  const service = items.find((item) => item.name === name);
  if (!service) throw new Error(`missing service ${name}`);
  return service.targetId;
}

test("handles mobile ops navigation, missing entities and direct URL normalization", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerPasskey(page);

  await page.goto("/?view=ops&mode=logs&extra=1");
  await expect(page).toHaveURL(/\/\?view=ops$/);
  await expect(page.getByRole("heading", { name: "运维", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^api/ })).toBeVisible({ timeout: 15_000 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: /^api/ }).click();
  await expect(page).toHaveURL(/\/\?view=ops&app=tgt_/);
  await expect(page.getByRole("heading", { name: "应用详情", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "api", exact: true })).toBeVisible();
  const detailOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(detailOverflow).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "运维", exact: true }).last().click();
  await expect(page).toHaveURL(/\/\?view=ops$/);

  await page.goto("/?view=ops&app=tgt_missing");
  await expect(page.getByText("找不到该服务", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "返回服务列表", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=ops$/);
  await expect(page.getByRole("button", { name: /^api/ })).toBeVisible();

  await page.goto("/?view=ops&app=tgt_missing&mode=logs");
  await expect(page.getByText("找不到该服务", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "日志", exact: true })).toBeVisible();
});

test("opens the project conversation from a service and unmounts private ops on logout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  await page.getByRole("button", { name: "运维", exact: true }).click();
  await expect(page.getByRole("button", { name: /^api/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /^api/ }).click();
  await page.getByTestId("ops-detail").getByRole("button", { name: "在项目会话中处理" }).click();
  await expect(page.getByTestId("workspace-home")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "对话输入" })).toHaveValue(
    /请检查 PM2 服务 larness:prj_/,
  );

  await page.getByRole("button", { name: "运维", exact: true }).click();
  await expect(page.getByTestId("manage-shell")).toBeVisible();
  await page.evaluate(async () => {
    const session = await fetch("/api/auth/session");
    const { csrfToken } = (await session.json()) as { csrfToken: string };
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "x-csrf-token": csrfToken },
    });
  });
  await expect(page.getByRole("button", { name: "使用 Passkey 登录", exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId("manage-shell")).toHaveCount(0);
  await expect(page.getByTestId("workspace-home")).toHaveCount(0);
});
