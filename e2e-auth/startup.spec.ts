import { expect, test } from "@playwright/test";

const BRAND_PAGE_PATH =
  "M7.5 4.5h11L26.5 11.5V24a3.5 3.5 0 0 1-3.5 3.5H7.5A3.5 3.5 0 0 1 4 24V8a3.5 3.5 0 0 1 3.5-3.5Z";
const BRAND_FOLD_PATH = "M11.6 10.2v8.4a4.1 4.1 0 0 0 4.1 4.1h6.6";

test("shows the brand mark before scripts and through the initial authentication checks", async ({
  page,
}) => {
  const scripts = Promise.withResolvers<void>();
  const bootstrap = Promise.withResolvers<void>();
  const session = Promise.withResolvers<void>();

  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "script") await scripts.promise;
    await route.continue();
  });
  await page.route("**/api/bootstrap", async (route) => {
    await bootstrap.promise;
    await route.continue();
  });
  await page.route("**/api/auth/session", async (route) => {
    await session.promise;
    await route.continue();
  });

  const status = page.getByRole("status", { name: "正在加载 Larness" });
  const mark = page.locator("[data-startup-mark]");

  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect(status).toBeVisible();
    await expect(mark).toBeVisible();
    expect(await mark.evaluate((element) => element.getAnimations().length)).toBeGreaterThan(0);

    const viewport = page.viewportSize();
    const bounds = await status.boundingBox();
    expect(bounds).not.toBeNull();
    if (bounds && viewport) {
      expect(Math.abs(bounds.x + bounds.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(2);
      expect(Math.abs(bounds.y + bounds.height / 2 - viewport.height / 2)).toBeLessThanOrEqual(2);
    }

    const bootstrapRequest = page.waitForRequest("**/api/bootstrap");
    scripts.resolve();
    await bootstrapRequest;
    await expect(status).toBeVisible();

    const sessionRequest = page.waitForRequest("**/api/auth/session");
    bootstrap.resolve();
    await sessionRequest;
    await expect(status).toBeVisible();

    session.resolve();
    await expect(page).toHaveURL(/\/$/);
    await expect(status).toBeHidden();
    await expect(
      page.getByRole("button", { name: /注册 Passkey|使用 Passkey 登录/ }).first(),
    ).toBeVisible();
  } finally {
    scripts.resolve();
    bootstrap.resolve();
    session.resolve();
  }
});

test("honors dark theme and reduced motion, then exposes bootstrap retry", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("larness.theme", "system"));

  const failBootstrap = Promise.withResolvers<void>();
  await page.route(
    "**/api/bootstrap",
    async (route) => {
      await failBootstrap.promise;
      await route.abort("failed");
    },
    { times: 1 },
  );

  const status = page.getByRole("status", { name: "正在加载 Larness" });
  const mark = page.locator("[data-startup-mark]");
  try {
    const bootstrapRequest = page.waitForRequest("**/api/bootstrap");
    await page.goto("/", { waitUntil: "commit" });
    await bootstrapRequest;
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(status).toBeVisible();
    await expect(mark).toBeVisible();
    await expect(mark).toHaveCSS("animation-name", "none");
    await expect(page.locator(".startup")).toHaveCSS("background-color", "rgb(16, 17, 20)");
    await expect(page.locator("[data-startup-brand]")).toHaveCSS(
      "background-color",
      "rgb(25, 27, 31)",
    );
    const bounds = await status.boundingBox();
    expect(bounds?.x).toBeGreaterThan(0);
    expect(bounds ? bounds.x + bounds.width : Infinity).toBeLessThan(390);
    expect(bounds?.y).toBeGreaterThan(0);
    expect(bounds ? bounds.y + bounds.height : Infinity).toBeLessThan(844);

    failBootstrap.resolve();
    await expect(page.getByRole("heading", { name: "无法连接本机服务" })).toBeVisible();
    await expect(status).toBeHidden();
    await page.getByRole("button", { name: "重试", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(status).toBeHidden();
    await expect(
      page.getByRole("button", { name: /注册 Passkey|使用 Passkey 登录/ }).first(),
    ).toBeVisible();
  } finally {
    failBootstrap.resolve();
  }
});

test("offers a reload when the main application module fails to load", async ({ page }) => {
  const mainModule = /\/(assets\/main-[^/]+\.js|src\/main\.tsx)(\?.*)?$/;
  await page.route(mainModule, (route) => route.abort());

  await page.goto("/");
  await expect(page.getByRole("alert")).toHaveText("页面加载失败，请重新加载。");
  const status = page.getByRole("status", { name: "正在加载 Larness" });
  await expect(status).toBeHidden();
  await page.unroute(mainModule);
  await page.getByRole("link", { name: "重新加载" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-startup-mark]")).toBeHidden();
  await expect(
    page.getByRole("button", { name: /注册 Passkey|使用 Passkey 登录/ }).first(),
  ).toBeVisible();
});

test("serves the folded-page favicon and links it from the document", async ({ page }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(href).toBe("/favicon.svg?v=2");

  const response = await page.request.get(href ?? "/favicon.svg?v=2");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("svg");
  const body = await response.text();
  expect(body).toContain(BRAND_PAGE_PATH);
  expect(body).toContain(BRAND_FOLD_PATH);
  expect(body).not.toContain("M22 17h7v24h15v6H22z");
});
