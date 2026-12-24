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
      return { status: response.status, body: parsed as T };
    },
    { pathname, method, body },
  );
}

async function listJobs(
  page: Page,
): Promise<Array<{ id: string; name: string; enabled: boolean; schedule: unknown }>> {
  const response = await api<{
    items: Array<{ id: string; name: string; enabled: boolean; schedule: unknown }>;
  }>(page, "/api/jobs", "GET");
  expect(response.status).toBe(200);
  return response.body.items;
}

async function cleanupJobs(page: Page, ids: string[]): Promise<void> {
  for (const id of ids) {
    await api(page, `/api/jobs/${encodeURIComponent(id)}`, "DELETE").catch(() => undefined);
  }
}

async function createJobViaApi(
  page: Page,
  name: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const response = await api<{ id: string }>(page, "/api/jobs", "POST", {
    name,
    projectId: null,
    kind: "script",
    schedule: { type: "cron", expression: "0 9 * * *", timezone: "Asia/Shanghai" },
    enabled: true,
    timeoutSeconds: 600,
    missedPolicy: "skip",
    script: { source: 'console.log("hello")' },
    ...overrides,
  });
  expect(response.status).toBe(201);
  return response.body.id;
}

test("creates, validates, runs, reloads and deletes a script automation job", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const existing = await listJobs(page);
  await cleanupJobs(
    page,
    existing.map((job) => job.id),
  );

  await page.getByRole("button", { name: "自动化", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=automation$/);
  await expect(page.getByRole("heading", { level: 1, name: "自动化", exact: true })).toBeVisible();
  await expect(page.getByText("还没有自动化任务", { exact: true })).toBeVisible();

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 590 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(page.getByText("还没有自动化任务", { exact: true })).toBeVisible();
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole("button", { name: "新建任务", exact: true }).first().click();
  await expect(page).toHaveURL(/\/\?view=automation&mode=create$/);
  await expect(page.getByRole("heading", { name: "新建任务", exact: true })).toBeVisible();
  await page.getByLabel("任务名称").fill("E2E Cron");
  await page.getByLabel("时区（IANA）").fill("Asia/Shanghai");
  await page.getByLabel("Cron（分 时 日 月 周）").fill("0 99 * * *");
  await page.getByRole("button", { name: "创建任务", exact: true }).click();
  await expect(page.getByText("Cron 表达式无效，请检查后重试。")).toBeVisible();
  await expect(page.getByLabel("Cron（分 时 日 月 周）")).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(/\/\?view=automation&mode=create$/);
  await expect(page.getByLabel("任务名称")).toHaveValue("E2E Cron");

  await page.getByLabel("Cron（分 时 日 月 周）").fill("*/5 * * * *");
  await page.getByRole("button", { name: "创建任务", exact: true }).click();
  await expect(page).toHaveURL(/\/\?view=automation&task=job_[A-Za-z0-9_-]+$/);
  await expect(page.getByRole("heading", { name: "E2E Cron", exact: true })).toBeVisible();
  await expect(
    page.getByTestId("automation-detail").getByText("Cron */5 * * * * · Asia/Shanghai"),
  ).toBeVisible();
  const jobId = new URL(page.url()).searchParams.get("task") ?? "";
  expect(jobId).not.toBe("");

  try {
    await page.getByRole("button", { name: "立即运行", exact: true }).click();
    await expect(page.getByText("已开始运行", { exact: true })).toBeVisible();
    const runRow = page.getByRole("button", { name: /· 成功/ }).first();
    await expect(runRow).toBeVisible({ timeout: 20_000 });
    await runRow.click();
    await expect(page.getByRole("heading", { name: "运行详情", exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "运行日志" })).toContainText("hello");
    await expect(page).toHaveURL(new RegExp(`view=automation&task=${jobId}&run=run_`));

    await page.reload();
    await expect(page.getByRole("heading", { name: "E2E Cron", exact: true })).toBeVisible();
    await page
      .getByRole("button", { name: /· 成功/ })
      .first()
      .click();
    await expect(page.getByRole("region", { name: "运行日志" })).toContainText("hello");

    await page.getByRole("button", { name: "删除任务", exact: true }).click();
    const dialog = page.getByRole("alertdialog", { name: "删除任务？" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("E2E Cron");
    await expect(dialog).toContainText("删除后不再触发，运行历史保留。运行中的任务会被取消。");
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "删除任务", exact: true }).click();
    await page
      .getByRole("alertdialog", { name: "删除任务？" })
      .getByRole("button", { name: "确认删除", exact: true })
      .click();
    await expect(page).toHaveURL(/\/\?view=automation$/);
    await expect(page.getByText("还没有自动化任务", { exact: true })).toBeVisible();
    const body = (await page.locator("body").textContent()) ?? "";
    expect(body).not.toContain("sk-e2e");
    const stored = await page.evaluate(() => Object.values(localStorage).join("\n"));
    expect(stored).not.toContain("sk-e2e");
    expect(pageErrors).toEqual([]);
  } finally {
    await cleanupJobs(page, [jobId]);
  }
});

