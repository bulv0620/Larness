import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { registerPasskey } from "./support";

test.setTimeout(120_000);

async function createProject(page: import("@playwright/test").Page, root: string, name: string) {
  return page.evaluate(
    async ({ root, name }) => {
      const session = await (await fetch("/api/auth/session")).json();
      const created = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": session.csrfToken },
        body: JSON.stringify({ name, rootPath: root }),
      });
      if (!created.ok) throw new Error(`project create failed: ${created.status}`);
      return (await created.json()).id as string;
    },
    { root, name },
  );
}

async function deleteProject(page: import("@playwright/test").Page, projectId: string) {
  await page
    .evaluate(async (id) => {
      const session = await (await fetch("/api/auth/session")).json();
      if (session?.csrfToken === undefined) return;
      await fetch(`/api/projects/${id}`, {
        method: "DELETE",
        headers: { "x-csrf-token": session.csrfToken },
      });
    }, projectId)
    .catch(() => undefined);
}

test("phase 3 real workspace: sidebar, centered new chat, question, approval, stop, retry and results", async ({
  page,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-conv-stage3-"));
  const noteFile = path.join(root, "note.txt");
  writeFileSync(noteFile, "seed\n");
  let projectId = "";
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    projectId = await createProject(page, root, "阶段三工作区");
    await page.reload();

    const home = page.getByTestId("workspace-home");
    await expect(home).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCount(0);
    const sidebar = page.getByRole("complementary", { name: "项目与会话导航" });
    await expect(sidebar).toBeVisible();
    await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(272);
    await page.keyboard.press("Control+b");
    await expect(sidebar).toHaveAttribute("data-collapsed", "true");
    await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(64);
    await sidebar.getByRole("button", { name: "展开导航" }).click();
    await expect(sidebar).not.toHaveAttribute("data-collapsed", "true");
    await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(272);

    await page.getByRole("button", { name: "在 阶段三工作区 中新建会话" }).click();
    const dock = page.getByTestId("composer-dock");
    await expect(dock).toHaveAttribute("data-placement", "center");
    await expect(page.getByRole("heading", { level: 1, name: "今天想做什么？" })).toBeVisible();
    const targetButton = page.getByRole("button", { name: "目标项目：阶段三工作区" });
    await expect(targetButton).toBeVisible();
    await expect(page.getByTestId("composer-surface")).toHaveCSS("border-radius", "24px");
    await expect(
      page.getByRole("main").getByRole("button", { name: "展开项目资源" }),
    ).toBeVisible();

    await targetButton.click();
    await page.getByRole("menuitem", { name: "默认工作区", exact: true }).click();
    await expect(page.getByRole("button", { name: "目标项目：默认工作区" })).toBeVisible();
    await page.getByRole("button", { name: "目标项目：默认工作区" }).click();
    await page.getByRole("menuitem", { name: "阶段三工作区", exact: true }).click();
    await expect(targetButton).toBeVisible();

    const input = page.getByRole("textbox", { name: "对话输入" });
    await input.fill("question");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const question = page.getByRole("region", { name: "需要你的选择" });
    await expect(question).toBeVisible({ timeout: 20_000 });
    await question.getByRole("button", { name: /pnpm/ }).click();
    await expect(question.getByRole("button", { name: /pnpm/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await question.getByRole("button", { name: "提交" }).click();
    await expect(page.getByText("已按选择继续。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(dock).toHaveAttribute("data-placement", "bottom");
    await expect(page.locator(".ws321-conv-status")).toContainText("Larness · 已完成");

    await page.getByRole("button", { name: /审批策略：/ }).click();
    await page.getByRole("menuitemradio", { name: /严格审批/ }).click();
    await expect(page.getByRole("button", { name: "审批策略：严格审批" })).toBeEnabled();
    await input.fill("approve");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const approval = page.getByRole("region", { name: "待处理审批" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    await approval.getByRole("button", { name: "批准执行" }).click();
    await expect(page.getByText("补丁已应用。", { exact: true })).toBeVisible({ timeout: 20_000 });
    expect(readFileSync(noteFile, "utf8")).toBe("seed\napproved\n");
    const fileCard = page.getByRole("button", { name: "查看文件 · note.txt", exact: true });
    await expect(fileCard).toBeVisible();
    await fileCard.click();
    await expect(page.getByRole("textbox", { name: "文件内容", exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("button", { name: "关闭 note.txt", exact: true }).click();

    await input.fill("cancel");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const stop = page.getByRole("button", { name: "停止执行" });
    await expect(stop).toBeVisible({ timeout: 20_000 });
    await stop.click();
    await expect(page.getByText("已停止当前执行。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".ws321-conv-status")).toContainText("Larness · 已停止");

    await input.fill("retry once");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const failure = page.getByTestId("timeline-error").filter({ hasText: "PROVIDER_UNAVAILABLE" });
    await expect(failure).toContainText("PROVIDER_UNAVAILABLE", { timeout: 20_000 });
    await failure.getByRole("button", { name: "重试" }).click();
    await expect(page.getByText("重试成功。", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".ws321-conv-status")).toContainText("Larness · 已完成");

    const body = (await page.locator("body").textContent()) ?? "";
    expect(body).not.toContain("sk-e2e");
    const stored = await page.evaluate(() => Object.values(localStorage).join("\n"));
    expect(stored).not.toContain("sk-e2e");
    expect(pageErrors).toEqual([]);
  } finally {
    if (projectId) await deleteProject(page, projectId);
    rmSync(root, { recursive: true, force: true });
  }
});

test("phase 3 mobile drawer keeps drafts across settings, opens ops and unmounts workspace on auth loss", async ({
  page,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-conv-mobile-"));
  writeFileSync(path.join(root, "note.txt"), "seed\n");
  let projectId = "";
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await registerPasskey(page);
    projectId = await createProject(page, root, "移动阶段三");
    await page.reload();

    await page.getByRole("button", { name: "打开导航" }).click();
    const drawer = page.getByRole("dialog", { name: "导航" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("button", { name: "新建对话" })).toBeVisible();
    await expect(drawer.getByRole("button", { name: "运维" })).toBeVisible();
    await expect(drawer.getByRole("button", { name: "自动化" })).toBeVisible();
    await drawer.getByRole("button", { name: "在 移动阶段三 中新建会话" }).click();
    await expect(drawer).toHaveCount(0);

    await expect(page.getByRole("heading", { level: 1, name: "今天想做什么？" })).toBeVisible();
    const header = page.locator(".ws321-mtopbar");
    await expect(header.getByRole("heading", { name: "新对话" })).toBeVisible();
    await expect(page.getByRole("button", { name: "目标项目：移动阶段三" })).toBeVisible();
    const input = page.getByRole("textbox", { name: "对话输入" });
    await input.fill("移动端未发送草稿");

    await page.getByRole("button", { name: "打开导航" }).click();
    await page.getByRole("dialog", { name: "导航" }).getByRole("button", { name: "设置" }).click();
    await expect(page).toHaveURL(/\/\?view=settings$/);
    await expect(page.getByTestId("manage-shell")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "今天想做什么？" })).toBeVisible();
    await expect(input).toHaveValue("移动端未发送草稿");
    await expect(page.getByRole("button", { name: "目标项目：移动阶段三" })).toBeVisible();

    await page.getByRole("button", { name: "打开导航" }).click();
    await page.getByRole("dialog", { name: "导航" }).getByRole("button", { name: "运维" }).click();
    await expect(page).toHaveURL(/\/\?view=ops$/);
    await expect(page.getByTestId("manage-shell")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "运维", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("workspace-home")).toBeVisible();
    await expect(page.getByTestId("manage-shell")).toHaveCount(0);
    await expect(input).toHaveValue("移动端未发送草稿");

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
    await expect(page.getByTestId("workspace-home")).toHaveCount(0);
    await expect(page.getByTestId("manage-shell")).toHaveCount(0);

    await page.getByRole("button", { name: "使用 Passkey 登录", exact: true }).click();
    await expect(page.getByTestId("workspace-home")).toBeVisible({ timeout: 15_000 });
    const body = (await page.locator("body").textContent()) ?? "";
    expect(body).not.toContain("sk-e2e");
    const stored = await page.evaluate(() => Object.values(localStorage).join("\n"));
    expect(stored).not.toContain("sk-e2e");
    expect(pageErrors).toEqual([]);
  } finally {
    if (projectId) await deleteProject(page, projectId);
    rmSync(root, { recursive: true, force: true });
  }
});
