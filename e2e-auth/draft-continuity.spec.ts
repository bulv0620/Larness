import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { registerPasskey } from "./support";

test("new-session drafts stay reachable across real project switches and clear after send", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const rootA = mkdtempSync(path.join(tmpdir(), "larness-draft-a-"));
  const rootB = mkdtempSync(path.join(tmpdir(), "larness-draft-b-"));
  const projectIds: string[] = [];
  const sessionIds: string[] = [];
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    for (const [name, rootPath] of [
      ["draft-a", rootA],
      ["draft-b", rootB],
    ] as const) {
      const id = await page.evaluate(
        async ({ name, rootPath }) => {
          const session = await (await fetch("/api/auth/session")).json();
          const created = await fetch("/api/projects", {
            method: "POST",
            headers: { "content-type": "application/json", "x-csrf-token": session.csrfToken },
            body: JSON.stringify({ name, rootPath }),
          });
          const project = await created.json();
          return project.id as string;
        },
        { name, rootPath },
      );
      projectIds.push(id);
    }
    await page.reload();
    const input = page.getByLabel("对话输入");

    await page.getByRole("button", { name: "在 draft-a 中新建会话" }).click();
    await input.fill("项目 A 未发送内容");
    await page.getByRole("button", { name: "在 draft-b 中新建会话" }).click();
    await expect(input).toHaveValue("");
    await input.fill("项目 B 未发送内容");

    await page.getByRole("button", { name: "在 draft-a 中新建会话" }).click();
    await expect(input).toHaveValue("项目 A 未发送内容");
    await page.getByRole("button", { name: "在 draft-b 中新建会话" }).click();
    await expect(input).toHaveValue("项目 B 未发送内容");

    await page.getByRole("button", { name: "在 draft-a 中新建会话" }).click();
    await expect(input).toHaveValue("项目 A 未发送内容");
    const createdResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/sessions" &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const created = await (await createdResponse).json();
    sessionIds.push(created.id);
    expect(created.projectId).toBe(projectIds[0]);
    await expect(page.getByText("项目文件已列出。", { exact: true })).toHaveCount(0);

    await page.getByRole("button", { name: "在 draft-a 中新建会话" }).click();
    await expect(input).toHaveValue("");
    await page.getByRole("button", { name: "在 draft-b 中新建会话" }).click();
    await expect(input).toHaveValue("项目 B 未发送内容");
  } finally {
    if (projectIds.length > 0 || sessionIds.length > 0) {
      await page
        .evaluate(
          async ({ projectIds, sessionIds }) => {
            const session = await (await fetch("/api/auth/session")).json();
            for (const id of sessionIds) {
              await fetch(`/api/sessions/${id}`, {
                method: "DELETE",
                headers: { "x-csrf-token": session.csrfToken },
              });
            }
            for (const id of projectIds) {
              await fetch(`/api/projects/${id}`, {
                method: "DELETE",
                headers: { "x-csrf-token": session.csrfToken },
              });
            }
          },
          { projectIds, sessionIds },
        )
        .catch(() => {});
    }
    rmSync(rootA, { recursive: true, force: true });
    rmSync(rootB, { recursive: true, force: true });
  }
});