test("scrolls mobile lower-field validation errors above the fixed form action bar", async ({
  page,
}) => {
  await registerPasskey(page);
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/?view=automation&mode=create");
    await expect(page.getByTestId("automation-form")).toBeVisible();
    await page.getByLabel("任务名称").fill("移动焦点回归");
    await page.getByLabel("脚本源码（Node ESM）").fill("");
    await page.getByRole("button", { name: "创建任务", exact: true }).click();
    await expect(page.getByText("请填写脚本源码", { exact: true })).toBeVisible();
    const geometry = await page.evaluate(() => {
      const active = document.activeElement;
      const bar = document.querySelector('[data-testid="automation-form-actions"]');
      const error = [...document.querySelectorAll('[role="alert"]')].find((element) =>
        element.textContent?.includes("请填写脚本源码"),
      );
      if (
        !(active instanceof HTMLElement) ||
        !(bar instanceof HTMLElement) ||
        !(error instanceof HTMLElement)
      ) {
        return null;
      }
      const activeRect = active.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      const errorRect = error.getBoundingClientRect();
      return {
        activeId: active.id,
        ariaInvalid: active.getAttribute("aria-invalid"),
        barTop: barRect.top,
        activeTop: activeRect.top,
        activeBottom: activeRect.bottom,
        errorTop: errorRect.top,
        errorBottom: errorRect.bottom,
        viewportHeight: window.innerHeight,
      };
    });
    if (geometry === null) throw new Error("mobile focus geometry missing");
    expect(geometry.activeId).toBe("auto-source");
    expect(geometry.ariaInvalid).toBe("true");
    expect(geometry.activeTop).toBeGreaterThanOrEqual(0);
    expect(geometry.activeBottom).toBeLessThanOrEqual(geometry.barTop);
    expect(geometry.errorTop).toBeGreaterThanOrEqual(0);
    expect(geometry.errorBottom).toBeLessThanOrEqual(geometry.barTop);
    expect(geometry.errorBottom).toBeLessThanOrEqual(geometry.viewportHeight);
  }
});

test("edits task A, preserves task B and reloads the latest data on forward navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const jobA = await createJobViaApi(page, "E2E 任务 A");
  const jobB = await createJobViaApi(page, "E2E 任务 B");
  try {
    await page.goto("/?view=automation");
    await expect(page.getByRole("button", { name: /E2E 任务 A/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /E2E 任务 B/ })).toBeVisible();
    await page.getByRole("button", { name: /E2E 任务 A/ }).click();
    await expect(page.getByRole("heading", { name: "E2E 任务 A", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "编辑", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`task=${jobA}&mode=edit`));
    await expect(page.getByLabel("任务名称")).toHaveValue("E2E 任务 A");
    await expect(page.getByRole("button", { name: "项目", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "类型", exact: true })).toBeDisabled();
    await page.getByLabel("任务名称").fill("E2E 任务 A 更新");
    await page.getByRole("button", { name: "保存更改", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/\\?view=automation&task=${jobA}$`));
    await expect(page.getByRole("heading", { name: "E2E 任务 A 更新", exact: true })).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`task=${jobA}&mode=edit`));
    await expect(page.getByLabel("任务名称")).toHaveValue("E2E 任务 A 更新");

    await page.getByLabel("任务名称").fill("未保存草稿");
    await page.getByRole("button", { name: "取消", exact: true }).click();
    const leave = page.getByRole("alertdialog", { name: "放弃未保存的更改？" });
    await expect(leave).toBeVisible();
    await leave.getByRole("button", { name: "取消", exact: true }).click();
    await expect(page.getByLabel("任务名称")).toHaveValue("未保存草稿");
    await page.getByRole("button", { name: "取消", exact: true }).click();
    await page
      .getByRole("alertdialog", { name: "放弃未保存的更改？" })
      .getByRole("button", { name: "放弃更改", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/\\?view=automation&task=${jobA}$`));
    await expect(page.getByRole("heading", { name: "E2E 任务 A 更新", exact: true })).toBeVisible();

    await page.getByRole("button", { name: /E2E 任务 B/ }).click();
    await expect(page.getByRole("heading", { name: "E2E 任务 B", exact: true })).toBeVisible();
    const jobs = await listJobs(page);
    expect(jobs.find((job) => job.id === jobA)?.name).toBe("E2E 任务 A 更新");
    expect(jobs.find((job) => job.id === jobB)?.name).toBe("E2E 任务 B");

    await page.goto("/?view=automation&mode=edit");
    await expect(page.getByText("找不到该自动化任务", { exact: true })).toBeVisible();
    await expect(page.getByText(/缺少有效的任务 ID/)).toBeVisible();
    await expect(page.getByLabel("任务名称")).toHaveCount(0);
    await page.getByRole("button", { name: "返回任务列表", exact: true }).click();
    await expect(page).toHaveURL(/\/\?view=automation$/);

    await page.goto("/?view=automation&run=run_x&extra=1");
    await expect(page).toHaveURL(/\/\?view=automation$/);
    expect(pageErrors).toEqual([]);
  } finally {
    await cleanupJobs(page, [jobA, jobB]);
  }
});

