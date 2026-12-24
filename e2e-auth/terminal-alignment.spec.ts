import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { registerPasskey, selectResourceTab, showResourceWorkspace } from "./support";

test.setTimeout(120_000);

async function cleanupProject(page: Page, root: string) {
  await page
    .evaluate(async (rootPath) => {
      const session = await fetch("/api/auth/session")
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      if (!session?.csrfToken) return;
      const headers = { "content-type": "application/json", "x-csrf-token": session.csrfToken };
      const projects = await fetch("/api/projects")
        .then((response) => response.json())
        .catch(() => ({ projects: [] }));
      const project = projects.projects.find(
        (item: { rootPath: string; realPath: string }) =>
          item.rootPath === rootPath || item.realPath === rootPath,
      );
      if (!project) return;
      const terminals = await fetch(`/api/terminals?projectId=${project.id}&limit=200`)
        .then((response) => response.json())
        .catch(() => ({ items: [] }));
      for (const row of terminals.items ?? [])
        await fetch(`/api/terminals/${row.id}/terminate`, {
          method: "POST",
          headers,
          body: JSON.stringify({ confirmed: true }),
        }).catch(() => undefined);
      await fetch(`/api/projects/${project.id}`, { method: "DELETE", headers }).catch(
        () => undefined,
      );
    }, root)
    .catch(() => undefined);
}

