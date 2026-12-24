import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { execFileSync, registerPasskey, selectResourceTab, showResourceWorkspace } from "./support";

test.setTimeout(180_000);

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  }).trim();
}

async function addProject(page: import("@playwright/test").Page, root: string) {
  await page.getByRole("button", { name: "添加项目" }).click();
  await page.getByLabel("项目目录").fill(root);
  await page.getByRole("dialog").getByRole("button", { name: "添加项目" }).click();
  await expect(page.getByText(path.basename(root)).first()).toBeVisible();
}

async function cleanup(page: import("@playwright/test").Page, root: string) {
  await page.evaluate(async (rootPath) => {
    const session = await fetch("/api/auth/session")
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null);
    if (!session?.csrfToken) return;
    const headers = { "content-type": "application/json", "x-csrf-token": session.csrfToken };
    const list = (await (await fetch("/api/projects")).json()) as {
      projects: { id: string; rootPath: string; realPath: string }[];
    };
    for (const project of list.projects.filter(
      (item) => item.rootPath === rootPath || item.realPath === rootPath,
    )) {
      const sessions = (await (await fetch("/api/sessions?limit=100")).json()) as {
        sessions: { id: string; projectId: string | null }[];
      };
      for (const entry of sessions.sessions.filter((item) => item.projectId === project.id)) {
        await fetch(`/api/sessions/${entry.id}`, { method: "DELETE", headers });
      }
      await fetch(`/api/projects/${project.id}`, { method: "DELETE", headers });
    }
  }, root);
}