test("auto-displays the first automation task read-only on desktop without writes or history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const jobB = await createJobViaApi(page, "E2E 自动展示 B");
  await page.waitForTimeout(25);
  const jobA = await createJobViaApi(page, "E2E 自动展示 A");
  const writes: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/jobs") && request.method() !== "GET") {
      writes.push(`${request.method()} ${url.pathname}`);
    }
  });
  try {
    await page.goto("/?view=automation");
    await expect(page).toHaveURL(/\/\?view=automation$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "E2E 自动展示 A", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /E2E 自动展示 A/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(page.getByRole("button", { name: /E2E 自动展示 B/ })).not.toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(page.getByTestId("automation-detail")).toContainText("脚本任务");
    await expect(page.getByText("脚本以本机账户权限运行", { exact: false })).toBeVisible();
    await expect.poll(() => writes).toEqual([]);

    await page.goto("/?view=automation&task=job_missing_va10");
    await expect(page.getByText("找不到该自动化任务", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: "E2E 自动展示 A", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: /E2E 自动展示 A/ })).not.toHaveAttribute(
      "aria-current",
      "true",
    );
    await page.getByRole("button", { name: "返回任务列表", exact: true }).click();
    await expect(page).toHaveURL(/\/\?view=automation$/);
    await expect(page.getByText("选择一个自动化任务", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: "E2E 自动展示 A", exact: true }),
    ).toHaveCount(0);
    expect(writes).toEqual([]);
  } finally {
    await cleanupJobs(page, [jobA, jobB]);
  }
});

