#!/usr/bin/env node
/**
 * Stage 3 (156) conversation workspace visual acceptance harness.
 *
 * Builds the production web bundle, runs it against the isolated real-server
 * e2e fixture (temporary data dir, deterministic host/metrics, fake provider),
 * captures the viewport × theme × state matrix twice for SHA-256 stability,
 * validates DOM geometry, contrast, secret scan, frozen prototype side-by-side
 * comparisons and previous-stage (155) regression samples.
 *
 * Outputs (local, not committed):
 *   .artifacts/visual/156/screens/<id>.png
 *   .artifacts/visual/156/manifest.json
 *   .artifacts/visual/156/geometry-contrast-report.json
 *   .artifacts/visual/156/secret-scan.json
 *   .artifacts/visual/156/prototype-comparison.json
 *   .artifacts/visual/156/prototype-side-by-side/*.png
 *   .artifacts/visual/156/regression.json
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import {
  acceptanceConclusion,
  composerToolbarIssues,
  evidenceScope,
  EXPECTED_STATE_ID_PATTERN,
  findMissingFiles,
  matrixChangeRecovery,
  sha256File,
  STAGE3_EXPECTED_MANIFEST_PATH,
  STAGE3_FULL_EVIDENCE_DIR,
  STAGE3_PARTIAL_EVIDENCE_DIR,
  validateBaselineManifest,
  validateExpectedManifest,
  validateStateIdSet,
} from "./visual-stage3-gate.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EVIDENCE_DIR = path.join(ROOT, STAGE3_FULL_EVIDENCE_DIR);
const PARTIAL_DIR = path.join(ROOT, STAGE3_PARTIAL_EVIDENCE_DIR);
let RUN_DIR = EVIDENCE_DIR;
const SCREEN_DIR = path.join(EVIDENCE_DIR, "screens");
const SIDE_BY_SIDE_DIR = path.join(EVIDENCE_DIR, "prototype-side-by-side");
const SCRATCH_DIR = path.join(ROOT, "test-results/visual-stage3");
const PROTOTYPE_DIR = path.join(ROOT, "docs/prototypes/ui-redesign/v3.2.1/screenshots");
const DESIGN_TOKENS_FILE = path.join(ROOT, "apps/web/src/styles/design-tokens.css");
const STAGE2_BASELINE_DIR = path.join(
  ROOT,
  "specs/156-web-conversation-workspace/baselines/stage2-155",
);
const EXPECTED_STATES_FILE = path.join(ROOT, STAGE3_EXPECTED_MANIFEST_PATH);
const SCRIPT_VERSION = "1.0.0-stage3";
const STAGE2_FIXED_TIME = Date.UTC(2026, 11, 20, 10, 0, 0);
let FIXED_TIME = Math.floor(Date.now() / 1000) * 1000;
const PORT = Number(process.env.LARNESS_STAGE3_PORT ?? 3220);
const PREVIEW_PORT = Number(process.env.LARNESS_STAGE3_PREVIEW_PORT ?? 3221);
const SERVER_URL = `http://localhost:${PORT}`;
const CONCURRENCY = Number(process.env.LARNESS_STAGE3_CONCURRENCY ?? 4);

const FORMAL_VIEWPORTS = [
  "320x568",
  "375x812",
  "390x844",
  "430x932",
  "768x1024",
  "1024x768",
  "1280x800",
  "1440x900",
  "1920x1080",
];
const EXTRA_VIEWPORT_SIZES = {
  "320x320": { width: 320, height: 320 },
  "390x420": { width: 390, height: 420 },
  "720x450": { width: 720, height: 450 },
  "844x390": { width: 844, height: 390 },
  "899x900": { width: 899, height: 900 },
  "900x900": { width: 900, height: 900 },
  "1131x900": { width: 1131, height: 900 },
  "1132x900": { width: 1132, height: 900 },
  "767x700": { width: 767, height: 700 },
  "768x700": { width: 768, height: 700 },
  "1279x800": { width: 1279, height: 800 },
};
const VIEWPORTS = {
  "320x568": { width: 320, height: 568 },
  "375x812": { width: 375, height: 812 },
  "390x844": { width: 390, height: 844 },
  "430x932": { width: 430, height: 932 },
  "768x1024": { width: 768, height: 1024 },
  "1024x768": { width: 1024, height: 768 },
  "1280x800": { width: 1280, height: 800 },
  "1440x900": { width: 1440, height: 900 },
  "1920x1080": { width: 1920, height: 1080 },
  ...EXTRA_VIEWPORT_SIZES,
};

const HOST_FIXTURE = {
  hostname: "larness-demo.local",
  platform: "macos",
  arch: "arm64",
};
const METRICS_FIXTURE = {
  cpuPercent: 38,
  memoryUsedBytes: 9.6 * 1024 ** 3,
  memoryTotalBytes: 16 * 1024 ** 3,
  diskUsedBytes: 284 * 1024 ** 3,
  diskTotalBytes: 460 * 1024 ** 3,
  sampledAt: STAGE2_FIXED_TIME,
};

function runCommand(command, args, { cwd = ROOT, env = {} } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new Error(
      `command failed (${result.status}): ${command} ${args.join(" ")}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`,
    );
  }
  return `${result.stdout ?? ""}${result.stderr ?? ""}`;
}

function formatEvidenceJson(file) {
  if (!existsSync(file)) return;
  spawnSync("pnpm", ["exec", "biome", "format", "--write", file], {
    cwd: ROOT,
    encoding: "utf8",
  });
}

function gitOutput(args) {
  const result = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
  return result.stdout.trim();
}

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs(argv) {
  const options = { skipBuild: false, only: null, list: false, skipComposite: false, scanOnly: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--skip-build") options.skipBuild = true;
    else if (arg === "--only") options.only = argv[++index] ?? null;
    else if (arg === "--list") options.list = true;
    else if (arg === "--skip-composite") options.skipComposite = true;
    else if (arg === "--scan-only") options.scanOnly = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/visual-stage3.mjs [--skip-build] [--only <id-substring>] [--list] [--skip-composite] [--scan-only]",
      );
      options.help = true;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return options;
}

function resolveTheme(theme) {
  if (theme === "system-light") return { setting: "system", colorScheme: "light", resolved: "light" };
  if (theme === "system-dark") return { setting: "system", colorScheme: "dark", resolved: "dark" };
  return { setting: theme, colorScheme: theme, resolved: theme };
}

async function startE2eServer() {
  const logPath = path.join(SCRATCH_DIR, "server.log");
  const logFd = openSync(logPath, "w");
  const env = {
    ...process.env,
    LARNESS_E2E_PORT: String(PORT),
    LARNESS_E2E_PREVIEW_PORT: String(PREVIEW_PORT),
    LARNESS_LOG_LEVEL: "warn",
  };
  delete env.LARNESS_E2E_DEV_WEB;
  const child = spawn(
    "pnpm",
    ["--filter", "@larness/server", "exec", "tsx", "../../scripts/e2e-server.ts"],
    { cwd: ROOT, env, stdio: ["ignore", logFd, logFd] },
  );
  let exited = false;
  child.once("exit", () => {
    exited = true;
  });
  const deadline = Date.now() + 45_000;
  try {
    while (Date.now() < deadline) {
      if (exited) {
        throw new Error(`e2e server exited early:\n${readFileSync(logPath, "utf8").slice(-4000)}`);
      }
      const log = readFileSync(logPath, "utf8");
      if (log.includes("[e2e] server ready")) {
        const health = await fetch(`${SERVER_URL}/api/health`).catch(() => null);
        if (health?.ok) {
          return {
            child,
            async close() {
              if (!exited) {
                child.kill("SIGTERM");
                const closeDeadline = Date.now() + 15_000;
                while (!exited && Date.now() < closeDeadline) await sleep(100);
                if (!exited) child.kill("SIGKILL");
              }
              closeSync(logFd);
            },
          };
        }
      }
      await sleep(150);
    }
    throw new Error(`e2e server did not become ready:\n${readFileSync(logPath, "utf8").slice(-4000)}`);
  } catch (error) {
    if (!exited) child.kill("SIGTERM");
    closeSync(logFd);
    throw error;
  }
}

function approvePairing(requestId) {
  const output = runCommand("pnpm", [
    "--silent",
    "--filter",
    "@larness/server",
    "exec",
    "tsx",
    "../../scripts/e2e-ipc.ts",
    "approve",
    requestId,
  ]);
  const line = output
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .at(-1);
  if (line === undefined) throw new Error("pairing approve returned no output");
  return JSON.parse(line);
}

async function bootstrapAuthenticatedContext(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto(`${SERVER_URL}/`, { waitUntil: "domcontentloaded" });
  const register = page.getByRole("button", { name: "注册 Passkey", exact: true });
  await register.waitFor({ state: "visible", timeout: 25_000 });
  await register.click();
  const panel = page.locator("[data-request-id][data-stage='waiting']");
  await panel.waitFor({ state: "visible", timeout: 25_000 });
  const requestId = await panel.getAttribute("data-request-id");
  if (requestId === null) throw new Error("registration request id missing");
  const approved = approvePairing(requestId);
  await page.getByLabel("配对码").fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  await page.getByRole("button", { name: "创建 Passkey", exact: true }).click();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 25_000 });
  const cookies = await context.cookies();
  return { context, page, cookies };
}

async function api(page, pathname, method = "GET", body = undefined) {
  return page.evaluate(
    async ({ pathname, method, body }) => {
      const sessionResponse = await fetch("/api/auth/session");
      const session = await sessionResponse.json();
      const headers = {};
      if (body !== undefined) headers["content-type"] = "application/json";
      if (session?.csrfToken) headers["x-csrf-token"] = session.csrfToken;
      const response = await fetch(pathname, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      let data = null;
      if (text.length > 0) {
        try {
          data = JSON.parse(text);
        } catch {
          data = null;
        }
      }
      return { status: response.status, data };
    },
    { pathname, method, body },
  );
}

async function apiOk(page, pathname, method = "GET", body = undefined) {
  const result = await api(page, pathname, method, body);
  if (result.status < 200 || result.status >= 300) {
    const code =
      result.data && typeof result.data === "object" && "code" in result.data
        ? String(result.data.code)
        : "unknown";
    throw new Error(`${method} ${pathname} failed: HTTP ${result.status} (${code})`);
  }
  return result.data;
}

async function sessionEvents(page, sessionId) {
  return apiOk(page, `/api/sessions/${sessionId}/events?after=0&limit=500`);
}

async function waitForSessionEvent(page, sessionId, type, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const eventPage = await sessionEvents(page, sessionId);
    if ((eventPage.items ?? []).some((event) => event.type === type)) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${type} on ${sessionId}`);
}

async function createSeededSession(page, projectId, title) {
  return apiOk(page, "/api/sessions", "POST", { projectId, title });
}

async function sendSeededTurn(page, sessionId, input) {
  return apiOk(page, `/api/sessions/${sessionId}/turns`, "POST", { input });
}

async function seedFixture(page) {
  const fixtureRoot = mkdtempSync(path.join(tmpdir(), "larness-stage3-"));
  const projectDir = path.join(fixtureRoot, "project");
  const disabledDir = path.join(fixtureRoot, "disabled");
  mkdirSync(path.join(projectDir, "src"), { recursive: true });
  mkdirSync(disabledDir, { recursive: true });
  writeFileSync(path.join(projectDir, "note.txt"), "seed\n");
  writeFileSync(
    path.join(projectDir, "README.md"),
    "# 验收项目\n\n用于 Web 重构阶段 3 的真实 Server 视觉验收夹具。\n",
  );
  writeFileSync(
    path.join(projectDir, "src", "app.ts"),
    'export const appName = "larness-stage3";\nexport const ready = true;\n',
  );
  writeFileSync(
    path.join(projectDir, "src", "workspace.ts"),
    "export interface WorkspaceState {\n  projectId: string | null;\n  sessionId: string;\n}\n",
  );
  writeFileSync(path.join(disabledDir, "note.txt"), "stage2 disabled fixture\n");

  const credentials = await apiOk(page, "/api/credentials");
  const e2eCredential = credentials.credentials.find((item) => item.label === "E2E Key");
  if (e2eCredential === undefined) throw new Error("fixture credential E2E Key missing");
  await apiOk(page, "/api/models/default", "PUT", {
    model: "deepseek-chat",
    credentialProfileId: e2eCredential.id,
  });
  const secondCredential = await apiOk(page, "/api/credentials", "POST", {
    provider: "deepseek",
    label: "团队共享推理 Key（长名称展示）",
    apiKey: "sk-fixture-stage3-second",
  });
  await apiOk(page, "/api/models/catalog/refresh", "POST", {
    credentialProfileId: secondCredential.id,
  });

  const project = await apiOk(page, "/api/projects", "POST", {
    name: "验收项目",
    rootPath: projectDir,
  });
  const disabledProject = await apiOk(page, "/api/projects", "POST", {
    name: "停用记忆项目",
    rootPath: disabledDir,
  });
  await apiOk(page, `/api/projects/${disabledProject.id}`, "PATCH", {
    settings: { memory: { enabled: false, globalEnabled: true } },
  });

  const projectMemory = await apiOk(page, `/api/projects/${project.id}/memories`, "POST", {
    kind: "command",
    key: "project.dev.command",
    title: "本地测试与构建命令",
    body: "日常检查使用 pnpm check，构建使用 pnpm build。\n端到端验收使用独立的临时数据目录。",
  });
  await apiOk(page, `/api/projects/${project.id}/memories/${projectMemory.id}`, "PATCH", {
    pinned: true,
    expectedUpdatedAt: projectMemory.updatedAt,
  });
  await apiOk(page, `/api/projects/${project.id}/memories`, "POST", {
    kind: "fact",
    key: "project.stack.summary",
    title: "项目技术栈与约束",
    body: "前端使用 React + TypeScript + Vite，界面通过现有设计 token 组合。\n组件测试使用 Vitest 与 Testing Library。",
  });

  await apiOk(page, "/api/memories/global", "POST", {
    kind: "preference",
    key: "global.response.style",
    title: "回复偏好",
    body: "默认使用简洁中文，先给结论再给必要步骤。\n复杂操作前先说明影响范围。",
  });
  const longMemoryTitle =
    "长文本与长 key 展示检查：用于验证自动换行、滚动与可读性的一段较长标题";
  const longMemory = await apiOk(page, "/api/memories/global", "POST", {
    kind: "preference",
    key: "global.long.note.wrapping.check",
    title: longMemoryTitle,
    body: Array.from(
      { length: 5 },
      (_, index) =>
        `第 ${index + 1} 段：这是一段用于验证长内容在详情编辑区、列表行与窄屏布局中自动换行和滚动行为的合成记忆文本。`,
    ).join("\n\n"),
  });

  const searchMain = await apiOk(page, "/api/web-search/connections", "POST", {
    provider: "deepseek",
    label: "搜索主 Key",
    apiKey: "sk-fixture-stage3-search-main",
  });
  await apiOk(page, "/api/web-search/connections", "POST", {
    provider: "glm",
    region: "cn",
    label: "GLM 搜索备用",
    apiKey: "sk-fixture-stage3-search-glm",
  });
  await apiOk(page, "/api/web-search/settings", "PUT", {
    activeConnectionId: searchMain.id,
    maxResults: 8,
    maxSearchesPerTurn: 3,
    maxFetchesPerTurn: 2,
  });

  // Stage 3 conversation fixtures -------------------------------------------------
  const approvalDir = path.join(fixtureRoot, "approval");
  mkdirSync(approvalDir, { recursive: true });
  writeFileSync(path.join(approvalDir, "note.txt"), "seed\n");

  const longProjectDir = path.join(fixtureRoot, "long-project");
  mkdirSync(longProjectDir, { recursive: true });
  writeFileSync(path.join(longProjectDir, "note.txt"), "seed\n");
  const longProject = await apiOk(page, "/api/projects", "POST", {
    name: "超长项目名称测试工作空间开发版本0123456789",
    rootPath: longProjectDir,
  });

  const completedSession = await createSeededSession(page, project.id, "检查对话工作区");
  await sendSeededTurn(page, completedSession.id, "approve");
  await waitForSessionEvent(page, completedSession.id, "turn.completed", 25_000);

  await sleep(20);
  const questionSession = await createSeededSession(page, project.id, "确认包管理器");
  await sendSeededTurn(page, questionSession.id, "question");
  await waitForSessionEvent(page, questionSession.id, "input.requested", 25_000);

  await sleep(20);
  const stoppedSession = await createSeededSession(page, project.id, "停止当前执行");
  const stopping = await sendSeededTurn(page, stoppedSession.id, "cancel");
  await sleep(350);
  await apiOk(page, `/api/turns/${stopping.turnId}/cancel`, "POST", {});
  await waitForSessionEvent(page, stoppedSession.id, "turn.cancelled", 25_000);

  await sleep(20);
  const failedSession = await createSeededSession(page, project.id, "重试失败任务");
  await sendSeededTurn(page, failedSession.id, "retry once");
  await waitForSessionEvent(page, failedSession.id, "turn.failed", 25_000);

  await sleep(20);
  const longSession = await createSeededSession(page, project.id, "规划首页导航");
  await sendSeededTurn(page, longSession.id, "conversation plan");
  await waitForSessionEvent(page, longSession.id, "turn.completed", 35_000);

  const approvalProject = await apiOk(page, "/api/projects", "POST", {
    name: "发布准备",
    rootPath: approvalDir,
  });
  await apiOk(page, `/api/projects/${approvalProject.id}`, "PATCH", {
    settings: { defaultApprovalPolicyId: "strict" },
  });
  await sleep(20);
  const approvalSession = await createSeededSession(page, approvalProject.id, "审批补丁");
  await sendSeededTurn(page, approvalSession.id, "approve");
  await waitForSessionEvent(page, approvalSession.id, "tool.approval.required", 25_000);

  return {
    fixtureRoot,
    approvalDir,
    projectId: project.id,
    projectName: project.name,
    longProjectId: longProject.id,
    longProjectName: longProject.name,
    approvalProjectId: approvalProject.id,
    approvalProjectName: approvalProject.name,
    disabledProjectId: disabledProject.id,
    e2eCredentialId: e2eCredential.id,
    secondCredentialId: secondCredential.id,
    projectMemoryId: projectMemory.id,
    longMemoryId: longMemory.id,
    longMemoryTitle,
    sessions: {
      completed: completedSession,
      question: questionSession,
      stopped: stoppedSession,
      failed: failedSession,
      long: longSession,
      approval: approvalSession,
    },
  };
}

function buildStates(fixture) {
  const states = [];
  const ids = new Set();
  const add = (state) => {
    if (ids.has(state.id)) throw new Error(`duplicate visual state id: ${state.id}`);
    ids.add(state.id);
    states.push(state);
  };
  const workspaceNav = (session) => ({
    projectId: session?.projectId ?? fixture.projectId,
    sessionId: session?.id ?? "draft_stage3",
  });
  const newChatNav = workspaceNav(null);
  const convNav = (name) => workspaceNav(fixture.sessions[name]);
  const projectNames = new Map([
    [fixture.projectId, fixture.projectName],
    [fixture.longProjectId, fixture.longProjectName],
    [fixture.approvalProjectId, fixture.approvalProjectName],
  ]);
  const sessionTitles = new Map(
    Object.entries(fixture.sessions).map(([name, session]) => [name, session.title]),
  );
  const statusByKind = {
    question: "等待回答",
    approval: "等待批准",
    stopped: "已停止",
    error: "执行失败",
    conversation: "已完成",
    long: "已完成",
    process: "已完成",
    reconnect: "正在同步",
    "load-error": "加载失败",
  };

  const make = ({
    id,
    label,
    kind = "conversation",
    page = "workspace",
    url = "/",
    viewportName,
    viewport = VIEWPORTS[viewportName],
    theme,
    matrix,
    selector,
    readyTexts = [],
    readySelector = null,
    interaction = null,
    nav = null,
    overrides = [],
    safeArea = false,
    fixedTime = null,
    expectTexts = [],
    forbiddenTexts = [],
    expectDialog = null,
    collapsed = false,
    simulation = null,
    sessionName = null,
    waitModel = undefined,
    touch = false,
    wrappedComposer = false,
    longDraft = false,
    expectedWorkspaceStatus = "ready",
  }) => {
    const resolved = resolveTheme(theme);
    const expectedProjectName =
      expectedWorkspaceStatus === "ready" && nav !== null
        ? nav.projectId === null
          ? "默认工作区"
          : (projectNames.get(nav.projectId) ?? null)
        : null;
    const expectedSessionTitle =
      expectedWorkspaceStatus === "ready" && sessionName !== null
        ? (sessionTitles.get(sessionName) ?? null)
        : null;
    const expectedStatus =
      expectedWorkspaceStatus === "ready" && page === "workspace"
        ? interaction === "disconnect"
          ? "正在同步"
          : (statusByKind[kind] ?? null)
        : null;
    return {
      id,
      label,
      kind,
      page,
      url,
      viewportName,
      viewport,
      theme,
      resolvedTheme: resolved.resolved,
      matrix,
      selector,
      readyTexts,
      readySelector,
      interaction,
      nav,
      overrides,
      safeArea,
      fixedTime,
      expectTexts,
      forbiddenTexts,
      expectDialog,
      collapsed,
      simulation,
      sessionName,
      waitModel,
      touch,
      wrappedComposer,
      longDraft,
      expectedWorkspaceStatus,
      expectedProjectName,
      expectedSessionTitle,
      expectedStatus,
      screenshot: path.posix.join("screens", `${id}.png`),
    };
  };

  const withId = (state, id, extra = {}) => ({
    ...state,
    ...extra,
    id,
    screenshot: path.posix.join("screens", `${id}.png`),
  });

  const viewportState = (kind, viewportName, theme, extra = {}) => {
    const viewport = VIEWPORTS[viewportName];
    const mobile = viewport.width < 768;
    if (kind === "new-chat") {
      return make({
        id: `mx-new-chat-${viewportName}-${theme}`,
        label: "新会话 · 居中工作区",
        kind: "new-chat",
        viewportName,
        viewport,
        theme,
        matrix: "viewport-theme",
        selector: '[data-testid="composer-dock"][data-placement="center"]',
        readyTexts: ["今天想做什么？"],
        nav: newChatNav,
        ...extra,
      });
    }
    return make({
      id: `mx-conversation-${viewportName}-${theme}`,
      label: "对话 · 已完成成果",
      kind: "conversation",
      viewportName,
      viewport,
      theme,
      matrix: "viewport-theme",
      selector: mobile
        ? '[data-testid="composer-dock"][data-placement="bottom"]'
        : '[data-testid="composer-dock"][data-placement="bottom"]',
      readyTexts: ["补丁已应用。"],
      nav: convNav("completed"),
      sessionName: "completed",
      ...extra,
    });
  };

  // 9 formal viewports × light/dark × new-chat/conversation.
  for (const viewportName of FORMAL_VIEWPORTS) {
    for (const theme of ["light", "dark"]) {
      add(viewportState("new-chat", viewportName, theme));
      add(viewportState("conversation", viewportName, theme));
    }
  }

  const stateViewports = ["1440x900", "390x844"];
  for (const viewportName of stateViewports) {
    for (const theme of ["light", "dark"]) {
      const viewport = VIEWPORTS[viewportName];
      const mobile = viewport.width < 768;
      add(
        make({
          id: `pending-approval-${viewportName}-${theme}`,
          label: "待处理审批卡片",
          kind: "approval",
          viewportName,
          viewport,
          theme,
          matrix: "conversation-state",
          selector: '[aria-label="待处理审批"]',
          readyTexts: ["需要你批准"],
          nav: convNav("approval"),
          sessionName: "approval",
          expectTexts: ["需要你批准"],
        }),
      );
      add(
        make({
          id: `pending-question-${viewportName}-${theme}`,
          label: "待处理问答卡片",
          kind: "question",
          viewportName,
          viewport,
          theme,
          matrix: "conversation-state",
          selector: '[aria-label="需要你的选择"]',
          readyTexts: ["用哪个包管理器？"],
          nav: convNav("question"),
          sessionName: "question",
        }),
      );
      add(
        make({
          id: `stopped-${viewportName}-${theme}`,
          label: "已停止 · 会话状态",
          kind: "stopped",
          viewportName,
          viewport,
          theme,
          matrix: "conversation-state",
          selector: '[data-testid="composer-dock"][data-placement="bottom"]',
          readyTexts: ["已停止当前执行。"],
          nav: convNav("stopped"),
          sessionName: "stopped",
          expectTexts: ["已停止"],
        }),
      );
      add(
        make({
          id: `error-${viewportName}-${theme}`,
          label: "执行失败 · 重试结算",
          kind: "error",
          viewportName,
          viewport,
          theme,
          matrix: "conversation-state",
          selector: '[data-testid="timeline-error"]',
          nav: convNav("failed"),
          sessionName: "failed",
          expectTexts: ["重试"],
        }),
      );
      add(
        make({
          id: `long-text-${viewportName}-${theme}`,
          label: "长文本 · 计划与段落 · 顶部",
          kind: "long",
          viewportName,
          viewport,
          theme,
          matrix: "conversation-state",
          selector: '[role="log"][aria-label="会话时间线"]',
          readyTexts: ["计划验证结束。"],
          interaction: "scroll-top",
          nav: convNav("long"),
          sessionName: "long",
          expectTexts: ["检查文件", "验证结果"],
        }),
      );
      add(
        make({
          id: `process-${viewportName}-${theme}`,
          label: "执行过程 · 展开限高",
          kind: "process",
          viewportName,
          viewport,
          theme,
          matrix: "conversation-state",
          selector: '[role="log"][aria-label="会话时间线"]',
          readyTexts: ["计划验证结束。"],
          interaction: "process-expanded",
          nav: convNav("long"),
          sessionName: "long",
        }),
      );
      add(
        make({
          id: `reconnect-${viewportName}-${theme}`,
          label: "断线重连横幅",
          kind: "reconnect",
          viewportName,
          viewport,
          theme,
          matrix: "conversation-state",
          selector: '[data-testid="composer-dock"][data-placement="bottom"]',
          readyTexts: ["补丁已应用。"],
          interaction: "disconnect",
          nav: convNav("completed"),
          sessionName: "completed",
          expectTexts: ["连接已断开，正在同步最新进度…", "重试"],
        }),
      );
      add(
        make({
          id: `menu-model-${viewportName}-${theme}`,
          label: "模型与思考菜单",
          kind: "menu",
          viewportName,
          viewport,
          theme,
          matrix: "interaction",
          selector: '[data-testid="composer-dock"][data-placement="center"]',
          readyTexts: ["今天想做什么？"],
          interaction: "model-menu",
          nav: newChatNav,
        }),
      );
      add(
        make({
          id: `menu-policy-${viewportName}-${theme}`,
          label: "审批策略菜单",
          kind: "menu",
          viewportName,
          viewport,
          theme,
          matrix: "interaction",
          selector: '[data-testid="composer-dock"][data-placement="center"]',
          readyTexts: ["今天想做什么？"],
          interaction: "policy-menu",
          nav: newChatNav,
          expectTexts: ["审批策略"],
        }),
      );
      add(
        make({
          id: `menu-project-${viewportName}-${theme}`,
          label: "目标项目菜单",
          kind: "menu",
          viewportName,
          viewport,
          theme,
          matrix: "interaction",
          selector: '[data-testid="composer-dock"][data-placement="center"]',
          readyTexts: ["今天想做什么？"],
          interaction: "project-menu",
          nav: newChatNav,
          expectTexts: ["目标项目"],
        }),
      );
    }
  }

  // Mobile navigation drawer.
  for (const viewportName of ["320x568", "390x844", "430x932"]) {
    for (const theme of ["light", "dark"]) {
      const viewport = VIEWPORTS[viewportName];
      add(
        make({
          id: `drawer-${viewportName}-${theme}`,
          label: "移动导航抽屉",
          kind: "drawer",
          viewportName,
          viewport,
          theme,
          matrix: "drawer",
          selector: '[data-testid="composer-dock"][data-placement="center"]',
          readyTexts: ["今天想做什么？"],
          interaction: "open-drawer",
          nav: newChatNav,
          expectTexts: ["新建对话", "待处理", "自动化", "运维", "设置"],
        }),
      );
    }
  }

  // Drag/drop overlay.
  for (const viewportName of ["1440x900", "390x844"]) {
    const viewport = VIEWPORTS[viewportName];
    add(
      make({
        id: `drop-overlay-${viewportName}-light`,
        label: "文件拖放遮罩",
        kind: "overlay",
        viewportName,
        viewport,
        theme: "light",
        matrix: "interaction",
        selector: '[data-testid="composer-dock"][data-placement="center"]',
        readyTexts: ["今天想做什么？"],
        interaction: "drop-overlay",
        nav: newChatNav,
        expectTexts: ["松开以添加附件"],
      }),
    );
  }

  // System themes.
  for (const theme of ["system-light", "system-dark"]) {
    for (const [kind, viewportName] of [
      ["new-chat", "390x844"],
      ["new-chat", "1440x900"],
      ["conversation", "390x844"],
    ]) {
      const base = viewportState(kind, viewportName, theme);
      add(withId(base, `system-${kind}-${viewportName}-${theme}`, { matrix: "system-theme" }));
    }
  }

  // Landscape, short viewports, soft-keyboard surrogate, 200% zoom equivalent.
  for (const kind of ["new-chat", "conversation"]) {
    for (const theme of ["light", "dark"]) {
      const base = viewportState(kind, "844x390", theme);
      add(
        withId(base, `landscape-${kind}-844x390-${theme}`, {
          matrix: "responsive-extra",
          simulation: "landscape 844x390",
        }),
      );
    }
  }
  for (const viewportName of ["390x420", "320x320", "720x450"]) {
    for (const theme of ["light", "dark"]) {
      const base = viewportState("new-chat", viewportName, theme);
      add(
        withId(base, `short-new-chat-${viewportName}-${theme}`, {
          matrix: "responsive-extra",
          simulation:
            viewportName === "720x450"
              ? "200% zoom equivalent 720x450"
              : `short viewport/keyboard ${viewportName}`,
        }),
      );
    }
  }

  // Safe-area simulation.
  for (const theme of ["light", "dark"]) {
    const newChat = viewportState("new-chat", "390x844", theme, { safeArea: true });
    add(
      withId(newChat, `safe-new-chat-390x844-${theme}`, {
        matrix: "responsive-extra",
        simulation: "safe area top 47 / bottom 34 / left 24 / right 24",
      }),
    );
    const drawerBase = make({
      id: `safe-drawer-390x844-${theme}`,
      label: "移动抽屉 · 安全区",
      kind: "drawer",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme,
      matrix: "responsive-extra",
      selector: '[data-testid="composer-dock"][data-placement="center"]',
      readyTexts: ["今天想做什么？"],
      interaction: "open-drawer",
      nav: newChatNav,
      safeArea: true,
      expectTexts: ["新建对话", "设置"],
      simulation: "safe area top 47 / bottom 34 / left 24 / right 24",
    });
    add(drawerBase);
  }
  add({
    ...make({
      id: "safe-question-390x844-light",
      label: "移动问答 · 安全区",
      kind: "question",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "responsive-extra",
      selector: '[aria-label="需要你的选择"]',
      readyTexts: ["用哪个包管理器？"],
      nav: convNav("question"),
      sessionName: "question",
      safeArea: true,
      simulation: "safe area top 47 / bottom 34 / left 24 / right 24",
    }),
  });
  add({
    ...make({
      id: "safe-conversation-390x844-dark",
      label: "移动对话 · 安全区",
      kind: "conversation",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "dark",
      matrix: "responsive-extra",
      selector: '[data-testid="composer-dock"][data-placement="bottom"]',
      readyTexts: ["补丁已应用。"],
      nav: convNav("completed"),
      sessionName: "completed",
      safeArea: true,
      simulation: "safe area top 47 / bottom 34 / left 24 / right 24",
    }),
  });

  // Collapsed 64px rail (⌘B persisted) on desktop.
  for (const theme of ["light", "dark"]) {
    add(
      make({
        id: `rail-new-chat-1440x900-${theme}`,
        label: "图标轨 · 新会话",
        kind: "new-chat",
        viewportName: "1440x900",
        viewport: VIEWPORTS["1440x900"],
        theme,
        matrix: "sidebar-state",
        selector: '[data-testid="composer-dock"][data-placement="center"]',
        readyTexts: ["今天想做什么？"],
        nav: { ...newChatNav, sidebarCollapsed: true },
        collapsed: true,
      }),
    );
  }
  add(
    make({
      id: "rail-conversation-1440x900-light",
      label: "图标轨 · 对话",
      kind: "conversation",
      viewportName: "1440x900",
      viewport: VIEWPORTS["1440x900"],
      theme: "light",
      matrix: "sidebar-state",
      selector: '[data-testid="composer-dock"][data-placement="bottom"]',
      readyTexts: ["补丁已应用。"],
      nav: { ...convNav("completed"), sidebarCollapsed: true },
      collapsed: true,
      sessionName: "completed",
    }),
  );

  // Corrective coverage: long project/model names, narrow containers, short
  // viewports, load/reconnect failures, breakpoints, touch and attachments.
  const longNav = { projectId: fixture.longProjectId, sessionId: "draft_stage3_long" };
  for (const [viewportName, sidebarWidth, resourceWidth, resourceCollapsed] of [
    ["768x1024", 360, 340, false],
    ["1280x800", 360, 460, false],
  ]) {
    add(
      make({
        id: `long-project-${viewportName}-light`,
        label: "长项目名与长模型名 · 窄容器",
        kind: "new-chat",
        viewportName,
        viewport: VIEWPORTS[viewportName],
        theme: "light",
        matrix: "responsive-extra",
        selector: '[data-testid="composer-dock"][data-placement="center"]',
        readyTexts: ["今天想做什么？"],
        nav: {
          ...longNav,
          sidebarWidth,
          sidebarCollapsed: false,
          resourceWidth,
          resourceCollapsed,
        },
        overrides: ["long-model"],
        wrappedComposer: true,
        expectTexts: ["超长项目名称", "超长模型名称"],
      }),
    );
  }
  add(
    make({
      id: "rail-conversation-1024x768-light",
      label: "图标轨 · 1024 对话（原型同态）",
      kind: "conversation",
      viewportName: "1024x768",
      viewport: VIEWPORTS["1024x768"],
      theme: "light",
      matrix: "sidebar-state",
      selector: '[data-testid="composer-dock"][data-placement="bottom"]',
      readyTexts: ["补丁已应用。"],
      nav: { ...convNav("completed"), sidebarCollapsed: true },
      collapsed: true,
      sessionName: "completed",
    }),
  );
  add(
    make({
      id: "sidebar-narrow-1440x900-light",
      label: "侧栏最小宽度 220",
      kind: "new-chat",
      viewportName: "1440x900",
      viewport: VIEWPORTS["1440x900"],
      theme: "light",
      matrix: "sidebar-state",
      selector: '[data-testid="composer-dock"][data-placement="center"]',
      readyTexts: ["今天想做什么？"],
      nav: { ...newChatNav, sidebarWidth: 220, sidebarCollapsed: false },
    }),
  );
  add(
    make({
      id: "resource-collapsed-1280x800-light",
      label: "资源侧栏收起",
      kind: "conversation",
      viewportName: "1280x800",
      viewport: VIEWPORTS["1280x800"],
      theme: "light",
      matrix: "sidebar-state",
      selector: '[data-testid="composer-dock"][data-placement="bottom"]',
      readyTexts: ["补丁已应用。"],
      nav: { ...convNav("completed"), resourceCollapsed: true },
      sessionName: "completed",
    }),
  );
  add(
    make({
      id: "bp-1279x800-conversation-light",
      label: "响应式断点 1279 · 资源栏收起",
      kind: "conversation",
      viewportName: "1279x800",
      viewport: VIEWPORTS["1279x800"],
      theme: "light",
      matrix: "breakpoint",
      selector: '[data-testid="composer-dock"][data-placement="bottom"]',
      readyTexts: ["补丁已应用。"],
      nav: convNav("completed"),
      sessionName: "completed",
    }),
  );
  const shortQuestionConfigs = [
    ["844x390", "light"],
    ["320x320", "light"],
    ["390x420", "dark"],
  ];
  for (const [viewportName, theme] of shortQuestionConfigs) {
    add(
      make({
        id: `pending-question-${viewportName}-${theme}`,
        label: "短视口问答卡片",
        kind: "question",
        viewportName,
        viewport: VIEWPORTS[viewportName],
        theme,
        matrix: "short-viewport",
        selector: '[aria-label="需要你的选择"]',
        readyTexts: ["用哪个包管理器？"],
        nav: convNav("question"),
        sessionName: "question",
      }),
    );
  }
  for (const viewportName of ["844x390", "320x320"]) {
    add(
      make({
        id: `pending-approval-${viewportName}-light`,
        label: "短视口审批卡片",
        kind: "approval",
        viewportName,
        viewport: VIEWPORTS[viewportName],
        theme: "light",
        matrix: "short-viewport",
        selector: '[aria-label="待处理审批"]',
        readyTexts: ["需要你批准"],
        nav: convNav("approval"),
        sessionName: "approval",
        expectTexts: ["需要你批准"],
      }),
    );
    add(
      make({
        id: `stopped-${viewportName}-light`,
        label: "短视口已停止",
        kind: "stopped",
        viewportName,
        viewport: VIEWPORTS[viewportName],
        theme: "light",
        matrix: "short-viewport",
        selector: '[data-testid="composer-dock"][data-placement="bottom"]',
        readyTexts: ["已停止当前执行。"],
        nav: convNav("stopped"),
        sessionName: "stopped",
        expectTexts: ["已停止"],
      }),
    );
  }
  add(
    make({
      id: "reconnect-question-390x844-light",
      label: "问答等待中断线重连",
      kind: "question",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "conversation-state",
      selector: '[aria-label="需要你的选择"]',
      readyTexts: ["用哪个包管理器？"],
      interaction: "disconnect",
      nav: convNav("question"),
      sessionName: "question",
      expectTexts: ["连接已断开，正在同步最新进度…", "重试"],
    }),
  );
  for (const [viewportName, theme] of [
    ["390x844", "light"],
    ["1440x900", "light"],
  ]) {
    add(
      make({
        id: `load-error-${viewportName}-${theme}`,
        label: "会话加载失败与重试",
        kind: "load-error",
        viewportName,
        viewport: VIEWPORTS[viewportName],
        theme,
        matrix: "failure-state",
        selector: '[data-testid="session-load-error"]',
        readyTexts: ["服务暂时不可用，请稍后重试。"],
        nav: convNav("completed"),
        sessionName: "completed",
        overrides: ["events-error"],
        expectTexts: ["重试加载"],
      }),
    );
  }
  for (const [viewportName, theme] of [
    ["390x844", "light"],
    ["320x568", "light"],
  ]) {
    add(
      make({
        id: `no-model-${viewportName}-${theme}`,
        label: "无模型 / 模型目录失败",
        kind: "new-chat",
        viewportName,
        viewport: VIEWPORTS[viewportName],
        theme,
        matrix: "failure-state",
        selector: '[data-testid="composer-dock"][data-placement="center"]',
        readyTexts: ["今天想做什么？"],
        nav: newChatNav,
        overrides: ["catalog-error"],
        waitModel: false,
        expectTexts: ["选择模型"],
      }),
    );
  }
  for (const viewportName of ["767x700", "768x700"]) {
    for (const theme of ["light", "dark"]) {
      add(
        make({
          id: `bp-${viewportName}-new-chat-${theme}`,
          label: `响应式断点 ${viewportName} · 新会话`,
          kind: "new-chat",
          viewportName,
          viewport: VIEWPORTS[viewportName],
          theme,
          matrix: "breakpoint",
          selector: '[data-testid="composer-dock"][data-placement="center"]',
          readyTexts: ["今天想做什么？"],
          nav: newChatNav,
        }),
      );
    }
  }
  add(
    make({
      id: "attachments-draft-390x844-light",
      label: "新会话本地附件托盘",
      kind: "new-chat",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "interaction",
      selector: '[data-testid="composer-dock"][data-placement="center"]',
      readyTexts: ["今天想做什么？"],
      interaction: "add-attachments",
      nav: newChatNav,
      expectTexts: ["draft-1.txt", "draft-2.png"],
    }),
  );
  add(
    make({
      id: "attachment-preview-390x844-light",
      label: "新会话本地附件预览",
      kind: "new-chat",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "interaction",
      selector: '[data-testid="composer-dock"][data-placement="center"]',
      readyTexts: ["今天想做什么？"],
      interaction: "attachment-preview",
      nav: newChatNav,
      expectTexts: ["draft attachment preview text"],
      expectDialog: { role: "dialog", title: "附件预览：draft-1.txt" },
    }),
  );
  add(
    make({
      id: "question-other-390x844-light",
      label: "问答 · 其他输入框展开",
      kind: "question",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "conversation-state",
      selector: '[aria-label="需要你的选择"]',
      readyTexts: ["用哪个包管理器？"],
      interaction: "question-other",
      nav: convNav("question"),
      sessionName: "question",
      expectTexts: ["其他"],
    }),
  );
  add(
    make({
      id: "question-skip-confirm-390x844-light",
      label: "问答 · 跳过二次确认",
      kind: "question",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "conversation-state",
      selector: '[aria-label="需要你的选择"]',
      readyTexts: ["用哪个包管理器？"],
      interaction: "question-skip-confirm",
      nav: convNav("question"),
      sessionName: "question",
      expectTexts: ["确认跳过", "取消"],
    }),
  );

  // Second-round corrective states: real errors, expiration, submission failure
  // and short-viewport long input combinations with explicit assertions.
  for (const viewportName of ["1280x800", "390x844"]) {
    add(
      make({
        id: `sessions-error-${viewportName}-light`,
        label: "项目/会话列表失败 · 阻止错误目标与发送",
        kind: "new-chat",
        viewportName,
        viewport: VIEWPORTS[viewportName],
        theme: "light",
        matrix: "failure-state",
        selector: '[data-testid="composer-dock"][data-placement="center"]',
        readyTexts: ["今天想做什么？"],
        nav: newChatNav,
        overrides: ["sessions-error"],
        expectedWorkspaceStatus: "error",
        expectTexts: ["项目与会话加载失败", "项目加载失败"],
        forbiddenTexts: ["还没有登记项目", "独立会话"],
      }),
    );
  }
  add(
    make({
      id: "empty-catalog-390x844-light",
      label: "真实空模型目录与设置入口",
      kind: "new-chat",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "failure-state",
      selector: '[data-testid="composer-dock"][data-placement="center"]',
      readyTexts: ["今天想做什么？"],
      interaction: "empty-model-menu",
      nav: newChatNav,
      overrides: ["empty-catalog"],
      waitModel: false,
      expectTexts: ["还没有模型连接", "打开模型与凭据"],
      expectDialog: { role: "dialog", title: "模型与思考" },
    }),
  );
  add(
    make({
      id: "expired-approval-390x844-light",
      label: "审批过期与禁用操作",
      kind: "approval",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "failure-state",
      selector: '[aria-label="待处理审批"]',
      readyTexts: ["需要你批准"],
      nav: convNav("approval"),
      sessionName: "approval",
      overrides: ["expire-approval"],
      expectTexts: ["审批已过期", "批准本次"],
    }),
  );
  add(
    make({
      id: "expired-question-390x844-light",
      label: "问答超时与禁用操作",
      kind: "question",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "failure-state",
      selector: '[aria-label="需要你的选择"]',
      readyTexts: ["用哪个包管理器？"],
      nav: convNav("question"),
      sessionName: "question",
      overrides: ["expire-question"],
      expectTexts: ["已超时", "Agent 将继续"],
    }),
  );
  add(
    make({
      id: "send-failure-390x844-light",
      label: "提交失败保留草稿与服务端异常脱敏",
      kind: "conversation",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "failure-state",
      selector: '[data-testid="composer-dock"][data-placement="bottom"]',
      readyTexts: ["补丁已应用。"],
      interaction: "fail-send",
      nav: convNav("completed"),
      sessionName: "completed",
      overrides: ["turn-failure"],
      expectTexts: ["发送失败", "服务暂时不可用"],
      forbiddenTexts: ["fixture submit failure"],
    }),
  );
  add(
    make({
      id: "redacted-failure-390x844-light",
      label: "失败事件回放脱敏",
      kind: "error",
      viewportName: "390x844",
      viewport: VIEWPORTS["390x844"],
      theme: "light",
      matrix: "failure-state",
      selector: '[data-testid="timeline-error"]',
      nav: convNav("failed"),
      sessionName: "failed",
      overrides: ["redact-events"],
      expectTexts: ["INTERNAL", "执行失败"],
      forbiddenTexts: ["AUDIT_MARKER_156_INTERNAL"],
    }),
  );
  add(
    make({
      id: "touch-844x390-error-light",
      label: "桌面断点粗指针触控 · 失败重试",
      kind: "error",
      viewportName: "844x390",
      viewport: VIEWPORTS["844x390"],
      theme: "light",
      matrix: "responsive-extra",
      selector: '[data-testid="timeline-error"]',
      nav: convNav("failed"),
      sessionName: "failed",
      touch: true,
      expectTexts: ["重试", "PROVIDER_UNAVAILABLE"],
    }),
  );
  add(
    make({
      id: "long-input-question-320x320-light",
      label: "短视口安全区多行输入 · 待处理可达",
      kind: "question",
      viewportName: "320x320",
      viewport: VIEWPORTS["320x320"],
      theme: "light",
      matrix: "short-viewport",
      selector: '[aria-label="需要你的选择"]',
      readyTexts: ["用哪个包管理器？"],
      interaction: "fill-long-draft",
      nav: convNav("question"),
      sessionName: "question",
      safeArea: true,
      longDraft: true,
      expectTexts: ["用哪个包管理器？"],
    }),
  );

  // Previous-stage (155) regression samples. Same ids/fixture/fixed time as
  // the archived stage-2 screenshots so pixel comparison is meaningful.
  const memoryListUrl = `/?view=settings&section=memory&scope=project&project=${fixture.projectId}`;
  const regression = [
    {
      id: "mx-settings-home-1440x900-light",
      label: "设置首页（155 回归）",
      viewportName: "1440x900",
      theme: "light",
      url: "/?view=settings",
      selector: '[data-testid="settings-root"]',
      readyTexts: ["2 个连接", "已配置"],
    },
    {
      id: "mx-settings-home-390x844-dark",
      label: "设置首页（155 回归）",
      viewportName: "390x844",
      theme: "dark",
      url: "/?view=settings",
      selector: '[data-testid="settings-root"]',
      readyTexts: ["2 个连接", "已配置"],
    },
    {
      id: "mx-appearance-390x844-light",
      label: "外观（155 回归）",
      viewportName: "390x844",
      theme: "light",
      url: "/?view=settings&section=appearance",
      selector: '[data-testid="settings-root"]',
      readySelector: '[role="radiogroup"]',
      expectDialog: { role: "dialog", title: "外观", kind: "sheet" },
    },
    {
      id: "mx-models-list-1440x900-light",
      label: "模型列表（155 回归）",
      viewportName: "1440x900",
      theme: "light",
      url: "/?view=settings&section=models",
      selector: '[data-testid="models-page"]',
      readyTexts: ["E2E Key", "2 个模型"],
    },
    {
      id: "mx-memory-list-390x844-light",
      label: "记忆列表（155 回归）",
      viewportName: "390x844",
      theme: "light",
      url: memoryListUrl,
      selector: '[data-testid="memory-page"]',
      readyTexts: ["本地测试与构建命令", "启用项目记忆"],
    },
    {
      id: "mx-models-list-390x844-dark",
      label: "模型列表 · 移动深色（155 回归）",
      viewportName: "390x844",
      theme: "dark",
      url: "/?view=settings&section=models",
      selector: '[data-testid="models-page"]',
      readyTexts: ["E2E Key", "2 个模型"],
    },
    {
      id: "mx-about-390x844-light",
      label: "关于（155 回归）",
      viewportName: "390x844",
      theme: "light",
      url: "/?view=settings&section=about",
      selector: '[data-testid="about-page"]',
      readyTexts: ["0.9.0", "38%"],
    },
    {
      id: "mx-web-search-1440x900-light",
      label: "联网搜索（155 回归）",
      viewportName: "1440x900",
      theme: "light",
      url: "/?view=settings&section=web-search",
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
    },
  ];
  for (const item of regression) {
    add(
      make({
        ...item,
        kind: "regression",
        page: "settings",
        matrix: "previous-stage-regression",
        nav: null,
        fixedTime: STAGE2_FIXED_TIME,
      }),
    );
  }

  return states;
}

async function installRoutes(context, state) {
  const overrides = new Set(state.overrides);
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const method = request.method();
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    try {
      if (pathname === "/api/system/host") {
        await json(HOST_FIXTURE);
        return;
      }
      if (pathname === "/api/system/metrics") {
        await json(METRICS_FIXTURE);
        return;
      }
      if (overrides.has("workspace-error") && pathname === "/api/sessions") {
        await route.abort("failed");
        return;
      }
      if (overrides.has("sessions-error") && pathname === "/api/sessions") {
        await route.abort("failed");
        return;
      }
      if (overrides.has("events-error") && /^\/api\/sessions\/[^/]+\/events$/.test(pathname)) {
        await json({ error: { code: "INTERNAL", message: "fixture events failure" } }, 500);
        return;
      }
      if (overrides.has("catalog-error") && pathname === "/api/models/catalog") {
        await json({ error: { code: "INTERNAL", message: "fixture catalog failure" } }, 500);
        return;
      }
      if (overrides.has("empty-catalog") && pathname === "/api/models/catalog") {
        const response = await route.fetch();
        const body = await response.json();
        await route.fulfill({
          response,
          json: { ...body, groups: [], models: [], defaultSelection: null },
        });
        return;
      }
      if (
        overrides.has("turn-failure") &&
        method === "POST" &&
        /^\/api\/sessions\/[^/]+\/turns$/.test(pathname)
      ) {
        await json({ error: { code: "INTERNAL", message: "fixture submit failure" } }, 500);
        return;
      }
      if (
        method === "GET" &&
        /^\/api\/sessions\/[^/]+\/events$/.test(pathname) &&
        (overrides.has("expire-approval") ||
          overrides.has("expire-question") ||
          overrides.has("redact-events"))
      ) {
        const response = await route.fetch();
        const body = await response.json();
        for (const event of body.items ?? []) {
          if (overrides.has("expire-approval") && event.type === "tool.approval.required") {
            event.payload = { ...(event.payload ?? {}), expiresAt: 1 };
          }
          if (overrides.has("expire-question") && event.type === "input.requested") {
            event.payload = { ...(event.payload ?? {}), expiresAt: 1 };
          }
          if (overrides.has("redact-events") && event.type === "turn.failed") {
            event.payload = {
              ...(event.payload ?? {}),
              errorCode: "INTERNAL",
              message: "AUDIT_MARKER_156_INTERNAL",
            };
          }
        }
        await route.fulfill({ response, json: body });
        return;
      }
      if (overrides.has("long-model") && pathname === "/api/models/catalog") {
        const response = await route.fetch();
        const body = await response.json();
        const patch = (model) => {
          if (model && typeof model.label === "string") {
            model.label = `超长模型名称用于验证收缩与省略的显示测试 ${model.label}`;
          }
        };
        for (const group of body.groups ?? []) for (const model of group.models ?? []) patch(model);
        for (const model of body.models ?? []) patch(model);
        await route.fulfill({ response, json: body });
        return;
      }
      await route.continue();
    } catch {
      await route.abort("failed").catch(() => undefined);
    }
  });
}

async function addDeterminism(context, state) {
  const { setting } = resolveTheme(state.theme);
  await context.addInitScript(
    ({ fixedTime, setting, safeArea, nav, disconnect }) => {
      const disableMotion = () => {
        const style = document.createElement("style");
        style.dataset.stage3DeterministicMotion = "true";
        style.textContent =
          "*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}";
        document.documentElement.append(style);
      };
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", disableMotion, { once: true });
      } else {
        disableMotion();
      }
      const RealDate = window.Date;
      const fixed = fixedTime;
      class FixedDate extends RealDate {
        constructor(...args) {
          if (args.length === 0) super(fixed);
          else super(...args);
        }
        static now() {
          return fixed;
        }
      }
      FixedDate.parse = RealDate.parse;
      FixedDate.UTC = RealDate.UTC;
      window.Date = FixedDate;
      try {
        localStorage.setItem("larness.theme", setting);
        if (nav !== null) {
          localStorage.setItem("larness.nav.v1", JSON.stringify({ state: nav, version: 1 }));
        }
      } catch {}
      if (disconnect) {
        const RealWebSocket = window.WebSocket;
        const sockets = [];
        let blocked = false;
        function fakeSocket() {
          const fake = new EventTarget();
          fake.readyState = 0;
          fake.send = () => {};
          fake.close = () => {};
          return fake;
        }
        function Stage3WebSocket(url, protocols) {
          if (blocked) return fakeSocket();
          const native =
            protocols === undefined ? new RealWebSocket(url) : new RealWebSocket(url, protocols);
          const originalSend = native.send.bind(native);
          native.send = (data) => {
            native.__stage3Sent = `${native.__stage3Sent ?? ""}${String(data)}`;
            return originalSend(data);
          };
          sockets.push(native);
          window.__stage3DisconnectTimeline = () => {
            let closed = 0;
            for (const socket of sockets) {
              if (
                socket.readyState === 1 &&
                String(socket.__stage3Sent ?? "").includes('"topic":"agent"')
              ) {
                try {
                  socket.close(4001, "visual offline fixture");
                  closed += 1;
                } catch {}
              }
            }
            if (closed > 0) blocked = true;
            return closed;
          };
          return native;
        }
        Stage3WebSocket.CONNECTING = 0;
        Stage3WebSocket.OPEN = 1;
        Stage3WebSocket.CLOSING = 2;
        Stage3WebSocket.CLOSED = 3;
        Stage3WebSocket.prototype = RealWebSocket.prototype;
        window.WebSocket = Stage3WebSocket;
      }
      if (safeArea) {
        const apply = () => {
          const root = document.documentElement;
          if (!root) return;
          root.style.setProperty("--ds-safe-top", "47px");
          root.style.setProperty("--ds-safe-bottom", "34px");
          root.style.setProperty("--ds-safe-left", "24px");
          root.style.setProperty("--ds-safe-right", "24px");
        };
        apply();
        document.addEventListener("DOMContentLoaded", apply, { once: true });
      }
    },
    {
      fixedTime: state.fixedTime ?? FIXED_TIME,
      setting,
      safeArea: state.safeArea,
      nav: state.nav,
      disconnect: state.interaction === "disconnect",
    },
  );
}

async function runInteraction(page, state) {
  const name = state.interaction;
  if (name === null) return;
  if (name === "open-drawer") {
    await page.getByRole("button", { name: "打开导航" }).click();
    await page.getByRole("dialog", { name: "导航" }).waitFor({ state: "visible", timeout: 10_000 });
    return;
  }
  if (name === "model-menu") {
    await page.getByRole("button", { name: /^模型与思考：/ }).click();
    await page.getByRole("dialog", { name: "模型与思考" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "policy-menu") {
    await page.getByRole("button", { name: /^审批策略：/ }).click();
    await page
      .getByRole("menu")
      .filter({ hasText: "审批策略" })
      .waitFor({ state: "visible", timeout: 10_000 });
    return;
  }
  if (name === "project-menu") {
    await page.getByRole("button", { name: /^目标项目：/ }).click();
    await page
      .getByRole("menu")
      .filter({ hasText: "目标项目" })
      .waitFor({ state: "visible", timeout: 10_000 });
    return;
  }
  if (name === "drop-overlay") {
    await page.evaluate(() => {
      const surface = document.querySelector("[data-conversation-surface]");
      if (!surface) throw new Error("conversation surface missing");
      const data = new DataTransfer();
      data.items.add(new File(["stage3"], "notes.txt", { type: "text/plain" }));
      surface.dispatchEvent(
        new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: data }),
      );
    });
    await page
      .getByTestId("conversation-drop-overlay")
      .waitFor({ state: "visible", timeout: 10_000 });
    return;
  }
  if (name === "scroll-top") {
    await page.evaluate(() => {
      const log = document.querySelector('[role="log"][aria-label="会话时间线"]');
      if (!(log instanceof HTMLElement)) throw new Error("timeline log missing");
      log.scrollTop = 0;
      log.dispatchEvent(new Event("scroll"));
    });
    await sleep(80);
    return;
  }
  if (name === "process-expanded") {
    const toggle = page.getByRole("button", { name: /^执行过程 ·/ }).last();
    await toggle.click();
    const detail = page.locator('[aria-label="执行过程详情"]').last();
    await detail.waitFor({ state: "visible", timeout: 10_000 });
    await detail.scrollIntoViewIfNeeded();
    await sleep(80);
    return;
  }
  if (name === "disconnect") {
    await page.waitForFunction(
      () => (window.__stage3DisconnectTimeline?.() ?? 0) > 0,
      undefined,
      { timeout: 12_000 },
    );
    await page
      .getByTestId("reconnect-banner")
      .waitFor({ state: "visible", timeout: 12_000 });
    return;
  }
  if (name === "add-attachments" || name === "attachment-preview") {
    await page
      .locator('[data-testid="composer-surface"] input[type="file"]')
      .setInputFiles([
        {
          name: "draft-1.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("draft attachment preview text"),
        },
        { name: "draft-2.png", mimeType: "image/png", buffer: Buffer.from("fake-png") },
      ]);
    await page.getByRole("button", { name: "draft-1.txt", exact: true }).waitFor({
      state: "visible",
      timeout: 10_000,
    });
    if (name === "attachment-preview") {
      await page.getByRole("button", { name: "draft-1.txt", exact: true }).click();
      await page
        .getByRole("dialog", { name: "附件预览：draft-1.txt" })
        .waitFor({ state: "visible", timeout: 10_000 });
      await page.getByTestId("local-preview-text").waitFor({ state: "visible", timeout: 10_000 });
    }
    return;
  }
  if (name === "question-other") {
    await page
      .getByRole("region", { name: "需要你的选择" })
      .getByRole("button", { name: "其他", exact: true })
      .click();
    await page.getByLabel("其他回答").waitFor({ state: "visible", timeout: 10_000 });
    return;
  }
  if (name === "question-skip-confirm") {
    await page
      .getByRole("region", { name: "需要你的选择" })
      .getByRole("button", { name: "跳过", exact: true })
      .click();
    await page
      .getByRole("region", { name: "需要你的选择" })
      .getByRole("button", { name: "确认跳过", exact: true })
      .waitFor({ state: "visible", timeout: 10_000 });
    return;
  }
  if (name === "empty-model-menu") {
    await page.getByRole("button", { name: /^模型与思考：/ }).click();
    await page.getByRole("dialog", { name: "模型与思考" }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "模型：选择模型" }).click();
    await page.getByText("还没有模型连接。").waitFor({ state: "visible", timeout: 10_000 });
    return;
  }
  if (name === "fill-long-draft") {
    await page.getByLabel("对话输入").fill("行\n".repeat(8));
    await page.waitForFunction(
      () => {
        const input = document.querySelector('textarea[aria-label="对话输入"]');
        const zone = document.querySelector('[data-testid="pending-zone"]');
        return (
          input instanceof HTMLElement &&
          zone instanceof HTMLElement &&
          input.scrollHeight > input.clientHeight &&
          zone.getBoundingClientRect().height > 0
        );
      },
      undefined,
      { timeout: 10_000 },
    );
    await page.locator('[data-testid="pending-zone"]').evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await page.locator(".ws321-pending-card").evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => resolve(undefined));
        }),
    );
    return;
  }
  if (name === "fail-send") {
    await page.getByLabel("对话输入").fill("发送失败后的草稿");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await page.getByTestId("timeline-error").waitFor({ state: "visible", timeout: 10_000 });
    await page.getByText("发送失败").first().waitFor({
      state: "visible",
      timeout: 10_000,
    });
    const remaining = await page.getByLabel("对话输入").inputValue();
    if (remaining !== "发送失败后的草稿") {
      throw new Error(`send failure did not preserve draft: ${JSON.stringify(remaining)}`);
    }
    return;
  }
  throw new Error(`unknown interaction: ${name}`);
}

async function waitForReady(page, state) {
  if (state.selector !== null) {
    await page.locator(state.selector).first().waitFor({ state: "visible", timeout: 35_000 });
  }
  const expectedWorkspaceStatus = state.expectedWorkspaceStatus ?? "ready";
  if (state.page === "workspace" && state.kind !== "regression") {
    await page.waitForFunction(
      (expected) =>
        document.querySelector('[data-testid="workspace-home"]')?.getAttribute(
          "data-workspace-status",
        ) === expected,
      expectedWorkspaceStatus,
      { timeout: 35_000 },
    );
  }
  if (
    state.page === "workspace" &&
    expectedWorkspaceStatus === "ready" &&
    state.waitModel !== false &&
    !state.overrides.includes("catalog-error")
  ) {
    // Workspace data hydration fills the project/model names; waiting on the
    // centered hero title alone can race the first `["workspace"]` query.
    await page.waitForFunction(
      () => {
        const name = document.querySelector(".ws321-model-name")?.textContent?.trim() ?? "";
        return name.length > 0 && name !== "选择模型";
      },
      undefined,
      { timeout: 35_000 },
    );
  }
  for (const text of state.readyTexts) {
    await page.getByText(text, { exact: false }).first().waitFor({ state: "visible", timeout: 30_000 });
  }
  if (state.page === "workspace" && state.kind !== "regression") {
    if (expectedWorkspaceStatus === "ready") {
      if (state.expectedProjectName) {
        const requiresTarget =
          state.kind === "new-chat" || state.kind === "menu" || state.kind === "overlay";
        if (requiresTarget) {
          await page.waitForFunction(
            (expected) => {
              const visible = (element) => {
                if (!(element instanceof HTMLElement)) return false;
                if (element.closest("[hidden]") !== null) return false;
                const style = getComputedStyle(element);
                if (style.display === "none" || style.visibility === "hidden") return false;
                const box = element.getBoundingClientRect();
                return box.width > 0 && box.height > 0;
              };
              return Array.from(document.querySelectorAll("button[aria-label]")).some(
                (element) =>
                  visible(element) && element.getAttribute("aria-label") === `目标项目：${expected}`,
              );
            },
            state.expectedProjectName,
            { timeout: 30_000 },
          );
        }
      }
      if (state.expectedSessionTitle) {
        await page.waitForFunction(
          (expected) => {
            const visible = (element) => {
              if (!(element instanceof HTMLElement)) return false;
              if (element.closest("[hidden]") !== null) return false;
              const style = getComputedStyle(element);
              if (style.display === "none" || style.visibility === "hidden") return false;
              const box = element.getBoundingClientRect();
              return box.width > 0 && box.height > 0;
            };
            return Array.from(document.querySelectorAll("h1")).some(
              (element) => visible(element) && element.textContent?.trim() === expected,
            );
          },
          state.expectedSessionTitle,
          { timeout: 30_000 },
        );
        if (state.viewport.width >= 768 && !state.collapsed) {
          await page.waitForFunction(
            (expected) => {
              const visible = (element) => {
                if (!(element instanceof HTMLElement)) return false;
                if (element.closest("[hidden]") !== null) return false;
                const style = getComputedStyle(element);
                if (style.display === "none" || style.visibility === "hidden") return false;
                const box = element.getBoundingClientRect();
                return box.width > 0 && box.height > 0;
              };
              return Array.from(
                document.querySelectorAll('.ws321-session[aria-current="true"]'),
              ).some(
                (element) =>
                  visible(element) &&
                  element.querySelector(".ws321-session-title")?.textContent?.trim() === expected,
              );
            },
            state.expectedSessionTitle,
            { timeout: 30_000 },
          );
        }
        const requiresMenu = !["new-chat", "menu", "overlay", "drawer", "load-error"].includes(
          state.kind,
        );
        if (requiresMenu) {
          await page.waitForFunction(
            () => {
              const visible = (element) => {
                if (!(element instanceof HTMLElement)) return false;
                if (element.closest("[hidden]") !== null) return false;
                const style = getComputedStyle(element);
                if (style.display === "none" || style.visibility === "hidden") return false;
                const box = element.getBoundingClientRect();
                return box.width > 0 && box.height > 0;
              };
              return Array.from(document.querySelectorAll('button[aria-label="会话操作"]')).some(
                (element) => visible(element),
              );
            },
            undefined,
            { timeout: 30_000 },
          );
        }
      }
      if (
        state.nav?.projectId !== undefined &&
        state.nav !== null &&
        state.expectedProjectName &&
        state.viewport.width >= 768 &&
        state.kind !== "new-chat" &&
        state.kind !== "menu" &&
        state.kind !== "overlay" &&
        !state.collapsed
      ) {
        // The sidebar must contain the real project row whose ownership was
        // verified by the hydrated snapshot.
        await page.waitForFunction(
          (expected) => {
            const visible = (element) => {
              if (!(element instanceof HTMLElement)) return false;
              if (element.closest("[hidden]") !== null) return false;
              const style = getComputedStyle(element);
              if (style.display === "none" || style.visibility === "hidden") return false;
              const box = element.getBoundingClientRect();
              return box.width > 0 && box.height > 0;
            };
            return Array.from(document.querySelectorAll(".ws321-project-name")).some(
              (element) => visible(element) && element.textContent?.trim() === expected,
            );
          },
          state.expectedProjectName,
          { timeout: 30_000 },
        );
      }
      if (state.viewport.width >= 1280 && state.kind !== "regression") {
        const centeredHome =
          state.kind === "new-chat" || state.kind === "menu" || state.kind === "overlay";
        if (state.nav?.resourceCollapsed === true || centeredHome) {
          await page.waitForFunction(
            () =>
              Array.from(document.querySelectorAll("[data-project-resources]")).every(
                (element) => {
                  if (!(element instanceof HTMLElement)) return true;
                  if (element.closest("[hidden]") !== null) return true;
                  const style = getComputedStyle(element);
                  if (style.display === "none" || style.visibility === "hidden") return true;
                  const box = element.getBoundingClientRect();
                  return box.width <= 0 || box.height <= 0;
                },
              ),
            undefined,
            { timeout: 25_000 },
          );
        } else {
          await page
            .locator('[data-project-resources]')
            .first()
            .waitFor({ state: "visible", timeout: 25_000 });
          await page
            .locator('[data-project-resources] button[aria-label="打开文件 note.txt"]')
            .first()
            .waitFor({ state: "visible", timeout: 25_000 });
        }
      }
    } else {
      await page
        .locator('[data-testid="workspace-load-error"]')
        .waitFor({ state: "visible", timeout: 30_000 });
      if (state.viewport.width >= 768) {
        await page
          .getByTestId("sidebar-workspace-error")
          .waitFor({ state: "visible", timeout: 30_000 });
      }
    }
  }
  if (
    state.page === "workspace" &&
    state.sessionName !== null &&
    state.interaction !== "disconnect" &&
    !state.overrides.includes("events-error") &&
    expectedWorkspaceStatus === "ready"
  ) {
    // Timeline data is loaded before the live subscription is confirmed; capture
    // only after the store reports a confirmed, backfilled connection so the
    // reconnect banner cannot race into an otherwise healthy state.
    await page.waitForFunction(
      () =>
        document
          .querySelector("[data-conversation-surface]")
          ?.getAttribute("data-timeline-connection") === "connected",
      undefined,
      { timeout: 35_000 },
    );
  }
  if (state.readySelector !== null) {
    await page.locator(state.readySelector).first().waitFor({ state: "visible", timeout: 25_000 });
  }
  if (
    state.page === "workspace" &&
    state.sessionName !== null &&
    state.kind !== "load-error" &&
    state.interaction !== "disconnect" &&
    expectedWorkspaceStatus === "ready"
  ) {
    await page.waitForFunction(
      () =>
        document.querySelector("[data-timeline-connection]")?.getAttribute(
          "data-timeline-connection",
        ) === "connected",
      undefined,
      { timeout: 30_000 },
    );
  }
  await runInteraction(page, state);
  if (state.expectedStatus) {
    await page.waitForFunction(
      (expected) => {
        const visible = (element) => {
          if (!(element instanceof HTMLElement)) return false;
          if (element.closest("[hidden]") !== null) return false;
          const style = getComputedStyle(element);
          if (style.display === "none" || style.visibility === "hidden") return false;
          const box = element.getBoundingClientRect();
          return box.width > 0 && box.height > 0;
        };
        return Array.from(
          document.querySelectorAll(".ws321-conv-status, .ws321-mtopbar-status"),
        ).some((element) => visible(element) && element.textContent?.includes(expected));
      },
      state.expectedStatus,
      { timeout: 30_000 },
    );
  }
  if (state.expectDialog !== null) {
    await page
      .getByRole(state.expectDialog.role, { name: state.expectDialog.title })
      .waitFor({ state: "visible", timeout: 15_000 });
  }
  for (const text of state.forbiddenTexts ?? []) {
    await page.waitForFunction(
      (forbidden) => !document.body.innerText.includes(forbidden),
      text,
      { timeout: 5_000 },
    );
  }
}

async function collectGeometry(page, state) {
  const resolvedTheme = resolveTheme(state.theme).resolved;
  const result = await page.evaluate(
    ({ viewport, resolvedTheme }) => {
      const rect = (element) => {
        if (!(element instanceof Element)) return null;
        const box = element.getBoundingClientRect();
        return {
          x: Number(box.x.toFixed(2)),
          y: Number(box.y.toFixed(2)),
          width: Number(box.width.toFixed(2)),
          height: Number(box.height.toFixed(2)),
          top: Number(box.top.toFixed(2)),
          bottom: Number(box.bottom.toFixed(2)),
          left: Number(box.left.toFixed(2)),
          right: Number(box.right.toFixed(2)),
        };
      };
      const isVisible = (element) => {
        if (!(element instanceof HTMLElement)) return false;
        if (element.closest("[hidden]") !== null) return false;
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden") return false;
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      };
      const firstVisible = (selector) =>
        Array.from(document.querySelectorAll(selector)).find((element) => isVisible(element)) ?? null;
      const allVisible = (selector) =>
        Array.from(document.querySelectorAll(selector)).filter((element) => isVisible(element));
      const textStyle = (element) => {
        if (!(element instanceof Element)) return null;
        const style = getComputedStyle(element);
        return {
          text: element.textContent?.trim() ?? "",
          fontSize: Number.parseFloat(style.fontSize),
          lineHeight: Number.parseFloat(style.lineHeight),
          fontWeight: Number.parseFloat(style.fontWeight),
          marginBottom: Number.parseFloat(style.marginBottom),
          letterSpacing: style.letterSpacing,
        };
      };
      const colorValue = (name) => {
        const sample = document.createElement("span");
        sample.style.color = `var(${name})`;
        document.body.append(sample);
        const value = getComputedStyle(sample).color;
        sample.remove();
        return value;
      };
      const numberStyle = (element, property) =>
        element instanceof Element ? Number.parseFloat(getComputedStyle(element)[property]) : null;
      const stringStyle = (element, property) =>
        element instanceof Element ? getComputedStyle(element)[property] : null;
      const root = document.documentElement;
      const body = document.body;
      const workspace = document.querySelector('[data-testid="workspace-home"]');
      const sidebars = allVisible('[aria-label="项目与会话导航"]');
      const sidebar = sidebars[0] ?? null;
      const drawer = firstVisible('[role="dialog"][aria-label="导航"]');
      const drawerRect = rect(drawer);
      const drawerClose = drawer?.querySelector('[data-drawer-close]') ?? null;
      const drawerRows = drawer ? Array.from(drawer.querySelectorAll(".ws321-row")).filter(isVisible) : [];
      const drawerHead = drawer?.querySelector(".ws321-nav-head") ?? null;
      const drawerNew = drawer?.querySelector(".ws321-new") ?? null;
      const drawerSearch = drawer?.querySelector(".ws321-search") ?? null;
      const drawerPrimaryRows = drawer
        ? Array.from(drawer.querySelectorAll(".ws321-nav-primary .ws321-row")).filter(isVisible)
        : [];
      const drawerLabel = drawer?.querySelector(".ws321-label-row") ?? null;
      const drawerScroll = drawer?.querySelector(".ws321-scroll") ?? null;
      const drawerFoot = drawer?.querySelector(".ws321-nav-foot") ?? null;
      const drawerHost = drawer?.querySelector(".ws321-host-row") ?? null;
      const panel = document.querySelector(".ws321-panel");
      const mtopbar = firstVisible(".ws321-mtopbar");
      const mtopbarInner = mtopbar?.querySelector(".ws321-mtopbar-inner") ?? null;
      const menuButton = mtopbar?.querySelector('button[aria-label="打开导航"]') ?? null;
      const capsule = mtopbar?.querySelector(".ws321-mtopbar-capsule") ?? null;
      const capsuleButton = mtopbar?.querySelector(".ws321-mtopbar-capsule button") ?? null;
      const mtopbarStatus = mtopbar?.querySelector(".ws321-mtopbar-status") ?? null;
      const capsulePlaceholder = mtopbar?.querySelector(".ws321-mtopbar-capsule.is-placeholder") ?? null;
      const mtopbarTitle = mtopbar?.querySelector(".ws321-mtopbar-title h1") ?? null;
      const convHead = firstVisible(".ws321-conv-head");
      const convTitle = firstVisible(".ws321-conv-title h1");
      const convStatus = firstVisible(".ws321-conv-status");
      const heroTitle = firstVisible(".ws321-newchat-title");
      const dock = firstVisible('[data-testid="composer-dock"]');
      const surface = firstVisible('[data-testid="composer-surface"]');
      const input = firstVisible('textarea[aria-label="对话输入"]');
      const toolbar = firstVisible(".ws321-composer-tools");
      const action = firstVisible(".ws321-comp-action");
      const actionBefore = action ? getComputedStyle(action, "::before") : null;
      const chip = firstVisible(".ws321-project-chip");
      const targetButtons = allVisible('button[aria-label^="目标项目："]');
      const log = firstVisible('[role="log"][aria-label="会话时间线"]');
      const userBubble = firstVisible(".ws321-msg-bubble");
      const assistant = firstVisible(".ws321-msg-ai");
      const pendingCard = firstVisible(".ws321-pending-card");
      const pendingButtons = pendingCard
        ? Array.from(pendingCard.querySelectorAll("button"))
            .filter(isVisible)
            .map((button) => {
              const box = button.getBoundingClientRect();
              const hit =
                box.width > 0 && box.height > 0
                  ? document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
                  : null;
              return {
                text: button.textContent?.trim() ?? "",
                height: Number(box.height.toFixed(2)),
                width: Number(box.width.toFixed(2)),
                hit:
                  hit !== null &&
                  (hit === button || button.contains(hit) || hit.closest("button") === button),
              };
            })
        : [];
      const options = allVisible(".ws321-q-option").map((element) => ({
        height: Number(element.getBoundingClientRect().height.toFixed(2)),
        radius: Number.parseFloat(getComputedStyle(element).borderTopLeftRadius),
      }));
      const processToggle = firstVisible(".ws321-process-row");
      const processDetail = firstVisible('[aria-label="执行过程详情"]');
      const reconnectBanner = firstVisible('[data-testid="reconnect-banner"]');
      const timelineError = firstVisible('[data-testid="timeline-error"]');
      const fileCard = firstVisible('button[aria-label^="查看文件 · "]');
      const jumpLatest = firstVisible('button[aria-label="回到最新消息"]');
      const menu = firstVisible('[role="menu"]');
      const dialogs = allVisible('[role="dialog"]');
      const overlay = firstVisible('[data-testid="conversation-drop-overlay"]');
      const pendingZone = firstVisible('[data-testid="pending-zone"]');
      const touchSelectors = {
        model: ".ws321-comp-model",
        action: ".ws321-comp-action",
        attach: ".ws321-comp-plus",
        web: ".ws321-comp-icon-btn",
        policy: ".ws321-comp-policy",
        projectChip: ".ws321-project-chip",
        fileResult: 'button[aria-label^="查看文件 · "]',
        processRow: ".ws321-process-row",
        copy: ".ws321-copy-btn",
        drawerClose: ".ws321-drawer-panel [data-drawer-close]",
        drawerAddProject: ".ws321-drawer-panel .ws321-label-action",
        drawerProjectAdd: ".ws321-drawer-panel .ws321-project-add",
        drawerLogout: ".ws321-drawer-panel .ws321-logout",
        pendingPrimary: ".ws321-pending-primary",
        pendingSkip: ".ws321-pending-skip",
        pendingOption: ".ws321-q-option",
        pendingTab: ".ws321-pending-tab",
        jumpLatest: ".ws321-jump-latest",
        settleRetry: ".ws321-settle-retry",
        previewClose: ".ws321-preview-close",
        previewTab: ".ws321-preview-tab",
        previewDownload: ".ws321-preview-download",
      };
      const touchTargets = Object.entries(touchSelectors).flatMap(([key, selector]) =>
        allVisible(selector).map((element) => ({
          key,
          width: Number(element.getBoundingClientRect().width.toFixed(2)),
          height: Number(element.getBoundingClientRect().height.toFixed(2)),
        })),
      );
      const loadErrorBox = firstVisible('[data-testid="session-load-error"]');
      const projectLabel = firstVisible(".ws321-composer-tools .ws321-project-chip-label");
      const attachmentChips = allVisible('[data-testid="attachment-chip"]').map((element) => ({
        width: Number(element.getBoundingClientRect().width.toFixed(2)),
        height: Number(element.getBoundingClientRect().height.toFixed(2)),
      }));
      return {
        viewport,
        document: {
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          bodyScrollWidth: body.scrollWidth,
          bodyClientWidth: body.clientWidth,
          scrollHeight: root.scrollHeight,
          clientHeight: root.clientHeight,
        },
        theme: {
          resolved: root.dataset.theme ?? null,
          colorScheme: getComputedStyle(root).colorScheme,
          storage: (() => {
            try {
              return localStorage.getItem("larness.theme");
            } catch {
              return null;
            }
          })(),
        },
        tokens: {
          secondary: colorValue("--ds-bg-secondary"),
          content: colorValue("--ds-bg-content"),
          accent: colorValue("--ds-accent"),
          focusRing: colorValue("--ds-focus-ring"),
        },
        safeArea: {
          top: getComputedStyle(root).getPropertyValue("--ds-safe-top").trim(),
          bottom: getComputedStyle(root).getPropertyValue("--ds-safe-bottom").trim(),
          left: getComputedStyle(root).getPropertyValue("--ds-safe-left").trim(),
          right: getComputedStyle(root).getPropertyValue("--ds-safe-right").trim(),
        },
        workspace: {
          present: workspace !== null,
          visible: isVisible(workspace),
          hiddenAttribute: workspace?.hasAttribute("hidden") ?? null,
          ariaHidden: workspace?.getAttribute("aria-hidden") ?? null,
          inertAttribute: workspace?.hasAttribute("inert") ?? null,
        },
        sidebar: {
          visibleCount: sidebars.length,
          visible: sidebar !== null,
          width: sidebar ? Number(sidebar.getBoundingClientRect().width.toFixed(2)) : null,
          dataCollapsed: sidebar?.getAttribute("data-collapsed") ?? null,
          rect: rect(sidebar),
        },
        drawer: {
          visible: drawer !== null,
          label: drawer?.getAttribute("aria-label") ?? null,
          rect: drawerRect,
          radius: numberStyle(drawer, "borderTopLeftRadius"),
          top: numberStyle(drawer, "top"),
          bottom: numberStyle(drawer, "bottom"),
          paddingLeft: numberStyle(drawer, "paddingLeft"),
          paddingRight: numberStyle(drawer, "paddingRight"),
          closeButton: drawerClose
            ? {
                width: Number(drawerClose.getBoundingClientRect().width.toFixed(2)),
                height: Number(drawerClose.getBoundingClientRect().height.toFixed(2)),
              }
            : null,
          rowHeights: drawerRows.slice(0, 8).map((row) => Number(row.getBoundingClientRect().height.toFixed(2))),
          head: rect(drawerHead),
          newRow: rect(drawerNew),
          searchRow: rect(drawerSearch),
          primaryRows: drawerPrimaryRows.map(rect),
          label: rect(drawerLabel),
          scroll: rect(drawerScroll),
          foot: rect(drawerFoot),
          host: rect(drawerHost),
        },
        panel: {
          present: panel !== null,
          visible: isVisible(panel),
          rect: rect(panel),
          radius: numberStyle(panel, "borderTopLeftRadius"),
        },
        mobileTopbar: {
          visible: mtopbar !== null,
          rect: rect(mtopbar),
          height: mtopbar ? Number(mtopbar.getBoundingClientRect().height.toFixed(2)) : null,
          paddingTop: numberStyle(mtopbar, "paddingTop"),
          innerHeight: mtopbarInner ? Number(mtopbarInner.getBoundingClientRect().height.toFixed(2)) : null,
          title: textStyle(mtopbarTitle),
          menuButton: menuButton
            ? {
                width: Number(menuButton.getBoundingClientRect().width.toFixed(2)),
                height: Number(menuButton.getBoundingClientRect().height.toFixed(2)),
                left: Number(menuButton.getBoundingClientRect().left.toFixed(2)),
                right: Number(menuButton.getBoundingClientRect().right.toFixed(2)),
                top: Number(menuButton.getBoundingClientRect().top.toFixed(2)),
                bottom: Number(menuButton.getBoundingClientRect().bottom.toFixed(2)),
              }
            : null,
          capsulePlaceholder: capsulePlaceholder
            ? {
                width: Number(capsulePlaceholder.getBoundingClientRect().width.toFixed(2)),
                height: Number(capsulePlaceholder.getBoundingClientRect().height.toFixed(2)),
              }
            : null,
          capsule: capsule
            ? {
                width: Number(capsule.getBoundingClientRect().width.toFixed(2)),
                height: Number(capsule.getBoundingClientRect().height.toFixed(2)),
                left: Number(capsule.getBoundingClientRect().left.toFixed(2)),
                right: Number(capsule.getBoundingClientRect().right.toFixed(2)),
                top: Number(capsule.getBoundingClientRect().top.toFixed(2)),
                bottom: Number(capsule.getBoundingClientRect().bottom.toFixed(2)),
              }
            : null,
          capsuleButton: capsuleButton
            ? {
                width: Number(capsuleButton.getBoundingClientRect().width.toFixed(2)),
                height: Number(capsuleButton.getBoundingClientRect().height.toFixed(2)),
                left: Number(capsuleButton.getBoundingClientRect().left.toFixed(2)),
                right: Number(capsuleButton.getBoundingClientRect().right.toFixed(2)),
                top: Number(capsuleButton.getBoundingClientRect().top.toFixed(2)),
                bottom: Number(capsuleButton.getBoundingClientRect().bottom.toFixed(2)),
              }
            : null,
          statusText: mtopbarStatus?.textContent?.trim() ?? null,
        },
        convHead: {
          visible: convHead !== null,
          height: convHead ? Number(convHead.getBoundingClientRect().height.toFixed(2)) : null,
          title: textStyle(convTitle),
          statusText: convStatus?.textContent?.trim() ?? null,
        },
        heroTitle: heroTitle
          ? { ...textStyle(heroTitle), color: stringStyle(heroTitle, "color"), rect: rect(heroTitle) }
          : null,
        dock: {
          present: dock !== null,
          placement: dock?.getAttribute("data-placement") ?? null,
          rect: rect(dock),
        },
        composer: {
          surface: surface
            ? {
                height: Number(surface.getBoundingClientRect().height.toFixed(2)),
                width: Number(surface.getBoundingClientRect().width.toFixed(2)),
                left: Number(surface.getBoundingClientRect().left.toFixed(2)),
                right: Number(surface.getBoundingClientRect().right.toFixed(2)),
                top: Number(surface.getBoundingClientRect().top.toFixed(2)),
                bottom: Number(surface.getBoundingClientRect().bottom.toFixed(2)),
                radius: numberStyle(surface, "borderTopLeftRadius"),
                padding: stringStyle(surface, "padding"),
                background: stringStyle(surface, "backgroundColor"),
              }
            : null,
          input: input
            ? {
                width: Number(input.getBoundingClientRect().width.toFixed(2)),
                height: Number(input.getBoundingClientRect().height.toFixed(2)),
                fontSize: numberStyle(input, "fontSize"),
                lineHeight: numberStyle(input, "lineHeight"),
              }
            : null,
          toolbarHeight: toolbar ? Number(toolbar.getBoundingClientRect().height.toFixed(2)) : null,
          toolbarItems: toolbar
            ? Array.from(toolbar.children)
                .filter(isVisible)
                .map((element) => {
                  const box = element.getBoundingClientRect();
                  const hit =
                    box.width > 0 && box.height > 0
                      ? document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
                      : null;
                  const control = element.matches("button")
                    ? element
                    : element.querySelector("button");
                  return {
                    label:
                      element.getAttribute("aria-label") ??
                      element.querySelector("button")?.getAttribute("aria-label") ??
                      element.textContent?.trim() ??
                      element.tagName,
                    x: Number(box.x.toFixed(2)),
                    right: Number(box.right.toFixed(2)),
                    top: Number(box.top.toFixed(2)),
                    bottom: Number(box.bottom.toFixed(2)),
                    width: Number(box.width.toFixed(2)),
                    height: Number(box.height.toFixed(2)),
                    disabled: control?.hasAttribute("disabled") ?? false,
                    hit:
                      hit !== null &&
                      (hit === element ||
                        element.contains(hit) ||
                        (element.querySelector("button")?.contains(hit) ?? false)),
                  };
                })
                .sort((a, b) => a.x - b.x || a.top - b.top)
            : [],
          modelButton: (() => {
            const button = firstVisible(".ws321-comp-model");
            if (!button) return null;
            const box = button.getBoundingClientRect();
            const name = button.querySelector(".ws321-model-name");
            return {
              x: Number(box.x.toFixed(2)),
              right: Number(box.right.toFixed(2)),
              top: Number(box.top.toFixed(2)),
              bottom: Number(box.bottom.toFixed(2)),
              width: Number(box.width.toFixed(2)),
              height: Number(box.height.toFixed(2)),
              labelWidth: name ? Number(name.getBoundingClientRect().width.toFixed(2)) : null,
              labelScrollWidth: name ? name.scrollWidth : null,
              labelClientWidth: name ? name.clientWidth : null,
              labelOverflow: name ? getComputedStyle(name).textOverflow : null,
            };
          })(),
          action: action
            ? {
                label: action.getAttribute("aria-label"),
                disabled: action.hasAttribute("disabled"),
                width: Number(action.getBoundingClientRect().width.toFixed(2)),
                height: Number(action.getBoundingClientRect().height.toFixed(2)),
                pseudoWidth: actionBefore ? Number.parseFloat(actionBefore.width) : null,
                pseudoHeight: actionBefore ? Number.parseFloat(actionBefore.height) : null,
                pseudoBackground: actionBefore?.backgroundColor ?? null,
              }
            : null,
          chip: chip
            ? {
                height: Number(chip.getBoundingClientRect().height.toFixed(2)),
                width: Number(chip.getBoundingClientRect().width.toFixed(2)),
              }
            : null,
          projectLabel: projectLabel
            ? {
                width: Number(projectLabel.getBoundingClientRect().width.toFixed(2)),
                scrollWidth: projectLabel.scrollWidth,
                clientWidth: projectLabel.clientWidth,
                textOverflow: getComputedStyle(projectLabel).textOverflow,
                overflow: getComputedStyle(projectLabel).overflow,
              }
            : null,
          targetButtons: targetButtons.map((button) => ({
            label: button.getAttribute("aria-label"),
            width: Number(button.getBoundingClientRect().width.toFixed(2)),
            height: Number(button.getBoundingClientRect().height.toFixed(2)),
          })),
        },
        timeline: {
          log: log
            ? {
                rect: rect(log),
                scrollWidth: log.scrollWidth,
                clientWidth: log.clientWidth,
                scrollHeight: log.scrollHeight,
                clientHeight: log.clientHeight,
              }
            : null,
          userBubble: userBubble
            ? {
                background: stringStyle(userBubble, "backgroundColor"),
                radiusTopLeft: numberStyle(userBubble, "borderTopLeftRadius"),
                radiusTopRight: numberStyle(userBubble, "borderTopRightRadius"),
                radiusBottomRight: numberStyle(userBubble, "borderBottomRightRadius"),
                radiusBottomLeft: numberStyle(userBubble, "borderBottomLeftRadius"),
                padding: stringStyle(userBubble, "padding"),
              }
            : null,
          assistant: assistant
            ? {
                background: stringStyle(assistant, "backgroundColor"),
                borderTopWidth: numberStyle(assistant, "borderTopWidth"),
                borderTopStyle: stringStyle(assistant, "borderTopStyle"),
                fontSize: numberStyle(assistant, "fontSize"),
              }
            : null,
          processToggle: processToggle
            ? {
                expanded: processToggle.getAttribute("aria-expanded"),
                label: processToggle.getAttribute("aria-label"),
              }
            : null,
          processDetail: processDetail
            ? {
                maxHeight: numberStyle(processDetail, "maxHeight"),
                scrollHeight: processDetail.scrollHeight,
                clientHeight: processDetail.clientHeight,
                rect: rect(processDetail),
              }
            : null,
          pendingCard: pendingCard
            ? {
                label: pendingCard.getAttribute("aria-label"),
                radius: numberStyle(pendingCard, "borderTopLeftRadius"),
                padding: numberStyle(pendingCard, "paddingTop"),
                rect: rect(pendingCard),
                buttons: pendingButtons,
                options,
                inPendingZone: pendingZone?.contains(pendingCard) ?? false,
              }
            : null,
          reconnectBanner: reconnectBanner
            ? {
                height: Number(reconnectBanner.getBoundingClientRect().height.toFixed(2)),
                radius: numberStyle(reconnectBanner, "borderTopLeftRadius"),
                minHeight: numberStyle(reconnectBanner, "minHeight"),
                text: reconnectBanner.textContent?.trim() ?? "",
              }
            : null,
          settleNotice: timelineError
            ? {
                tone: timelineError.getAttribute("data-tone"),
                radius: numberStyle(timelineError, "borderTopLeftRadius"),
                background: stringStyle(timelineError, "backgroundColor"),
                text: timelineError.textContent?.trim() ?? "",
              }
            : null,
          fileCard: fileCard ? rect(fileCard) : null,
          jumpLatest: jumpLatest !== null,
          pendingZone: pendingZone
            ? {
                ...rect(pendingZone),
                scrollHeight: pendingZone.scrollHeight,
                clientHeight: pendingZone.clientHeight,
                overflowY: getComputedStyle(pendingZone).overflowY,
              }
            : null,
        },
        loadError: loadErrorBox
          ? { rect: rect(loadErrorBox), text: loadErrorBox.textContent?.trim() ?? "" }
          : null,
        touchTargets,
        attachmentChips,
        menus: allVisible('[role="menu"]').map((element) => rect(element)),
        dialogs: dialogs.map((element) => {
          const labelledBy = element.getAttribute("aria-labelledby");
          const labelledText = labelledBy
            ? labelledBy
                .split(/\s+/)
                .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
                .filter(Boolean)
                .join(" ")
            : "";
          return {
            label: element.getAttribute("aria-label") ?? (labelledText || null),
            rect: rect(element),
            radius: numberStyle(element, "borderTopLeftRadius"),
          };
        }),
        overlay: overlay
          ? {
              rect: rect(overlay),
              text: overlay.textContent?.trim() ?? "",
              cardRadius: numberStyle(
                overlay.querySelector('[data-testid="conversation-drop-card"]'),
                "borderTopLeftRadius",
              ),
            }
          : null,
        rootFontSize: getComputedStyle(root).fontSize,
        bodyTextLength: body.innerText.length,
      };
    },
    { viewport: state.viewport, resolvedTheme },
  );
  const textChecks = [];
  for (const text of state.expectTexts) {
    const present = await page.evaluate((needle) => document.body.innerText.includes(needle), text);
    textChecks.push({ text, present });
  }
  result.textChecks = textChecks;
  return result;
}

function validateStateGeometry(state, resolvedTheme, geometry) {
  const issues = [];
  const near = (actual, expected, tolerance, name) => {
    if (actual === null || actual === undefined || Number.isNaN(actual)) {
      issues.push(`${name}: missing (expected ${expected}±${tolerance})`);
      return;
    }
    if (Math.abs(actual - expected) > tolerance) {
      issues.push(`${name}: expected ${expected}±${tolerance}, got ${actual}`);
    }
  };
  const ge = (actual, expected, name) => {
    if (actual === null || actual === undefined || Number.isNaN(actual)) {
      issues.push(`${name}: missing (expected >= ${expected})`);
      return;
    }
    if (actual + 0.01 < expected) issues.push(`${name}: expected >= ${expected}, got ${actual}`);
  };
  const equal = (actual, expected, name) => {
    if (actual !== expected) issues.push(`${name}: expected ${expected}, got ${actual}`);
  };
  const width = state.viewport.width;
  const height = state.viewport.height;
  const desktop = width >= 768;
  const coarseTouch = !desktop || state.touch === true;
  const safeTop = state.safeArea ? 47 : 0;
  const safeBottom = state.safeArea ? 34 : 0;
  const g = geometry;

  if (g.document.scrollWidth > g.document.clientWidth + 1) {
    issues.push(
      `document horizontal overflow: ${g.document.scrollWidth} > ${g.document.clientWidth}`,
    );
  }
  if (g.document.bodyScrollWidth > g.document.bodyClientWidth + 1) {
    issues.push(
      `body horizontal overflow: ${g.document.bodyScrollWidth} > ${g.document.bodyClientWidth}`,
    );
  }
  if (g.theme.resolved !== resolvedTheme) {
    issues.push(`theme resolved: expected ${resolvedTheme}, got ${g.theme.resolved}`);
  }
  const expectedSetting = resolveTheme(state.theme).setting;
  if (g.theme.storage !== expectedSetting) {
    issues.push(`stored theme: expected ${expectedSetting}, got ${g.theme.storage}`);
  }
  if (!g.theme.colorScheme.includes(resolvedTheme)) {
    issues.push(`color-scheme: expected ${resolvedTheme}, got ${g.theme.colorScheme}`);
  }
  const safeLeft = state.safeArea ? 24 : 0;
  const safeRight = state.safeArea ? 24 : 0;
  if (state.safeArea) {
    equal(g.safeArea.top, "47px", "safe-top token");
    equal(g.safeArea.bottom, "34px", "safe-bottom token");
    equal(g.safeArea.left, "24px", "safe-left token");
    equal(g.safeArea.right, "24px", "safe-right token");
    if (!desktop) {
      if (g.mobileTopbar.menuButton) {
        ge(g.mobileTopbar.menuButton.left, safeLeft, "safe-left menu button inset");
      }
      if (g.mobileTopbar.capsule) {
        if (g.mobileTopbar.capsule.right > width - safeRight + 0.5) {
          issues.push(`safe-right capsule right ${g.mobileTopbar.capsule.right} > ${width - safeRight}`);
        }
      }
      if (g.composer.surface) {
        ge(g.composer.surface.left, safeLeft, "safe-left composer inset");
        if (g.composer.surface.right > width - safeRight + 0.5) {
          issues.push(`safe-right composer right ${g.composer.surface.right} > ${width - safeRight}`);
        }
      }
      if (state.kind === "drawer" && g.drawer.visible) {
        ge(g.drawer.rect.left, safeLeft + 8 - 1, "safe-left drawer inset");
        if (g.drawer.rect.right > width - safeRight - 8 + 1) {
          issues.push(`safe-right drawer right ${g.drawer.rect.right} > ${width - safeRight - 8}`);
        }
      }
      if (g.timeline.fileCard && g.timeline.fileCard.left < safeLeft - 0.5) {
        issues.push("safe-left file result clipped");
      }
      if (g.timeline.fileCard && g.timeline.fileCard.right > width - safeRight + 0.5) {
        issues.push("safe-right file result clipped");
      }
    }
  }
  if (coarseTouch && state.kind !== "regression") {
    for (const target of g.touchTargets ?? []) {
      if (target.width < 44 - 0.5 || target.height < 44 - 0.5) {
        issues.push(
          `touch target ${target.key} smaller than 44px: ${target.width}x${target.height}`,
        );
      }
    }
  }
  for (const check of g.textChecks ?? []) {
    if (!check.present) issues.push(`expected text missing: ${check.text}`);
  }

  if (state.kind === "regression") {
    return issues;
  }

  if (state.page === "workspace") {
    if (!g.workspace.visible) issues.push("workspace-home not visible");
    if (!desktop) {
      near(g.panel.radius, 0, 0.5, "mobile main panel radius");
    } else {
      near(g.panel.radius, 24, 0.5, "desktop main panel radius");
    }

    if (desktop) {
      near(
        g.sidebar.width,
        state.collapsed ? 64 : (state.nav?.sidebarWidth ?? 272),
        1,
        "desktop sidebar width",
      );
      if (state.collapsed) equal(g.sidebar.dataCollapsed, "true", "sidebar data-collapsed");
      else if (g.sidebar.dataCollapsed === "true")
        issues.push("sidebar unexpectedly collapsed");
      if (g.mobileTopbar.visible) issues.push("mobile topbar visible on desktop");
    } else {
      if (g.mobileTopbar.visible === false) issues.push("mobile topbar missing");
      near(g.mobileTopbar.height, 52 + safeTop, 1, "mobile topbar height");
      near(g.mobileTopbar.paddingTop, safeTop, 0.5, "mobile topbar padding-top");
      near(g.mobileTopbar.innerHeight, 52, 1, "mobile topbar inner height");
      near(g.mobileTopbar.menuButton?.width, 44, 1, "mobile menu button width");
      near(g.mobileTopbar.menuButton?.height, 44, 1, "mobile menu button height");
      near(g.mobileTopbar.capsule?.height, 44, 1, "mobile capsule height");
      if (g.mobileTopbar.capsuleButton) {
        near(g.mobileTopbar.capsuleButton.height, 44, 1, "mobile capsule button height");
        near(g.mobileTopbar.capsuleButton.width, 44, 1, "mobile capsule button width");
      } else if (g.mobileTopbar.capsulePlaceholder) {
        near(g.mobileTopbar.capsulePlaceholder.height, 44, 1, "mobile capsule placeholder height");
        near(g.mobileTopbar.capsulePlaceholder.width, 44, 1, "mobile capsule placeholder width");
      } else {
        issues.push("mobile topbar session menu/placeholder missing");
      }
      near(g.mobileTopbar.title?.fontSize, 15.5, 0.6, "mobile topbar title font-size");
      near(g.mobileTopbar.title?.lineHeight, 20, 0.8, "mobile topbar title line-height");
      near(g.mobileTopbar.title?.fontWeight, 600, 1, "mobile topbar title font-weight");
      if (state.kind === "drawer") {
        if (!g.drawer.visible) {
          issues.push("drawer not visible");
        } else {
          const expectedWidth = Math.min(
            318,
            width - 44 - (state.safeArea ? 24 : 0) - (state.safeArea ? 24 : 0),
          );
          near(g.drawer.rect.width, expectedWidth, 1, "drawer width");
          near(g.drawer.rect.left, (state.safeArea ? 24 : 0) + 8, 1, "drawer left inset");
          near(g.drawer.rect.top, safeTop + 8, 1, "drawer top inset");
          near(height - g.drawer.rect.bottom, safeBottom + 8, 1, "drawer bottom inset");
          near(g.drawer.radius, 26, 0.6, "drawer radius");
          near(g.drawer.closeButton?.width, 44, 1, "drawer close button width");
          near(g.drawer.closeButton?.height, 44, 1, "drawer close button height");
          for (const rowHeight of g.drawer.rowHeights) ge(rowHeight, 44, "drawer row height");
          if (g.drawer.head && g.drawer.newRow) {
            near(
              g.drawer.newRow.top - g.drawer.head.bottom,
              6,
              1,
              "drawer new row top gap",
            );
          }
          if (g.drawer.newRow && g.drawer.searchRow) {
            near(
              g.drawer.searchRow.top - g.drawer.newRow.bottom,
              1,
              1,
              "drawer search row gap",
            );
          }
          const primaryRows = g.drawer.primaryRows ?? [];
          if (g.drawer.searchRow && primaryRows.length > 0) {
            near(
              primaryRows[0].top - g.drawer.searchRow.bottom,
              1,
              1,
              "drawer nav group gap",
            );
            for (let index = 1; index < primaryRows.length; index += 1) {
              near(
                primaryRows[index].top - primaryRows[index - 1].bottom,
                1,
                1,
                "drawer nav row gap",
              );
            }
          }
          if (g.drawer.foot && g.drawer.rect) {
            near(
              g.drawer.rect.bottom - g.drawer.foot.bottom,
              8,
              1,
              "drawer footer bottom inset",
            );
          }
          if (g.drawer.host) ge(g.drawer.host.height, 44, "drawer host row height");
        }
      } else if (g.drawer.visible) {
        issues.push("drawer visible without interaction");
      }
    }

    if (state.kind === "new-chat" || state.kind === "menu" || state.kind === "overlay") {
      equal(g.dock.placement, "center", "new-chat dock placement");
      if (!g.heroTitle) {
        issues.push("new-chat hero title missing");
      } else {
        equal(g.heroTitle.text, "今天想做什么？", "hero title text");
        near(g.heroTitle.fontWeight, 600, 1, "hero title weight");
        if (desktop) {
          near(g.heroTitle.fontSize, 32, 0.8, "hero title font-size desktop");
          near(g.heroTitle.lineHeight, 40, 1, "hero title line-height desktop");
          near(g.heroTitle.marginBottom, 22, 0.8, "hero title margin-bottom desktop");
        } else {
          const narrowMobile = width <= 359;
          near(
            g.heroTitle.fontSize,
            narrowMobile ? 27 : 30,
            0.8,
            "hero title font-size mobile",
          );
          near(
            g.heroTitle.lineHeight,
            narrowMobile ? 34 : 38,
            1,
            "hero title line-height mobile",
          );
          near(g.heroTitle.marginBottom, 14, 0.8, "hero title margin-bottom mobile");
        }
        if (desktop && width === 1440 && height === 900 && !state.safeArea && g.heroTitle.rect) {
          near(g.heroTitle.rect.top, 318, 4, "hero title top desktop 1440x900");
          if (g.composer.surface) {
            near(g.composer.surface.top, 380, 4, "composer top desktop 1440x900");
          }
        }
        if (!desktop && width === 390 && height === 844 && !state.safeArea && g.heroTitle.rect) {
          near(g.heroTitle.rect.top, 264, 4, "hero title top mobile 390x844");
          if (g.composer.surface) {
            near(g.composer.surface.top, 378, 4, "composer top mobile 390x844");
          }
        }
      }
      if (g.convHead.visible) issues.push("desktop conversation header visible on centered new-chat");
      if (!g.composer.surface) {
        issues.push("composer surface missing");
      } else {
        if (state.wrappedComposer === true) {
          ge(g.composer.surface.height, 120, "wrapped composer height");
        } else if (
          state.interaction === "add-attachments" ||
          state.interaction === "attachment-preview"
        ) {
          ge(g.composer.surface.height, 140, "composer height with attachment tray");
        } else if (state.expectedWorkspaceStatus !== "error") {
          near(g.composer.surface.height, desktop ? 104 : 102, 6, "composer surface height");
        }
        near(g.composer.surface.radius, desktop ? 24 : 22, 0.5, "composer radius");
        equal(
          g.composer.surface.padding,
          desktop ? "16px 12px 12px 16px" : "14px 12px 8px 14px",
          "composer padding",
        );
        if (desktop) {
          if (g.composer.surface.width > 740 + 1)
            issues.push(`desktop composer too wide: ${g.composer.surface.width}`);
        }
      }
      near(g.composer.input?.fontSize, 16, 0.3, "composer input font-size");
      near(g.composer.input?.lineHeight, 26, 0.5, "composer input line-height");
      if (state.wrappedComposer === true) {
        ge(g.composer.toolbarHeight, desktop ? 70 : 44, "wrapped composer toolbar height");
      } else {
        near(g.composer.toolbarHeight, desktop ? 36 : 44, 1, "composer toolbar height");
      }
      const toolbarItems = g.composer.toolbarItems ?? [];
      if (g.composer.surface) {
        issues.push(...composerToolbarIssues(state, toolbarItems));
        for (const item of toolbarItems) {
          if (
            item.x < g.composer.surface.left - 1 ||
            item.right > g.composer.surface.right + 1 ||
            item.top < g.composer.surface.top - 1 ||
            item.bottom > g.composer.surface.bottom + 1
          ) {
            issues.push(`composer toolbar item outside surface: ${item.label}`);
          }
        }
      }
      for (let first = 0; first < toolbarItems.length; first += 1) {
        for (let second = first + 1; second < toolbarItems.length; second += 1) {
          const a = toolbarItems[first];
          const b = toolbarItems[second];
          const overlapX = Math.min(a.right, b.right) - Math.max(a.x, b.x);
          const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (overlapX > 0.5 && overlapY > 0.5) {
            issues.push(`composer toolbar items overlap: ${a.label} vs ${b.label}`);
          }
        }
      }
      near(g.composer.action?.width, desktop ? 36 : 44, 1, "composer action width");
      near(g.composer.action?.height, desktop ? 36 : 44, 1, "composer action height");
      if (state.overrides.includes("long-model")) {
        const label = g.composer.projectLabel;
        if (!label) issues.push("long project label missing");
        else {
          equal(label.textOverflow, "ellipsis", "long project label ellipsis");
          if (label.overflow !== "hidden" && label.overflow !== "clip") {
            issues.push(`long project label overflow not hidden: ${label.overflow}`);
          }
        }
        const modelLabel = g.composer.modelButton;
        if (modelLabel) {
          equal(modelLabel.labelOverflow, "ellipsis", "long model label ellipsis");
          ge(modelLabel.width, 44, "long model control minimum width");
          ge(modelLabel.height, 34, "long model control minimum height");
          if (modelLabel.right > (g.composer.surface?.right ?? 0) + 1) {
            issues.push("long model control clipped outside composer");
          }
        }
      }
      if (g.composer.modelButton) {
        const modelButton = g.composer.modelButton;
        if (modelButton.width > 0.5) {
          const following = toolbarItems.find(
            (item) =>
              item.x >= modelButton.x + 1 &&
              item.top < modelButton.bottom - 0.5 &&
              item.bottom > modelButton.top + 0.5,
          );
          if (following && following.x + 0.5 < modelButton.right) {
            issues.push(
              `composer model button overlaps next item: ${modelButton.right} > ${following.x}`,
            );
          }
        }
      }
      near(g.composer.action?.pseudoWidth, desktop ? 34 : 36, 1, "composer action circle width");
      near(g.composer.action?.pseudoHeight, desktop ? 34 : 36, 1, "composer action circle height");
      if (!desktop) {
        if (!g.composer.chip) issues.push("mobile project chip missing");
        else {
          near(g.composer.chip.height, 44, 1, "mobile project chip height");
        }
      } else if (g.composer.targetButtons.length === 0) {
        issues.push("desktop project control missing");
      } else if (state.wrappedComposer === true) {
        const projectItem = toolbarItems.find((item) => item.label.startsWith("目标项目："));
        if (!projectItem) issues.push("wrapped composer project control missing");
        else {
          near(projectItem.height, 36, 1.5, "wrapped project control height");
          if (projectItem.right > (g.composer.surface?.right ?? 0) + 1) {
            issues.push("wrapped project control clipped");
          }
        }
      }
      if (g.timeline.userBubble) issues.push("user bubble rendered on centered new-chat");
    }

    if (
      state.kind === "conversation" ||
      state.kind === "approval" ||
      state.kind === "question" ||
      state.kind === "stopped" ||
      state.kind === "error" ||
      state.kind === "long" ||
      state.kind === "process" ||
      state.kind === "reconnect"
    ) {
      equal(g.dock.placement, "bottom", "conversation dock placement");
      if (desktop) {
        if (!g.convHead.visible) issues.push("desktop conversation header missing");
        else {
          near(g.convHead.height, 54, 1, "desktop conversation header height");
          near(g.convHead.title?.fontSize, 15.5, 0.6, "conversation title font-size");
          near(g.convHead.title?.lineHeight, 20, 0.8, "conversation title line-height");
          near(g.convHead.title?.fontWeight, 600, 1, "conversation title weight");
        }
      }
      if (!g.timeline.log) issues.push("timeline log missing");
      if (height <= 520) {
        if (g.dock.rect && g.dock.rect.bottom > height + 0.5) {
          issues.push(`short viewport dock extends below viewport: ${g.dock.rect.bottom}`);
        }
        if (g.composer.surface && g.composer.surface.bottom > height + 0.5) {
          issues.push(`short viewport composer extends below viewport: ${g.composer.surface.bottom}`);
        }
        if (g.timeline.log && g.timeline.log.rect.height <= 0) {
          issues.push("short viewport timeline height collapsed");
        }
      }
      if (!g.timeline.userBubble) issues.push("user message bubble missing");
      else {
        equal(
          g.timeline.userBubble.background,
          g.tokens.secondary,
          "user bubble background token",
        );
        near(g.timeline.userBubble.radiusTopLeft, 20, 0.8, "user bubble top-left radius");
        near(g.timeline.userBubble.radiusTopRight, 20, 0.8, "user bubble top-right radius");
        near(g.timeline.userBubble.radiusBottomRight, 7, 0.8, "user bubble bottom-right radius");
        near(g.timeline.userBubble.radiusBottomLeft, 20, 0.8, "user bubble bottom-left radius");
        equal(g.timeline.userBubble.padding, "11px 15px", "user bubble padding");
      }
      if (g.timeline.assistant) {
        const bg = g.timeline.assistant.background;
        if (!["rgba(0, 0, 0, 0)", "transparent"].includes(bg)) {
          issues.push(`assistant body background not transparent: ${bg}`);
        }
        near(g.timeline.assistant.borderTopWidth, 0, 0.2, "assistant body border width");
      }
      if (state.kind === "approval" || state.kind === "question") {
        const shortHeight = height <= 520;
        if (!g.timeline.pendingCard) issues.push("pending card missing");
        else {
          near(
            g.timeline.pendingCard.radius,
            shortHeight ? 15 : 18,
            0.6,
            "pending card radius",
          );
          near(
            g.timeline.pendingCard.padding,
            shortHeight ? 12 : 16,
            0.6,
            "pending card padding",
          );
          if (g.timeline.pendingCard.rect.bottom > height + 0.5) {
            issues.push(`pending card extends below viewport: ${g.timeline.pendingCard.rect.bottom}`);
          }
          if (
            g.timeline.pendingZone &&
            g.composer.surface &&
            g.timeline.pendingZone.bottom > g.composer.surface.top + 1
          ) {
            issues.push("pending zone overlaps composer surface");
          }
          if (!g.timeline.pendingCard.inPendingZone)
            issues.push("pending card not inside pending-zone");
          const primary = g.timeline.pendingCard.buttons.find((button) =>
            ["批准本次", "批准部署", "批准执行", "提交", "下一个"].includes(button.text),
          );
          if (!primary) {
            issues.push(
              `pending primary action missing: ${g.timeline.pendingCard.buttons.map((button) => button.text).join(",")}`,
            );
          } else {
            ge(primary.height, desktop ? 38 : 44, `pending primary action height ${primary.text}`);
          }
          if (state.kind === "question") {
            if (g.timeline.pendingCard.options.length < 2)
              issues.push("question options missing");
            for (const option of g.timeline.pendingCard.options) {
              ge(
                option.height,
                height <= 520 ? 44 : 52,
                "question option height",
              );
              near(option.radius, 13, 0.6, "question option radius");
            }
          }
        }
      }
      if (state.longDraft === true) {
        if (!g.timeline.pendingZone) {
          issues.push("long draft pending zone missing");
        } else {
          ge(g.timeline.pendingZone.height, 40, "long draft pending zone height");
          if (g.timeline.pendingZone.height > g.timeline.pendingZone.scrollHeight + 1) {
            issues.push("long draft pending zone not scrollable");
          }
        }
        if (!g.composer.input) {
          issues.push("long draft input missing");
        } else {
          if (g.composer.input.height > 28) {
            issues.push(`long draft input height not capped: ${g.composer.input.height}`);
          }
        }
        const primary = g.timeline.pendingCard?.buttons.find((button) =>
          ["提交", "下一个"].includes(button.text),
        );
        if (!primary) issues.push("long draft pending primary missing");
        else {
          ge(primary.height, 44, "long draft pending primary height");
          if (primary.hit !== true) issues.push("long draft pending primary center not hit-testable");
        }
        const stopItem = (g.composer.toolbarItems ?? []).find((item) =>
          /停止执行|发送消息/.test(item.label),
        );
        if (!stopItem) issues.push("long draft stop action missing");
        else {
          if (stopItem.hit !== true) issues.push("long draft stop action center not hit-testable");
          ge(stopItem.width, 44, "long draft stop action width");
          ge(stopItem.height, 44, "long draft stop action height");
        }
      }
      if (state.kind === "stopped" || state.kind === "error") {
        if (!g.timeline.settleNotice) issues.push("settle notice missing");
        else if (state.kind === "error") {
          equal(g.timeline.settleNotice.tone, "danger", "failed settle notice tone");
        }
        if (state.kind === "stopped") {
          equal(g.timeline.settleNotice?.tone, "neutral", "stopped settle notice tone");
        }
      }
      if (state.kind === "long") {
        if (!g.timeline.processToggle) issues.push("plan/process row missing in long conversation");
      }
      if (state.kind === "process") {
        if (!g.timeline.processDetail) issues.push("expanded process detail missing");
        else {
          const limit = Math.min((height * 0.5), 420) + 1;
          if (g.timeline.processDetail.maxHeight > limit + 0.5)
            issues.push(`process detail max-height ${g.timeline.processDetail.maxHeight} > ${limit}`);
        }
        if (g.timeline.processToggle?.expanded !== "true")
          issues.push("process toggle not expanded");
      }
      if (state.kind === "reconnect" || state.interaction === "disconnect") {
        if (!g.timeline.reconnectBanner) issues.push("reconnect banner missing");
        else {
          ge(g.timeline.reconnectBanner.minHeight, 52, "reconnect banner min-height");
          near(g.timeline.reconnectBanner.radius, 14, 0.6, "reconnect banner radius");
          if (!g.timeline.reconnectBanner.text.includes("连接已断开"))
            issues.push("reconnect banner copy missing");
        }
      }
      if (state.sessionName === "completed") {
        if (!g.timeline.fileCard) issues.push("completed file result card missing");
        const expectedStatus = state.kind === "reconnect" ? "正在同步" : "已完成";
        if (g.convHead.statusText && !g.convHead.statusText.includes(expectedStatus))
          issues.push(
            `desktop status expected ${expectedStatus}, got ${g.convHead.statusText}`,
          );
      }
    }

    if (state.kind === "menu") {
      if (state.interaction === "model-menu") {
        if (!g.dialogs.some((dialog) => dialog.label === "模型与思考"))
          issues.push("model picker dialog missing");
      } else if (g.menus.length === 0) {
        issues.push("dropdown menu missing");
      }
    }
    if (state.kind === "overlay") {
      if (!g.overlay) issues.push("drop overlay missing");
      else near(g.overlay.cardRadius, 14, 0.6, "drop card radius");
    }
    if (state.kind === "load-error") {
      if (!g.loadError) issues.push("session load error region missing");
      else {
        if (!g.loadError.text.includes("服务暂时不可用")) {
          issues.push("session load error copy missing stable message");
        }
        if (g.loadError.text.includes("fixture events failure")) {
          issues.push("session load error leaks raw server message");
        }
        if (!g.loadError.text.includes("重试加载")) {
          issues.push("session load error retry action missing");
        }
      }
      const statusText = desktop ? g.convHead.statusText : g.mobileTopbar.statusText;
      if (!statusText || !statusText.includes("加载失败")) {
        issues.push("session load error does not mark header as 加载失败");
      }
    }
  }
  return issues;
}

async function captureStateOnce(browser, state, cookies) {
  const { colorScheme } = resolveTheme(state.theme);
  const context = await browser.newContext({
    storageState: { cookies, origins: [] },
    viewport: state.viewport,
    deviceScaleFactor: 1,
    hasTouch: state.kind !== "regression" && (state.viewport.width < 768 || state.touch === true),
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme,
    reducedMotion: "reduce",
  });
  const pageErrors = [];
  try {
    await addDeterminism(context, state);
    await installRoutes(context, state);
    const page = await context.newPage();
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(`${SERVER_URL}${state.url}`, { waitUntil: "domcontentloaded" });
    try {
      await waitForReady(page, state);
    } catch (error) {
      if (process.env.LARNESS_STAGE3_DEBUG === "1") {
        const text = await page.locator("body").innerText().catch(() => "");
        console.error(
          `[debug] ${state.id} url=${page.url()} errors=${pageErrors.join(" | ")} text=${text.slice(0, 1200)}`,
        );
      }
      throw error;
    }
    if (
      state.page === "workspace" &&
      state.viewport.width >= 1280 &&
      state.nav?.resourceCollapsed !== true &&
      !["new-chat", "menu", "overlay"].includes(state.kind)
    ) {
      await page
        .locator('[data-project-resources] button[aria-label="打开文件 note.txt"]')
        .waitFor({ state: "visible", timeout: 15_000 })
        .catch(() => undefined);
    }
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => resolve(undefined));
        }),
    );
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(async () => {
      const urls = new Set();
      for (const element of document.querySelectorAll("*")) {
        const background = getComputedStyle(element).backgroundImage;
        const match = /url\("?([^")]+)"?\)/.exec(background);
        if (match?.[1]) urls.add(match[1]);
      }
      await Promise.all(
        Array.from(urls, (url) =>
          new Promise((resolve) => {
            const image = new Image();
            image.onload = () => resolve(undefined);
            image.onerror = () => resolve(undefined);
            image.src = url;
          }),
        ),
      );
    });
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)));
        }),
    );
    const geometry = await collectGeometry(page, state);
    const buffer = await page.screenshot({ animations: "disabled", caret: "hide" });
    if (pageErrors.length > 0) {
      throw new Error(`page errors: ${pageErrors.join("; ")}`);
    }
    return { buffer, geometry };
  } finally {
    await context.close();
  }
}

function gitBranch() {
  return gitOutput(["branch", "--show-current"]);
}

function redactRouteIds(url) {
  const [pathname, search = ""] = url.split("?");
  const params = new URLSearchParams(search);
  for (const key of ["connection", "project", "memory"]) {
    const value = params.get(key);
    if (value !== null && !["new", "missing", "missing_project"].includes(value)) {
      params.set(key, "<id>");
    }
  }
  const query = decodeURIComponent(params.toString()).replace(/=<id>/g, "=<id>");
  return query.length === 0 ? (pathname ?? "/") : `${pathname ?? "/"}?${query}`;
}

async function captureAll(browser, states, cookies) {
  const screenDir = path.join(RUN_DIR, "screens");
  rmSync(screenDir, { recursive: true, force: true });
  ensureDir(screenDir);
  const results = new Array(states.length);
  const failures = [];
  let cursor = 0;
  let done = 0;
  async function worker() {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= states.length) return;
      const state = states[index];
      try {
        const first = await captureStateOnce(browser, state, cookies);
        const second = await captureStateOnce(browser, state, cookies);
        const firstHash = sha256(first.buffer);
        const secondHash = sha256(second.buffer);
        const stable = firstHash === secondHash;
        if (!stable) {
          const mismatchDir = path.join(SCRATCH_DIR, "mismatch");
          ensureDir(mismatchDir);
          writeFileSync(path.join(mismatchDir, `${state.id}-a.png`), first.buffer);
          writeFileSync(path.join(mismatchDir, `${state.id}-b.png`), second.buffer);
          failures.push({
            state: state.id,
            reason: "hash mismatch between two captures",
            firstHash,
            secondHash,
          });
          results[index] = {
            id: state.id,
            state,
            stable: false,
            issues: ["hash mismatch between two captures"],
          };
        } else {
          writeFileSync(path.join(RUN_DIR, state.screenshot), first.buffer);
          const issues = validateStateGeometry(state, state.resolvedTheme, first.geometry);
          results[index] = {
            id: state.id,
            state,
            stable: true,
            firstHash,
            secondHash,
            bytes: first.buffer.length,
            geometry: first.geometry,
            issues,
          };
          if (issues.length > 0) failures.push({ state: state.id, reason: issues });
        }
      } catch (error) {
        const raw = String(error?.stack ?? error).replaceAll(ROOT, "<repo>");
        const reason = raw.split("\n").slice(0, 8).join("\n");
        failures.push({ state: state.id, reason });
        results[index] = { id: state.id, state, stable: false, issues: [reason] };
      }
      done += 1;
      if (done % 10 === 0 || done === states.length) {
        process.stdout.write(`[stage3] captured ${done}/${states.length} states\n`);
      }
    }
  }
  const workers = Array.from({ length: Math.max(1, CONCURRENCY) }, () => worker());
  await Promise.all(workers);
  return { results, failures };
}

function extractCssBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (match === null) throw new Error(`selector not found in tokens: ${selector}`);
  const values = {};
  for (const line of (match[1] ?? "").split(";")) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const name = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (name.startsWith("--ds-")) values[name] = value;
  }
  return values;
}

function parseColor(input) {
  const value = String(input).trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex !== null) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((char) => char + char).join("") : hex[1];
    return {
      r: Number.parseInt(digits.slice(0, 2), 16),
      g: Number.parseInt(digits.slice(2, 4), 16),
      b: Number.parseInt(digits.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (rgb !== null) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0, a: parts[3] ?? 1 };
  }
  const modern = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/.exec(
    value,
  );
  if (modern !== null) {
    return {
      r: Number(modern[1]) * 255,
      g: Number(modern[2]) * 255,
      b: Number(modern[3]) * 255,
      a: modern[4] === undefined ? 1 : Number(modern[4]),
    };
  }
  throw new Error(`unsupported color: ${value}`);
}

function composite(foreground, background) {
  const alpha = foreground.a ?? 1;
  return {
    r: foreground.r * alpha + background.r * (1 - alpha),
    g: foreground.g * alpha + background.g * (1 - alpha),
    b: foreground.b * alpha + background.b * (1 - alpha),
    a: 1,
  };
}

function luminance(rgb) {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function contrastRatio(foreground, background) {
  const base = parseColor(background);
  const fg = composite(parseColor(foreground), base);
  const l1 = luminance(fg);
  const l2 = luminance(base);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function buildContrastChecks() {
  const css = readFileSync(DESIGN_TOKENS_FILE, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const tokensByTheme = {
    light: extractCssBlock(css, ":root"),
    dark: extractCssBlock(css, ':root[data-theme="dark"]'),
  };
  const checks = [];
  const add = (theme, foregroundRole, backgroundRole, threshold, usageClass) => {
    const tokens = tokensByTheme[theme];
    const foreground = tokens[foregroundRole];
    const background = tokens[backgroundRole];
    if (foreground === undefined || background === undefined) {
      throw new Error(`missing token ${theme} ${foregroundRole}/${backgroundRole}`);
    }
    const ratio = contrastRatio(foreground, background);
    checks.push({
      theme,
      foregroundRole,
      backgroundRole,
      foreground,
      background,
      usageClass,
      threshold,
      ratio: Number(ratio.toFixed(3)),
      passed: ratio >= threshold,
    });
  };
  for (const theme of ["light", "dark"]) {
    const surfaces = [
      ["--ds-bg-content", "content"],
      ["--ds-bg-page", "page"],
      ["--ds-bg-secondary", "secondary (user bubble / chips)"],
      ["--ds-bg-selected", "selected"],
    ];
    for (const [backgroundRole, surfaceName] of surfaces) {
      for (const foregroundRole of [
        "--ds-text-primary",
        "--ds-text-secondary",
        "--ds-text-tertiary",
        "--ds-brand-text",
      ]) {
        add(theme, foregroundRole, backgroundRole, 4.5, `ordinary text on ${surfaceName}`);
      }
    }
    for (const backgroundRole of ["--ds-bg-content", "--ds-bg-page", "--ds-bg-secondary"]) {
      for (const foregroundRole of ["--ds-border-interactive", "--ds-focus-ring"]) {
        add(theme, foregroundRole, backgroundRole, 3, "identifying interactive/focus boundary");
      }
    }
    add(theme, "--ds-border-interactive-selected", "--ds-bg-selected", 3, "selected interactive boundary");
    add(theme, "--ds-action-primary-ink", "--ds-action-primary", 4.5, "primary action label");
    add(theme, "--ds-accent-ink", "--ds-accent", 4.5, "accent label");
    add(theme, "--ds-danger-ink", "--ds-danger", 4.5, "danger action label");
    add(theme, "--ds-danger", "--ds-danger-surface", 4.5, "danger text");
    add(theme, "--ds-danger", "--ds-bg-content", 4.5, "error text/icon on content");
    add(theme, "--ds-danger", "--ds-danger-soft", 4.5, "danger text on soft tag");
    add(theme, "--ds-warning", "--ds-warning-soft", 4.5, "warning text");
    add(theme, "--ds-warning", "--ds-bg-content", 4.5, "warning text/icon on content");
    add(theme, "--ds-success", "--ds-success-soft", 4.5, "success text on soft tag");
    add(theme, "--ds-success", "--ds-bg-content", 3, "status dot");
    add(theme, "--ds-text-disabled", "--ds-bg-content", 0, "disabled control (contrast exempt)");
    add(theme, "--ds-text-disabled", "--ds-bg-secondary", 0, "disabled control (contrast exempt)");
    add(theme, "--ds-divider", "--ds-bg-content", 0, "decorative divider (contrast exempt)");
    for (const tone of ["amber", "blue", "teal", "violet", "slate", "gray"]) {
      add(
        theme,
        `--ds-tone-${tone}-fg`,
        `--ds-tone-${tone}-bg`,
        3,
        `icon container glyph (${tone})`,
      );
    }
  }
  return checks;
}

async function writeEvidence(states, results, failures, options = { partial: false }) {
  const partial = options.partial === true;
  const manifestStates = results.map((entry) => {
    const state = entry.state;
    return {
      id: state.id,
      label: state.label,
      kind: state.kind,
      page: state.page,
      matrix: state.matrix,
      url: redactRouteIds(state.url),
      viewportName: state.viewportName,
      viewport: state.viewport,
      theme: state.theme,
      resolvedTheme: state.resolvedTheme,
      path: state.screenshot,
      sha256: entry.firstHash ?? null,
      stable: entry.stable ?? false,
      bytes: entry.bytes ?? null,
      safeArea: state.safeArea,
      collapsed: state.collapsed,
      interaction: state.interaction,
      expectDialog: state.expectDialog,
      simulation: state.simulation,
      passed: (entry.issues ?? []).length === 0 && entry.stable === true,
    };
  });
  const manifest = {
    schema: 1,
    kind: "stage3-visual-manifest",
    generatedAt: new Date().toISOString(),
    scriptVersion: SCRIPT_VERSION,
    branch: gitBranch(),
    commit: gitOutput(["rev-parse", "HEAD"]),
    partial,
    acceptanceScope: partial ? "partial" : "full",
    expectedStatesManifest: STAGE3_EXPECTED_MANIFEST_PATH,
    build: "production apps/web/dist served by isolated real-server e2e fixture",
    fixture:
      "temporary data dir + synthetic model catalog + real sessions seeded through local fake provider (question/approval/stop/failure/plan); deterministic host/metrics fixtures",
    freezePrototype: "docs/prototypes/ui-redesign/v3.2.1 (unmodified)",
    environment: {
      os: `${process.platform} ${process.platform === "darwin" ? process.getSystemVersion?.() ?? "" : ""}`.trim(),
      arch: process.arch,
      node: process.version,
      pnpm: runCommand("pnpm", ["--version"]).trim(),
      chromium: "Playwright bundled Chromium",
      playwright: runCommand("pnpm", ["exec", "playwright", "--version"]).trim(),
      locale: "zh-CN",
      timezone: "Asia/Shanghai",
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
      fixedTime: new Date(FIXED_TIME).toISOString(),
      regressionFixedTime: new Date(STAGE2_FIXED_TIME).toISOString(),
      themeEmulation:
        "light/dark via localStorage larness.theme; system-* stores system and sets prefers-color-scheme",
      fonts: "system fonts (Playwright Chromium on macOS); document.fonts.ready awaited",
    },
    matrices: {
      formalViewports: FORMAL_VIEWPORTS,
      themes: ["light", "dark", "system-light", "system-dark"],
      stateKinds: [
        "new-chat (9 viewports × light/dark)",
        "conversation completed/results (9 viewports × light/dark)",
        "pending approval",
        "pending question",
        "stopped",
        "error/retry settle notice",
        "long text + plan",
        "process expanded",
        "reconnect banner",
        "model / policy / project menus",
        "mobile drawer",
        "drop overlay",
        "system theme",
        "landscape 844x390",
        "short/keyboard 390x420 & 320x320",
        "200% zoom equivalent 720x450",
        "safe area top47/bottom34/left24/right24",
        "collapsed 64px rail",
        "previous-stage 155 regression samples",
      ],
    },
    states: manifestStates,
    failures,
    conclusion: partial
      ? failures.length === 0
        ? "partial-pass"
        : "partial-failed"
      : failures.length === 0
        ? "stable"
        : "failed",
  };

  const contrastChecks = buildContrastChecks();
  const contrastFailures = contrastChecks.filter((item) => !item.passed);
  const reportStates = results.map((entry) => ({
    id: entry.id,
    matrix: entry.state.matrix,
    kind: entry.state.kind,
    label: entry.state.label,
    viewportName: entry.state.viewportName,
    viewport: entry.state.viewport,
    theme: entry.state.theme,
    resolvedTheme: entry.state.resolvedTheme,
    path: entry.state.screenshot,
    sha256: entry.firstHash ?? null,
    stable: entry.stable ?? false,
    status: entry.stable && (entry.issues ?? []).length === 0 ? "pass" : "fail",
    issues: entry.issues ?? [],
    geometry: entry.geometry
      ? {
          document: entry.geometry.document,
          theme: entry.geometry.theme,
          tokens: entry.geometry.tokens,
          safeArea: entry.geometry.safeArea,
          workspace: entry.geometry.workspace,
          sidebar: entry.geometry.sidebar,
          panel: entry.geometry.panel,
          mobileTopbar: entry.geometry.mobileTopbar,
          drawer: entry.geometry.drawer,
          convHead: entry.geometry.convHead,
          heroTitle: entry.geometry.heroTitle,
          dock: entry.geometry.dock,
          composer: entry.geometry.composer,
          timeline: entry.geometry.timeline,
          menus: entry.geometry.menus,
          dialogs: entry.geometry.dialogs,
          overlay: entry.geometry.overlay,
          textChecks: entry.geometry.textChecks,
        }
      : null,
  }));
  const stateFailures = reportStates.filter((item) => item.status !== "pass");
  const geometryReport = {
    schema: 1,
    kind: "stage3-geometry-contrast-report",
    generatedAt: new Date().toISOString(),
    sourceManifest: partial
      ? `${STAGE3_PARTIAL_EVIDENCE_DIR}/manifest.json`
      : `${STAGE3_FULL_EVIDENCE_DIR}/manifest.json`,
    partial,
    acceptanceScope: manifest.acceptanceScope,
    commit: manifest.commit,
    branch: manifest.branch,
    environment: manifest.environment,
    summary: {
      states: reportStates.length,
      stable: reportStates.filter((item) => item.stable).length,
      stateFailures: stateFailures.length,
      contrastChecks: contrastChecks.length,
      contrastFailures: contrastFailures.length,
    },
    geometryRules: {
      document: "scrollWidth <= clientWidth + 1 (document and body); expected text checks pass",
      theme: "html[data-theme] and computed color-scheme match resolved theme; larness.theme matches stored setting",
      shell:
        "desktop >=768: 272px sidebar (64px collapsed rail), 24px rounded panel; mobile <768: 0 radius, 52px + safe-top topbar, 44px menu/capsule buttons",
      drawer:
        "mobile drawer width min(318px, viewport-44px), radius 26px, 8px safe-area inset, 44px close and rows",
      newChat:
        "dock data-placement=center; hero 32/40/600 desktop & 28/36/600 mobile; Composer radius 24/22, height 104±6/102±6, padding 16 12 12 16 / 14 12 8 14, toolbar 36/44, action 36/44 with 34/36 visible circle, mobile chip 44px",
      conversation:
        "dock bottom; desktop header 54px, title 15.5/20/600; user bubble uses --ds-bg-secondary radius 20/20/7/20 padding 11px 15px; assistant body transparent with 0 border; status from real timeline",
      pending:
        "card radius 18px/padding 16, pending zone inside the timeline thread; primary action >=38 desktop / >=44 mobile; question options >=52px radius 13px",
      process: "expanded process detail max-height <= min(50dvh, 420px)",
      settle: "failed settle notice data-tone=danger; stopped notice data-tone=neutral",
      reconnect: "reconnect banner min-height >=52px, radius 14px, real copy",
      dropOverlay: "drop card radius 14px",
      contrast: "same alpha-composited WCAG ratio formula and thresholds as DS-2 / stage 2",
    },
    contrast: {
      method:
        "WCAG relative luminance with alpha foreground composited over opaque surface background; thresholds by usage class; no rounding",
      exemptClasses: [
        "disabled controls (threshold 0, token readability recorded)",
        "decorative divider (threshold 0)",
      ],
      checks: contrastChecks,
      failures: contrastFailures,
    },
    states: reportStates,
    failures: stateFailures,
    conclusion:
      stateFailures.length === 0 && contrastFailures.length === 0
        ? partial
          ? "partial-pass"
          : "passed"
        : partial
          ? "partial-failed"
          : "failed",
  };
  const manifestPath = path.join(RUN_DIR, "manifest.json");
  const geometryPath = path.join(RUN_DIR, "geometry-contrast-report.json");
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(geometryPath, `${JSON.stringify(geometryReport, null, 2)}\n`);
  formatEvidenceJson(manifestPath);
  formatEvidenceJson(geometryPath);
  return { manifest, geometryReport };
}

function buildPrototypeComparisons() {
  const pairs = [
    {
      id: "desktop-new-chat-1440x900-light",
      proto: "v321-d-home-1440x900.png",
      current: "mx-new-chat-1440x900-light.png",
      scope: "desktop new chat: 272 sidebar, 24px panel, centered title 32/40/600, Composer 24px/104px",
    },
    {
      id: "mobile-new-chat-390x844-light",
      proto: "v321-m-home-mobile-390x844.png",
      current: "mx-new-chat-390x844-light.png",
      scope: "mobile new chat: 52px topbar, centered title 28/36, project chip, 22px/102px Composer",
    },
    {
      id: "mobile-question-390x844-light",
      proto: "v321-m-chat-question-390x844.png",
      current: "pending-question-390x844-light.png",
      scope: "mobile pending question: topbar status, plan/style, 18px card, option list, primary actions",
    },
    {
      id: "mobile-completed-390x844-light",
      proto: "v321-m-chat-completed-390x844.png",
      current: "mx-conversation-390x844-light.png",
      scope: "mobile completed conversation: plain assistant markdown, user bubble, result card, Composer",
    },
    {
      id: "mobile-stopped-390x844-light",
      proto: "v321-m-chat-stopped-question-390x844.png",
      current: "stopped-390x844-light.png",
      scope: "mobile stopped conversation: neutral settle notice, no running residue, status 已停止",
    },
    {
      id: "desktop-collab-1024x768-light",
      proto: "v321-d-collab-1024x768.png",
      current: "mx-conversation-1024x768-light.png",
      scope: "desktop 1024 conversation: 272 sidebar (resource panel hidden <1280), 54px header, docked Composer",
    },
    {
      id: "desktop-collab-rail-1024x768-light",
      proto: "v321-d-collab-1024x768.png",
      current: "rail-conversation-1024x768-light.png",
      scope: "desktop 1024 collapsed 64px rail same-state comparison with frozen collab prototype",
    },
  ];
  return pairs.map((pair) => ({
    ...pair,
    output: `prototype-side-by-side/${pair.id}.png`,
  }));
}

function composePrototypeSideBySide() {
  const allPairs = buildPrototypeComparisons();
  const missing = [];
  const pairs = allPairs.filter((pair) => {
    const current = path.join(SCREEN_DIR, pair.current);
    const proto = path.join(PROTOTYPE_DIR, pair.proto);
    if (!existsSync(current)) missing.push(`current:${pair.current}`);
    if (!existsSync(proto)) missing.push(`prototype:${pair.proto}`);
    return existsSync(current) && existsSync(proto);
  });
  if (missing.length > 0) {
    const comparisonManifest = {
      schema: 1,
      kind: "stage3-prototype-side-by-side",
      generatedAt: new Date().toISOString(),
      expectedPairs: allPairs.length,
      composed: 0,
      complete: false,
      missing,
      pairs: [],
      conclusion: "failed",
      recovery:
        "Ensure the production build captured every expected state and docs/prototypes/ui-redesign/v3.2.1/screenshots is intact; rerun a complete capture (not --only/--skip-composite).",
    };
    const comparisonPath = path.join(EVIDENCE_DIR, "prototype-comparison.json");
    writeFileSync(comparisonPath, `${JSON.stringify(comparisonManifest, null, 2)}\n`);
    formatEvidenceJson(comparisonPath);
    return comparisonManifest;
  }
  rmSync(SIDE_BY_SIDE_DIR, { recursive: true, force: true });
  ensureDir(SIDE_BY_SIDE_DIR);
  const scratchScript = path.join(SCRATCH_DIR, "compose-prototypes.py");
  const pairsJson = path.join(SCRATCH_DIR, "prototype-pairs.json");
  writeFileSync(pairsJson, JSON.stringify(pairs, null, 2));
  writeFileSync(
    scratchScript,
    `import json, sys
from PIL import Image, ImageDraw
pairs = json.load(open(sys.argv[1], encoding="utf8"))
proto_dir = sys.argv[2]
screen_dir = sys.argv[3]
out_dir = sys.argv[4]
for pair in pairs:
    left = Image.open(f"{proto_dir}/{pair['proto']}").convert("RGB")
    right = Image.open(f"{screen_dir}/{pair['current']}").convert("RGB")
    width = left.width + right.width + 24
    height = max(left.height, right.height) + 28
    canvas = Image.new("RGB", (width, height), (241, 243, 246))
    canvas.paste(left, (0, 28))
    canvas.paste(right, (left.width + 24, 28))
    draw = ImageDraw.Draw(canvas)
    draw.text((8, 8), "frozen prototype v3.2.1", fill=(50, 55, 64))
    draw.text((left.width + 32, 8), "current production build", fill=(50, 55, 64))
    canvas.save(f"{out_dir}/{pair['id']}.png", optimize=True)
print(len(pairs))
`,
  );
  const output = runCommand("python3", [
    scratchScript,
    pairsJson,
    PROTOTYPE_DIR,
    SCREEN_DIR,
    SIDE_BY_SIDE_DIR,
  ]);
  const comparisonManifest = {
    schema: 1,
    kind: "stage3-prototype-side-by-side",
    generatedAt: new Date().toISOString(),
    note: "Left: frozen docs/prototypes/ui-redesign/v3.2.1 screenshots (unmodified). Right: captured production build.",
    pairs: pairs.map((pair) => ({
      ...pair,
      currentPath: path.posix.join("screens", pair.current),
      protoSource: `docs/prototypes/ui-redesign/v3.2.1/screenshots/${pair.proto}`,
      widthGapPx: 24,
      labelHeightPx: 28,
    })),
    expectedPairs: allPairs.length,
    composed: Number(output.trim().split("\n").filter(Boolean).at(-1) ?? 0),
    complete: pairs.length === allPairs.length,
    missing: [],
    conclusion: pairs.length === allPairs.length ? "passed" : "failed",
    recovery: "Rerun a complete production capture with intact frozen prototype files.",
  };
  const comparisonPath = path.join(EVIDENCE_DIR, "prototype-comparison.json");
  writeFileSync(comparisonPath, `${JSON.stringify(comparisonManifest, null, 2)}\n`);
  formatEvidenceJson(comparisonPath);
  return comparisonManifest;
}

const REGRESSION_IDS = [
  "mx-settings-home-1440x900-light",
  "mx-settings-home-390x844-dark",
  "mx-appearance-390x844-light",
  "mx-models-list-1440x900-light",
  "mx-memory-list-390x844-light",
  "mx-models-list-390x844-dark",
  "mx-about-390x844-light",
  "mx-web-search-1440x900-light",
];

function compareRegressionSamples() {
  const baselineManifestPath = path.join(STAGE2_BASELINE_DIR, "manifest.json");
  const baselineIssues = [];
  if (!existsSync(baselineManifestPath)) {
    baselineIssues.push(`missing baseline manifest: ${baselineManifestPath}`);
  } else {
    try {
      const manifest = JSON.parse(readFileSync(baselineManifestPath, "utf8"));
      const validation = validateBaselineManifest(STAGE2_BASELINE_DIR, manifest);
      baselineIssues.push(...validation.errors);
      const manifestIds = new Set((manifest.files ?? []).map((entry) => entry.id));
      for (const id of REGRESSION_IDS) {
        if (!manifestIds.has(id)) baselineIssues.push(`baseline manifest missing sample: ${id}`);
      }
      for (const id of manifestIds) {
        if (!REGRESSION_IDS.includes(id)) {
          baselineIssues.push(`unexpected baseline manifest sample: ${id}`);
        }
      }
    } catch (error) {
      baselineIssues.push(`invalid baseline manifest: ${String(error)}`);
    }
  }
  const missingBaseline = findMissingFiles(REGRESSION_IDS, STAGE2_BASELINE_DIR);
  const missingCurrent = findMissingFiles(REGRESSION_IDS, SCREEN_DIR);
  for (const id of missingBaseline) baselineIssues.push(`missing baseline sample: ${id}`);
  for (const id of missingCurrent) baselineIssues.push(`missing current sample: ${id}`);
  if (baselineIssues.length > 0) {
    const failedReport = {
      schema: 1,
      kind: "stage3-previous-stage-regression",
      generatedAt: new Date().toISOString(),
      baseline:
        "specs/156-web-conversation-workspace/baselines/stage2-155 (curated stage-2 review-d archive)",
      complete: false,
      missingBaseline,
      missingCurrent,
      errors: baselineIssues,
      conclusion: "failed",
      recovery:
        "Restore the eight tracked PNGs and manifest under specs/156-web-conversation-workspace/baselines/stage2-155 (see README.md; rebuild from clean stage-2 git history if needed) or rerun a complete capture without --only.",
      samples: [],
      summary: { samples: REGRESSION_IDS.length, passed: 0, failed: REGRESSION_IDS.length },
    };
    const failedPath = path.join(EVIDENCE_DIR, "regression.json");
    writeFileSync(failedPath, `${JSON.stringify(failedReport, null, 2)}\n`);
    formatEvidenceJson(failedPath);
    return failedReport;
  }
  const entries = REGRESSION_IDS.map((id) => ({
    id,
    current: path.join(SCREEN_DIR, `${id}.png`),
    baseline: path.join(STAGE2_BASELINE_DIR, `${id}.png`),
  }));
  const scratchScript = path.join(SCRATCH_DIR, "compare-regression.py");
  const entriesJson = path.join(SCRATCH_DIR, "regression-entries.json");
  writeFileSync(entriesJson, JSON.stringify(entries, null, 2));
  writeFileSync(
    scratchScript,
    `import json, sys
from PIL import Image, ImageChops
entries = json.load(open(sys.argv[1], encoding="utf8"))
results = []
for entry in entries:
    current = Image.open(entry["current"]).convert("RGB")
    baseline = Image.open(entry["baseline"]).convert("RGB")
    sameSize = current.size == baseline.size
    diffPixels = None
    bbox = None
    if sameSize:
        diff = ImageChops.difference(current, baseline)
        bbox = diff.getbbox()
        if bbox is None:
            diffPixels = 0
        else:
            gray = diff.convert("L")
            diffPixels = sum(1 for value in gray.getdata() if value != 0)
    results.append({
        "id": entry["id"],
        "baselinePath": "specs/156-web-conversation-workspace/baselines/stage2-155/" + entry["id"] + ".png",
        "currentPath": ".artifacts/visual/156/screens/" + entry["id"] + ".png",
        "baselineSize": list(baseline.size),
        "currentSize": list(current.size),
        "sameSize": sameSize,
        "diffPixels": diffPixels,
        "diffBbox": list(bbox) if bbox else None,
        "passed": sameSize and diffPixels == 0,
    })
json.dump(results, open(sys.argv[2], "w", encoding="utf8"))
print(len(results))
`,
  );
  const resultsJson = path.join(SCRATCH_DIR, "regression-results.json");
  runCommand("python3", [scratchScript, entriesJson, resultsJson]);
  const results = JSON.parse(readFileSync(resultsJson, "utf8"));
  const report = {
    schema: 1,
    kind: "stage3-previous-stage-regression",
    generatedAt: new Date().toISOString(),
    baseline:
      "specs/156-web-conversation-workspace/baselines/stage2-155 (curated 155 review-d archive; manifest + hashes checked)",
    sourceManifestCommit: "ddd1801a2437f677e7e11a3e02f931ddf3dddeaf",
    baselineFiles: REGRESSION_IDS.map((id) => ({
      id,
      sha256: sha256File(path.join(STAGE2_BASELINE_DIR, `${id}.png`)),
    })),
    method: "same fixture/routes/selectors/fixed time as stage 2; pixel-by-pixel RGB comparison with Pillow; 0 differing pixels required",
    complete: results.length === REGRESSION_IDS.length,
    samples: results,
    summary: {
      samples: results.length,
      passed: results.filter((entry) => entry.passed).length,
      failed: results.filter((entry) => !entry.passed).length,
    },
    conclusion:
      results.length === REGRESSION_IDS.length && results.every((entry) => entry.passed)
        ? "passed"
        : "failed",
  };
  const reportPath = path.join(EVIDENCE_DIR, "regression.json");
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  formatEvidenceJson(reportPath);
  return report;
}

function scanEvidenceSecrets(options = {}) {
  const scope = evidenceScope({
    partial: options.partial === true,
    evidenceDir: path.relative(ROOT, EVIDENCE_DIR),
    partialDir: path.relative(ROOT, PARTIAL_DIR),
  });
  const evidenceRoot = path.join(ROOT, scope.runDir);
  const reportFile = path.join(ROOT, scope.secretScanPath);
  const patterns = [
    { name: "api-key-like", regex: /sk-[A-Za-z0-9_-]{8,}/g },
    { name: "bearer-token", regex: /Bearer\s+[A-Za-z0-9._-]{8,}/gi },
    { name: "csrf-token-key", regex: /csrfToken/gi },
    { name: "poll-token", regex: /pollToken/gi },
    { name: "client-session-id", regex: /clientSessionId/g },
    { name: "secret-ref", regex: /secretRef/g },
    { name: "cookie-value", regex: /(?:Set-Cookie|larness_session=)[^\s"]+/gi },
    { name: "local-user-path", regex: /\/Users\/[A-Za-z0-9._-]+/g },
    { name: "private-temp-path", regex: /\/private\/var\/folders\/[^\s"`]+/g },
  ];
  const textExtensions = new Set([".json", ".md", ".txt"]);
  const hits = [];
  let scannedText = 0;
  let scannedPng = 0;
  const scanOneFile = (full, rel) => {
    const extension = path.extname(full);
    if (textExtensions.has(extension)) {
      scannedText += 1;
      const content = readFileSync(full, "utf8");
      for (const pattern of patterns) {
        pattern.regex.lastIndex = 0;
        let match = pattern.regex.exec(content);
        while (match !== null) {
          hits.push({
            file: rel,
            pattern: pattern.name,
            matchedLength: match[0].length,
          });
          match = pattern.regex.exec(content);
        }
      }
    } else if (extension === ".png") {
      scannedPng += 1;
    }
  };
  const scanRootDirs = ["screens", "prototype-side-by-side"].filter((name) =>
    existsSync(path.join(evidenceRoot, name)),
  );
  if (existsSync(evidenceRoot)) {
    for (const entry of readdirSync(evidenceRoot, { withFileTypes: true })) {
      if (!entry.isFile() || !textExtensions.has(path.extname(entry.name))) continue;
      const full = path.join(evidenceRoot, entry.name);
      if (full === reportFile) continue;
      scanOneFile(full, entry.name);
    }
    const walk = (dir) => {
      if (!existsSync(dir)) return;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (textExtensions.has(path.extname(entry.name)) || path.extname(entry.name) === ".png") {
          scanOneFile(full, path.relative(evidenceRoot, full));
        }
      }
    };
    for (const name of scanRootDirs) walk(path.join(evidenceRoot, name));
  }

  const metadataScript = path.join(SCRATCH_DIR, "scan-png-metadata.py");
  const metadataJson = path.join(SCRATCH_DIR, "png-metadata.json");
  writeFileSync(
    metadataScript,
    `import json, os, sys
from PIL import Image
root = sys.argv[1]
out = {}
allowed = set(part for part in sys.argv[3].split(",") if part)
for base, _dirs, files in os.walk(root):
    for name in sorted(files):
        if not name.lower().endswith(".png"):
            continue
        path = os.path.join(base, name)
        rel = os.path.relpath(path, root)
        if allowed and rel.split(os.sep)[0] not in allowed:
            continue
        try:
            image = Image.open(path)
            info = {}
            for key, value in image.info.items():
                if isinstance(value, bytes):
                    value = value.decode("utf8", "replace")
                elif not isinstance(value, (str, int, float, bool, type(None))):
                    value = str(value)
                info[key] = value
            exif = image.getexif()
            if exif:
                info["exif"] = {str(key): str(value) for key, value in exif.items()}
            out[rel] = info
        except Exception as error:
            out[rel] = {"error": str(error)}
json.dump(out, open(sys.argv[2], "w", encoding="utf8"), ensure_ascii=False)
`,
  );
  if (scannedPng > 0) {
    runCommand("python3", [
      metadataScript,
      evidenceRoot,
      metadataJson,
      scanRootDirs.join(","),
    ]);
    const metadata = JSON.parse(readFileSync(metadataJson, "utf8"));
    for (const [file, info] of Object.entries(metadata)) {
      const text = JSON.stringify(info);
      for (const pattern of patterns) {
        pattern.regex.lastIndex = 0;
        let match = pattern.regex.exec(text);
        while (match !== null) {
          hits.push({
            file,
            pattern: pattern.name,
            matchedLength: match[0].length,
          });
          match = pattern.regex.exec(text);
        }
      }
    }
  }
  const report = {
    schema: 1,
    kind: "stage3-secret-scan",
    generatedAt: new Date().toISOString(),
    method:
      "text scan (.json/.md/.txt) + PNG metadata scan (Pillow info/EXIF, no pixel OCR); no seeded API keys, CSRF, cookie, poll token, secretRef or local absolute path allowed",
    scannedTextFiles: scannedText,
    scannedPngs: scannedPng,
    patterns: patterns.map((pattern) => pattern.name),
    hits,
    conclusion: hits.length === 0 ? "passed" : "failed",
  };
  const scanPath = reportFile;
  ensureDir(evidenceRoot);
  writeFileSync(scanPath, `${JSON.stringify(report, null, 2)}\n`);
  formatEvidenceJson(scanPath);
  return report;
}

function assertOutputsIgnored() {
  const probePaths = [
    ".artifacts/visual/156/screens/probe.png",
    ".artifacts/visual/156/manifest.json",
    ".artifacts/visual/156-partial/manifest.json",
    "test-results/visual-stage3/probe",
  ];
  for (const probe of probePaths) {
    const result = spawnSync("git", ["check-ignore", "-q", probe], {
      cwd: ROOT,
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(
        `visual gate output path is not ignored by Git: ${probe}. Update .gitignore or the output path; do not commit batch evidence.`,
      );
    }
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return;
  assertOutputsIgnored();
  const partial = options.only !== null || options.skipComposite;
  RUN_DIR = partial ? PARTIAL_DIR : EVIDENCE_DIR;
  if (options.scanOnly) {
    ensureDir(RUN_DIR);
    ensureDir(SCRATCH_DIR);
    const secretScan = scanEvidenceSecrets({ partial });
    console.log(
      `[stage3] secret scan text=${secretScan.scannedTextFiles} png=${secretScan.scannedPngs} hits=${secretScan.hits.length}`,
    );
    if (secretScan.hits.length > 0) process.exitCode = 1;
    return;
  }
  if (!options.skipBuild) {
    console.log("[stage3] building production web bundle");
    runCommand("pnpm", ["--filter", "@larness/web", "build"]);
  }
  ensureDir(EVIDENCE_DIR);
  ensureDir(RUN_DIR);
  ensureDir(SCRATCH_DIR);
  if (!existsSync(path.join(ROOT, "apps/web/dist/index.html"))) {
    throw new Error("apps/web/dist missing; run without --skip-build");
  }

  const server = await startE2eServer();
  let fixtureRoot = null;
  let browser = null;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ["--disable-gpu", "--disable-partial-raster", "--force-color-profile=srgb"],
    });
    console.log("[stage3] registering passkey and seeding isolated conversation fixture");
    const auth = await bootstrapAuthenticatedContext(browser);
    let fixture;
    try {
      fixture = await seedFixture(auth.page);
      fixtureRoot = fixture.fixtureRoot;
    } finally {
      await auth.context.close();
    }
    FIXED_TIME = Math.floor(Date.now() / 1000) * 1000;
    const allStates = buildStates(fixture);
    if (options.list) {
      for (const state of allStates) console.log(`${state.id} ${state.viewportName} ${state.theme}`);
      return;
    }
    if (!partial) {
      if (!existsSync(EXPECTED_STATES_FILE)) {
        throw new Error(
          `expected visual state manifest missing: ${EXPECTED_STATES_FILE}. Restore the tracked file; do not derive expected ids from current output.`,
        );
      }
      const expectedManifest = JSON.parse(readFileSync(EXPECTED_STATES_FILE, "utf8"));
      const expectedCheck = validateExpectedManifest(
        expectedManifest,
        allStates.map((state) => state.id),
      );
      const idSetCheck = validateStateIdSet(
        allStates.map((state) => state.id),
        expectedManifest.ids ?? [],
      );
      const errors = [...expectedCheck.errors, ...idSetCheck.errors];
      if (errors.length > 0) {
        throw new Error(
          `visual state set failed completeness gate:\n${errors.join("\n")}\n${matrixChangeRecovery(STAGE3_EXPECTED_MANIFEST_PATH)}`,
        );
      }
    } else {
      console.log(
        `[stage3] PARTIAL acceptance run (${options.only !== null ? `--only ${options.only}` : "--skip-composite"}): this is not a complete acceptance result and will not claim a full pass`,
      );
    }
    let states = allStates;
    if (options.only !== null) {
      states = states.filter((state) => state.id.includes(options.only));
      if (states.length === 0) throw new Error(`no states matched --only ${options.only}`);
    }
    rmSync(path.join(SCRATCH_DIR, "mismatch"), { recursive: true, force: true });
    console.log(`[stage3] capturing ${states.length} states (two hash passes each)`);
    const { results, failures } = await captureAll(browser, states, auth.cookies);
    const { manifest, geometryReport } = await writeEvidence(states, results, failures, {
      partial,
    });
    const comparison = partial ? null : composePrototypeSideBySide();
    if (comparison !== null && comparison.complete !== true) {
      failures.push({
        state: "prototype-comparison",
        reason: `missing prototype/current pairs: ${comparison.missing?.join(", ") ?? "unknown"}`,
      });
    }
    const regression = partial ? null : compareRegressionSamples();
    if (regression !== null && regression.conclusion !== "passed") {
      failures.push({
        state: "previous-stage-regression",
        reason:
          regression.errors ??
          regression.samples
            .filter((entry) => !entry.passed)
            .map((entry) => `${entry.id}: diffPixels=${entry.diffPixels}`),
      });
    }
    const secretScan = scanEvidenceSecrets({ partial });
    const conclusion = acceptanceConclusion({
      partial,
      failures: failures.length,
      contrastFailures: geometryReport.summary.contrastFailures,
      secretHits: secretScan.hits.length,
      prototypeComplete: comparison?.complete === true,
      regressionComplete: regression?.conclusion === "passed",
    });
    console.log(
      `[stage3] ${partial ? "PARTIAL" : "FULL"} acceptance conclusion=${conclusion} states=${states.length} failed=${failures.length} contrastFailures=${geometryReport.summary.contrastFailures} prototypePairs=${comparison?.composed ?? 0}/${comparison?.expectedPairs ?? 0} regression=${regression?.summary.passed ?? 0}/${regression?.summary.samples ?? 0} secretHits=${secretScan.hits.length}`,
    );
    console.log(`[stage3] commit=${manifest.commit} branch=${manifest.branch}`);
    if (partial) {
      console.log(
        `[stage3] PARTIAL result written under ${STAGE3_PARTIAL_EVIDENCE_DIR}; it must not be reported as a complete acceptance pass`,
      );
    }
    if (
      failures.length > 0 ||
      geometryReport.summary.contrastFailures > 0 ||
      secretScan.hits.length > 0 ||
      (!partial && (comparison?.complete !== true || regression?.conclusion !== "passed"))
    ) {
      console.error(JSON.stringify(failures.slice(0, 12), null, 2));
      process.exitCode = 1;
    }
  } finally {
    await browser?.close().catch(() => undefined);
    await server.close();
    if (fixtureRoot !== null) rmSync(fixtureRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