test("same path staged and unstaged groups coexist and commit only staged bytes", async ({
  page,
}) => {
  const dir = mkdtempSync(path.join(tmpdir(), "larness-wp8-split-"));
  const repo = path.join(dir, "wp8-split-repo");
  const branch = "feature/a-very-long-branch-name-for-git-header-crowding-check";
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "WP8 SPLIT");
  git(repo, "config", "user.email", "wp8-split@example.com");
  writeFileSync(path.join(repo, "a.txt"), "base\n");
  writeFileSync(path.join(repo, "other.txt"), "base\n");
  git(repo, "add", ".");
  git(repo, "commit", "-q", "-m", "base commit");
  git(repo, "checkout", "-q", "-b", branch);
  writeFileSync(path.join(repo, "a.txt"), "staged version\n");
  git(repo, "add", "a.txt");
  writeFileSync(path.join(repo, "a.txt"), "unstaged version\n");
  writeFileSync(path.join(repo, "other.txt"), "other unstaged\n");
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await addProject(page, repo);
    await page.getByRole("button", { name: "在 wp8-split-repo 中新建会话" }).click();
    await showResourceWorkspace(page);
    const resources = await selectResourceTab(page, "Git");
    const panel = page.getByTestId("git-panel");
    await expect(panel.getByText("a.txt").first()).toBeVisible({ timeout: 15_000 });
    await expect(resources.getByRole("tablist", { name: "Git 视图" }).getByRole("tab")).toHaveCount(
      2,
    );
    await expect(
      resources.getByRole("tablist", { name: "Git 视图" }).getByRole("tab", { name: "暂存区" }),
    ).toHaveCount(0);

    // The same path is listed independently in both groups.
    const summary = (label: string) =>
      panel.locator(".res321-git-group-summary").filter({ hasText: label });
    await expect(summary("已暂存")).toContainText("1");
    await expect(summary("未暂存")).toContainText("2");
    const stagedButton = panel.getByRole("button", { name: "查看差异 a.txt（已暂存）" });
    const worktreeButton = panel.getByRole("button", { name: "查看差异 a.txt", exact: true });
    await expect(stagedButton).toBeVisible();
    await expect(worktreeButton).toBeVisible();
    expect(git(repo, "diff", "--cached", "--name-only")).toBe("a.txt");

    const diffPane = page.locator(".res321-git-diff-pane");
    await stagedButton.click();
    await expect(diffPane).toContainText("+staged version", { timeout: 15_000 });
    await expect(diffPane).not.toContainText("+unstaged version");
    await worktreeButton.click();
    await expect(diffPane).toContainText("+unstaged version", { timeout: 15_000 });
    await expect(diffPane).toContainText("−staged version");
    // Looking at diffs never changes the index.
    expect(git(repo, "diff", "--cached", "--name-only")).toBe("a.txt");

    // A compact single-line commit composer is pinned below the scroll area.
    const input = panel.getByLabel("提交信息");
    await expect(input).toHaveAttribute("rows", "1");
    const commitButton = panel.getByRole("button", { name: /提交已暂存/ });
    await expect(commitButton).toBeDisabled();
    await input.fill("split commit");
    await expect(commitButton).toBeEnabled();
    await commitButton.click();
    await expect(panel.getByRole("button", { name: "提交已暂存 (0)", exact: true })).toBeDisabled({
      timeout: 15_000,
    });
    expect(git(repo, "log", "-1", "--format=%s")).toBe("split commit");
    expect(git(repo, "show", "HEAD:a.txt")).toBe("staged version");
    expect(readFileSync(path.join(repo, "a.txt"), "utf8")).toBe("unstaged version\n");
    expect(git(repo, "diff", "--cached", "--name-only")).toBe("");
    expect(git(repo, "status", "--short")).toContain("M a.txt");
    expect(git(repo, "status", "--short")).toContain(" M other.txt");
    await expect(summary("已暂存")).toBeHidden();
    await expect(worktreeButton).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "查看差异 a.txt（已暂存）", exact: true }),
    ).toHaveCount(0);

    // Long branch + narrow split: one compact header row, all controls reachable.
    const header = resources.locator(".res321-head");
    const separator = page.getByRole("separator", { name: "调整对话与工作空间宽度" });
    await separator.focus();
    for (let index = 0; index < 40; index += 1) await page.keyboard.press("ArrowRight");
    await expect(resources).toHaveAttribute("data-resource-layout", "split");
    const overflows = await header.evaluate((element) => [
      element.scrollWidth,
      element.clientWidth,
    ]);
    expect(overflows[0]).toBeLessThanOrEqual(overflows[1] + 1);
    const branchButton = resources.getByRole("button", { name: "管理分支" });
    await expect(branchButton).toBeVisible();
    await expect(branchButton).toHaveAttribute("title", `${branch} · 未设置上游`);
    await expect(resources.getByText("↓0 ↑0").first()).toBeVisible();
    const more = resources.getByRole("button", { name: "更多 Git 操作" });
    await expect(more).toBeVisible();
    await more.click();
    await expect(page.getByRole("menuitem", { name: "刷新 Git" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "推送" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "拉取（仅快进）" })).toBeVisible();
    await page.keyboard.press("Escape");
    await branchButton.click();
    await expect(resources.getByRole("region", { name: "分支管理" })).toBeVisible();
    await expect(resources.getByLabel("切换分支")).toBeVisible();
    await resources.getByRole("button", { name: "关闭分支管理" }).click();
    await expect(resources.getByRole("tablist", { name: "Git 视图" }).getByRole("tab")).toHaveCount(
      2,
    );
  } finally {
    await cleanup(page, repo);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mobile Git history expands a long subject without stacked outer spacing", async ({
  page,
}) => {
  const dir = mkdtempSync(path.join(tmpdir(), "larness-wp8-history-"));
  const repo = path.join(dir, "wp8-history-repo");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "WP8 HISTORY");
  git(repo, "config", "user.email", "wp8-history@example.com");
  writeFileSync(path.join(repo, "a.txt"), "one\n");
  git(repo, "add", ".");
  git(repo, "commit", "-q", "-m", "initial commit");
  const longSubject =
    "feat(web): one extremely long commit subject that should remain readable when the mobile history row is expanded on a narrow phone viewport";
  for (let index = 1; index <= 5; index += 1) {
    writeFileSync(path.join(repo, `file-${index}.txt`), "x\n");
  }
  git(repo, "add", ".");
  git(repo, "commit", "-q", "-m", longSubject);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await addProject(page, repo);
    await page.getByRole("button", { name: "在 wp8-history-repo 中新建会话" }).click();
    await showResourceWorkspace(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    await aside
      .getByRole("navigation", { name: "工作空间资源" })
      .getByRole("tab", { name: "Git" })
      .click();
    await aside
      .getByRole("tablist", { name: "Git 视图" })
      .getByRole("tab", { name: "历史" })
      .click();
    const historyPanel = page.getByTestId("git-history-panel");
    const longRow = historyPanel.getByRole("button", {
      name: longSubject.slice(0, 28),
    });
    await expect(longRow).toBeVisible({ timeout: 15_000 });
    const collapsedBox = await longRow.boundingBox();
    expect(collapsedBox?.height ?? 999).toBeLessThanOrEqual(50);

    const panelBox = await historyPanel.boundingBox();
    const firstRowBox = await historyPanel
      .getByRole("list", { name: "提交历史" })
      .getByRole("button")
      .first()
      .boundingBox();
    expect((firstRowBox?.y ?? 999) - (panelBox?.y ?? 0)).toBeLessThanOrEqual(1);

    await longRow.click();
    const files = historyPanel.getByRole("list", { name: /提交 .* 的文件/ });
    await expect(files.getByRole("button")).toHaveCount(5, { timeout: 15_000 });
    const subject = longRow.getByText(longSubject, { exact: true });
    await expect(subject).toBeVisible();
    await expect(subject).toHaveCSS("white-space", "normal");
    const subjectBox = await subject.boundingBox();
    expect(subjectBox?.height ?? 0).toBeGreaterThan(20);
    const openRowBox = await longRow.boundingBox();
    const filesBox = await files.boundingBox();
    expect(
      Math.abs((filesBox?.y ?? -1) - ((openRowBox?.y ?? 0) + (openRowBox?.height ?? 0))),
    ).toBeLessThanOrEqual(1);
    const fileButtons = files.getByRole("button");
    expect(
      Math.round((await fileButtons.first().boundingBox())?.height ?? 0),
    ).toBeGreaterThanOrEqual(44);
    const lastFileBox = await fileButtons.last().boundingBox();
    const nextCommit = historyPanel.getByRole("button", { name: /initial commit/ });
    const nextCommitBox = await nextCommit.boundingBox();
    const gap = (nextCommitBox?.y ?? 0) - ((lastFileBox?.y ?? 0) + (lastFileBox?.height ?? 0));
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  } finally {
    await cleanup(page, repo);
    rmSync(dir, { recursive: true, force: true });
  }
});