test("compacts automation form fields and keeps save reachable with disabled edit identity", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await registerPasskey(page);
  const jobId = await createJobViaApi(page, "E2E 表单布局");
  const measure = () =>
    page.evaluate(() => {
      const box = (selector: string) => {
        const element = document.querySelector(selector);
        if (!(element instanceof HTMLElement)) return null;
        const rect = element.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          bottom: rect.bottom,
          right: rect.right,
        };
      };
      const form = document.querySelector('[data-testid="automation-form"]');
      const card = form?.querySelector("form") ?? null;
      const style = card instanceof HTMLElement ? getComputedStyle(card) : null;
      return {
        paddingLeft: style?.paddingLeft ?? "",
        paddingTop: style?.paddingTop ?? "",
        radius: style?.borderTopLeftRadius ?? "",
        card: box('[data-testid="automation-form"] form'),
        overflow: form instanceof HTMLElement ? form.scrollWidth - form.clientWidth : Number.NaN,
        project: box("#auto-project"),
        kind: box("#auto-kind"),
        trigger: box("#auto-schedule-type"),
        cron: box("#auto-cron"),
        timezone: box("#auto-timezone"),
        timeout: box("#auto-timeout"),
        missed: box("#auto-missed"),
        source: box("#auto-source"),
        submit: box('[data-testid="automation-form-actions"] button[type="submit"]'),
        cancel: box('[data-testid="automation-form-actions"] button[type="button"]'),
        actionsPosition:
          document.querySelector('[data-testid="automation-form-actions"]') instanceof HTMLElement
            ? getComputedStyle(
                document.querySelector('[data-testid="automation-form-actions"]') as HTMLElement,
              ).position
            : "",
        viewportHeight: window.innerHeight,
      };
    });
  try {
    await page.goto("/?view=automation&mode=create");
    await expect(page.getByTestId("automation-form")).toBeVisible();
    await expect(page.locator("#auto-name")).toBeVisible();
    const desktop = await measure();
    expect(desktop.overflow).toBeLessThanOrEqual(1);
    expect(desktop.paddingLeft).toBe("16px");
    expect(desktop.paddingTop).toBe("16px");
    expect(desktop.radius).toBe("18px");
    expect(desktop.card?.width).toBeLessThanOrEqual(760.5);
    expect(Math.abs((desktop.project?.y ?? 0) - (desktop.kind?.y ?? 0))).toBeLessThanOrEqual(1);
    expect(Math.abs((desktop.trigger?.y ?? 0) - (desktop.cron?.y ?? 0))).toBeLessThanOrEqual(1);
    expect(Math.abs((desktop.timezone?.y ?? 0) - (desktop.timeout?.y ?? 0))).toBeLessThanOrEqual(1);
    expect(Math.abs((desktop.timezone?.y ?? 0) - (desktop.missed?.y ?? 0))).toBeLessThanOrEqual(1);
    expect(desktop.project?.height ?? 0).toBeGreaterThanOrEqual(39.5);
    expect(desktop.source?.y ?? 0).toBeLessThan(desktop.submit?.y ?? 0);
    expect((desktop.submit?.bottom ?? Number.POSITIVE_INFINITY) <= desktop.viewportHeight).toBe(
      true,
    );
    expect(desktop.submit?.height ?? 0).toBeGreaterThanOrEqual(31.5);
    expect(desktop.actionsPosition).toBe("static");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?view=automation&mode=create");
    await expect(page.locator("#auto-name")).toBeVisible();
    const mobile = await measure();
    expect(mobile.overflow).toBeLessThanOrEqual(1);
    expect(mobile.paddingLeft).toBe("16px");
    expect(Math.abs((mobile.project?.y ?? 0) - (mobile.kind?.y ?? 0))).toBeLessThanOrEqual(1);
    expect(Math.abs((mobile.trigger?.y ?? 0) - (mobile.cron?.y ?? 0))).toBeLessThanOrEqual(1);
    expect(mobile.timezone?.y ?? 0).toBeLessThan(mobile.timeout?.y ?? 0);
    expect(Math.abs((mobile.timeout?.y ?? 0) - (mobile.missed?.y ?? 0))).toBeLessThanOrEqual(1);
    expect((mobile.timeout?.width ?? 0) >= 140).toBe(true);
    expect(mobile.actionsPosition).toBe("fixed");
    expect(mobile.submit?.height ?? 0).toBeGreaterThanOrEqual(43);
    expect(mobile.cancel?.height ?? 0).toBeGreaterThanOrEqual(43);
    expect((mobile.submit?.x ?? 0) < (mobile.cancel?.x ?? 0)).toBe(true);
    expect((mobile.submit?.bottom ?? Number.POSITIVE_INFINITY) <= mobile.viewportHeight).toBe(true);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/?view=automation&task=${encodeURIComponent(jobId)}&mode=edit`);
    await expect(page.locator("#auto-name")).toHaveValue("E2E 表单布局");
    await expect(page.locator("#auto-project")).toBeDisabled();
    await expect(page.locator("#auto-kind")).toBeDisabled();
    const edit = await measure();
    expect(edit.overflow).toBeLessThanOrEqual(1);
    expect(Math.abs((edit.project?.y ?? 0) - (edit.kind?.y ?? 0))).toBeLessThanOrEqual(1);
    expect((edit.submit?.bottom ?? Number.POSITIVE_INFINITY) <= edit.viewportHeight).toBe(true);
  } finally {
    await cleanupJobs(page, [jobId]);
  }
});

test("runs and cancels a long job on mobile and keeps layout within the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerPasskey(page);
  const jobId = await createJobViaApi(page, "E2E 长运行", {
    script: { source: "console.log('started'); setInterval(() => {}, 1000);" },
  });
  try {
    await page.getByRole("button", { name: "打开导航" }).click();
    const drawer = page.getByRole("dialog", { name: "导航" });
    await drawer.getByRole("button", { name: "自动化", exact: true }).click();
    await expect(page).toHaveURL(/\/\?view=automation$/);
    await expect(page.getByRole("heading", { name: "自动化", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /E2E 长运行/ })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.getByRole("button", { name: /E2E 长运行/ }).click();
    await expect(page).toHaveURL(new RegExp(`task=${jobId}$`));
    await expect(page.getByRole("heading", { name: "任务详情", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "E2E 长运行", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "立即运行", exact: true }).click();
    const running = page.getByRole("button", { name: /· 运行中/ }).first();
    await expect(running).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "取消运行", exact: true }).click();
    await expect(page.getByText("已取消运行", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("button", { name: /· 已取消/ }).first()).toBeVisible({
      timeout: 15_000,
    });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(mobileOverflow).toBeLessThanOrEqual(1);
  } finally {
    await cleanupJobs(page, [jobId]);
  }
});
