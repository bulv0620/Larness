import { execFileSync as nodeExecFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

type Options = Parameters<typeof nodeExecFileSync>[2];

function quote(value: string): string {
  return /[\s"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * Playwright specs run on both POSIX and Windows. `execFileSync("pnpm")`
 * cannot launch the Windows .cmd shim directly, and tests only need a tiny
 * command subset; normalize it here instead of in every spec.
 */
export function execFileSync<T extends Buffer | string = string>(
  command: string,
  args: readonly string[],
  options: Options = {},
): T {
  if (command === "mkdir" && args[0] === "-p" && args[1]) {
    mkdirSync(args[1], { recursive: true });
    return "" as T;
  }
  if (process.platform !== "win32" || command !== "pnpm") {
    return nodeExecFileSync(command, args, options) as T;
  }
  const line = ["pnpm", ...args].map(quote).join(" ");
  return nodeExecFileSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", line], {
    ...options,
    windowsVerbatimArguments: true,
  }) as T;
}

export function e2eIpc<T = unknown>(command: string, ...args: string[]): T {
  const output = execFileSync(
    "pnpm",
    [
      "--silent",
      "--filter",
      "@larness/server",
      "exec",
      "tsx",
      "../../scripts/e2e-ipc.ts",
      command,
      ...args,
    ],
    { cwd: process.cwd(), encoding: "utf8" },
  );
  return JSON.parse(output.trim()) as T;
}

export async function addVirtualAuthenticator(page: Page): Promise<string> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return authenticatorId;
}

let prunedTestId: string | null = null;

function prunePriorTestDevices(): void {
  const testId = test.info().testId;
  if (prunedTestId === testId) return;
  prunedTestId = testId;
  e2eIpc<{ revoked: number }>("pruneDevices");
}

/** Register a fresh Passkey against the real Server using the shared isolated E2E data dir. */
export async function registerPasskey(page: Page): Promise<void> {
  // Keep the shared server's excludeCredentials list bounded; current-test passkeys stay active.
  prunePriorTestDevices();
  await addVirtualAuthenticator(page);
  await page.goto("/");
  const register = page.getByRole("button", { name: "注册 Passkey", exact: true });
  await register.waitFor({ state: "visible", timeout: 20_000 });
  await register.click();
  const panel = page.locator("[data-request-id][data-stage='waiting']");
  await panel.waitFor({ state: "visible", timeout: 20_000 });
  const requestId = await panel.getAttribute("data-request-id");
  if (!requestId) throw new Error("registration request id missing");
  const approved = e2eIpc<{ code: string }>("approve", requestId);
  const code = page.getByLabel("配对码");
  await code.waitFor({ state: "visible", timeout: 20_000 });
  await code.fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  const create = page.getByRole("button", { name: "创建 Passkey", exact: true });
  await create.waitFor({ state: "visible", timeout: 20_000 });
  await create.click();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
}

/** Opens the resource workspace if the current desktop layout hides it. */
export async function showResourceWorkspace(page: Page) {
  const aside = page.getByLabel("项目资源", { exact: true });
  if (!(await aside.isVisible())) {
    const expand = page.getByRole("button", { name: "展开项目资源" }).first();
    if (await expand.isVisible()) await expand.click();
  }
  await expect(aside).toBeVisible();
  return aside;
}

/** Collapses the resource workspace while keeping its panels mounted. */
export async function hideResourceWorkspace(page: Page) {
  const aside = page.getByLabel("项目资源", { exact: true });
  if (await aside.isVisible()) {
    await page
      .getByRole("button", { name: "折叠项目资源" })
      .filter({ visible: true })
      .first()
      .click();
  }
  await expect(aside).toBeHidden();
}

export async function selectResourceTab(
  page: Page,
  name: "文件" | "Git" | "终端" | "预览" | "服务",
) {
  const aside = await showResourceWorkspace(page);
  await aside.getByRole("tablist", { name: "工作空间视图" }).getByRole("tab", { name }).click();
  return aside;
}

export async function selectGitSegment(page: Page, name: "更改" | "暂存区" | "历史") {
  const aside = await showResourceWorkspace(page);
  await aside.getByRole("tablist", { name: "Git 视图" }).getByRole("tab", { name }).click();
  return aside;
}

/** Opens the composer's plus options panel (desktop popover or mobile sheet). */
export async function openMessageOptions(page: Page) {
  await page.getByRole("button", { name: "消息选项" }).click();
  const dialog = page.getByRole("dialog", { name: "消息选项" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Chooses a policy from the nested approval-policy view in the options panel. */
export async function chooseApprovalPolicy(page: Page, label: string | RegExp) {
  const dialog = await openMessageOptions(page);
  await dialog.getByRole("button", { name: /^审批策略/ }).click();
  await dialog.getByRole("menuitemradio", { name: label }).click();
  // The panel closes on selection (an autonomous choice opens its own
  // confirmation dialog next). Wait for that close so the next action never
  // races the closing BottomSheet.
  await expect(dialog).toHaveCount(0);
}

/** Reads the visually hidden policy summary so state checks stay text based. */
export async function expectApprovalPolicy(page: Page, label: string) {
  await expect(page.getByTestId("composer-policy-summary")).toHaveText(`审批策略：${label}`);
}

/** Opens the title-adjacent anomaly entry and returns its dialog/panel. */
export async function openSessionAnomalies(page: Page) {
  const trigger = page.getByRole("button", { name: /^会话异常/ });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "会话异常" });
  await expect(dialog).toBeVisible();
  return dialog;
}
