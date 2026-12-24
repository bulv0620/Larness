import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { registerPasskey } from "./support";

test.setTimeout(120_000);

test("switches approval policy while a turn is waiting and then finishes that turn", async ({
  page,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-composer-options-"));
  let projectId = "";
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    // Use a dedicated project: changing a session's policy also remembers it
    // as that project's default, so the shared default workspace must stay clean.
    projectId = await page.evaluate(async (rootPath) => {
      const session = await (await fetch("/api/auth/session")).json();
      const created = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": session.csrfToken },
        body: JSON.stringify({ name: "选项切换工作区", rootPath }),
      });
      if (!created.ok) throw new Error(`project create failed: ${created.status}`);
      return (await created.json()).id as string;
    }, root);
    await page.reload();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await page.getByRole("button", { name: "在 选项切换工作区 中新建会话" }).click();
    const input = page.getByLabel("对话输入");
    await input.fill("question");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const question = page.getByRole("region", { name: "需要你的选择" });
    await expect(question).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "停止执行" })).toBeVisible();
    await expect(page.getByTestId("composer-policy-summary")).toHaveText("审批策略：标准审批");

    const plus = page.getByRole("button", { name: "消息选项" });
    await expect(plus).toBeEnabled();
    await plus.click();
    const dialog = page.getByRole("dialog", { name: "消息选项" });
    const upload = dialog.getByRole("button", { name: "上传文件" });
    await expect(upload).toBeDisabled();
    await expect(upload).toHaveAccessibleDescription(/正在执行中/);
    await dialog.getByRole("button", { name: "审批策略：标准审批" }).click();
    await dialog.getByRole("menuitemradio", { name: /严格审批/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("composer-policy-summary")).toHaveText("审批策略：严格审批");
    // The running turn keeps waiting for its answer after the setting changed.
    await expect(question).toBeVisible();
    await expect(page.getByRole("button", { name: "停止执行" })).toBeVisible();

    await question.getByRole("button", { name: /pnpm/ }).click();
    await question.getByRole("button", { name: "提交" }).click();
    await expect(page.getByText("已按选择继续。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("button", { name: "停止执行" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("composer-policy-summary")).toHaveText("审批策略：严格审批", {
      timeout: 15_000,
    });
  } finally {
    if (projectId) {
      await page
        .evaluate(async (id) => {
          const session = await (await fetch("/api/auth/session")).json();
          const headers = { "x-csrf-token": session.csrfToken };
          const sessions = (await (await fetch("/api/sessions?limit=100")).json()) as {
            sessions: Array<{ id: string; projectId: string | null }>;
          };
          for (const entry of sessions.sessions.filter((item) => item.projectId === id)) {
            await fetch(`/api/sessions/${entry.id}`, { method: "DELETE", headers });
          }
          await fetch(`/api/projects/${id}`, { method: "DELETE", headers });
        }, projectId)
        .catch(() => undefined);
    }
    rmSync(root, { recursive: true, force: true });
  }
});