test("VA-7 terminal inset shell, mobile ownership, bottom clearance and resize sync", async ({
  page,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), "larness-va7-terminal-"));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerPasskey(page);
    await page.getByRole("button", { name: "添加项目" }).click();
    await page.getByLabel("项目目录").fill(root);
    await page.getByRole("dialog").getByRole("button", { name: "添加项目" }).click();
    await page.getByRole("button", { name: `在 ${path.basename(root)} 中新建会话` }).click();
    await showResourceWorkspace(page);
    await selectResourceTab(page, "终端");
    await page.getByRole("button", { name: "新建终端", exact: true }).click();
    await page.getByRole("button", { name: "确认创建", exact: true }).click();
    const terminal = page.getByTestId("live-terminal");
    await expect(terminal).toHaveAttribute("data-terminal-id", /^term_/, { timeout: 20_000 });
    await expect(terminal).toHaveAttribute("data-input-state", "active");

    // D05: the desktop terminal is inset 12px inside a rounded, bordered shell.
    const desktop = await page.evaluate(() => {
      const box = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          bottom: rect.bottom,
          right: rect.right,
        };
      };
      const panel = document.querySelector(".res321-terminal-panel");
      const shell = document.querySelector(".res321-terminal-shell");
      if (!panel || !shell) return null;
      const panelStyle = getComputedStyle(panel);
      const shellStyle = getComputedStyle(shell);
      return {
        panel: box(".res321-terminal-panel"),
        shell: box(".res321-terminal-shell"),
        tabs: box(".res321-terminal-tabs"),
        screen: box(".res321-term-screen"),
        padding: panelStyle.padding,
        background: panelStyle.backgroundColor,
        radius: shellStyle.borderRadius,
        borderWidth: shellStyle.borderTopWidth,
      };
    });
    expect(desktop).not.toBeNull();
    if (!desktop?.panel || !desktop.shell || !desktop.tabs || !desktop.screen) {
      throw new Error("desktop terminal geometry missing");
    }
    expect(desktop.padding).toBe("12px");
    expect(desktop.background).toBe("rgb(255, 255, 255)");
    expect(desktop.radius).toBe("14px");
    expect(desktop.borderWidth).toBe("1px");
    expect(desktop.shell.x - desktop.panel.x).toBeCloseTo(12, 1);
    expect(desktop.shell.y - desktop.panel.y).toBeCloseTo(12, 1);
    expect(desktop.shell.width).toBeCloseTo(desktop.panel.width - 24, 1);
    expect(desktop.shell.height).toBeCloseTo(desktop.panel.height - 24, 1);
    expect(desktop.tabs.x).toBeGreaterThanOrEqual(desktop.shell.x);
    expect(desktop.tabs.y).toBeGreaterThanOrEqual(desktop.shell.y);
    expect(desktop.screen.width).toBeGreaterThan(0);
    expect(desktop.screen.height).toBeGreaterThan(160);
    expect(desktop.screen.bottom).toBeLessThanOrEqual(desktop.shell.bottom);

    const id = (await terminal.getAttribute("data-terminal-id")) ?? "";
    const resizeRequests: Array<{ cols: number; rows: number }> = [];
    page.on("request", (request) => {
      if (request.method() !== "POST") return;
      if (new URL(request.url()).pathname !== `/api/terminals/${id}/resize`) return;
      try {
        const body = request.postDataJSON() as { cols: number; rows: number };
        resizeRequests.push({ cols: body.cols, rows: body.rows });
      } catch {
        // Ignore malformed diagnostics; the real server rejects invalid resize calls.
      }
    });

    // M09: switch to the mobile workspace and wait for the same PTY to regain input.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
    const aside = page.getByLabel("项目资源", { exact: true });
    await expect(aside).toBeVisible();
    const mobileTabs = aside.getByRole("navigation", { name: "工作空间资源" });
    if (
      (await mobileTabs.getByRole("tab", { name: "终端" }).getAttribute("aria-selected")) !== "true"
    ) {
      await mobileTabs.getByRole("tab", { name: "终端" }).click();
    }
    await expect(terminal).toHaveAttribute("data-terminal-id", id, { timeout: 20_000 });
    await expect(terminal).toHaveAttribute("data-input-state", "active", { timeout: 20_000 });
    const owner = terminal.getByTestId("terminal-owner");
    await expect(owner).toHaveText("输入控制权：此设备");
    expect(await owner.evaluate((element) => getComputedStyle(element).display)).not.toBe("none");
    const quickKeys = terminal.getByRole("group", { name: "终端快捷键" });
    await expect(quickKeys).toBeVisible();
    const esc = quickKeys.getByRole("button", { name: "Esc", exact: true });
    const escBox = await esc.boundingBox();
    expect(escBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(escBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const mobile = await page.evaluate(() => {
      const box = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          bottom: rect.bottom,
          right: rect.right,
        };
      };
      const panel = document.querySelector(".res321-terminal-panel");
      const shell = document.querySelector(".res321-terminal-shell");
      if (!panel || !shell) return null;
      const shellStyle = getComputedStyle(shell);
      return {
        panel: box(".res321-terminal-panel"),
        shell: box(".res321-terminal-shell"),
        screen: box(".res321-term-screen"),
        keys: box(".res321-term-quickkeys"),
        footer: box(".res321-term-footer"),
        tabbar: box(".res321-mobile-tabbar"),
        shellRadius: shellStyle.borderRadius,
        shellBorder: shellStyle.borderTopWidth,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });
    expect(mobile).not.toBeNull();
    if (
      !mobile?.panel ||
      !mobile.shell ||
      !mobile.screen ||
      !mobile.keys ||
      !mobile.footer ||
      !mobile.tabbar
    ) {
      throw new Error("mobile terminal geometry missing");
    }
    expect(mobile.shellRadius).toBe("0px");
    expect(mobile.shellBorder).toBe("0px");
    expect(mobile.panel.x).toBe(0);
    expect(mobile.panel.width).toBe(390);
    expect(mobile.screen.height).toBeGreaterThan(120);
    expect(mobile.keys.y).toBeGreaterThanOrEqual(mobile.screen.bottom - 1);
    expect(mobile.footer.y).toBeGreaterThanOrEqual(mobile.keys.bottom - 1);
    // WP-9: the old 28px extra band is gone; the footer ends exactly at the
    // floating tab bar instead of leaving a second clearance above it.
    expect(mobile.footer.bottom).toBeLessThanOrEqual(mobile.tabbar.y + 1);
    expect(mobile.footer.bottom).toBeGreaterThanOrEqual(mobile.tabbar.y - 1);
    expect(mobile.scrollWidth).toBe(mobile.innerWidth);

    // Resize sync: a viewport change while holding input fits and posts new grid dimensions.
    await expect.poll(() => resizeRequests.length, { timeout: 15_000 }).toBeGreaterThan(0);
    const before = resizeRequests.at(-1);
    await page.setViewportSize({ width: 430, height: 932 });
    await expect
      .poll(
        () =>
          before !== undefined &&
          resizeRequests.some(
            (request) => request.cols !== before.cols || request.rows !== before.rows,
          ),
        { timeout: 15_000 },
      )
      .toBe(true);
    await expect(terminal).toHaveAttribute("data-input-state", "active", { timeout: 20_000 });

    // Releasing input is read-only but keeps copy available and never terminates the PTY.
    await page.getByRole("button", { name: "终端操作", exact: true }).click();
    await page.getByRole("menuitem", { name: "释放输入权", exact: true }).click();
    await expect(terminal).toHaveAttribute("data-input-state", "inactive");
    await expect(owner).toHaveText("输入控制权：未获取");
    await expect(quickKeys.getByRole("button", { name: "Esc", exact: true })).toBeDisabled();
    await expect(quickKeys.getByRole("button", { name: "复制", exact: true })).toBeEnabled();
    await expect
      .poll(async () =>
        page.evaluate(async (terminalId) => {
          const response = await fetch(`/api/terminals/${terminalId}`);
          if (!response.ok) return "request-failed";
          const row = (await response.json()) as { status?: string };
          return row.status ?? "missing";
        }, id),
      )
      .toBe("RUNNING");
  } finally {
    await cleanupProject(page, root);
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
