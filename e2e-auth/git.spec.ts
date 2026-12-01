import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { execFileSync } from "./support";

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  }).trim();
}

async function pair(page: Page) {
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
    // A repository keeps the three-segment row; a plain directory drops it
    // (114/115), so this is the e2e home for the tab semantics.
    const resources = page.getByLabel("项目资源", { exact: true });
    await expect(resources.getByRole("tablist")).toHaveCount(1);
    await expect(resources.getByRole("tab")).toHaveCount(3);
    await expect(resources.getByRole("tab", { name: /^文件/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await resources.getByRole("tab", { name: /^更改/ }).click();
    await expect(resources.getByRole("tab", { name: /^更改/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect.poll(() => page.getByText("main").count(), { timeout: 15000 }).toBeGreaterThan(0);
    const gitPanel = page.getByTestId("git-panel");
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
    expect(nestedBox?.x).toBe((folderBox?.x ?? 0) + 12);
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
    const diffWindow = page.getByRole("dialog", { name: "a.txt", exact: true });
    await expect(diffWindow).toContainText("+changed in ui", { timeout: 15000 });
    await diffWindow.getByRole("button", { name: "打开工作区文件" }).click();
    const editor = page.getByRole("textbox", { name: "文件内容" });
    await expect(editor).toBeVisible();
    await expect(page.locator(".view-lines")).toContainText("changed in ui");
    await page
      .getByRole("dialog")
      .filter({ has: editor })
      .getByRole("button", { name: "关闭 a.txt" })
      .click();
    await diffWindow.getByRole("button", { name: "隐藏窗口" }).click();
    await expect(diffWindow).toHaveCount(0);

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
    // Toast feedback floats in one fixed layer under the header (`top-14`);
    // the alert element itself stays in flow inside that layer.
    const toastLayer = page.locator("[data-larness-toast-layer]");
    await expect(toastLayer).toHaveCSS("position", "fixed");
    await expect(toastLayer).toHaveCSS("top", "56px");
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
    await commitInput.fill("UI commit");
    const commitButton = gitPanel.getByRole("button", { name: /提交已暂存/ });
    const inputBox = await commitInput.boundingBox();
    const buttonBox = await commitButton.boundingBox();
    if (!inputBox || !buttonBox) throw new Error("Git commit controls are hidden");
    expect(buttonBox.x + buttonBox.width).toBeCloseTo(inputBox.x + inputBox.width - 8);
    expect(buttonBox.y + buttonBox.height).toBeCloseTo(inputBox.y + inputBox.height - 8);
    expect(buttonBox.width).toBe(buttonBox.height);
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

    await page.getByRole("button", { name: "推送" }).click();
    await expect(gitPanel.getByRole("status")).toHaveText("推送完成", { timeout: 15000 });
    await expect(page.getByRole("region", { name: "Git 操作审批" })).toHaveCount(0);
    expect(git(remote, "rev-parse", "main")).toBe(git(repo, "rev-parse", "HEAD"));

    const peer = path.join(dir, "peer");
    git(dir, "clone", "-q", "-b", "main", remote, peer);
    git(peer, "config", "user.name", "GIT UI peer");
    git(peer, "config", "user.email", "git-ui-peer@example.com");
    writeFileSync(path.join(peer, "a.txt"), "changed upstream\n");
    git(peer, "commit", "-qam", "upstream commit");
    git(peer, "push", "-q", "origin", "main");
    await gitPanel.getByRole("button", { name: "拉取（仅快进）" }).click();
    await expect(gitPanel.getByRole("status")).toHaveText("拉取完成", { timeout: 15000 });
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
    await page.getByLabel("项目资源", { exact: true }).getByRole("tab", { name: /^更改/ }).click();
    const gitPanel = page.getByTestId("git-panel");
    await expect(gitPanel.getByText("a.txt").first()).toBeVisible({ timeout: 15000 });

    await page.getByLabel("项目资源", { exact: true }).getByRole("tab", { name: /^历史/ }).click();
    const historyPanel = page.getByTestId("git-history-panel");
    const history = historyPanel.getByRole("list", { name: "提交历史" });
    await expect(history.getByText("Merge branch 'feat'")).toBeVisible({ timeout: 15000 });
    await expect(history.getByText("main changes a")).toBeVisible();
    // The merge marker is an icon now; its meaning lives in the tooltip and the
    // screen-reader text instead of taking a labelled slot from the metadata.
    const mergeBadge = history.getByTestId("commit-merge");
    await expect(mergeBadge).toHaveCount(1);
    await expect(mergeBadge).toHaveAttribute("title", "合并提交");

    // The fixture is merge + main + feat + initial, so the graph needs exactly
    // two lanes and the merge opens both of them from lane 0.
    const graph = history.getByTestId("git-graph");
    await expect(graph).toHaveCount(4, { timeout: 15000 });
    const mergeGraph = graph.first();
    await expect(mergeGraph).toHaveAttribute("data-lanes", "2");
    await expect(mergeGraph).toHaveAttribute("data-lane", "0");
    // One path per parent: two outgoing curves on the merge row.
    await expect(mergeGraph.locator("path")).toHaveCount(2);
    await expect(graph.last()).toHaveAttribute("data-lane", "0");

    // Real geometry: the dot is centred on lane 0 inside its own cell, and the
    // cell spans the full row height so lanes join across rows.
    const cellBox = await mergeGraph.boundingBox();
    const dotBox = await mergeGraph.locator("span").boundingBox();
    const rowBox = await history.getByRole("button", { name: /Merge branch 'feat'/ }).boundingBox();
    expect(cellBox).not.toBeNull();
    expect(dotBox).not.toBeNull();
    expect(rowBox).not.toBeNull();
    if (!cellBox || !dotBox || !rowBox) throw new Error("graph geometry missing");
    // Compact rows: an SVG that falls back to its 10x100 viewBox used to
    // stretch every row to 100px, which is what made the list unreadable.
    expect(rowBox.height).toBeGreaterThan(24);
    expect(rowBox.height).toBeLessThan(48);
    expect(Math.abs(cellBox.height - rowBox.height)).toBeLessThan(1);
    expect(Math.abs(dotBox.x + dotBox.width / 2 - (cellBox.x + 5))).toBeLessThan(1.5);
    expect(Math.abs(dotBox.y + dotBox.height / 2 - (cellBox.y + cellBox.height / 2))).toBeLessThan(
      1.5,
    );
    // Adjacent rows meet exactly: no 1px seam where a lane would look broken.
    const nextBox = await graph.nth(1).boundingBox();
    expect(nextBox).not.toBeNull();
    if (nextBox) expect(Math.abs(nextBox.y - (cellBox.y + cellBox.height))).toBeLessThan(1);

    const mergeRow = history.getByRole("button", { name: /Merge branch 'feat'/ });
    await mergeRow.click();

    // Expanding must not cut the lanes: both parents are still open below the
    // merge, so the rail continues exactly those two columns.
    const rail = history.getByTestId("git-graph-rail");
    await expect(rail).toHaveCount(1, { timeout: 15000 });
    await expect(rail).toHaveAttribute("data-lanes", "2");
    await expect(rail).toHaveAttribute("data-columns", "0,1");
    await expect(rail.locator("path")).toHaveCount(2);
    const railBox = await rail.boundingBox();
    expect(railBox).not.toBeNull();
    if (!railBox) throw new Error("rail geometry missing");
    // Same columns as the row above: 5px + lane * 10px from the same left edge.
    expect(Math.abs(railBox.x - cellBox.x)).toBeLessThan(1.5);
    expect(Math.abs(railBox.width - cellBox.width)).toBeLessThan(1.5);
    // The rail starts at the row's bottom edge and ends where the next row starts.
    expect(Math.abs(railBox.y - (cellBox.y + cellBox.height))).toBeLessThan(1);
    const afterRail = await graph.nth(1).boundingBox();
    expect(afterRail).not.toBeNull();
    if (afterRail) {
      expect(Math.abs(railBox.y + railBox.height - afterRail.y)).toBeLessThan(1);
    }

    await historyPanel.getByRole("button", { name: /b\.txt/ }).click();
    let diffWindow = page.getByRole("dialog", { name: /b\.txt @/ });
    await expect(diffWindow).toContainText("+feature file", { timeout: 15000 });
    await diffWindow.getByRole("button", { name: "隐藏窗口" }).click();
    await expect(diffWindow).toHaveCount(0);

    const mainRow = history.getByRole("button", { name: /main changes a/ });
    await mainRow.click();
    await historyPanel.getByRole("button", { name: /a\.txt/ }).click();
    diffWindow = page.getByRole("dialog", { name: /a\.txt @/ });
    await expect(diffWindow).toContainText("+two", { timeout: 15000 });
    await diffWindow.getByRole("button", { name: "隐藏窗口" }).click();
    await expect(diffWindow).toHaveCount(0);

    await page.getByLabel("项目资源", { exact: true }).getByRole("tab", { name: /^更改/ }).click();
    await gitPanel.getByText("a.txt").first().click();
    diffWindow = page.getByRole("dialog").filter({ hasText: "工作区" });
    await expect(diffWindow).toContainText("+three", { timeout: 15000 });
    const tabs = diffWindow.getByRole("tablist", { name: "窗口 Tab" }).getByRole("tab");
    await expect(tabs).toHaveCount(3);
    await expect(tabs.nth(0)).toContainText("@");

    await page.reload();
    const restored = page.getByRole("dialog").filter({ hasText: "工作区" });
    await expect(restored).toContainText("+three", { timeout: 15000 });
    await expect(restored.getByRole("tablist", { name: "窗口 Tab" }).getByRole("tab")).toHaveCount(
      3,
    );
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
