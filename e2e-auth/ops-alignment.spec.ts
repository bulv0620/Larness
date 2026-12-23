import { expect, type Page, test } from "@playwright/test";
import { registerPasskey } from "./support";

test.setTimeout(120_000);

interface ServiceItem {
  targetId: string;
  name: string;
  pm2Name: string;
  projectName: string | null;
}

const LOG_TEXT: Record<string, string> = {
  api: "api ready",
  worker: "worker stopped log",
  fragile: "fragile service log",
  web: "deployment healthy",
  broken: "fragile service log",
  legacy: "api ready",
};

async function listServices(page: Page): Promise<ServiceItem[]> {
  return page.evaluate(async () => {
    const response = await fetch("/api/service-ops/services");
    const payload = (await response.json()) as {
      items: Array<{
        targetId: string;
        name: string;
        pm2Name: string;
        projectName: string | null;
      }>;
    };
    return payload.items;
  });
}

test("auto-displays the first service read-only and aligns detail and logs source", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const writes: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/service-ops") && request.method() !== "GET") {
      writes.push(`${request.method()} ${url.pathname}`);
    }
  });

  const items = await listServices(page);
  expect(items.length).toBeGreaterThan(1);
  const names = items.map((item) => item.name);

  await page.goto("/?view=ops");
  await expect(page).toHaveURL(/\/\?view=ops$/);
  await expect(page.getByRole("heading", { level: 1, name: "运维", exact: true })).toBeVisible();
  const detail = page.getByTestId("ops-detail");
  await expect(detail).toBeVisible();
  const detailName = ((await detail.getByRole("heading", { level: 1 }).textContent()) ?? "").trim();
  expect(names).toContain(detailName);
  const currentRow = page.locator('[data-service-row] button[aria-current="true"]');
  await expect(currentRow).toHaveCount(1);
  await expect(currentRow).toContainText(detailName);
  expect(writes).toEqual([]);

  const headings = await detail.locator("h2").allTextContents();
  expect(headings.slice(0, 3)).toEqual(["应用信息", "日志", "应用管理"]);
  if (headings.includes("部署历史")) expect(headings.at(-1)).toBe("部署历史");
  const meta = await detail.locator("h1 + div").textContent();
  expect(meta).toContain("交付服务项目");
  expect(meta).toMatch(/PM2 命令行|部署/);
  const info = detail.getByLabel("应用信息");
  await expect(info).toContainText("PID");
  await expect(info).toContainText("版本");
  await expect(info).toContainText("健康检查");
  await expect(info).toContainText("最近观察");
  await expect(info).toContainText("PM2 服务");
  await expect(info).toContainText("命名空间");
  await expect(info).not.toContainText("端口");
  await expect(info).not.toContainText("CPU");
  await expect(info).not.toContainText("内存");

  const expectedLog = LOG_TEXT[detailName];
  expect(expectedLog).toBeDefined();
  await detail.getByRole("button", { name: "查看全部", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=ops&app=tgt_[^&]+&mode=logs$/);
  await expect(page.getByRole("heading", { level: 1, name: "日志", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "应用日志" })).toContainText(expectedLog ?? "");
  await expect(page.getByText(detailName, { exact: true }).first()).toBeVisible();

  const geometry = await page.evaluate(() => {
    const title = [...document.querySelectorAll("h1")].find(
      (element) => element.textContent?.trim() === "日志",
    );
    const container = document.querySelector('[data-testid="ops-logs-page"]');
    if (!(title instanceof HTMLElement) || !(container instanceof HTMLElement)) return null;
    const titleRect = title.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const style = getComputedStyle(title);
    return {
      delta: Math.abs(
        titleRect.left + titleRect.width / 2 - (containerRect.left + containerRect.width / 2),
      ),
      fontSize: style.fontSize,
      textAlign: style.textAlign,
    };
  });
  expect(geometry).not.toBeNull();
  if (geometry === null) throw new Error("logs title geometry missing");
  expect(geometry.delta).toBeLessThanOrEqual(1);
  expect(geometry.fontSize).toBe("17px");
  expect(geometry.textAlign).toBe("center");

  await page.getByRole("button", { name: "详情", exact: true }).click();
  await expect(
    page.getByTestId("ops-detail").getByRole("heading", { name: detailName }),
  ).toBeVisible();

  await page.getByRole("button", { name: /^web/ }).click();
  const webDetail = page.getByTestId("ops-detail");
  await expect(webDetail.getByRole("heading", { name: "web", exact: true })).toBeVisible();
  expect(await webDetail.locator("h2").allTextContents()).toEqual([
    "应用信息",
    "日志",
    "应用管理",
    "部署历史",
  ]);
  await expect(webDetail.getByLabel("应用信息")).toContainText("2.1.0");
  await expect(webDetail.getByText("deployment healthy")).toBeVisible();
  await webDetail.getByRole("button", { name: "查看全部", exact: true }).click();
  const webLogs = page.getByRole("region", { name: "应用日志" });
  await expect(webLogs).toContainText("deployment healthy");
  await expect(webLogs).not.toContainText("api ready");
  await expect(page.getByText("web", { exact: true }).first()).toBeVisible();

  await page.goto("/?view=ops&app=tgt_missing_va11");
  await expect(page.getByText("找不到该服务", { exact: true })).toBeVisible();
  await expect(page.locator('[data-service-row] button[aria-current="true"]')).toHaveCount(0);
  await page.getByRole("button", { name: "返回服务列表", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=ops$/);
  await expect(page.getByText("选择一个正式应用", { exact: true })).toBeVisible();
  await expect(page.getByTestId("ops-detail")).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("binds stop/restart confirmation to the chosen service and maps permission errors", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const items = await listServices(page);
  const api = items.find((item) => item.name === "api");
  const web = items.find((item) => item.name === "web");
  if (api === undefined || web === undefined) throw new Error("ops fixture services missing");
  const controlRequests: Array<{ url: string; body: Record<string, unknown> }> = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.pathname.startsWith("/api/service-ops/services/") &&
      url.pathname.endsWith("/control") &&
      request.method() === "POST"
    ) {
      controlRequests.push({
        url: url.pathname,
        body: JSON.parse(request.postData() ?? "{}") as Record<string, unknown>,
      });
    }
  });

  await page.goto("/?view=ops");
  await page.getByRole("button", { name: /^api/ }).click();
  const apiDetail = page.getByTestId("ops-detail");
  await expect(apiDetail.getByRole("heading", { name: "api", exact: true })).toBeVisible();

  await apiDetail.getByRole("button", { name: "停止应用", exact: true }).click();
  const apiStop = page.getByRole("alertdialog", { name: "停止服务？" });
  await expect(apiStop).toContainText("api");
  await expect(apiStop).toContainText("交付服务项目");
  await expect(apiStop).toContainText(api.pm2Name);
  await expect(apiStop).toContainText("停止后服务将无法访问");
  await apiStop.getByRole("button", { name: "取消", exact: true }).click();
  await expect(apiStop).toBeHidden();
  expect(controlRequests).toEqual([]);

  await page.getByRole("button", { name: /^web/ }).click();
  const webDetail = page.getByTestId("ops-detail");
  await expect(webDetail.getByRole("heading", { name: "web", exact: true })).toBeVisible();
  await webDetail.getByRole("button", { name: "停止应用", exact: true }).click();
  const webStop = page.getByRole("alertdialog", { name: "停止服务？" });
  await expect(webStop).toContainText("web");
  await expect(webStop).toContainText(web.pm2Name);
  await expect(webStop).not.toContainText(api.pm2Name);
  await webStop.getByRole("button", { name: "取消", exact: true }).click();
  await expect(webStop).toBeHidden();
  expect(controlRequests).toEqual([]);

  await page.getByRole("button", { name: /^api/ }).click();
  await expect(apiDetail.getByRole("heading", { name: "api", exact: true })).toBeVisible();
  await apiDetail.getByRole("button", { name: "重启应用", exact: true }).click();
  const apiRestart = page.getByRole("alertdialog", { name: "重启服务？" });
  await expect(apiRestart).toContainText("api");
  await expect(apiRestart).toContainText(api.pm2Name);
  await expect(apiRestart).not.toContainText(web.pm2Name);
  await apiRestart.getByRole("button", { name: "确认重启", exact: true }).click();
  await expect(page.getByText("已重启「api」", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => controlRequests.length).toBe(1);
  expect(controlRequests[0]?.url).toBe(
    `/api/service-ops/services/${encodeURIComponent(api.targetId)}/control`,
  );
  expect(controlRequests[0]?.body).toMatchObject({
    action: "restart",
    expectedPm2Name: api.pm2Name,
    confirmed: true,
  });
  expect(controlRequests[0]?.body.expectedPm2Name).not.toBe(web.pm2Name);

  await page.route("**/api/service-ops/services/*/control", async (route) => {
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "FORBIDDEN", message: "raw permission details" } }),
    });
  });
  await apiDetail.getByRole("button", { name: "停止应用", exact: true }).click();
  const permissionDialog = page.getByRole("alertdialog", { name: "停止服务？" });
  await expect(permissionDialog).toContainText(api.pm2Name);
  await permissionDialog.getByRole("button", { name: "确认停止", exact: true }).click();
  await expect(page.getByText("当前操作没有权限。", { exact: true })).toBeVisible();
  await expect(page.getByText("raw permission details", { exact: true })).toHaveCount(0);
  await expect(permissionDialog).toBeHidden();
  await expect.poll(() => controlRequests.length).toBe(2);
  expect(controlRequests[1]?.url).toBe(
    `/api/service-ops/services/${encodeURIComponent(api.targetId)}/control`,
  );
  expect(controlRequests[1]?.body).toMatchObject({
    action: "stop",
    expectedPm2Name: api.pm2Name,
    confirmed: true,
  });
  await page.unroute("**/api/service-ops/services/*/control");
});
