import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  execFileSync,
  registerPasskey,
  selectGitSegment,
  selectResourceTab,
  showResourceWorkspace,
} from "./support";

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  }).trim();
}

async function pair(page: Page) {
  await registerPasskey(page);
}

async function pickGitAction(page: Page, name: "拉取（仅快进）" | "推送" | "刷新 Git") {
  await page.getByRole("button", { name: "更多 Git 操作" }).click();
  await page.getByRole("menuitem", { name }).click();
}

test("real Git panel batches a collapsed folder, commits, pushes and pulls without approval", async ({
  page,
}) => {
  test.setTimeout(90000);
  const dir = mkdtempSync(path.join(tmpdir(), "larness-git-ui-"));
  const repo = path.join(dir, "repo");
  const remote = path.join(dir, "remote.git");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "GIT UI");
  git(repo, "config", "user.email", "git-ui@example.com");
  writeFileSync(path.join(repo, "a.txt"), "seed\n");
  git(repo, "add", "a.txt");
  git(repo, "commit", "-q", "-m", "initial");
  git(dir, "init", "-q", "--bare", remote);
  git(repo, "remote", "add", "origin", remote);
  git(repo, "push", "-q", "-u", "origin", "main");
  writeFileSync(path.join(repo, "a.txt"), "changed in ui\n");

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await pair(page);
    await page.getByRole("button", { name: "添加项目" }).click();
    await page.getByLabel("项目目录").fill(repo);
    await page.getByRole("dialog").getByRole("button", { name: "添加项目" }).click();
    await page.getByRole("button", { name: "在 repo 中新建会话" }).click();
    // A repository exposes the Git primary tab; its changes/history segments
    // keep their own tab semantics (also covered by resourceGit.integration).
    const resources = await showResourceWorkspace(page);
    const workspaceTabs = resources.getByRole("tablist", { name: "工作空间视图" });
    await expect(workspaceTabs.getByRole("tab")).toHaveCount(5);
    await expect(workspaceTabs.getByRole("tab", { name: "文件" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await workspaceTabs.getByRole("tab", { name: "Git" }).click();
    await selectGitSegment(page, "更改");
    await expect(
      resources.getByRole("tablist", { name: "Git 视图" }).getByRole("tab", { name: "更改" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => page.getByText("main").count(), { timeout: 15000 }).toBeGreaterThan(0);
    const gitPanel = page.getByTestId("git-panel");
    const gitToolbar = page.getByRole("toolbar", { name: "Git 操作" });
    await expect(gitPanel.getByText("a.txt").first()).toBeVisible();
    mkdirSync(path.join(repo, "src", "nested"), { recursive: true });
    writeFileSync(path.join(repo, "src", "nested", "中文 空格.txt"), "nested\n");
    writeFileSync(path.join(repo, "src", "nested", "second.txt"), "second\n");
    const folder = gitPanel.getByRole("button", { name: "src/nested", exact: true });
    const folderLabel = folder.getByText("src/nested", { exact: true });
    const rootLabel = gitPanel.getByRole("button", { name: "查看差异 a.txt" }).getByText("a.txt");
    const nestedLabel = gitPanel.getByText("second.txt", { exact: true });
    await expect(nestedLabel).toBeVisible();
    const folderBox = await folderLabel.boundingBox();
    const rootBox = await rootLabel.boundingBox();
    const nestedBox = await nestedLabel.boundingBox();
    expect(folderBox?.x).toBe(rootBox?.x);
    expect(nestedBox?.x).toBe((folderBox?.x ?? 0) + 8);
    await page.screenshot({ path: path.join(tmpdir(), "larness-gx-3-git-indent.png") });
    await folder.click();
    const stageFolder = gitPanel.getByRole("button", { name: "暂存目录 src/nested" });
    await expect(folder).toHaveAttribute("aria-expanded", "false");
    await folder.hover();
    await page.screenshot({ path: path.join(tmpdir(), "larness-gx-2-git.png") });
    await stageFolder.focus();
    await page.keyboard.press("Enter");
    const unstageFolder = gitPanel.getByRole("button", { name: "取消暂存目录 src/nested" });
    await expect(unstageFolder).toBeEnabled();
    expect(git(repo, "diff", "--cached", "--name-only").split("\n")).toHaveLength(2);
    await unstageFolder.click();
    await expect(stageFolder).toBeEnabled();
    await expect(folder).toHaveAttribute("aria-expanded", "false");
    expect(git(repo, "diff", "--cached", "--name-only")).toBe("");
    expect(git(repo, "ls-files", "--others", "--exclude-standard", "--", "src")).toContain(
      "second.txt",
    );

    await gitPanel.getByText("a.txt").first().click();
    const diffPane = page.locator(".res321-git-diff-pane");
    await expect(diffPane).toContainText("+changed in ui", { timeout: 15000 });
    await diffPane.getByRole("button", { name: "打开工作区文件" }).click();
    const editor = page.getByRole("textbox", { name: "文件内容" });
    await expect(editor).toBeVisible();
    await expect(page.locator(".view-lines")).toContainText("changed in ui");
    await page.getByRole("button", { name: "关闭 a.txt", exact: true }).click();
    await selectResourceTab(page, "Git");
    await selectGitSegment(page, "更改");
    await expect(diffPane).toContainText("+changed in ui", { timeout: 15000 });

    const stage = gitPanel.getByRole("button", { name: "暂存 a.txt" });
    const stagePosition = await stage.boundingBox();
    await page.route(
      "**/api/projects/*/git/actions",
      (route) =>
        route.fulfill({
          status: 409,
          json: { error: { code: "RESOURCE_LOCKED", message: "Project is locked" } },
        }),
      { times: 1 },
    );
    await stage.click();
    const failure = page.getByRole("alert").filter({ hasText: /稍后重试/ });
    // Toast feedback floats in one fixed layer under the safe area (`calc(safe-top + 10px)`);
    // the alert element itself stays in flow inside that layer.
    const toastLayer = page.locator("[data-larness-toast-layer]");
    await expect(toastLayer).toHaveCSS("position", "fixed");
    await expect(toastLayer).toHaveCSS("top", "10px");
    await expect(toastLayer.getByRole("alert").filter({ hasText: /稍后重试/ })).toBeVisible();
    expect(await stage.boundingBox()).toEqual(stagePosition);
    await failure.getByRole("button", { name: "关闭错误消息" }).click();
    await expect(failure).toHaveCount(0);
    await stage.click();
    await expect(gitPanel.getByRole("button", { name: "取消暂存 a.txt" })).toBeVisible({
      timeout: 15000,
    });
    const commitInput = gitPanel.getByLabel("提交信息");
    await expect(commitInput).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(commitInput).toHaveCSS("border-color", "rgb(221, 224, 230)");
    await commitInput.fill("UI commit");
    const commitButton = gitPanel.getByRole("button", { name: /提交已暂存/ });
    const inputBox = await commitInput.boundingBox();
    const buttonBox = await commitButton.boundingBox();
    if (!inputBox || !buttonBox) throw new Error("Git commit controls are hidden");
    expect(buttonBox.x).toBeGreaterThanOrEqual(inputBox.x + inputBox.width);
    expect(buttonBox.x - (inputBox.x + inputBox.width)).toBeLessThanOrEqual(8);
    expect(buttonBox.y).toBeCloseTo(inputBox.y, 0);
    expect(buttonBox.height).toBeCloseTo(inputBox.height, 0);
    expect(buttonBox.height).toBeCloseTo(32, 0);
    await commitInput.blur();
    const panelBox = await gitPanel.boundingBox();
    if (!panelBox) throw new Error("Git panel is hidden");
    await page.screenshot({
      path: path.join(tmpdir(), "larness-gx-4-commit-background.png"),
      clip: { ...panelBox, height: inputBox.y + inputBox.height - panelBox.y + 30 },
    });
    await commitButton.click();
    await expect(
      gitPanel.getByRole("button", { name: "提交已暂存 (0)", exact: true }),
    ).toBeDisabled({ timeout: 15000 });
    await selectGitSegment(page, "更改");
    await expect(stageFolder).toBeVisible();
    expect(git(repo, "status", "--short", "--untracked-files=no")).toBe("");
    expect(git(repo, "log", "-1", "--format=%s")).toBe("UI commit");
    expect(git(remote, "rev-parse", "main")).not.toBe(git(repo, "rev-parse", "HEAD"));

    await page.getByRole("button", { name: "管理分支" }).click();
    await page.getByLabel("新分支名").fill("ui-branch");
    await page.getByRole("button", { name: "创建分支" }).click();
    const branchSelect = page.getByRole("button", { name: "切换分支" });
    await expect(branchSelect).toHaveText("ui-branch", { timeout: 15000 });
    await branchSelect.click();
    await page.getByRole("menuitemradio", { name: "main", exact: true }).click();
    await expect(branchSelect).toHaveText("main", { timeout: 15000 });

    await pickGitAction(page, "推送");
    await expect(gitToolbar.getByRole("status")).toHaveText("推送完成", { timeout: 15000 });
    await expect(page.getByRole("region", { name: "Git 操作审批" })).toHaveCount(0);
    expect(git(remote, "rev-parse", "main")).toBe(git(repo, "rev-parse", "HEAD"));

    const peer = path.join(dir, "peer");
    git(dir, "clone", "-q", "-b", "main", remote, peer);
    git(peer, "config", "user.name", "GIT UI peer");
    git(peer, "config", "user.email", "git-ui-peer@example.com");
    writeFileSync(path.join(peer, "a.txt"), "changed upstream\n");
    git(peer, "commit", "-qam", "upstream commit");
    git(peer, "push", "-q", "origin", "main");
    await pickGitAction(page, "拉取（仅快进）");
    await expect(gitToolbar.getByRole("status")).toHaveText("拉取完成", { timeout: 15000 });
    expect(git(repo, "rev-parse", "HEAD")).toBe(git(peer, "rev-parse", "HEAD"));
  } finally {
    await page.evaluate(async (rootPath) => {
      const response = await fetch("/api/auth/session");
      if (!response.ok) return;
      const session = (await response.json()) as { csrfToken: string };
      const { projects } = (await (await fetch("/api/projects")).json()) as {
        projects: { id: string; rootPath: string; realPath: string }[];
      };
      const project = projects.find(
        (item) => item.rootPath === rootPath || item.realPath === rootPath,
      );
      if (project) {
        await fetch(`/api/projects/${project.id}`, {
          method: "DELETE",
          headers: { "x-csrf-token": session.csrfToken },
        });
      }
    }, repo);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("mobile Git prioritizes branch stats, staged commit and diff return", async ({ page }) => {
  test.setTimeout(120_000);
  const dir = mkdtempSync(path.join(tmpdir(), "larness-mobile-git-"));
  const repo = path.join(dir, "repo");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "MOBILE GIT");
  git(repo, "config", "user.email", "mobile-git@example.com");
  for (let index = 1; index <= 12; index += 1) {
    writeFileSync(path.join(repo, `f${String(index).padStart(2, "0")}.txt`), "one\n");
  }
  git(repo, "add", ".");
  git(repo, "commit", "-q", "-m", "initial");
  for (let index = 1; index <= 12; index += 1) {
    writeFileSync(path.join(repo, `f${String(index).padStart(2, "0")}.txt`), "changed\n");
  }
  git(repo, "add", "f01.txt");
  writeFileSync(path.join(repo, "new.txt"), "untracked\n");

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await pair(page);
    await page.getByRole("button", { name: "添加项目" }).click();
    await page.getByLabel("项目目录").fill(repo);
    await page.getByRole("dialog").getByRole("button", { name: "添加项目" }).click();
    await page.getByRole("button", { name: "在 repo 中新建会话" }).click();
    await page.getByLabel("对话输入").fill("mobile git");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("收到。", { exact: true })).toBeVisible({ timeout: 20_000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside).toBeVisible();
    await aside
      .getByRole("navigation", { name: "工作空间资源" })
      .getByRole("tab", { name: "Git" })
      .click();
    const panel = aside.getByTestId("git-panel");
    await expect(panel).toBeVisible();
    const branch = panel.getByRole("button", { name: "管理分支" });
    await expect(branch).toContainText("main");
    const tabs = panel.getByRole("tablist", { name: "Git 视图" });
    await expect(tabs.getByRole("tab")).toHaveCount(2);
    const branchBox = await branch.boundingBox();
    const tabsBox = await tabs.boundingBox();
    if (!branchBox || !tabsBox) throw new Error("Git header geometry missing");
    expect(branchBox.y).toBeLessThan(tabsBox.y);
    // The changes page shows both groups together, with the commit bar at the bottom.
    const summary = (label: string) =>
      panel.locator(".res321-git-group-summary").filter({ hasText: label });
    await expect(summary("已暂存")).toContainText("1");
    await expect(summary("未暂存")).toContainText("12");
    await expect(tabs.getByRole("tab", { name: "更改" })).toHaveAttribute("aria-selected", "true");
    await expect(tabs.getByRole("tab", { name: "历史" })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "暂存区" })).toHaveCount(0);
    const row = panel.getByRole("button", { name: "查看差异 f02.txt" });
    await expect(row).toBeVisible();
    await expect(panel.getByRole("button", { name: "查看差异 f01.txt（已暂存）" })).toBeVisible();

    const scroll = panel.locator(".res321-git-scroll");
    await scroll.evaluate((element) => {
      element.scrollTop = 180;
    });
    const scrollBefore = await scroll.evaluate((element) => element.scrollTop);
    expect(scrollBefore).toBeGreaterThan(0);

    await row.click();
    await expect(panel.getByRole("heading", { name: "文件差异" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "返回更改" })).toBeVisible();
    await expect(panel.getByRole("tablist", { name: "Git 视图" })).toBeHidden();
    await expect(panel.getByRole("tablist", { name: "窗口 Tab" })).toHaveCount(0);
    const diffView = panel.locator(".res321-diff-view");
    await expect(diffView.locator(".res321-diff-name")).toHaveText("f02.txt");
    await expect(diffView.locator(".res321-diff-stats")).toContainText("+1");
    await expect(diffView.locator(".res321-diff-stats")).toContainText("−1");
    await expect(diffView.locator(".res321-diff-line.is-add")).toContainText("changed");
    await panel.getByRole("button", { name: "返回更改" }).click();
    await expect(panel.getByRole("tablist", { name: "Git 视图" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "查看差异 f02.txt" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(await scroll.evaluate((element) => element.scrollTop)).toBe(scrollBefore);

    await panel.getByRole("button", { name: "暂存 f03.txt" }).click();
    await expect(summary("已暂存")).toContainText("2");
    const stagedRow = panel.getByRole("button", { name: "查看差异 f03.txt（已暂存）" });
    await expect(stagedRow).toBeVisible();
    await stagedRow.click();
    await expect(panel.getByRole("button", { name: "返回更改" })).toBeVisible();
    await panel.getByRole("button", { name: "返回更改" }).click();
    const commitInput = panel.getByLabel("提交信息");
    await expect(commitInput).toBeVisible();
    await expect(commitInput).toHaveAttribute("rows", "1");
    const commitButton = panel.getByRole("button", { name: /提交已暂存/ });
    await expect(commitButton).toBeDisabled();
    await commitInput.fill("mobile commit");
    await expect(commitButton).toBeEnabled();
    await commitButton.click();
    await expect(panel.getByRole("button", { name: "提交已暂存 (0)", exact: true })).toBeDisabled({
      timeout: 15_000,
    });
    expect(git(repo, "log", "-1", "--format=%s")).toBe("mobile commit");
    await expect(summary("已暂存")).toBeHidden();
    await expect(panel.getByRole("button", { name: "查看差异 f02.txt" })).toBeVisible();
  } finally {
    await page.evaluate(async (rootPath) => {
      const response = await fetch("/api/auth/session");
      if (!response.ok) return;
      const session = (await response.json()) as { csrfToken: string };
      const { projects } = (await (await fetch("/api/projects")).json()) as {
        projects: { id: string; rootPath: string; realPath: string }[];
      };
      const project = projects.find(
        (item) => item.rootPath === rootPath || item.realPath === rootPath,
      );
      if (project) {
        await fetch(`/api/projects/${project.id}`, {
          method: "DELETE",
          headers: { "x-csrf-token": session.csrfToken },
        });
      }
    }, repo);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test("browses read-only history and opens a revision diff beside the worktree diff", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const dir = mkdtempSync(path.join(tmpdir(), "larness-history-ui-"));
  const repo = path.join(dir, "repo");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "HISTORY UI");
  git(repo, "config", "user.email", "history-ui@example.com");
  writeFileSync(path.join(repo, "a.txt"), "one\n");
  git(repo, "add", "a.txt");
  git(repo, "commit", "-q", "-m", "initial commit");
  git(repo, "checkout", "-qb", "feat");
  writeFileSync(path.join(repo, "b.txt"), "feature file\n");
  git(repo, "add", "b.txt");
  git(repo, "commit", "-q", "-m", "feat adds b");
  git(repo, "checkout", "-q", "main");
  writeFileSync(path.join(repo, "a.txt"), "two\n");
  git(repo, "commit", "-qam", "main changes a");
  git(repo, "merge", "-q", "--no-ff", "feat", "-m", "Merge branch 'feat'");
  writeFileSync(path.join(repo, "a.txt"), "three\n");

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await pair(page);
    await page.getByRole("button", { name: "添加项目" }).click();
    await page.getByLabel("项目目录").fill(repo);
    await page.getByRole("dialog").getByRole("button", { name: "添加项目" }).click();
    await page.getByRole("button", { name: "在 repo 中新建会话" }).click();
    await selectResourceTab(page, "Git");
    await selectGitSegment(page, "更改");
    const gitPanel = page.getByTestId("git-panel");
    await expect(gitPanel.getByText("a.txt").first()).toBeVisible({ timeout: 15000 });

    await selectGitSegment(page, "历史");
    const historyPanel = page.getByTestId("git-history-panel");
    const history = historyPanel.getByRole("list", { name: "提交历史" });
    await expect(history.getByText("Merge branch 'feat'")).toBeVisible({ timeout: 15000 });
    await expect(history.getByText("main changes a")).toBeVisible();
    // The merge marker is an icon now; its meaning lives in the tooltip and the
    // screen-reader text instead of taking a labelled slot from the metadata.
    const mergeBadge = history.getByTestId("commit-merge");
    await expect(mergeBadge).toHaveCount(1);
    await expect(mergeBadge).toHaveAttribute("title", "合并提交");

    // The decorative lane graph is gone: no cell and no rail anywhere.
    await expect(history.getByTestId("git-graph")).toHaveCount(0);
    await expect(history.getByTestId("git-graph-rail")).toHaveCount(0);

    // Compact rows: an SVG that fell back to its viewBox used to stretch every
    // row to 100px, which is what made the list unreadable.
    const mergeRow = history.getByRole("button", { name: /Merge branch 'feat'/ });
    const rowBox = await mergeRow.boundingBox();
    expect(rowBox).not.toBeNull();
    if (!rowBox) throw new Error("history row geometry missing");
    expect(rowBox.height).toBeGreaterThan(24);
    expect(rowBox.height).toBeLessThan(48);

    await mergeRow.click();
    // Expanding must not bring a lane rail back.
    await expect(history.getByTestId("git-graph")).toHaveCount(0);
    await expect(history.getByTestId("git-graph-rail")).toHaveCount(0);

    const diffPane = page.locator(".res321-git-diff-pane");
    await historyPanel.getByRole("button", { name: /b\.txt/ }).click();
    await expect(diffPane).toContainText("+feature file", { timeout: 15000 });

    const mainRow = history.getByRole("button", { name: /main changes a/ });
    await mainRow.click();
    await historyPanel.getByRole("button", { name: /a\.txt/ }).click();
    await expect(diffPane).toContainText("+two", { timeout: 15000 });

    await selectGitSegment(page, "更改");
    await gitPanel.getByText("a.txt").first().click();
    await expect(diffPane).toContainText("+three", { timeout: 15000 });
    await expect(diffPane.getByRole("tablist", { name: "窗口 Tab" })).toHaveCount(0);
    await expect(page.locator(".res321-git-diff-tabs")).toHaveCount(0);
    await expect(diffPane.locator(".res321-diff-name")).toHaveText("a.txt");

    await page.reload();
    const restored = page.locator(".res321-git-diff-pane");
    await expect(restored).toContainText("+three", { timeout: 15000 });
    await expect(restored.getByRole("tablist", { name: "窗口 Tab" })).toHaveCount(0);
    await expect(restored.locator(".res321-diff-name")).toHaveText("a.txt");
  } finally {
    await page.evaluate(async (rootPath) => {
      const response = await fetch("/api/auth/session");
      if (!response.ok) return;
      const session = (await response.json()) as { csrfToken: string };
      const { projects } = (await (await fetch("/api/projects")).json()) as {
        projects: { id: string; rootPath: string; realPath: string }[];
      };
      const project = projects.find(
        (item) => item.rootPath === rootPath || item.realPath === rootPath,
      );
      if (project) {
        await fetch(`/api/projects/${project.id}`, {
          method: "DELETE",
          headers: { "x-csrf-token": session.csrfToken },
        });
      }
    }, repo);
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
