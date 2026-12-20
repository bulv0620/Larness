import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { registerPasskey } from "./support";

async function createProject(page: Page, name: string, rootPath: string): Promise<string> {
  return page.evaluate(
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
}

async function patchSessionTitle(page: Page, sessionId: string, title: string): Promise<void> {
  await page.evaluate(
    async ({ sessionId, title }) => {
      const session = await (await fetch("/api/auth/session")).json();
      const response = await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-csrf-token": session.csrfToken },
        body: JSON.stringify({ title }),
      });
      if (!response.ok) throw new Error(`patch session failed: ${response.status}`);
    },
    { sessionId, title },
  );
}

async function cleanup(
  page: Page,
  projectIds: string[],
  sessionIds: string[],
  roots: string[],
): Promise<void> {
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
  for (const root of roots) rmSync(root, { recursive: true, force: true });
}

test("delayed draft send keeps the next edit across a project switch and switches back without duplicate creation", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const rootA = mkdtempSync(path.join(tmpdir(), "larness-send-a-"));
  const rootB = mkdtempSync(path.join(tmpdir(), "larness-send-b-"));
  const projectIds: string[] = [];
  const sessionIds: string[] = [];
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    const projectA = await createProject(page, "send-continuity-a", rootA);
    const projectB = await createProject(page, "send-continuity-b", rootB);
    projectIds.push(projectA, projectB);
    await page.reload();

    let createRequests = 0;
    let releaseCreate!: () => void;
    const createGate = new Promise<void>((resolve) => {
      releaseCreate = resolve;
    });
    let markCreateSeen!: () => void;
    const createSeen = new Promise<void>((resolve) => {
      markCreateSeen = resolve;
    });
    await page.route("**/api/sessions", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      createRequests += 1;
      markCreateSeen();
      await createGate;
      await route.continue();
    });

    const input = page.getByLabel("对话输入");
    await page.getByRole("button", { name: "在 send-continuity-a 中新建会话" }).click();
    await input.fill("第一条延迟消息");
    const createdResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/sessions" &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await createSeen;
    await input.fill("项目 A 后续草稿");

    await page.getByRole("button", { name: "在 send-continuity-b 中新建会话" }).click();
    await input.fill("项目 B 草稿");
    await page.getByRole("button", { name: "在 send-continuity-a 中新建会话" }).click();
    await expect(input).toHaveValue("项目 A 后续草稿");
    await expect(page.getByRole("button", { name: "发送消息", exact: true })).toBeDisabled();
    expect(createRequests).toBe(1);

    releaseCreate();
    const created = await (await createdResponse).json();
    sessionIds.push(created.id);
    expect(created.projectId).toBe(projectA);
    await expect(input).toHaveValue("项目 A 后续草稿");
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });
    expect(createRequests).toBe(1);

    const userMessages = await page.evaluate(async (id) => {
      const response = await fetch(`/api/sessions/${id}/events?after=0&limit=200`);
      const pageData = await response.json();
      return (pageData.items as Array<{ type?: string; payload?: { text?: string } }>)
        .filter((event) => event.type === "user.message")
        .map((event) => event.payload?.text);
    }, created.id);
    expect(userMessages).toEqual(["第一条延迟消息"]);
    await expect(input).toHaveValue("项目 A 后续草稿");

    await page.getByRole("button", { name: "在 send-continuity-b 中新建会话" }).click();
    await expect(input).toHaveValue("项目 B 草稿");
  } finally {
    await cleanup(page, projectIds, sessionIds, [rootA, rootB]);
  }
});

test("delayed real-session send clears the sent draft after switching projects and returning", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const rootA = mkdtempSync(path.join(tmpdir(), "larness-send-real-a-"));
  const rootB = mkdtempSync(path.join(tmpdir(), "larness-send-real-b-"));
  const projectIds: string[] = [];
  const sessionIds: string[] = [];
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    const projectA = await createProject(page, "send-real-a", rootA);
    const projectB = await createProject(page, "send-real-b", rootB);
    projectIds.push(projectA, projectB);
    await page.reload();

    const input = page.getByLabel("对话输入");
    await page.getByRole("button", { name: "在 send-real-a 中新建会话" }).click();
    await input.fill("list");
    const createdResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/sessions" &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    const created = await (await createdResponse).json();
    sessionIds.push(created.id);
    await expect(page.getByText("项目文件已列出。", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await patchSessionTitle(page, created.id, "wc11-real-session-a");
    await page.reload();
    await expect(input).toBeVisible();
    await expect(
      page
        .locator(`[data-project-id="${projectA}"]`)
        .getByRole("button", { name: "wc11-real-session-a", exact: true }),
    ).toBeVisible();

    let releaseTurn!: () => void;
    const turnGate = new Promise<void>((resolve) => {
      releaseTurn = resolve;
    });
    let markTurnSeen!: () => void;
    const turnSeen = new Promise<void>((resolve) => {
      markTurnSeen = resolve;
    });
    let turnRequests = 0;
    await page.route("**/api/sessions/*/turns", async (route) => {
      if (
        route.request().method() !== "POST" ||
        new URL(route.request().url()).pathname !== `/api/sessions/${created.id}/turns`
      ) {
        await route.continue();
        return;
      }
      turnRequests += 1;
      markTurnSeen();
      await turnGate;
      await route.continue();
    });

    await input.fill("会话 A 延迟发送");
    const turnResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === `/api/sessions/${created.id}/turns` &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await turnSeen;

    await page.getByRole("button", { name: "在 send-real-b 中新建会话" }).click();
    await input.fill("项目 B 正在编辑的草稿");
    releaseTurn();
    await turnResponse;
    expect(turnRequests).toBe(1);

    await page
      .locator(`[data-project-id="${projectA}"]`)
      .getByRole("button", { name: "wc11-real-session-a", exact: true })
      .click();
    await expect(input).toHaveValue("");
    await page.getByRole("button", { name: "在 send-real-b 中新建会话" }).click();
    await expect(input).toHaveValue("项目 B 正在编辑的草稿");
  } finally {
    await cleanup(page, projectIds, sessionIds, [rootA, rootB]);
  }
});
