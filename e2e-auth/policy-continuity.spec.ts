import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { registerPasskey } from "./support";

test("a draft explicitly lowering autonomous to standard sends and persists standard", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const root = mkdtempSync(path.join(tmpdir(), "larness-policy-"));
  let projectId = "";
  let sessionId = "";
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    projectId = await page.evaluate(async (rootPath) => {
      const session = await (await fetch("/api/auth/session")).json();
      const headers = { "content-type": "application/json", "x-csrf-token": session.csrfToken };
      const created = await fetch("/api/projects", {
        method: "POST",
        headers,
        body: JSON.stringify({ rootPath, name: "policy-project" }),
      });
      const project = await created.json();
      const patched = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ settings: { defaultApprovalPolicyId: "autonomous" } }),
      });
      if (!patched.ok) throw new Error(`patch failed: ${patched.status}`);
      return project.id as string;
    }, root);
    await page.reload();
    await page.getByRole("button", { name: "在 policy-project 中新建会话" }).click();
    const policyButton = page.getByRole("button", { name: /^审批策略：/ });
    await expect(policyButton).toHaveAccessibleName("审批策略：完全自主");
    await policyButton.click();
    await page.getByRole("menuitemradio", { name: /标准审批/ }).click();
    await expect(policyButton).toHaveAccessibleName("审批策略：标准审批");

    const createResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/sessions" &&
        response.request().method() === "POST",
    );
    await page.getByLabel("对话输入").fill("list");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const created = await (await createResponse).json();
    sessionId = created.id;
    expect(created.approvalPolicyId).toBe("autonomous");
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });

    const effective = await page.evaluate(async (id) => {
      const session = await (await fetch(`/api/sessions/${id}`)).json();
      const project = await (await fetch(`/api/projects/${session.projectId}`)).json();
      return {
        sessionPolicy: session.approvalPolicyId,
        defaultPolicy: project.settings.defaultApprovalPolicyId,
      };
    }, created.id);
    expect(effective).toEqual({ sessionPolicy: "standard", defaultPolicy: "standard" });
  } finally {
    if (projectId || sessionId) {
      await page
        .evaluate(
          async ({ projectId, sessionId }) => {
            const session = await (await fetch("/api/auth/session")).json();
            if (sessionId) {
              await fetch(`/api/sessions/${sessionId}`, {
                method: "DELETE",
                headers: { "x-csrf-token": session.csrfToken },
              });
            }
            if (projectId) {
              await fetch(`/api/projects/${projectId}`, {
                method: "DELETE",
                headers: { "x-csrf-token": session.csrfToken },
              });
            }
          },
          { projectId, sessionId },
        )
        .catch(() => {});
    }
    rmSync(root, { recursive: true, force: true });
  }
});
