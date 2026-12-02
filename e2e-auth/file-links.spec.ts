import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { execFileSync } from "./support";

test("M2 answer file links open the existing files window instead of a browser tab", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const root = mkdtempSync(path.join(tmpdir(), "larness-file-links-e2e-"));
  writeFileSync(path.join(root, "linked.txt"), "linked seed\n");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pair");
    const panel = page.locator("[data-request-id]");
    await expect(panel).toHaveAttribute("data-stage", "waiting");
    const approved = JSON.parse(
      execFileSync(
        "pnpm",
        [
          "--silent",
          "--filter",
          "@larness/server",
          "exec",
          "tsx",
          "../../scripts/e2e-ipc.ts",
          "approve",
          (await panel.getAttribute("data-request-id")) ?? "",
          "allow_once",
        ],
        { encoding: "utf8" },
      ),
    );
    await page.getByLabel("配对码").fill(approved.code);
    await page.getByRole("button", { name: "兑换配对码" }).click();
    await expect(page.getByTestId("workspace-home")).toBeVisible();

    await page.getByRole("button", { name: "添加项目" }).click();
    await page.getByLabel("项目目录").fill(root);
    await page.getByRole("dialog").getByRole("button", { name: "添加项目" }).click();
    await page.getByRole("button", { name: `在 ${path.basename(root)} 中新建会话` }).click();

    const composer = page.getByRole("textbox", { name: "对话输入" });
    await composer.fill("file link");
    await page.getByRole("button", { name: "发送消息" }).click();

    const timeline = page.getByRole("log", { name: "会话时间线" });
    const pages = page.context().pages().length;
    await timeline.getByRole("link", { name: "missing.txt", exact: true }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "链接的文件不存在或已被移动。" }),
    ).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("tab", { name: "missing.txt", exact: true })).toHaveCount(0);
    expect(page.context().pages()).toHaveLength(pages);
    await page.getByRole("button", { name: "关闭错误消息" }).click();

    const link = timeline.getByRole("link", { name: "linked.txt", exact: true });
    await expect(link).toBeVisible({ timeout: 20_000 });
    await expect(link).not.toHaveAttribute("target", "_blank");

    const url = page.url();
    await link.click();
    await expect(page.getByRole("tab", { name: "linked.txt", exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("textbox", { name: "文件内容" })).toBeVisible({
      timeout: 15_000,
    });
    // The bug opened a second Larness page (SPA fallback) in a new tab.
    expect(page.url()).toBe(url);
    expect(page.context().pages()).toHaveLength(pages);
    expect(errors).toEqual([]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
