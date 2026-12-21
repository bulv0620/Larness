#!/usr/bin/env node
/**
 * Stage 2 (155) visual acceptance harness.
 *
 * Runs the production web build against the isolated real-server e2e fixture
 * (temporary data directory, synthetic credentials/search service/catalog),
 * captures the viewport × theme × state matrix twice, and writes:
 *   .artifacts/visual/155/review-d/screens/<id>.png
 *   .artifacts/visual/155/review-d/manifest.json
 *   .artifacts/visual/155/review-d/geometry-contrast-report.json
 *   .artifacts/visual/155/review-d/prototype-side-by-side/*
 *   .artifacts/visual/155/review-d/secret-scan.json
 *
 * Only `/api/system/host` and `/api/system/metrics` are replaced with safe
 * deterministic fixtures (no machine hostname/live metrics in evidence). A few
 * states intercept a read endpoint to present the real empty/loading/error UI.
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

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EVIDENCE_DIR = path.join(ROOT, ".artifacts/visual/155/review-d");
const SCREEN_DIR = path.join(EVIDENCE_DIR, "screens");
const SIDE_BY_SIDE_DIR = path.join(EVIDENCE_DIR, "prototype-side-by-side");
const SCRATCH_DIR = path.join(ROOT, "test-results/visual-stage2");
const PROTOTYPE_DIR = path.join(ROOT, "docs/prototypes/ui-redesign/v3.2.1/screenshots");
const DESIGN_TOKENS_FILE = path.join(ROOT, "apps/web/src/styles/design-tokens.css");
const SCRIPT_VERSION = "1.0.0-stage2";
const FIXED_TIME = Date.UTC(2026, 11, 20, 10, 0, 0);
const PORT = Number(process.env.LARNESS_STAGE2_PORT ?? 3220);
const PREVIEW_PORT = Number(process.env.LARNESS_STAGE2_PREVIEW_PORT ?? 3221);
const SERVER_URL = `http://localhost:${PORT}`;
const CONCURRENCY = Number(process.env.LARNESS_STAGE2_CONCURRENCY ?? 3);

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
  "844x390": { width: 844, height: 390 },
  "899x900": { width: 899, height: 900 },
  "900x900": { width: 900, height: 900 },
  "1131x900": { width: 1131, height: 900 },
  "1132x900": { width: 1132, height: 900 },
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
  sampledAt: FIXED_TIME,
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
        "Usage: node scripts/visual-stage2.mjs [--skip-build] [--only <id-substring>] [--list] [--skip-composite] [--scan-only]",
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

async function seedFixture(page) {
  const fixtureRoot = mkdtempSync(path.join(tmpdir(), "larness-stage2-"));
  const projectDir = path.join(fixtureRoot, "project");
  const disabledDir = path.join(fixtureRoot, "disabled");
  mkdirSync(projectDir, { recursive: true });
  mkdirSync(disabledDir, { recursive: true });
  writeFileSync(path.join(projectDir, "note.txt"), "stage2 fixture\n");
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
    apiKey: "sk-fixture-stage2-second",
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
    apiKey: "sk-fixture-stage2-search-main",
  });
  await apiOk(page, "/api/web-search/connections", "POST", {
    provider: "glm",
    region: "cn",
    label: "GLM 搜索备用",
    apiKey: "sk-fixture-stage2-search-glm",
  });
  await apiOk(page, "/api/web-search/settings", "PUT", {
    activeConnectionId: searchMain.id,
    maxResults: 8,
    maxSearchesPerTurn: 3,
    maxFetchesPerTurn: 2,
  });

  return {
    fixtureRoot,
    e2eCredentialId: e2eCredential.id,
    secondCredentialId: secondCredential.id,
    projectId: project.id,
    disabledProjectId: disabledProject.id,
    projectMemoryId: projectMemory.id,
    longMemoryId: longMemory.id,
    longMemoryTitle,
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
  const modelsUrl = "/?view=settings&section=models";
  const connectionUrl = `${modelsUrl}&connection=${fixture.e2eCredentialId}`;
  const secondConnectionUrl = `${modelsUrl}&connection=${fixture.secondCredentialId}`;
  const addConnectionUrl = `${modelsUrl}&connection=new`;
  const webSearchUrl = "/?view=settings&section=web-search";
  const memoryListUrl = `/?view=settings&section=memory&scope=project&project=${fixture.projectId}`;
  const memoryDetailUrl = `${memoryListUrl}&memory=${fixture.projectMemoryId}`;
  const disabledMemoryUrl = `/?view=settings&section=memory&scope=project&project=${fixture.disabledProjectId}`;
  const globalMemoryUrl = "/?view=settings&section=memory&scope=global";
  const globalMemoryDetailUrl = `${globalMemoryUrl}&memory=${fixture.longMemoryId}`;

  const make = ({
    id,
    label,
    page,
    url,
    viewportName,
    viewport = VIEWPORTS[viewportName],
    theme,
    matrix = "states",
    selector,
    readyTexts = [],
    readySelector = null,
    readyValue = null,
    interaction = null,
    overrides = [],
    safeArea = false,
    keyboard = false,
    expectDialog = null,
    expectTexts = [],
    headingPage = null,
    simulation = null,
  }) => {
    const resolved = resolveTheme(theme);
    const mobile = viewport.width < 900;
    const responsiveKind = mobile ? "sheet" : "dialog";
    let normalizedDialog = expectDialog;
    if (normalizedDialog !== null) {
      if (normalizedDialog.kind === "responsive") {
        normalizedDialog = { ...normalizedDialog, kind: responsiveKind };
      }
      if (normalizedDialog.kind === "sheet") {
        normalizedDialog = { ...normalizedDialog, kind: viewport.width >= 900 ? "dialog" : "sheet" };
      }
    }
    return {
      id,
      label,
      page,
      headingPage,
      url,
      viewportName,
      viewport,
      theme,
      resolvedTheme: resolved.resolved,
      matrix,
      selector,
      readyTexts,
      readySelector,
      readyValue,
      interaction,
      overrides,
      safeArea,
      keyboard,
      expectDialog: normalizedDialog,
      expectTexts,
      simulation,
      screenshot: path.posix.join("screens", `${id}.png`),
    };
  };

  const matrixPages = [
    {
      key: "settings-home",
      page: "settings-home",
      label: "设置首页",
      url: "/?view=settings",
      selector: '[data-testid="settings-root"]',
      readyTexts: ["2 个连接", "已配置"],
    },
    {
      key: "appearance",
      page: "appearance",
      label: "外观",
      url: "/?view=settings&section=appearance",
      selector: '[data-testid="settings-root"]',
      readySelector: '[role="radiogroup"]',
    },
    {
      key: "models-list",
      page: "models-list",
      label: "模型与凭据列表",
      url: modelsUrl,
      selector: '[data-testid="models-page"]',
      readyTexts: ["E2E Key", "2 个模型"],
    },
    {
      key: "connection-detail",
      page: "connection-detail",
      label: "连接详情",
      url: connectionUrl,
      selector: '[data-testid="connection-detail"]',
      readyTexts: ["E2E Key", "DeepSeek Flash"],
    },
    {
      key: "add-connection",
      page: "add-connection",
      label: "添加连接",
      url: addConnectionUrl,
      selector: '[data-testid="add-connection-page"]',
      readyTexts: ["保存连接", "连接名称"],
    },
    {
      key: "web-search",
      page: "web-search",
      label: "联网搜索",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
    },
    {
      key: "memory-list",
      page: "memory-list",
      label: "记忆与偏好列表",
      url: memoryListUrl,
      selector: '[data-testid="memory-page"]',
      readyTexts: ["本地测试与构建命令", "启用项目记忆"],
    },
    {
      key: "memory-detail",
      page: "memory-detail",
      label: "记忆详情",
      url: memoryDetailUrl,
      selector: '[data-testid="memory-detail"]',
      readyTexts: ["已固定"],
      readyValue: { selector: "#memory-detail-title", value: "本地测试与构建命令" },
    },
    {
      key: "login",
      page: "login",
      label: "当前登录",
      url: "/?view=settings&section=login",
      selector: '[data-testid="login-page"]',
      readyTexts: ["Passkey", "所属实例"],
    },
    {
      key: "about",
      page: "about",
      label: "关于 Larness",
      url: "/?view=settings&section=about",
      selector: '[data-testid="about-page"]',
      readyTexts: ["0.9.0", "38%"],
    },
  ];

  for (const pageDef of matrixPages) {
    for (const viewportName of FORMAL_VIEWPORTS) {
      const viewport = VIEWPORTS[viewportName];
      for (const theme of ["light", "dark"]) {
        const isAppearance = pageDef.key === "appearance";
        const mobile = viewport.width < 900;
        add(
          make({
            id: `mx-${pageDef.key}-${viewportName}-${theme}`,
            label: `${pageDef.label} · 全矩阵`,
            page: pageDef.page,
            url: pageDef.url,
            viewportName,
            viewport,
            theme,
            matrix: "viewport-theme",
            selector: isAppearance && !mobile ? '[data-testid="appearance-page"]' : pageDef.selector,
            readyTexts: pageDef.readyTexts ?? [],
            readySelector: pageDef.readySelector ?? null,
            readyValue: pageDef.readyValue ?? null,
            expectDialog:
              isAppearance && mobile
                ? { role: "dialog", title: "外观", kind: "sheet" }
                : null,
          }),
        );
      }
    }
  }

  // Workspace shell across representative viewports.
  for (const viewportName of [
    "320x568",
    "390x844",
    "430x932",
    "768x1024",
    "1024x768",
    "1440x900",
    "1920x1080",
  ]) {
    const viewport = VIEWPORTS[viewportName];
    for (const theme of ["light", "dark"]) {
      add(
        make({
          id: `workspace-${viewportName}-${theme}`,
          label: "工作区壳",
          page: "workspace",
          url: "/",
          viewportName,
          viewport,
          theme,
          matrix: "workspace",
          selector: '[data-testid="workspace-home"]',
          readyTexts: viewport.width >= 768 ? ["验收项目"] : [],
          readySelector: 'textarea[aria-label="对话输入"][placeholder^="提问"]',
        }),
      );
    }
  }

  // Mobile navigation drawer with the settings entry + five compact entries.
  for (const [viewportName, theme] of [
    ["390x844", "light"],
    ["390x844", "dark"],
    ["320x568", "light"],
    ["430x932", "dark"],
  ]) {
    add(
      make({
        id: `drawer-${viewportName}-${theme}`,
        label: "移动导航抽屉",
        page: "workspace",
        url: "/",
        viewportName,
        theme,
        matrix: "workspace",
        selector: '[data-testid="workspace-home"]',
        readySelector: 'textarea[aria-label="对话输入"][placeholder^="提问"]',
        interaction: "open-drawer",
        expectTexts: ["设置", "服务", "任务", "记忆", "搜索", "模型"],
      }),
    );
  }

  // System themes (resolved light/dark while stored setting stays "system").
  for (const theme of ["system-light", "system-dark"]) {
    for (const [key, pageDef, viewportName] of [
      ["settings-home-390x844", matrixPages[0], "390x844"],
      ["settings-home-1440x900", matrixPages[0], "1440x900"],
      ["appearance-390x844", matrixPages[1], "390x844"],
      ["workspace-390x844", null, "390x844"],
    ]) {
      add(
        make({
          id: `system-${key}-${theme}`,
          label: `${pageDef?.label ?? "工作区"} · 跟随系统`,
          page: pageDef?.page ?? "workspace",
          url: pageDef?.url ?? "/",
          viewportName,
          theme,
          matrix: "system-theme",
          selector: pageDef?.selector ?? '[data-testid="workspace-home"]',
          readyTexts: pageDef?.readyTexts ?? [],
          readySelector:
            pageDef === null
              ? 'textarea[aria-label="对话输入"][placeholder^="提问"]'
              : (pageDef.readySelector ?? null),
          expectDialog:
            pageDef?.page === "appearance" && VIEWPORTS[viewportName].width < 900
              ? { role: "dialog", title: "外观", kind: "sheet" }
              : null,
        }),
      );
    }
  }

  // Outer 899↔900 and management-content-container 899↔900 breakpoints.
  for (const viewportName of ["899x900", "900x900"]) {
    for (const [key, pageDef] of [
      ["models-list", matrixPages[2]],
      ["appearance", matrixPages[1]],
    ]) {
      add(
        make({
          id: `bp-outer-${viewportName}-${key}-light`,
          label: `${pageDef.label} · 外层 ${viewportName}`,
          page: pageDef.page,
          url: pageDef.url,
          viewportName,
          theme: "light",
          matrix: "breakpoint",
          selector:
            pageDef.key === "appearance" && VIEWPORTS[viewportName].width >= 900
              ? '[data-testid="appearance-page"]'
              : pageDef.selector,
          readyTexts: pageDef.readyTexts ?? [],
          readySelector: pageDef.readySelector ?? null,
          expectDialog:
            pageDef.page === "appearance" && VIEWPORTS[viewportName].width < 900
              ? { role: "dialog", title: "外观", kind: "responsive" }
              : null,
        }),
      );
    }
  }
  for (const viewportName of ["1131x900", "1132x900"]) {
    for (const [key, pageDef] of [
      ["connection-detail", matrixPages[3]],
      ["memory-detail", matrixPages[7]],
    ]) {
      add(
        make({
          id: `bp-container-${viewportName}-${key}-light`,
          label: `${pageDef.label} · 容器 ${viewportName}`,
          page: pageDef.page,
          url: pageDef.url,
          viewportName,
          theme: "light",
          matrix: "breakpoint",
          selector: pageDef.selector,
          readyTexts: pageDef.readyTexts ?? [],
          readyValue: pageDef.readyValue ?? null,
        }),
      );
    }
  }

  // Landscape / short viewport / soft-keyboard simulation.
  const extraViewportPages = [
    ["settings-home", matrixPages[0]],
    ["appearance", matrixPages[1]],
    ["models-list", matrixPages[2]],
    ["memory-detail", matrixPages[7]],
  ];
  for (const viewportName of ["844x390"]) {
    for (const [key, pageDef] of extraViewportPages) {
      for (const theme of ["light", "dark"]) {
        add(
          make({
            id: `landscape-${viewportName}-${key}-${theme}`,
            label: `${pageDef.label} · 横屏`,
            page: pageDef.page,
            url: pageDef.url,
            viewportName,
            theme,
            matrix: "responsive-extra",
            selector: pageDef.selector,
            readyTexts: pageDef.readyTexts ?? [],
            readyValue: pageDef.readyValue ?? null,
            expectDialog:
              pageDef.page === "appearance"
                ? { role: "dialog", title: "外观", kind: "sheet" }
                : null,
            simulation: "landscape 844x390",
          }),
        );
      }
    }
  }
  for (const [viewportName, key, pageKey] of [
    ["390x420", "appearance", "appearance"],
    ["320x320", "memory-create", "memory-list"],
    ["320x320", "websearch-quota", "web-search"],
  ]) {
    const pageDef = matrixPages.find((item) => item.key === pageKey);
    for (const theme of ["light", "dark"]) {
      if (viewportName === "320x320" && key === "memory-create" && theme === "dark") continue;
      if (viewportName === "320x320" && key === "websearch-quota" && theme === "dark") continue;
      const interaction =
        key === "memory-create"
          ? "memory-create-open"
          : key === "websearch-quota"
            ? "websearch-quota"
            : null;
      add(
        make({
          id: `keyboard-${viewportName}-${key}-${theme}`,
          label: `${key === "appearance" ? "外观" : key === "memory-create" ? "新建记忆" : "每轮配额"} · 软键盘模拟`,
          page: pageDef.page,
          headingPage: key === "memory-create" ? "memory-create" : null,
          url: pageDef.url,
          viewportName,
          theme,
          matrix: "responsive-extra",
          selector: pageDef.selector,
          readyTexts: pageDef.readyTexts ?? [],
          interaction,
          expectDialog:
            key === "websearch-quota"
              ? { role: "dialog", title: "每轮配额", kind: "responsive" }
              : key === "appearance"
                ? { role: "dialog", title: "外观", kind: "sheet" }
                : null,
          readySelector: key === "appearance" ? '[role="radiogroup"]' : null,
          simulation: `short viewport/keyboard ${viewportName}`,
          keyboard: true,
        }),
      );
    }
  }

  // Safe-area simulation on representative pages/sheets.
  for (const [viewportName, key, pageKey, theme] of [
    ["390x844", "settings-home", "settings-home", "light"],
    ["390x844", "appearance", "appearance", "light"],
    ["390x844", "appearance", "appearance", "dark"],
    ["390x844", "memory-detail", "memory-detail", "light"],
  ]) {
    const pageDef = matrixPages.find((item) => item.key === pageKey);
    add(
      make({
        id: `safe-${viewportName}-${key}-${theme}`,
        label: `${pageDef.label} · 安全区模拟`,
        page: pageDef.page,
        url: pageDef.url,
        viewportName,
        theme,
        matrix: "responsive-extra",
        selector: pageDef.selector,
        readyTexts: pageDef.readyTexts ?? [],
        readyValue: pageDef.readyValue ?? null,
        safeArea: true,
        expectDialog:
          pageDef.page === "appearance"
            ? { role: "dialog", title: "外观", kind: "sheet" }
            : null,
        simulation: "safe area top 47 / bottom 34 / left 24 / right 24",
      }),
    );
  }

  // Empty / loading / error / missing-entity / disabled states.
  const dataStates = [
    {
      key: "models-empty",
      page: "models-list",
      url: modelsUrl,
      selector: '[data-testid="models-page"]',
      override: "empty-models",
      readyTexts: ["还没有模型连接"],
      themes: ["light"],
    },
    {
      key: "models-error",
      page: "models-list",
      url: modelsUrl,
      selector: '[data-testid="models-page"]',
      override: "models-error",
      readyTexts: ["模型连接读取失败，请重试。"],
      themes: ["light"],
    },
    {
      key: "models-loading",
      page: "models-list",
      url: modelsUrl,
      selector: '[data-testid="models-page"]',
      override: "models-loading",
      readyTexts: ["正在读取模型连接…"],
      themes: ["light"],
    },
    {
      key: "models-catalog-error",
      page: "models-list",
      url: modelsUrl,
      selector: '[data-testid="models-page"]',
      override: "catalog-error",
      readyTexts: ["目录暂不可用，已保存的连接仍可选择。"],
      themes: ["light"],
    },
    {
      key: "connection-missing",
      page: "connection-detail",
      url: `${modelsUrl}&connection=conn_missing`,
      selector: '[data-testid="models-page"]',
      readyTexts: ["找不到该连接"],
      themes: ["light"],
    },
    {
      key: "models-long-label",
      page: "connection-detail",
      url: secondConnectionUrl,
      selector: '[data-testid="connection-detail"]',
      readyTexts: ["团队共享推理 Key（长名称展示）", "DeepSeek Flash"],
      themes: ["light"],
    },
    {
      key: "web-empty",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      override: "empty-web",
      readyTexts: ["还没有搜索 Key"],
      themes: ["light"],
    },
    {
      key: "web-error",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      override: "web-error",
      readyTexts: ["联网搜索设置读取失败"],
      themes: ["light"],
    },
    {
      key: "web-loading",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      override: "web-loading",
      readyTexts: ["正在读取联网搜索设置…"],
      themes: ["light"],
    },
    {
      key: "memory-review-empty",
      page: "memory-list",
      url: memoryListUrl,
      selector: '[data-testid="memory-page"]',
      readyTexts: ["本地测试与构建命令"],
      interaction: "memory-review-filter",
      themes: ["light"],
    },
    {
      key: "memory-error",
      page: "memory-list",
      url: memoryListUrl,
      selector: '[data-testid="memory-page"]',
      override: "memory-error",
      readyTexts: ["记忆读取失败"],
      themes: ["light"],
    },
    {
      key: "memory-loading",
      page: "memory-list",
      url: memoryListUrl,
      selector: '[data-testid="memory-page"]',
      override: "memory-loading",
      readyTexts: ["正在读取记忆…"],
      themes: ["light"],
    },
    {
      key: "memory-missing",
      page: "memory-detail",
      url: `${memoryListUrl}&memory=mem_missing`,
      selector: '[data-testid="memory-page"]',
      readyTexts: ["找不到该记忆"],
      themes: ["light"],
    },
    {
      key: "memory-disabled",
      page: "memory-list",
      url: disabledMemoryUrl,
      selector: '[data-testid="memory-page"]',
      readyTexts: ["项目记忆已停用"],
      themes: ["light"],
    },
    {
      key: "memory-invalid-project",
      page: "memory-list",
      url: "/?view=settings&section=memory&scope=project&project=missing_project",
      selector: '[data-testid="memory-page"]',
      readyTexts: ["未选择有效项目，当前显示跨项目偏好。"],
      themes: ["light"],
    },
    {
      key: "memory-global-list",
      page: "memory-list",
      url: globalMemoryUrl,
      selector: '[data-testid="memory-page"]',
      readyTexts: ["回复偏好"],
      themes: ["light"],
    },
    {
      key: "memory-global-long-detail",
      page: "memory-detail",
      url: globalMemoryDetailUrl,
      selector: '[data-testid="memory-detail"]',
      readyValue: { selector: "#memory-detail-title", value: fixture.longMemoryTitle },
      themes: ["light", "dark"],
    },
    {
      key: "about-metrics-error",
      page: "about",
      url: "/?view=settings&section=about",
      selector: '[data-testid="about-page"]',
      override: "metrics-error",
      readyTexts: ["版本未知", "不可用"],
      themes: ["light"],
    },
    {
      key: "about-version-unknown",
      page: "about",
      url: "/?view=settings&section=about",
      selector: '[data-testid="about-page"]',
      override: "version-unknown",
      readyTexts: ["版本未知", "38%"],
      themes: ["light"],
    },
  ];
  for (const def of dataStates) {
    for (const viewportName of ["1440x900", "390x844"]) {
      for (const theme of def.themes) {
        add(
          make({
            id: `data-${def.key}-${viewportName}-${theme}`,
            label: `${def.key} · 数据边界`,
            page: def.page,
            url: def.url,
            viewportName,
            theme,
            matrix: "data-state",
            selector: def.selector,
            readyTexts: def.readyTexts ?? [],
            readyValue: def.readyValue ?? null,
            interaction: def.interaction ?? null,
            overrides: def.override === undefined ? [] : [def.override],
          }),
        );
      }
    }
  }
  // Version unknown has its own override; metrics error keeps real version.
  for (const state of states) {
    if (state.id.includes("about-metrics-error")) {
      state.readyTexts = ["0.9.0", "不可用"];
      state.overrides = ["metrics-error"];
    }
  }

  // Overlay and action states.
  const actionStates = [
    {
      key: "models-name",
      label: "编辑连接名称",
      page: "connection-detail",
      url: connectionUrl,
      interactionsByViewport: { "1440x900": "models-name", "390x844": "models-name" },
      selector: '[data-testid="connection-detail"]',
      readyTexts: ["E2E Key", "DeepSeek Flash"],
      dialog: { role: "dialog", title: "编辑连接名称", kind: "responsive" },
      pairs: [
        ["1440x900", "light"],
        ["1440x900", "dark"],
        ["390x844", "light"],
      ],
    },
    {
      key: "models-key",
      label: "更换凭据",
      page: "connection-detail",
      url: connectionUrl,
      selector: '[data-testid="connection-detail"]',
      readyTexts: ["E2E Key", "DeepSeek Flash"],
      interaction: "models-key",
      dialog: { role: "dialog", title: "更换凭据", kind: "responsive" },
      pairs: [
        ["1440x900", "light"],
        ["1440x900", "dark"],
        ["390x844", "light"],
      ],
    },
    {
      key: "models-delete",
      label: "删除连接确认",
      page: "connection-detail",
      url: connectionUrl,
      selector: '[data-testid="connection-detail"]',
      readyTexts: ["E2E Key", "DeepSeek Flash"],
      interaction: "models-delete",
      dialog: { role: "alertdialog", title: "删除连接？", kind: "dialog" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "models-capability",
      label: "模型能力弹层",
      page: "connection-detail",
      url: connectionUrl,
      selector: '[data-testid="connection-detail"]',
      readyTexts: ["E2E Key", "DeepSeek Flash"],
      interaction: "models-capability",
      dialog: { role: "dialog", title: "模型能力", kind: "responsive" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "models-register",
      label: "登记模型弹层",
      page: "connection-detail",
      url: connectionUrl,
      selector: '[data-testid="connection-detail"]',
      readyTexts: ["E2E Key", "DeepSeek Flash"],
      interaction: "models-register",
      dialog: { role: "dialog", title: "登记模型", kind: "responsive" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "models-testing",
      label: "连接测试进行中",
      page: "connection-detail",
      url: connectionUrl,
      selector: '[data-testid="connection-detail"]',
      readyTexts: ["E2E Key", "DeepSeek Flash"],
      interaction: "models-testing",
      overrides: ["models-testing"],
      expectTexts: ["测试中…"],
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "add-validation",
      label: "添加连接校验",
      page: "add-connection",
      url: addConnectionUrl,
      selector: '[data-testid="add-connection-page"]',
      readyTexts: ["保存连接", "连接名称"],
      interaction: "add-validation",
      expectTexts: ["请输入 API Key", "请输入端点 URL"],
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "websearch-add",
      label: "添加搜索 Key",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
      interaction: "websearch-add",
      dialog: { role: "dialog", title: "添加搜索 Key", kind: "responsive" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "websearch-edit",
      label: "编辑搜索 Key",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
      interaction: "websearch-edit",
      dialog: { role: "dialog", title: "编辑搜索 Key", kind: "responsive" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "websearch-quota",
      label: "每轮配额弹层",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
      interaction: "websearch-quota",
      dialog: { role: "dialog", title: "每轮配额", kind: "responsive" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "websearch-delete",
      label: "删除搜索 Key 确认",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
      interaction: "websearch-delete",
      dialog: { role: "alertdialog", title: "删除搜索 Key？", kind: "dialog" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "websearch-test-result",
      label: "搜索连接测试成功",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
      interaction: "websearch-test-result",
      expectTexts: ["「搜索主 Key」连接可用：1 条结果 · 0 ms"],
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "websearch-testing",
      label: "搜索连接测试中",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
      interaction: "websearch-testing",
      overrides: ["websearch-testing"],
      expectTexts: ["测试中…"],
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "websearch-add-validation",
      label: "搜索 Key 校验",
      page: "web-search",
      url: webSearchUrl,
      selector: '[data-testid="web-search-page"]',
      readyTexts: ["搜索主 Key", "8 条"],
      interaction: "websearch-add-validation",
      dialog: { role: "dialog", title: "添加搜索 Key", kind: "responsive" },
      expectTexts: ["请输入名称", "请输入 API Key"],
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "memory-forget",
      label: "忘记记忆确认",
      page: "memory-detail",
      url: memoryDetailUrl,
      selector: '[data-testid="memory-detail"]',
      readyTexts: ["已固定"],
      readyValue: { selector: "#memory-detail-title", value: "本地测试与构建命令" },
      interaction: "memory-forget",
      dialog: { role: "alertdialog", title: "忘记这条记忆？", kind: "dialog" },
      pairs: [
        ["1440x900", "light"],
        ["1440x900", "dark"],
        ["390x844", "light"],
      ],
    },
    {
      key: "memory-unsaved",
      label: "未保存离开确认",
      page: "memory-detail",
      url: memoryDetailUrl,
      selector: '[data-testid="memory-detail"]',
      readyTexts: ["已固定"],
      readyValue: { selector: "#memory-detail-title", value: "本地测试与构建命令" },
      interaction: "memory-unsaved",
      dialog: { role: "alertdialog", title: "放弃未保存的更改？", kind: "dialog" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "memory-create-validation",
      label: "新建记忆校验",
      page: "memory-list",
      headingPage: "memory-create",
      url: memoryListUrl,
      selector: '[data-testid="memory-page"]',
      readyTexts: ["本地测试与构建命令"],
      interaction: "memory-create-validation",
      expectTexts: ["请输入 key", "请输入标题", "请输入内容"],
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "settings-logout",
      label: "退出登录确认",
      page: "settings-home",
      url: "/?view=settings",
      selector: '[data-testid="settings-root"]',
      readyTexts: ["2 个连接", "已配置"],
      interaction: "settings-logout",
      dialog: { role: "alertdialog", title: "退出登录？", kind: "dialog" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "light"],
      ],
    },
    {
      key: "login-logout",
      label: "当前登录退出确认",
      page: "login",
      url: "/?view=settings&section=login",
      selector: '[data-testid="login-page"]',
      readyTexts: ["Passkey", "所属实例"],
      interaction: "login-logout",
      dialog: { role: "alertdialog", title: "退出登录？", kind: "dialog" },
      pairs: [
        ["1440x900", "light"],
        ["390x844", "dark"],
      ],
    },
    {
      key: "compat-jobs",
      label: "兼容自动化任务弹窗",
      page: "settings-home",
      url: "/?view=settings",
      selector: '[data-testid="settings-root"]',
      readyTexts: ["2 个连接"],
      interaction: "compat-jobs",
      dialog: { role: "dialog", title: "自动化任务", kind: "legacy" },
      pairs: [["1440x900", "light"]],
    },
    {
      key: "compat-ops",
      label: "兼容服务运维弹窗",
      page: "settings-home",
      url: "/?view=settings",
      selector: '[data-testid="settings-root"]',
      readyTexts: ["2 个连接"],
      interaction: "compat-ops",
      dialog: { role: "dialog", title: "服务运维", kind: "legacy" },
      pairs: [["1440x900", "light"]],
    },
  ];
  for (const def of actionStates) {
    for (const [viewportName, theme] of def.pairs) {
      add(
        make({
          id: `action-${def.key}-${viewportName}-${theme}`,
          label: def.label,
          page: def.page,
          headingPage: def.headingPage ?? null,
          url: def.url,
          viewportName,
          theme,
          matrix: "overlay-action",
          selector: def.selector,
          readyTexts: def.readyTexts ?? [],
          readyValue: def.readyValue ?? null,
          interaction: def.interaction ?? def.interactionsByViewport?.[viewportName] ?? null,
          overrides: def.overrides ?? [],
          dialog: def.dialog,
          expectDialog: def.dialog,
          expectTexts: def.expectTexts ?? [],
        }),
      );
    }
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
        if (overrides.has("metrics-error")) {
          await route.abort("failed");
          return;
        }
        await json(METRICS_FIXTURE);
        return;
      }
      if (overrides.has("version-unknown") && pathname === "/api/bootstrap") {
        const response = await route.fetch();
        const body = await response.json();
        const app = body && typeof body.app === "object" && body.app !== null ? { ...body.app } : {};
        delete app.version;
        await json({ ...body, app });
        return;
      }
      if (method === "POST" && overrides.has("models-testing") && /\/api\/credentials\/[^/]+\/test$/.test(pathname)) {
        await sleep(12000);
        await json({ ok: true });
        return;
      }
      if (
        method === "POST" &&
        overrides.has("websearch-testing") &&
        /\/api\/web-search\/connections\/[^/]+\/test$/.test(pathname)
      ) {
        await sleep(12000);
        await json({ ok: true, resultCount: 1, latencyMs: 0 });
        return;
      }
      if (overrides.has("empty-models") && pathname === "/api/credentials") {
        await json({ credentials: [] });
        return;
      }
      if (overrides.has("models-error") && pathname === "/api/credentials") {
        await route.abort("failed");
        return;
      }
      if (overrides.has("models-loading") && pathname === "/api/credentials") {
        await sleep(5000);
        await route.continue();
        return;
      }
      if (overrides.has("catalog-error") && pathname === "/api/models/catalog") {
        await route.abort("failed");
        return;
      }
      if (overrides.has("empty-web") && pathname === "/api/web-search/settings") {
        await json({
          activeConnectionId: null,
          maxResults: 5,
          maxSearchesPerTurn: 6,
          maxFetchesPerTurn: 4,
          connections: [],
        });
        return;
      }
      if (overrides.has("web-error") && pathname === "/api/web-search/settings") {
        await route.abort("failed");
        return;
      }
      if (overrides.has("web-loading") && pathname === "/api/web-search/settings") {
        await sleep(5000);
        await route.continue();
        return;
      }
      if (
        (overrides.has("memory-error") || overrides.has("memory-loading")) &&
        method === "GET" &&
        /^\/api\/projects\/[^/]+\/memories$/.test(pathname)
      ) {
        if (overrides.has("memory-error")) {
          await route.abort("failed");
          return;
        }
        await sleep(5000);
        await route.continue();
        return;
      }
      await route.continue();
    } catch {
      // Context closed while a delayed loading route was pending.
      await route.abort("failed").catch(() => undefined);
    }
  });
}

async function addDeterminism(context, state) {
  const { setting } = resolveTheme(state.theme);
  await context.addInitScript(
    ({ fixedTime, setting, safeArea }) => {
      const disableMotion = () => {
        const style = document.createElement("style");
        style.dataset.stage2DeterministicMotion = "true";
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
      } catch {}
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
    { fixedTime: FIXED_TIME, setting, safeArea: state.safeArea },
  );
}

async function runInteraction(page, state) {
  const name = state.interaction;
  if (name === null) return;
  const width = state.viewport.width;
  if (name === "open-drawer") {
    await page.getByRole("button", { name: "打开导航" }).click();
    await page.getByRole("link", { name: "设置", exact: true }).waitFor({ state: "visible" });
    return;
  }
  if (name === "models-name") {
    await page.getByRole("button", { name: "编辑连接名称" }).click();
    await page.getByRole("dialog", { name: "编辑连接名称" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "models-key") {
    await page.getByRole("button", { name: "更换凭据" }).click();
    await page.getByRole("dialog", { name: "更换凭据" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "models-delete") {
    await page.getByRole("button", { name: "删除连接", exact: true }).click();
    await page.getByRole("alertdialog", { name: "删除连接？" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "models-capability") {
    await page.getByRole("button", { name: "DeepSeek Flash", exact: true }).click();
    await page.getByRole("button", { name: "详情", exact: true }).click();
    await page.getByRole("dialog", { name: "模型能力" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "models-register") {
    await page.getByRole("button", { name: "登记模型", exact: true }).click();
    await page.getByRole("dialog", { name: "登记模型" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "models-testing") {
    await page.getByRole("button", { name: "测试连接", exact: true }).click();
    await page.getByText("测试中…", { exact: true }).first().waitFor({ state: "visible" });
    return;
  }
  if (name === "add-validation") {
    await page.getByRole("button", { name: "兼容", exact: true }).click();
    await page.getByLabel("连接名称").fill("");
    await page.getByRole("button", { name: "保存连接" }).click();
    await page.getByText("请输入 API Key", { exact: true }).waitFor({ state: "visible" });
    return;
  }
  if (name === "websearch-add" || name === "websearch-add-validation") {
    await page.getByRole("button", { name: "添加 Key", exact: true }).click();
    await page.getByRole("dialog", { name: "添加搜索 Key" }).waitFor({ state: "visible" });
    if (name === "websearch-add-validation") {
      await page.getByRole("dialog", { name: "添加搜索 Key" }).getByRole("button", { name: "保存", exact: true }).click();
      await page.getByText("请输入名称", { exact: true }).waitFor({ state: "visible" });
    }
    return;
  }
  if (name === "websearch-edit") {
    await page.getByRole("button", { name: "编辑 搜索主 Key", exact: true }).click();
    await page.getByRole("dialog", { name: "编辑搜索 Key" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "websearch-quota") {
    await page.getByRole("button", { name: "调整每轮配额" }).click();
    await page.getByRole("dialog", { name: "每轮配额" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "websearch-delete") {
    await page.getByRole("button", { name: "删除 GLM 搜索备用" }).click();
    await page.getByRole("alertdialog", { name: "删除搜索 Key？" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "websearch-test-result") {
    await page.getByRole("button", { name: "测试连接 搜索主 Key" }).click();
    await page
      .getByText("「搜索主 Key」连接可用：1 条结果 · 0 ms", { exact: true })
      .waitFor({ state: "visible", timeout: 8000 });
    return;
  }
  if (name === "websearch-testing") {
    await page.getByRole("button", { name: "测试连接 搜索主 Key" }).click();
    await page.getByText("测试中…", { exact: true }).first().waitFor({ state: "visible" });
    return;
  }
  if (name === "memory-review-filter") {
    await page.getByRole("button", { name: "状态", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "待审核" }).click();
    await page.getByText("没有待审核的记忆", { exact: true }).waitFor({ state: "visible" });
    return;
  }
  if (name === "memory-create-open") {
    await page.getByRole("button", { name: "新建记忆" }).click();
    await page.getByTestId("memory-create").waitFor({ state: "visible" });
    return;
  }
  if (name === "memory-create-validation") {
    await page.getByRole("button", { name: "新建记忆" }).click();
    await page.getByTestId("memory-create").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await page.getByText("请输入 key", { exact: true }).waitFor({ state: "visible" });
    return;
  }
  if (name === "memory-forget") {
    await page.getByRole("button", { name: "忘记", exact: true }).click();
    await page.getByRole("alertdialog", { name: "忘记这条记忆？" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "memory-unsaved") {
    await page.getByLabel("标题").fill("未保存的标题修改");
    if (width >= 1132) {
      await page.getByRole("button", { name: "跨项目偏好", exact: true }).click();
    } else {
      await page.getByRole("button", { name: "记忆与偏好", exact: true }).first().click();
    }
    await page.getByRole("alertdialog", { name: "放弃未保存的更改？" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "settings-logout") {
    if (width >= 900) {
      await page.getByTestId("manage-side").getByRole("button", { name: "退出登录" }).click();
    } else {
      await page.getByTestId("settings-root").getByRole("button", { name: "退出登录" }).click();
    }
    await page.getByRole("alertdialog", { name: "退出登录？" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "login-logout") {
    await page.getByTestId("login-page").getByRole("button", { name: "退出登录" }).click();
    await page.getByRole("alertdialog", { name: "退出登录？" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "compat-jobs") {
    await page.getByTestId("manage-side").getByRole("button", { name: "自动化", exact: true }).click();
    await page.getByRole("dialog", { name: "自动化任务" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "compat-ops") {
    await page.getByTestId("manage-side").getByRole("button", { name: "运维", exact: true }).click();
    await page.getByRole("dialog", { name: "服务运维" }).waitFor({ state: "visible" });
    return;
  }
  throw new Error(`unknown interaction: ${name}`);
}

async function waitForReady(page, state) {
  await page.locator(state.selector).first().waitFor({ state: "visible", timeout: 30_000 });
  for (const text of state.readyTexts) {
    await page.getByText(text, { exact: false }).first().waitFor({ state: "visible", timeout: 25_000 });
  }
  if (state.readySelector !== null) {
    await page.locator(state.readySelector).first().waitFor({ state: "visible", timeout: 25_000 });
  }
  if (state.readyValue !== null) {
    await page.waitForFunction(
      ({ selector, value }) => {
        const element = document.querySelector(selector);
        return element instanceof HTMLInputElement && element.value === value;
      },
      state.readyValue,
      { timeout: 25_000 },
    );
  }
  await runInteraction(page, state);
  if (state.expectDialog !== null) {
    await page
      .locator('[role="dialog"],[role="alertdialog"]')
      .first()
      .waitFor({ state: "visible", timeout: 15_000 });
  }
}

async function collectGeometry(page, state) {
  const resolvedTheme = resolveTheme(state.theme).resolved;
  const result = await page.evaluate(
    ({ viewport, resolvedTheme }) => {
      const px = (element, property) => {
        if (element === null) return null;
        return Number.parseFloat(getComputedStyle(element)[property]);
      };
      const rect = (element) => {
        if (element === null) return null;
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

      const root = document.documentElement;
      const shell = document.querySelector('[data-testid="manage-shell"]');
      const sidebar = document.querySelector('[data-testid="manage-side"]');
      const main = document.querySelector('[data-testid="manage-main"]');
      const workspace = document.querySelector('[data-testid="workspace-home"]');
      const h1 = firstVisible("h1");
      const h2 = firstVisible("h2");
      const listRows = allVisible(".ds-list-row").map((element) => element.getBoundingClientRect().height);
      const group = firstVisible('[class~="rounded-ds-group"]');
      const icon30 = allVisible('[class*="size-[30px]"]').map((element) => {
        const box = element.getBoundingClientRect();
        return { width: Number(box.width.toFixed(2)), height: Number(box.height.toFixed(2)) };
      });
      const tracks = allVisible("[data-switch-track]").map((element) => {
        const box = element.getBoundingClientRect();
        return { width: Number(box.width.toFixed(2)), height: Number(box.height.toFixed(2)) };
      });
      const dialog = firstVisible('[role="dialog"],[role="alertdialog"]');
      const dialogStyle = dialog === null ? null : getComputedStyle(dialog);
      const sheetGrabber = firstVisible('[data-bottom-sheet-grabber="true"]');
      const toastLayer = document.querySelector("[data-larness-toast-layer]");
      const bodyText = document.body.innerText;

      return {
        viewport,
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
        scroll: {
          documentScrollWidth: root.scrollWidth,
          documentClientWidth: root.clientWidth,
          bodyScrollWidth: document.body.scrollWidth,
          bodyClientWidth: document.body.clientWidth,
        },
        shell: {
          present: shell !== null,
          visible: isVisible(shell),
        },
        sidebar: {
          present: sidebar !== null,
          visible: isVisible(sidebar),
          display: sidebar === null ? null : getComputedStyle(sidebar).display,
          rect: rect(sidebar),
        },
        main: {
          present: main !== null,
          visible: isVisible(main),
          rect: rect(main),
        },
        workspace: {
          present: workspace !== null,
          visible: isVisible(workspace),
          hiddenAttribute: workspace?.hasAttribute("hidden") ?? null,
          ariaHidden: workspace?.getAttribute("aria-hidden") ?? null,
          inertAttribute: workspace?.hasAttribute("inert") ?? null,
        },
        h1: {
          present: h1 !== null,
          text: h1?.textContent?.trim() ?? null,
          rect: rect(h1),
          fontSize: px(h1, "fontSize"),
          lineHeight: px(h1, "lineHeight"),
          fontWeight: px(h1, "fontWeight"),
          scrollWidth: h1?.scrollWidth ?? null,
          clientWidth: h1?.clientWidth ?? null,
        },
        h2: {
          present: h2 !== null,
          text: h2?.textContent?.trim() ?? null,
          fontSize: px(h2, "fontSize"),
          lineHeight: px(h2, "lineHeight"),
          fontWeight: px(h2, "fontWeight"),
        },
        list: {
          rowCount: listRows.length,
          minRowHeight: listRows.length === 0 ? null : Number(Math.min(...listRows).toFixed(2)),
          groupRadius: group === null ? null : parseFloat(getComputedStyle(group).borderTopLeftRadius),
        },
        icon30: {
          count: icon30.length,
          sizes: icon30.slice(0, 6),
        },
        switches: {
          count: tracks.length,
          tracks: tracks.slice(0, 6),
        },
        dialog: {
          visible: dialog !== null,
          role: dialog?.getAttribute("role") ?? null,
          text: dialog?.innerText ?? null,
          rect: rect(dialog),
          radiusTopLeft: dialogStyle?.borderTopLeftRadius ?? null,
          radiusTopRight: dialogStyle?.borderTopRightRadius ?? null,
          radiusBottomLeft: dialogStyle?.borderBottomLeftRadius ?? null,
          radiusBottomRight: dialogStyle?.borderBottomRightRadius ?? null,
          paddingBottom: dialogStyle?.paddingBottom ?? null,
          maxHeight: dialogStyle?.maxHeight ?? null,
          overflowY: dialogStyle?.overflowY ?? null,
          scrollHeight: dialog?.scrollHeight ?? null,
          clientHeight: dialog?.clientHeight ?? null,
          grabberVisible: sheetGrabber !== null,
        },
        toast: {
          text: toastLayer?.textContent ?? null,
        },
        safeArea: {
          top: getComputedStyle(root).getPropertyValue("--ds-safe-top").trim(),
          bottom: getComputedStyle(root).getPropertyValue("--ds-safe-bottom").trim(),
          left: getComputedStyle(root).getPropertyValue("--ds-safe-left").trim(),
          right: getComputedStyle(root).getPropertyValue("--ds-safe-right").trim(),
        },
        ariaBusy: [
          ...Array.from(document.querySelectorAll('[aria-busy="true"]')).filter((element) =>
            isVisible(element),
          ),
        ].length,
        resolvedCheck: root.dataset.theme === resolvedTheme,
      };
    },
    { viewport: state.viewport, resolvedTheme },
  );
  // Expected text presence is evaluated via a separate call to keep the initial
  // evaluate self-contained (window bridge is not used).
  const textChecks = [];
  for (const text of state.expectTexts) {
    const present = await page.evaluate((needle) => document.body.innerText.includes(needle), text);
    textChecks.push({ text, present });
  }
  result.textChecks = textChecks;
  return result;
}

async function captureStateOnce(browser, state, cookies) {
  const { colorScheme } = resolveTheme(state.theme);
  const context = await browser.newContext({
    storageState: { cookies, origins: [] },
    viewport: state.viewport,
    deviceScaleFactor: 1,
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
      if (process.env.LARNESS_STAGE2_DEBUG === "1") {
        const text = await page.locator("body").innerText().catch(() => "");
        console.error(`[debug] ${state.id} url=${page.url()} errors=${pageErrors.join(" | ")} text=${text.slice(0, 1200)}`);
      }
      throw error;
    }
    await page.evaluate(() => {
      const scroller = document.querySelector('[data-testid="manage-scroll"]');
      if (scroller instanceof HTMLElement) scroller.scrollTop = 0;
      window.scrollTo(0, 0);
    });
    await page.evaluate(() => document.fonts.ready);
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

function expectedHeading(state) {
  const width = state.viewport.width;
  const desktop = width >= 900;
  const split = width >= 1132;
  const key = state.headingPage ?? state.page;
  const make = (text, size, line) => ({
    text,
    fontSize: size,
    lineHeight: line,
    fontWeight: 600,
  });
  switch (key) {
    case "settings-home":
      return make("设置", desktop ? 26 : 32, desktop ? 32 : 38);
    case "appearance":
      return desktop ? make("外观", 26, 32) : make("设置", 32, 38);
    case "models-list":
      return make("模型与凭据", desktop ? 26 : 17, desktop ? 32 : 22);
    case "connection-detail":
      return split
        ? make("模型与凭据", 26, 32)
        : make("连接详情", desktop ? 22 : 17, desktop ? 28 : 22);
    case "add-connection":
      return split
        ? make("模型与凭据", 26, 32)
        : make("添加连接", desktop ? 22 : 17, desktop ? 28 : 22);
    case "web-search":
      return make("联网搜索", desktop ? 26 : 17, desktop ? 32 : 22);
    case "memory-list":
      return make("记忆与偏好", desktop ? 26 : 17, desktop ? 32 : 22);
    case "memory-create":
      return split
        ? make("记忆与偏好", 26, 32)
        : make("新建记忆", desktop ? 22 : 17, desktop ? 28 : 22);
    case "memory-detail":
      return split
        ? make("记忆与偏好", 26, 32)
        : make("记忆详情", desktop ? 22 : 17, desktop ? 28 : 22);
    case "login":
      return make("当前登录", desktop ? 26 : 17, desktop ? 32 : 22);
    case "about":
      return make("关于 Larness", desktop ? 26 : 17, desktop ? 32 : 22);
    default:
      return null;
  }
}

function validateStateGeometry(state, resolvedTheme, geometry) {
  const issues = [];
  const near = (actual, expected, tolerance, name) => {
    if (actual === null || actual === undefined || Math.abs(actual - expected) > tolerance) {
      issues.push(`${name}: expected ${expected}±${tolerance}, got ${actual}`);
    }
  };
  const width = state.viewport.width;
  const desktop = width >= 900;
  const g = geometry;

  if (g.scroll.documentScrollWidth > g.scroll.documentClientWidth + 1) {
    issues.push(
      `document horizontal overflow: ${g.scroll.documentScrollWidth} > ${g.scroll.documentClientWidth}`,
    );
  }
  if (g.scroll.bodyScrollWidth > g.scroll.bodyClientWidth + 1) {
    issues.push(`body horizontal overflow: ${g.scroll.bodyScrollWidth} > ${g.scroll.bodyClientWidth}`);
  }
  if (g.theme.resolved !== resolvedTheme) {
    issues.push(`theme mismatch: expected ${resolvedTheme}, got ${g.theme.resolved}`);
  }
  if (g.theme.colorScheme !== resolvedTheme) {
    issues.push(`color-scheme mismatch: expected ${resolvedTheme}, got ${g.theme.colorScheme}`);
  }
  if (g.theme.storage !== resolveTheme(state.theme).setting) {
    issues.push(`larness.theme mismatch: expected ${resolveTheme(state.theme).setting}, got ${g.theme.storage}`);
  }

  if (state.page === "workspace") {
    if (g.shell.visible) issues.push("management shell should not be visible on workspace");
    if (!g.workspace.visible) issues.push("workspace-home is not visible");
    if (g.workspace.hiddenAttribute === true) issues.push("workspace-home is hidden");
  } else {
    if (!g.shell.visible) issues.push("management shell is not visible");
    if (g.workspace.visible) issues.push("workspace-home should be hidden in management");
    if (g.workspace.hiddenAttribute !== true) issues.push("workspace-home missing hidden attribute");
    if (g.workspace.ariaHidden !== "true") issues.push("workspace-home missing aria-hidden=true");
    if (g.workspace.inertAttribute !== true) issues.push("workspace-home missing inert attribute");
    if (desktop) {
      if (!g.sidebar.visible) issues.push("desktop management sidebar is not visible");
      near(g.sidebar.rect?.width ?? null, 232, 1, "desktop sidebar width");
      near(g.main.rect?.width ?? null, width - 232, 1, "desktop main width");
    } else {
      if (g.sidebar.visible) issues.push("mobile management sidebar should be hidden");
      near(g.main.rect?.width ?? null, width, 1, "mobile main width");
    }
  }

  const expected = expectedHeading(state);
  if (expected !== null) {
    if (g.h1.present !== true) {
      issues.push("page h1 missing");
    } else {
      if (g.h1.text !== expected.text) {
        issues.push(`h1 text: expected ${expected.text}, got ${g.h1.text}`);
      }
      near(g.h1.fontSize, expected.fontSize, 0.5, "h1 font-size");
      near(g.h1.lineHeight, expected.lineHeight, 0.5, "h1 line-height");
      near(g.h1.fontWeight, expected.fontWeight, 1, "h1 font-weight");
      if (g.h1.rect === null || g.h1.rect.left < -1 || g.h1.rect.right > width + 1) {
        issues.push("h1 extends outside viewport");
      }
      if (g.h1.scrollWidth !== null && g.h1.clientWidth !== null && g.h1.scrollWidth > g.h1.clientWidth + 1) {
        issues.push(`h1 text clipped: ${g.h1.scrollWidth} > ${g.h1.clientWidth}`);
      }
    }
  }

  if (g.list.rowCount > 0) {
    if (g.list.minRowHeight < 53.5) {
      issues.push(`list row min height ${g.list.minRowHeight} < 53.5`);
    }
    if (g.list.groupRadius !== null && g.list.groupRadius !== 18) {
      issues.push(`group radius expected 18px, got ${g.list.groupRadius}`);
    }
  }
  for (const size of g.icon30.sizes) {
    near(size.width, 30, 0.5, "icon container width");
    near(size.height, 30, 0.5, "icon container height");
  }
  for (const track of g.switches.tracks) {
    near(track.width, 46, 0.5, "switch track width");
    near(track.height, 28, 0.5, "switch track height");
  }

  if (state.expectDialog !== null) {
    const expectedDialog = state.expectDialog;
    if (!g.dialog.visible) {
      issues.push(`expected ${expectedDialog.role} "${expectedDialog.title}" but no dialog visible`);
    } else {
      if (g.dialog.role !== expectedDialog.role) {
        issues.push(`dialog role expected ${expectedDialog.role}, got ${g.dialog.role}`);
      }
      if (!(g.dialog.text ?? "").includes(expectedDialog.title)) {
        issues.push(`dialog title "${expectedDialog.title}" not found in dialog text`);
      }
      if (
        g.dialog.scrollHeight !== null &&
        g.dialog.clientHeight !== null &&
        g.dialog.scrollHeight > g.dialog.clientHeight + 1 &&
        !["auto", "scroll"].includes(g.dialog.overflowY ?? "")
      ) {
        issues.push(
          `dialog content overflow (${g.dialog.scrollHeight} > ${g.dialog.clientHeight}) without scrollable container (${g.dialog.overflowY})`,
        );
      }
      if (expectedDialog.kind === "sheet") {
        near(parseFloat(g.dialog.radiusTopLeft), 26, 0.5, "mobile sheet top radius");
        near(parseFloat(g.dialog.radiusTopRight), 26, 0.5, "mobile sheet top-right radius");
        near(g.dialog.rect?.bottom ?? null, state.viewport.height, 1, "mobile sheet bottom anchor");
        if (!g.dialog.grabberVisible) issues.push("mobile sheet grabber missing");
        if (g.dialog.rect === null || g.dialog.rect.height > state.viewport.height * 0.87 + 2) {
          issues.push("mobile sheet exceeds viewport height budget");
        }
      } else if (expectedDialog.kind === "dialog") {
        near(parseFloat(g.dialog.radiusTopLeft), 22, 0.5, "dialog top-left radius");
        near(parseFloat(g.dialog.radiusBottomLeft), 22, 0.5, "dialog bottom-left radius");
        if (
          g.dialog.rect === null ||
          g.dialog.rect.left < -1 ||
          g.dialog.rect.right > width + 1 ||
          g.dialog.rect.top < -1 ||
          g.dialog.rect.bottom > state.viewport.height + 1
        ) {
          issues.push("dialog extends outside viewport");
        }
      }
    }
  }

  for (const check of g.textChecks) {
    if (!check.present) issues.push(`expected text missing: ${check.text}`);
  }

  if (state.safeArea) {
    if (g.safeArea.top !== "47px") issues.push(`safe-top expected 47px, got ${g.safeArea.top}`);
    if (g.safeArea.bottom !== "34px") issues.push(`safe-bottom expected 34px, got ${g.safeArea.bottom}`);
    if (g.safeArea.left !== "24px") issues.push(`safe-left expected 24px, got ${g.safeArea.left}`);
    if (g.safeArea.right !== "24px") issues.push(`safe-right expected 24px, got ${g.safeArea.right}`);
    if (state.expectDialog?.kind === "sheet") {
      const padding = parseFloat(g.dialog.paddingBottom ?? "0");
      if (!(padding >= 49.5)) issues.push(`sheet bottom padding does not include safe area: ${padding}px`);
    }
  }
  return issues;
}

function parseColor(input) {
  const value = input.trim().toLowerCase();
  if (value.startsWith("#")) {
    const hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const parts = [...hex].map((char) => Number.parseInt(`${char}${char}`, 16));
      return {
        r: parts[0] ?? 0,
        g: parts[1] ?? 0,
        b: parts[2] ?? 0,
        a: parts.length === 4 ? (parts[3] ?? 255) / 255 : 1,
      };
    }
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
      a: hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1,
    };
  }
  const match = /^rgba?\(([^)]+)\)$/.exec(value);
  if (match === null) throw new Error(`unsupported color: ${input}`);
  const parts = (match[1] ?? "").split(/[,/]/).map((part) => Number.parseFloat(part.trim()));
  return {
    r: parts[0],
    g: parts[1],
    b: parts[2],
    a: parts[3] === undefined ? 1 : Math.max(0, Math.min(1, parts[3])),
  };
}

function composite(foreground, background) {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (bg.a < 1) throw new Error("background must be opaque");
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
  };
}

function luminance(rgb) {
  const linear = (channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
}

function contrastRatio(foreground, background) {
  const fg = composite(foreground, background);
  const bg = parseColor(background);
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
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
      ["--ds-bg-secondary", "secondary"],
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
    add(theme, "--ds-success", "--ds-success-soft", 4.5, "success text on soft tag");
    add(theme, "--ds-success", "--ds-bg-content", 3, "status dot");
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
  rmSync(SCREEN_DIR, { recursive: true, force: true });
  ensureDir(SCREEN_DIR);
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
          writeFileSync(path.join(EVIDENCE_DIR, state.screenshot), first.buffer);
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
        process.stdout.write(`[stage2] captured ${done}/${states.length} states\n`);
      }
    }
  }
  const workers = Array.from({ length: Math.max(1, CONCURRENCY) }, () => worker());
  await Promise.all(workers);
  return { results, failures };
}

async function writeEvidence(browser, states, results, failures) {
  const manifestStates = results.map((entry) => {
    const state = entry.state;
    return {
      id: state.id,
      label: state.label,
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
      simulation: state.simulation,
      safeArea: state.safeArea,
      overrides: state.overrides,
      expectDialog: state.expectDialog,
      passed: (entry.issues ?? []).length === 0 && entry.stable === true,
    };
  });
  const manifest = {
    schema: 1,
    kind: "stage2-visual-manifest",
    generatedAt: new Date().toISOString(),
    scriptVersion: SCRIPT_VERSION,
    branch: gitBranch(),
    commit: gitOutput(["rev-parse", "HEAD"]),
    sourceWorktree: "NAV-10 acceptance working tree (uncommitted at capture)",
    build: "production apps/web/dist served by isolated real-server e2e fixture",
    fixture:
      "temporary data dir + synthetic model catalog/probe + synthetic WebSearchService; deterministic safe host/metrics fixtures; empty/loading/error read overrides declared per state",
    freezePrototype: "docs/prototypes/ui-redesign/v3.2.1 (unmodified)",
    environment: {
      os: `${process.platform} ${process.platform === "darwin" ? process.getSystemVersion?.() ?? "" : ""}`.trim(),
      arch: process.arch,
      node: process.version,
      pnpm: runCommand("pnpm", ["--version"]).trim(),
      chromium: browser.version(),
      playwright: runCommand("pnpm", ["exec", "playwright", "--version"]).trim(),
      locale: "zh-CN",
      timezone: "Asia/Shanghai",
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
      fixedTime: new Date(FIXED_TIME).toISOString(),
      themeEmulation:
        "light/dark via localStorage larness.theme; system-* stores system and sets prefers-color-scheme",
      fonts: "system fonts (Playwright Chromium on macOS); document.fonts.ready awaited",
    },
    matrices: {
      formalViewports: FORMAL_VIEWPORTS,
      themes: ["light", "dark", "system-light", "system-dark"],
      breakpoints: ["outer 899↔900", "management content container 899↔900 (viewport 1131↔1132)"],
      extras: ["landscape 844x390", "short/keyboard 390x420 & 320x320", "safe-area simulation"],
      stateKinds: [
        "settings home",
        "appearance desktop page/mobile sheet",
        "models list/empty/loading/error/catalog error/missing",
        "connection detail/long label/overlays/testing",
        "add connection/validation",
        "web search list/empty/loading/error/add/edit/quota/delete/test result/testing/validation",
        "memory project/global list/detail/create/empty/missing/error/loading/disabled/invalid-project/unsaved/forget/validation",
        "login/about/metrics error/version unknown",
        "workspace shell/mobile drawer",
        "compat jobs/service-ops dialogs",
      ],
    },
    states: manifestStates,
    failures,
    conclusion: failures.length === 0 ? "stable" : "failed",
  };

  const contrastChecks = buildContrastChecks();
  const contrastFailures = contrastChecks.filter((item) => !item.passed);
  const reportStates = results.map((entry) => ({
    id: entry.id,
    matrix: entry.state.matrix,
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
          document: entry.geometry.scroll,
          theme: entry.geometry.theme,
          shell: entry.geometry.shell,
          sidebar: entry.geometry.sidebar,
          main: entry.geometry.main,
          workspace: entry.geometry.workspace,
          h1: entry.geometry.h1,
          h2: entry.geometry.h2,
          list: entry.geometry.list,
          icon30: entry.geometry.icon30,
          switches: entry.geometry.switches,
          dialog: entry.geometry.dialog,
          toast: entry.geometry.toast,
          safeArea: entry.geometry.safeArea,
          textChecks: entry.geometry.textChecks,
        }
      : null,
  }));
  const stateFailures = reportStates.filter((item) => item.status !== "pass");
  const geometryReport = {
    schema: 1,
    kind: "stage2-geometry-contrast-report",
    generatedAt: new Date().toISOString(),
    sourceManifest: ".artifacts/visual/155/review-d/manifest.json",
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
      document: "scrollWidth <= clientWidth + 1 (document and body)",
      theme: "html[data-theme] and computed color-scheme match resolved theme; larness.theme matches stored setting",
      managementShell: {
        desktop:
          "sidebar visible width 232±1; main width viewport-232±1; workspace hidden+inert+aria-hidden",
        mobile: "sidebar hidden; main width viewport±1; workspace hidden+inert+aria-hidden",
      },
      title: {
        primary: "desktop 26/32/600; mobile 32/38/600",
        responsive: "desktop 26/32/600; mobile 17/22/600",
        detail: "desktop 22/28/600; mobile 17/22/600",
        splitDetail: "content width >=900: list page header remains 26/32/600; detail uses panel heading",
      },
      rows: "visible .ds-list-row >= 54px (tolerance 1); grouped surface radius 18px",
      icons: "visible 30px icon containers are 30×30±0.5",
      switches: "visible switch tracks 46×28±0.5",
      dialogs: {
        dialog: "radius 22px; fully inside viewport",
        sheet: "top radius 26px; bottom anchored to viewport; grabber visible; max 86% viewport height (+2px tolerance)",
        legacyCompatDialogs: "visibility/title only (unchanged legacy Jobs/ServiceOps)",
      },
      safeArea: "injected tokens top 47px / bottom 34px / left 24px / right 24px; sheet bottom padding includes bottom safe area",
      contrast: "same alpha-composited WCAG ratio formula and thresholds as DS-2",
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
      stateFailures.length === 0 && contrastFailures.length === 0 ? "passed" : "failed",
  };

  const manifestPath = path.join(EVIDENCE_DIR, "manifest.json");
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const geometryPath = path.join(EVIDENCE_DIR, "geometry-contrast-report.json");
  writeFileSync(geometryPath, `${JSON.stringify(geometryReport, null, 2)}\n`);
  formatEvidenceJson(manifestPath);
  formatEvidenceJson(geometryPath);
  return { manifest, geometryReport };
}

function buildPrototypeComparisons() {
  const pairs = [
    {
      id: "models-1440x900-light",
      proto: "v321-d-settings-models-1440x900.png",
      current: "mx-models-list-1440x900-light.png",
      scope: "desktop models list: 232 sidebar, 26/32 title, grouped list/rows, add row",
    },
    {
      id: "appearance-1440x900-light",
      proto: "v321-d-settings-appearance-1440x900.png",
      current: "mx-appearance-1440x900-light.png",
      scope: "desktop appearance: title, grouped surface, three radio rows, tones/check",
    },
    {
      id: "connection-1024x768-light",
      proto: "v321-d-settings-connection-1024x768.png",
      current: "mx-connection-detail-1024x768-light.png",
      scope: "desktop single-column connection detail: detail title/back, connection header, model rows/switches, management rows",
    },
    {
      id: "m-settings-390x844-light",
      proto: "v321-m-settings-390x844.png",
      current: "mx-settings-home-390x844-light.png",
      scope: "mobile settings home: compact header, 32/38 title, grouped lists/summaries, management group, logout",
    },
    {
      id: "m-models-390x844-light",
      proto: "v321-m-settings-models-390x844.png",
      current: "mx-models-list-390x844-light.png",
      scope: "mobile models list: compact nav 17/22 centered, rows, add row, no horizontal overflow",
    },
    {
      id: "m-appearance-sheet-390x844-light",
      proto: "v321-m-settings-sheet-390x844.png",
      current: "mx-appearance-390x844-light.png",
      scope: "mobile appearance bottom sheet: top radius, grabber, title/close, rows, safe-area padding",
    },
    {
      id: "shell-automation-ref-1440x900-light",
      proto: "v321-d-automation-1440x900.png",
      current: "mx-settings-home-1440x900-light.png",
      scope: "management shell reference only: sidebar/grouping/title skeleton (automation page itself is out of stage 2 scope)",
    },
  ];
  return pairs.map((pair) => ({
    ...pair,
    output: `prototype-side-by-side/${pair.id}.png`,
  }));
}

function composePrototypeSideBySide() {
  rmSync(SIDE_BY_SIDE_DIR, { recursive: true, force: true });
  ensureDir(SIDE_BY_SIDE_DIR);
  const pairs = buildPrototypeComparisons().filter((pair) => {
    const current = path.join(SCREEN_DIR, pair.current);
    const proto = path.join(PROTOTYPE_DIR, pair.proto);
    if (!existsSync(current) || !existsSync(proto)) {
      console.warn(`[stage2] skip prototype pair ${pair.id}: missing file`);
      return false;
    }
    return true;
  });
  const scratchScript = path.join(SCRATCH_DIR, "compose-prototypes.py");
  const pairsJson = path.join(SCRATCH_DIR, "prototype-pairs.json");
  writeFileSync(pairsJson, JSON.stringify(pairs, null, 2));
  writeFileSync(
    scratchScript,
    `import json, sys
from PIL import Image, ImageDraw
pairs = json.load(open(sys.argv[1], encoding="utf8"))
root = sys.argv[2]
proto_dir = sys.argv[3]
screen_dir = sys.argv[4]
out_dir = sys.argv[5]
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
    ROOT,
    PROTOTYPE_DIR,
    SCREEN_DIR,
    SIDE_BY_SIDE_DIR,
  ]);
  const comparisonManifest = {
    schema: 1,
    kind: "stage2-prototype-side-by-side",
    generatedAt: new Date().toISOString(),
    note: "Left: frozen docs/prototypes/ui-redesign/v3.2.1 screenshots (unmodified). Right: captured production build.",
    pairs: pairs.map((pair) => ({
      ...pair,
      currentPath: path.posix.join("screens", pair.current),
      protoSource: `docs/prototypes/ui-redesign/v3.2.1/screenshots/${pair.proto}`,
      widthGapPx: 24,
      labelHeightPx: 28,
    })),
    composed: Number(output.trim().split("\n").filter(Boolean).at(-1) ?? 0),
  };
  const comparisonPath = path.join(EVIDENCE_DIR, "prototype-comparison.json");
  writeFileSync(comparisonPath, `${JSON.stringify(comparisonManifest, null, 2)}\n`);
  formatEvidenceJson(comparisonPath);
  return comparisonManifest;
}

function scanEvidenceSecrets() {
  const evidenceRoot = path.join(ROOT, ".artifacts/visual/155");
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
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (full === path.join(EVIDENCE_DIR, "secret-scan.json")) continue;
      if (entry.isDirectory()) {
        walk(full);
      } else if (textExtensions.has(path.extname(entry.name))) {
        scannedText += 1;
        const content = readFileSync(full, "utf8");
        for (const pattern of patterns) {
          pattern.regex.lastIndex = 0;
          let match = pattern.regex.exec(content);
          while (match !== null) {
            hits.push({
              file: path.relative(evidenceRoot, full),
              pattern: pattern.name,
              matchedLength: match[0].length,
            });
            match = pattern.regex.exec(content);
          }
        }
      } else if (path.extname(entry.name) === ".png") {
        scannedPng += 1;
      }
    }
  };
  walk(evidenceRoot);

  // PNG metadata scan via Pillow (tEXt/iTXt/zTXt/EXIF), no OCR of pixels.
  const metadataScript = path.join(SCRATCH_DIR, "scan-png-metadata.py");
  const metadataJson = path.join(SCRATCH_DIR, "png-metadata.json");
  writeFileSync(
    metadataScript,
    `import json, os, sys
from PIL import Image
root = sys.argv[1]
out = {}
for base, _dirs, files in os.walk(root):
    for name in sorted(files):
        if not name.lower().endswith(".png"):
            continue
        path = os.path.join(base, name)
        rel = os.path.relpath(path, root)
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
    runCommand("python3", [metadataScript, evidenceRoot, metadataJson]);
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
    kind: "stage2-secret-scan",
    generatedAt: new Date().toISOString(),
    method:
      "text scan (.json/.md/.txt) + PNG metadata scan (Pillow info/EXIF, no pixel OCR); no seeded API keys, CSRF, cookie, poll token, secretRef or local absolute path allowed",
    scannedTextFiles: scannedText,
    scannedPngs: scannedPng,
    patterns: patterns.map((pattern) => pattern.name),
    hits,
    conclusion: hits.length === 0 ? "passed" : "failed",
  };
  const scanPath = path.join(EVIDENCE_DIR, "secret-scan.json");
  writeFileSync(scanPath, `${JSON.stringify(report, null, 2)}\n`);
  formatEvidenceJson(scanPath);
  return report;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return;
  if (options.scanOnly) {
    ensureDir(EVIDENCE_DIR);
    ensureDir(SCRATCH_DIR);
    const secretScan = scanEvidenceSecrets();
    console.log(
      `[stage2] secret scan text=${secretScan.scannedTextFiles} png=${secretScan.scannedPngs} hits=${secretScan.hits.length}`,
    );
    if (secretScan.hits.length > 0) process.exitCode = 1;
    return;
  }
  if (!options.skipBuild) {
    console.log("[stage2] building production web bundle");
    runCommand("pnpm", ["--filter", "@larness/web", "build"]);
  }
  ensureDir(EVIDENCE_DIR);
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
    console.log("[stage2] registering passkey and seeding isolated fixture");
    const auth = await bootstrapAuthenticatedContext(browser);
    let fixture;
    try {
      fixture = await seedFixture(auth.page);
      fixtureRoot = fixture.fixtureRoot;
    } finally {
      await auth.context.close();
    }
    let states = buildStates(fixture);
    if (options.only !== null) {
      states = states.filter((state) => state.id.includes(options.only));
      if (states.length === 0) throw new Error(`no states matched --only ${options.only}`);
    }
    if (options.list) {
      for (const state of states) console.log(`${state.id} ${state.viewportName} ${state.theme}`);
      return;
    }
    rmSync(path.join(SCRATCH_DIR, "mismatch"), { recursive: true, force: true });
    console.log(`[stage2] capturing ${states.length} states (two hash passes each)`);
    const { results, failures } = await captureAll(browser, states, auth.cookies);
    const { geometryReport } = await writeEvidence(browser, states, results, failures);
    if (!options.skipComposite && options.only === null) {
      composePrototypeSideBySide();
    }
    const secretScan = scanEvidenceSecrets();
    console.log(
      `[stage2] states=${states.length} failed=${failures.length} contrastFailures=${geometryReport.summary.contrastFailures} secretHits=${secretScan.hits.length}`,
    );
    if (failures.length > 0 || geometryReport.summary.contrastFailures > 0 || secretScan.hits.length > 0) {
      console.error(JSON.stringify(failures.slice(0, 10), null, 2));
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
