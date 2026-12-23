#!/usr/bin/env node
/**
 * Stage 4 (157) resource workspace visual acceptance harness.
 *
 * Builds the production web bundle, runs it against the isolated real-server
 * e2e fixture (temporary data dir, git repository, files, terminals, processes
 * and preview gateway), captures the viewport × theme × resource-state matrix
 * twice for SHA-256 stability, validates DOM geometry, touch targets, contrast,
 * preview isolation, secret scan, frozen prototype side-by-side comparisons
 * and previous-stage regression baselines.
 *
 * Outputs (local, not committed):
 *   .artifacts/visual/157/screens/<id>.png
 *   .artifacts/visual/157/manifest.json
 *   .artifacts/visual/157/geometry-contrast-report.json
 *   .artifacts/visual/157/secret-scan.json
 *   .artifacts/visual/157/prototype-comparison.json
 *   .artifacts/visual/157/prototype-side-by-side/*.png
 *   .artifacts/visual/157/regression.json
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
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
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { chromium } from "@playwright/test";
import {
  acceptanceConclusion,
  contrastPairIssues,
  contrastRatio,
  evidenceScope,
  findMissingFiles,
  matrixChangeRecovery,
  previewIsolationIssues,
  sha256File,
  STAGE3_BASELINE_DIR,
  STAGE4_BASELINE_DIR,
  STAGE4_BASELINE_MANIFEST_PATH,
  STAGE4_CURATED_BASELINE_IDS,
  STAGE4_EXPECTED_MANIFEST_PATH,
  STAGE4_FULL_EVIDENCE_DIR,
  STAGE4_PARTIAL_EVIDENCE_DIR,
  touchTargetIssues,
  validateBaselineManifest,
  validateBaselineProvenance,
  validateExpectedManifest,
  validateLocalEvidenceProvenance,
  validateStateIdSet,
} from "./visual-stage4-gate.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EVIDENCE_DIR = path.join(ROOT, STAGE4_FULL_EVIDENCE_DIR);
const PARTIAL_DIR = path.join(ROOT, STAGE4_PARTIAL_EVIDENCE_DIR);
let RUN_DIR = EVIDENCE_DIR;
const SCRATCH_DIR = path.join(ROOT, "test-results/visual-stage4");
const PROTOTYPE_DIR = path.join(ROOT, "docs/prototypes/ui-redesign/v3.2.1/screenshots");
const DESIGN_TOKENS_FILE = path.join(ROOT, "apps/web/src/styles/design-tokens.css");
const EXPECTED_STATES_FILE = path.join(ROOT, STAGE4_EXPECTED_MANIFEST_PATH);
const STAGE4_BASELINE_ABS = path.join(ROOT, STAGE4_BASELINE_DIR);
const STAGE3_BASELINE_ABS = path.join(ROOT, STAGE3_BASELINE_DIR);
const SCRIPT_VERSION = "1.0.0-stage4";
const FIXED_TIME = Date.UTC(2026, 11, 22, 10, 0, 0);
const PORT = Number(process.env.LARNESS_STAGE4_PORT ?? 3741);
const PREVIEW_PORT = Number(process.env.LARNESS_STAGE4_PREVIEW_PORT ?? 3740);
const SERVER_URL = `http://localhost:${PORT}`;
// Serialize state captures by default: concurrent contexts sharing the
// Chromium raster/font/icon cache can differ by a few anti-aliased pixels.
// Callers may opt into LARNESS_STAGE4_CONCURRENCY > 1 for faster local probes.
const CONCURRENCY = Number(process.env.LARNESS_STAGE4_CONCURRENCY ?? 1);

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
  "390x420": { width: 390, height: 420 },
  "700x390": { width: 700, height: 390 },
  "844x390": { width: 844, height: 390 },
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
  const options = {
    skipBuild: false,
    only: null,
    list: false,
    skipComposite: false,
    scanOnly: false,
    printIds: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--skip-build") options.skipBuild = true;
    else if (arg === "--only") options.only = argv[++index] ?? null;
    else if (arg === "--list") options.list = true;
    else if (arg === "--print-ids") options.printIds = true;
    else if (arg === "--skip-composite") options.skipComposite = true;
    else if (arg === "--scan-only") options.scanOnly = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/visual-stage4.mjs [--skip-build] [--only <id-substring>] [--list] [--print-ids] [--skip-composite] [--scan-only]",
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

function assertOutputsIgnored() {
  const probes = [
    ".artifacts/visual/157/screens/probe.png",
    ".artifacts/visual/157/manifest.json",
    ".artifacts/visual/157-partial/manifest.json",
    "test-results/visual-stage4/probe",
  ];
  for (const probe of probes) {
    const result = spawnSync("git", ["check-ignore", "-q", probe], { cwd: ROOT });
    if (result.status !== 0) {
      throw new Error(
        `visual gate output path is not ignored by Git: ${probe}. Update .gitignore; do not commit batch evidence.`,
      );
    }
  }
}

function gitBranch() {
  return spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: ROOT, encoding: "utf8" })
    .stdout.trim();
}

function gitHead() {
  return spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
}

function gitWorktreeState() {
  const status = spawnSync(
    "git",
    ["status", "--porcelain=v1", "--untracked-files=all"],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (status.status !== 0) {
    throw new Error(`git status failed: ${status.stderr ?? ""}`);
  }
  const raw = status.stdout ?? "";
  return { clean: raw.trim().length === 0, statusSha256: sha256(raw) };
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        server.close();
        reject(new Error("missing port address"));
        return;
      }
      const port = address.port;
      server.close(() => resolve(port));
    });
  });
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

async function bootstrapAuth(browser) {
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
  await page.getByRole("button", { name: "注册 Passkey", exact: true }).click();
  const panel = page.locator("[data-request-id][data-stage='waiting']");
  await panel.waitFor({ state: "visible", timeout: 25_000 });
  const requestId = await panel.getAttribute("data-request-id");
  if (requestId === null) throw new Error("registration request id missing");
  const approved = approvePairing(requestId);
  await page.getByLabel("配对码").fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  await page.getByRole("button", { name: "创建 Passkey", exact: true }).click();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 25_000 });
  return { context, page };
}

async function api(page, pathname, method = "GET", body = undefined, headers = {}) {
  return page.evaluate(
    async ({ pathname, method, body, headers }) => {
      const sessionResponse = await fetch("/api/auth/session");
      const session = await sessionResponse.json();
      const merged = { ...headers };
      if (body !== undefined) merged["content-type"] = "application/json";
      if (session?.csrfToken) merged["x-csrf-token"] = session.csrfToken;
      const response = await fetch(pathname, {
        method,
        headers: merged,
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
    { pathname, method, body, headers },
  );
}

async function apiOk(page, pathname, method = "GET", body = undefined, headers = {}) {
  const result = await api(page, pathname, method, body, headers);
  if (result.status < 200 || result.status >= 300) {
    const code =
      result.data && typeof result.data === "object" && "code" in result.data
        ? String(result.data.code)
        : "unknown";
    throw new Error(`${method} ${pathname} failed: HTTP ${result.status} (${code})`);
  }
  return result.data;
}

async function waitForSessionEvent(page, sessionId, type, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const pageData = await apiOk(page, `/api/sessions/${sessionId}/events?after=0&limit=500`);
    if ((pageData.items ?? []).some((event) => event.type === type)) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${type}`);
}

function git(repo, args, env = {}) {
  return execFileSync("git", args, {
    cwd: repo,
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", ...env },
  }).trim();
}

async function sendTurn(page, sessionId, input) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const result = await api(page, `/api/sessions/${sessionId}/turns`, "POST", { input });
    if (result.status >= 200 && result.status < 300) return result.data;
    if (result.status === 409 || result.status === 423) {
      await sleep(120);
      continue;
    }
    throw new Error(`POST turns failed: HTTP ${result.status}`);
  }
  throw new Error("POST turns stayed busy");
}

async function seedFixture(page) {
  const base = mkdtempSync(path.join(tmpdir(), "larness-stage4-"));
  const projectDir = path.join(base, "project");
  mkdirSync(path.join(projectDir, "src"), { recursive: true });
  writeFileSync(path.join(projectDir, "README.md"), "# 资源工作区验收\n\n阶段 4 视觉夹具。\n");
  writeFileSync(path.join(projectDir, "note.txt"), "one\n");
  writeFileSync(path.join(projectDir, "conflict-light.txt"), "seed\n");
  writeFileSync(path.join(projectDir, "conflict-dark.txt"), "seed\n");
  writeFileSync(
    path.join(projectDir, "src", "app.ts"),
    'export const appName = "larness-stage4";\nexport const ready = true;\n',
  );
  const fixedDate = "2026-12-20T10:00:00Z";
  git(projectDir, ["init", "-q", "-b", "main"]);
  git(projectDir, ["config", "user.name", "Stage 4"]);
  git(projectDir, ["config", "user.email", "stage4@example.com"]);
  git(projectDir, ["add", "."]);
  git(projectDir, ["commit", "-q", "-m", "initial workspace"], {
    GIT_AUTHOR_DATE: fixedDate,
    GIT_COMMITTER_DATE: fixedDate,
  });
  git(projectDir, ["checkout", "-qb", "feat/history"]);
  writeFileSync(path.join(projectDir, "src", "history.ts"), "export const history = true;\n");
  git(projectDir, ["add", "src/history.ts"]);
  git(projectDir, ["commit", "-q", "-m", "feat adds history"], {
    GIT_AUTHOR_DATE: "2026-12-20T10:05:00Z",
    GIT_COMMITTER_DATE: "2026-12-20T10:05:00Z",
  });
  git(projectDir, ["checkout", "-q", "main"]);
  writeFileSync(path.join(projectDir, "note.txt"), "two\n");
  git(projectDir, ["commit", "-qam", "main changes note"], {
    GIT_AUTHOR_DATE: "2026-12-20T10:10:00Z",
    GIT_COMMITTER_DATE: "2026-12-20T10:10:00Z",
  });
  git(projectDir, ["merge", "-q", "--no-ff", "feat/history", "-m", "Merge branch 'feat/history'"], {
    GIT_AUTHOR_DATE: "2026-12-20T10:15:00Z",
    GIT_COMMITTER_DATE: "2026-12-20T10:15:00Z",
  });
  writeFileSync(path.join(projectDir, "note.txt"), "three\n");
  writeFileSync(path.join(projectDir, "README.md"), "# 资源工作区验收\n\n阶段 4 视觉夹具（未暂存）。\n");
  writeFileSync(
    path.join(projectDir, "src", "app.ts"),
    'export const appName = "larness-stage4";\nexport const ready = true;\nexport const staged = true;\n',
  );
  git(projectDir, ["add", "src/app.ts"]);
  writeFileSync(path.join(projectDir, "src", "new.ts"), "export const untracked = true;\n");

  const credentials = await apiOk(page, "/api/credentials");
  const e2eCredential = credentials.credentials.find((item) => item.label === "E2E Key");
  if (e2eCredential === undefined) throw new Error("fixture credential E2E Key missing");
  const project = await apiOk(page, "/api/projects", "POST", {
    name: "资源工作区验收",
    rootPath: projectDir,
  });
  await apiOk(page, `/api/projects/${project.id}`, "PATCH", {
    settings: { defaultApprovalPolicyId: "autonomous" },
  });
  const session = await apiOk(page, "/api/sessions", "POST", {
    projectId: project.id,
    title: "资源工作区验收",
  });
  await sendTurn(page, session.id, "list");
  await waitForSessionEvent(page, session.id, "turn.completed", 25_000);

  const terminalIds = {};
  const terminalTitles = {
    light: "开发终端 light",
    dark: "开发终端 dark",
    mobile: "开发终端",
    disconnected: "开发终端",
  };
  for (const slot of ["light", "dark", "mobile", "disconnected"]) {
    const created = await apiOk(
      page,
      "/api/terminals",
      "POST",
      { scope: { projectId: project.id }, riskAcknowledged: true },
      { "Idempotency-Key": `stage4-visual-terminal-${slot}` },
    );
    await apiOk(page, `/api/terminals/${created.id}/rename`, "POST", {
      title: terminalTitles[slot],
    });
    terminalIds[slot] = created.id;
  }
  const endedTerminal = await apiOk(
    page,
    "/api/terminals",
    "POST",
    { scope: { projectId: project.id }, riskAcknowledged: true },
    { "Idempotency-Key": "stage4-visual-terminal-ended" },
  );
  await apiOk(page, `/api/terminals/${endedTerminal.id}/rename`, "POST", {
    title: "已结束终端",
  });
  await apiOk(page, `/api/terminals/${endedTerminal.id}/terminate`, "POST", { confirmed: true });

  const servePort = await freePort();
  const holdPort = await freePort();
  const processSession = await apiOk(page, "/api/sessions", "POST", {
    projectId: project.id,
    title: "进程夹具",
  });
  await sendTurn(page, processSession.id, `process serve ${servePort}`);
  await waitForSessionEvent(page, processSession.id, "turn.completed", 25_000);
  await sendTurn(page, processSession.id, `process hold ${holdPort}`);
  await waitForSessionEvent(page, processSession.id, "turn.completed", 25_000);
  let webProcess;
  let workerProcess;
  const processDeadline = Date.now() + 12_000;
  while (Date.now() < processDeadline && (!webProcess || !workerProcess)) {
    const processes = await apiOk(page, `/api/processes?projectId=${project.id}`);
    webProcess = processes.items.find((row) => row.name === "web-fixture");
    workerProcess = processes.items.find((row) => row.name === "worker-fixture");
    if (!webProcess || !workerProcess) await sleep(150);
  }
  if (!webProcess || !workerProcess) {
    const events = await apiOk(page, `/api/sessions/${processSession.id}/events?after=0&limit=100`);
    throw new Error(
      `visual process fixtures missing events=${JSON.stringify(events.items.slice(-8).map((event) => [event.type, event.payload?.errorCode ?? event.payload?.decision ?? null]))}`,
    );
  }

  await page.evaluate(
    ({ projectId, sessionId }) => {
      const raw = localStorage.getItem("larness.nav.v1");
      const parsed = raw === null ? { state: {}, version: 1 } : JSON.parse(raw);
      parsed.state = { ...(parsed.state ?? {}), projectId, sessionId, draftSession: null };
      localStorage.setItem("larness.nav.v1", JSON.stringify(parsed));
    },
    { projectId: project.id, sessionId: session.id },
  );
  await page.goto(`${SERVER_URL}/`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 25_000 });
  await page.getByRole("heading", { level: 1, name: "资源工作区验收" }).waitFor({ timeout: 20_000 });
  const storageState = await page.context().storageState();

  return {
    fixtureRoot: base,
    projectDir,
    projectId: project.id,
    projectName: project.name,
    sessionId: session.id,
    sessionTitle: "资源工作区验收",
    terminalIds,
    endedTerminalId: endedTerminal.id,
    servePort,
    holdPort,
    webProcessId: webProcess.id,
    workerProcessId: workerProcess.id,
    webProcessPid: webProcess.pid ?? null,
    workerProcessPid: workerProcess.pid ?? null,
    storageState,
    async cleanup() {
      try {
        const headers = { "content-type": "application/json" };
        const auth = await api(page, "/api/auth/session");
        headers["x-csrf-token"] = auth.data?.csrfToken ?? "";
        for (const row of (await api(page, `/api/processes?projectId=${project.id}`)).data?.items ?? []) {
          await api(page, `/api/processes/${row.id}/stop`, "POST", {}, headers);
        }
        for (const row of (await api(page, `/api/terminals?projectId=${project.id}&limit=200`)).data?.items ?? []) {
          await api(page, `/api/terminals/${row.id}/terminate`, "POST", { confirmed: true }, headers);
        }
        await api(page, `/api/projects/${project.id}`, "DELETE", undefined, headers);
      } catch {
        // fixture cleanup is best effort; temp dirs are still removed
      }
      rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    },
  };
}

function resourceLayout(overrides = {}) {
  return JSON.stringify({
    state: {
      workspaceCollapsed: false,
      workspaceExpanded: false,
      conversationWidth: null,
      treeVisible: true,
      ...overrides,
    },
    version: 1,
  });
}

function makeTab(fixture, overrides) {
  const kind = overrides.kind;
  const projectId = fixture.projectId;
  const base = {
    id: overrides.id,
    kind,
    resourceId: overrides.resourceId,
    title: overrides.title,
    projectId,
    sourceSessionId: null,
    originType: "project",
    createdAt: FIXED_TIME,
    ...overrides,
  };
  if (kind === "files" && overrides.file) base.viewKey = `file:${overrides.resourceId}`;
  else if (kind === "git-diff" && overrides.git) base.viewKey = overrides.viewKey ?? `diff:${projectId}:worktree:${overrides.git.path}`;
  else if (kind === "browser" && overrides.browser)
    base.viewKey = `browser:${overrides.browser.serviceId}:${overrides.browser.path}`;
  else base.viewKey = `${kind}:${overrides.resourceId}`;
  return base;
}

function makeWindow(id, tabs) {
  return {
    id,
    tabs,
    activeTabId: tabs[0]?.id ?? null,
    filter: { mode: "all" },
    x: 0,
    y: 0,
    width: 1000,
    height: 700,
    z: 15,
    minimized: false,
    maximized: false,
    pinned: false,
    restore: null,
  };
}

function fileWindow(fixture, pathName = "note.txt") {
  const tab = makeTab(fixture, {
    id: `tab-file-${pathName}`,
    kind: "files",
    resourceId: pathName,
    title: pathName,
    file: { scope: { projectId: fixture.projectId }, path: pathName },
    preview: false,
  });
  return makeWindow("win-files", [tab]);
}

function gitDiffWindow(fixture) {
  const tab = makeTab(fixture, {
    id: "tab-diff-note",
    kind: "git-diff",
    resourceId: `diff:${fixture.projectId}:note.txt`,
    title: "note.txt",
    git: { kind: "worktree", path: "note.txt", staged: false },
  });
  return makeWindow("win-diff", [tab]);
}

function terminalWindow(fixture, terminalId = fixture.terminalId, title = "开发终端") {
  const tab = makeTab(fixture, {
    id: `tab-terminal-${terminalId}`,
    kind: "terminal",
    resourceId: terminalId,
    title,
  });
  return makeWindow("win-terminal", [tab]);
}

function browserWindow(fixture, processId, title) {
  const tab = makeTab(fixture, {
    id: `tab-preview-${processId}`,
    kind: "browser",
    resourceId: `browser:${processId}:/`,
    title,
    browser: { serviceId: processId, path: "/", targetKind: "process" },
  });
  return makeWindow("win-browser", [tab]);
}

function windowsStorage(windows) {
  const list = Array.isArray(windows) ? windows : windows ? [windows] : [];
  return JSON.stringify({
    state: { windows: list, focusedId: list[0]?.id ?? null, zCounter: 20, lastFilters: {} },
    version: 5,
  });
}

function addState(states, ids, state) {
  if (ids.has(state.id)) throw new Error(`duplicate visual state id: ${state.id}`);
  ids.add(state.id);
  states.push({
    matrix: "stage4-resources",
    label: state.kind,
    showWorkspace: true,
    ...state,
    viewport: VIEWPORTS[state.viewportName],
  });
}

function buildStates(fixture) {
  const states = [];
  const ids = new Set();
  const desktop = "1440x900";
  for (const viewportName of FORMAL_VIEWPORTS) {
    for (const theme of ["light", "dark"]) {
      addState(states, ids, {
        id: `layout-${viewportName}-${theme}`,
        matrix: "formal-9x2-layout",
        kind: "layout",
        label: `资源工作区布局 ${viewportName} ${theme}`,
        viewportName,
        theme,
      });
    }
  }
  for (const theme of ["system-light", "system-dark"]) {
    addState(states, ids, {
      id: `layout-${desktop}-${theme}`,
      matrix: "system-theme",
      kind: "layout",
      label: `系统主题 ${theme}`,
      viewportName: desktop,
      theme,
    });
    addState(states, ids, {
      id: `mobile-files-390x844-${theme}`,
      matrix: "system-theme",
      kind: "layout",
      label: `移动系统主题 ${theme}`,
      viewportName: "390x844",
      theme,
    });
  }

  for (const theme of ["light", "dark"]) {
    const addDesktop = (kind, extra = {}) =>
      addState(states, ids, {
        id: `${kind}-${desktop}-${theme}`,
        matrix: "desktop-resource-states",
        kind,
        label: `${kind} ${desktop} ${theme}`,
        viewportName: desktop,
        theme,
        ...extra,
      });
    addDesktop("files-tree", { kind: "files-tree" });
    addDesktop("files-editor", { kind: "files-editor", windows: fileWindow(fixture) });
    addDesktop("transfers", { kind: "transfers" });
    addDesktop("git-changes", { kind: "git-changes" });
    addDesktop("git-history", { kind: "git-history" });
    addDesktop("git-diff", { kind: "git-diff", windows: gitDiffWindow(fixture) });
    addDesktop("services-list", { kind: "services-list" });
    addDesktop("services-detail", { kind: "services-detail" });
    addDesktop("preview-list", { kind: "preview-list" });
    addDesktop("preview-error", {
      kind: "preview-error",
      windows: browserWindow(fixture, fixture.workerProcessId, "预览 worker-fixture"),
    });
    addDesktop("preview-live", {
      kind: "preview-live",
      windows: browserWindow(fixture, fixture.webProcessId, "预览 web-fixture"),
    });
    addDesktop("layout-fullwidth", {
      kind: "layout-fullwidth",
      label: `工作空间全宽 ${desktop} ${theme}`,
      layout: resourceLayout({ workspaceExpanded: true }),
    });
    addDesktop("layout-collapsed", {
      kind: "layout-collapsed",
      label: `折叠资源区 ${desktop} ${theme}`,
      layout: resourceLayout({ workspaceCollapsed: true }),
      showWorkspace: false,
    });
    addDesktop("conflict", {
      kind: "conflict",
      label: `文件冲突 ${desktop} ${theme}`,
      windows: fileWindow(fixture, `conflict-${theme}.txt`),
      conflictFile: `conflict-${theme}.txt`,
    });
    addDesktop("terminal-running", {
      kind: "terminal-running",
      windows: terminalWindow(fixture, fixture.terminalIds[theme], `开发终端 ${theme}`),
    });
  }
  addState(states, ids, {
    id: `layout-tree-hidden-${desktop}-light`,
    matrix: "desktop-resource-states",
    kind: "files-tree-hidden",
    label: "隐藏文件树",
    viewportName: desktop,
    theme: "light",
    layout: resourceLayout({ treeVisible: false }),
  });
  addState(states, ids, {
    id: `terminal-ended-${desktop}-light`,
    matrix: "terminal-states",
    kind: "terminal-ended",
    label: "终端已终止",
    viewportName: desktop,
    theme: "light",
    windows: terminalWindow(fixture, fixture.endedTerminalId, "旧终端"),
  });
  addState(states, ids, {
    id: `terminal-unavailable-${desktop}-dark`,
    matrix: "terminal-states",
    kind: "terminal-unavailable",
    label: "终端不可用",
    viewportName: desktop,
    theme: "dark",
    windows: terminalWindow(fixture, "term_missing_visual", "终端"),
  });
  addState(states, ids, {
    id: `terminal-disconnected-${desktop}-dark`,
    matrix: "terminal-states",
    kind: "terminal-disconnected",
    label: "终端断线重连",
    viewportName: desktop,
    theme: "dark",
    windows: terminalWindow(fixture, fixture.terminalIds.disconnected, "开发终端"),
    disconnectTerminal: true,
  });

  for (const theme of ["light", "dark"]) {
    addState(states, ids, {
      id: `mobile-editor-390x844-${theme}`,
      matrix: "mobile-resource-states",
      kind: "mobile-editor",
      label: `移动文件编辑 ${theme}`,
      viewportName: "390x844",
      theme,
      windows: fileWindow(fixture),
    });
    addState(states, ids, {
      id: `mobile-services-390x844-${theme}`,
      matrix: "mobile-resource-states",
      kind: "mobile-services",
      label: `移动服务列表 ${theme}`,
      viewportName: "390x844",
      theme,
    });
    addState(states, ids, {
      id: `mobile-open-views-390x844-${theme}`,
      matrix: "mobile-resource-states",
      kind: "mobile-open-views",
      label: `移动已打开视图 ${theme}`,
      viewportName: "390x844",
      theme,
      windows: fileWindow(fixture),
    });
  }
  addState(states, ids, {
    id: "mobile-service-detail-390x844-light",
    matrix: "mobile-resource-states",
    kind: "mobile-service-detail",
    label: "移动服务详情",
    viewportName: "390x844",
    theme: "light",
  });
  addState(states, ids, {
    id: "mobile-terminal-390x844-dark",
    matrix: "mobile-resource-states",
    kind: "mobile-terminal",
    label: "移动终端与快捷栏",
    viewportName: "390x844",
    theme: "dark",
    windows: terminalWindow(fixture, fixture.terminalIds.mobile, "开发终端"),
  });
  addState(states, ids, {
    id: "mobile-preview-390x844-light",
    matrix: "mobile-resource-states",
    kind: "mobile-preview",
    label: "移动预览列表",
    viewportName: "390x844",
    theme: "light",
  });
  addState(states, ids, {
    id: "mobile-transfers-390x844-light",
    matrix: "mobile-resource-states",
    kind: "mobile-transfers",
    label: "移动传输",
    viewportName: "390x844",
    theme: "light",
  });
  addState(states, ids, {
    id: "mobile-git-changes-390x844-light",
    matrix: "mobile-resource-states",
    kind: "mobile-git-changes",
    label: "移动 Git 更改",
    viewportName: "390x844",
    theme: "light",
  });
  addState(states, ids, {
    id: "mobile-git-diff-390x844-dark",
    matrix: "mobile-resource-states",
    kind: "mobile-git-diff",
    label: "移动 Git 差异",
    viewportName: "390x844",
    theme: "dark",
    windows: gitDiffWindow(fixture),
  });
  addState(states, ids, {
    id: "mobile-safe-area-390x844-light",
    matrix: "mobile-boundaries",
    kind: "layout",
    label: "移动安全区",
    viewportName: "390x844",
    theme: "light",
    safeArea: true,
  });
  addState(states, ids, {
    id: "mobile-short-390x420-light",
    matrix: "mobile-boundaries",
    kind: "layout",
    label: "移动短视口",
    viewportName: "390x420",
    theme: "light",
  });
  addState(states, ids, {
    id: "mobile-landscape-700x390-light",
    matrix: "mobile-boundaries",
    kind: "layout",
    label: "移动横屏边界",
    viewportName: "700x390",
    theme: "light",
  });
  addState(states, ids, {
    id: "mobile-landscape-844x390-light",
    matrix: "mobile-boundaries",
    kind: "layout",
    label: "横屏 844x390",
    viewportName: "844x390",
    theme: "light",
  });

  addState(states, ids, {
    id: "reg-login-1440x900-light",
    matrix: "stage1-3-regression",
    kind: "login",
    label: "登录页回归",
    viewportName: "1440x900",
    theme: "light",
    unauthenticated: true,
  });
  addState(states, ids, {
    id: "reg-appearance-1440x900-light",
    matrix: "stage1-3-regression",
    kind: "settings",
    label: "设置外观回归",
    viewportName: "1440x900",
    theme: "light",
    route: "/?view=settings&section=appearance",
    expectTestId: "appearance-page",
    unauthenticated: false,
  });
  addState(states, ids, {
    id: "reg-models-1440x900-dark",
    matrix: "stage1-3-regression",
    kind: "settings",
    label: "设置模型回归",
    viewportName: "1440x900",
    theme: "dark",
    route: "/?view=settings&section=models",
    expectTestId: "models-page",
    unauthenticated: false,
  });
  addState(states, ids, {
    id: "reg-new-chat-1440x900-light",
    matrix: "stage1-3-regression",
    kind: "new-chat",
    label: "新会话居中回归",
    viewportName: "1440x900",
    theme: "light",
    unauthenticated: false,
  });
  addState(states, ids, {
    id: "reg-mobile-settings-390x844-light",
    matrix: "stage1-3-regression",
    kind: "settings",
    label: "移动设置回归",
    viewportName: "390x844",
    theme: "light",
    route: "/?view=settings",
    expectTestId: "settings-root",
    unauthenticated: false,
  });
  return states;
}

function storageForState(state, fixture) {
  const base = state.unauthenticated
    ? { cookies: [], origins: [] }
    : JSON.parse(JSON.stringify(fixture.storageState));
  if (state.unauthenticated) return base;
  const origin = base.origins.find((item) => item.origin === SERVER_URL) ?? {
    origin: SERVER_URL,
    localStorage: [],
  };
  if (!base.origins.includes(origin)) base.origins.push(origin);
  const values = new Map(origin.localStorage.map((item) => [item.name, item.value]));
  values.set("larness.theme", resolveTheme(state.theme).setting);
  values.set("larness.resource-layout.v1", state.layout ?? resourceLayout());
  values.set("larness.windows.v2", state.windows ? windowsStorage(state.windows) : windowsStorage([]));
  origin.localStorage = [...values].map(([name, value]) => ({ name, value }));
  return base;
}

async function addDeterminism(context, state) {
  const { setting } = resolveTheme(state.theme);
  await context.addInitScript(
    ({ fixedTime, setting, safeArea, disconnectTerminal }) => {
      const style = document.createElement("style");
      style.dataset.stage4DeterministicMotion = "true";
      style.textContent =
        "*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}";
      const addStyle = () => document.documentElement?.append(style);
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", addStyle, { once: true });
      } else {
        addStyle();
      }
      const activeIntervals = new Set();
      const realSetInterval = window.setInterval.bind(window);
      window.setInterval = (handler, timeout, ...args) => {
        const id = realSetInterval(handler, timeout, ...args);
        activeIntervals.add(id);
        return id;
      };
      window.__stage4StopIntervals = () => {
        for (const id of activeIntervals) window.clearInterval(id);
        activeIntervals.clear();
      };
      const RealDate = window.Date;
      class FixedDate extends RealDate {
        constructor(...args) {
          if (args.length === 0) super(fixedTime);
          else super(...args);
        }
        static now() {
          return fixedTime;
        }
      }
      FixedDate.parse = RealDate.parse;
      FixedDate.UTC = RealDate.UTC;
      window.Date = FixedDate;
      try {
        localStorage.setItem("larness.theme", setting);
      } catch {
        // ignored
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
      if (disconnectTerminal) {
        const RealWebSocket = window.WebSocket;
        let blocked = false;
        const terminalSockets = [];
        const FakeSocket = () => {
          const fake = {
            readyState: 0,
            onopen: null,
            onmessage: null,
            onclose: null,
            send() {},
            close() {},
          };
          window.setTimeout(() => {
            fake.readyState = 3;
            if (typeof fake.onclose === "function") fake.onclose({});
          }, 500);
          return fake;
        };
        function Stage4WebSocket(url, protocols) {
          if (blocked) return FakeSocket();
          const native =
            protocols === undefined ? new RealWebSocket(url) : new RealWebSocket(url, protocols);
          const originalSend = native.send.bind(native);
          native.send = (data) => {
            if (String(data).includes('"topic":"terminal"')) terminalSockets.push(native);
            return originalSend(data);
          };
          window.__stage4DisconnectTerminal = () => {
            blocked = true;
            const list = terminalSockets.splice(0);
            for (const socket of list) {
              try {
                socket.close();
              } catch {
                // ignored
              }
            }
            return list.length;
          };
          return native;
        }
        Stage4WebSocket.CONNECTING = 0;
        Stage4WebSocket.OPEN = 1;
        Stage4WebSocket.CLOSING = 2;
        Stage4WebSocket.CLOSED = 3;
        Stage4WebSocket.prototype = RealWebSocket.prototype;
        window.WebSocket = Stage4WebSocket;
      }
    },
    {
      fixedTime: FIXED_TIME,
      setting,
      safeArea: state.safeArea === true,
      disconnectTerminal: state.disconnectTerminal === true,
    },
  );
}

async function waitForApp(page, state) {
  if (state.kind === "login") {
    await page.getByRole("button", { name: "注册 Passkey", exact: true }).waitFor({
      state: "visible",
      timeout: 25_000,
    });
    await page.evaluate(() => document.fonts.ready);
    return;
  }
  if (state.kind === "settings") {
    await page.getByTestId(state.expectTestId).waitFor({ state: "visible", timeout: 25_000 });
    if (state.expectTestId === "models-page") {
      await page.getByText("E2E Key", { exact: true }).waitFor({ state: "visible", timeout: 15_000 });
      await page
        .waitForFunction(
          () => !(document.querySelector('[data-testid="models-page"]')?.textContent ?? "").includes("正在读取模型连接"),
          undefined,
          { timeout: 15_000 },
        )
        .catch(() => undefined);
    }
    await page.evaluate(() => document.fonts.ready);
    return;
  }
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 25_000 });
  await page
    .waitForFunction(
      () =>
        document.querySelector('[data-testid="workspace-home"]')?.getAttribute("data-workspace-status") ===
        "ready",
      undefined,
      { timeout: 25_000 },
    )
    .catch(() => undefined);
  if (state.kind === "new-chat") {
    await page.getByRole("button", { name: "新建对话", exact: true }).click();
    await page.getByRole("heading", { level: 1, name: "今天想做什么？" }).waitFor({ timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    return;
  }
  if (state.unauthenticated !== true) {
    await page
      .getByRole("heading", { level: 1, name: "资源工作区验收" })
      .waitFor({ timeout: 20_000 })
      .catch(() => undefined);
  }
}

async function ensureWorkspace(page, state) {
  const aside = page.getByLabel("项目资源", { exact: true });
  if (state.showWorkspace === false) return;
  if (await aside.isVisible().catch(() => false)) return;
  if (state.viewportName.startsWith("390") || state.viewport.width < 768) {
    await page.getByRole("button", { name: "工作空间", exact: true }).click();
  } else {
    const expand = page.getByRole("button", { name: "展开项目资源" }).first();
    if (await expand.isVisible().catch(() => false)) await expand.click();
  }
  await aside.waitFor({ state: "visible", timeout: 10_000 });
}

async function selectResourceTab(page, viewportName, name) {
  const aside = page.getByLabel("项目资源", { exact: true });
  if (viewportName.startsWith("390") || VIEWPORTS[viewportName].width < 768) {
    await aside.getByRole("navigation", { name: "工作空间资源" }).getByRole("tab", { name }).click();
  } else {
    await aside.getByRole("tablist", { name: "工作空间视图" }).getByRole("tab", { name }).click();
  }
}

async function prepareState(page, state, fixture, context) {
  const url = `${SERVER_URL}${state.route ?? "/"}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await waitForApp(page, state);
  if (state.kind === "login" || state.kind === "settings" || state.kind === "new-chat") return;
  await ensureWorkspace(page, state);
  const aside = page.getByLabel("项目资源", { exact: true });
  const mobile = state.viewport.width < 768;
  switch (state.kind) {
    case "layout":
    case "layout-fullwidth":
    case "layout-collapsed":
      if (state.kind === "layout" && !mobile) {
        await selectResourceTab(page, state.viewportName, "文件");
      }
      break;
    case "files-tree":
      await selectResourceTab(page, state.viewportName, "文件");
      await aside.getByRole("button", { name: "打开文件 note.txt", exact: true }).waitFor({
        state: "visible",
        timeout: 15_000,
      });
      break;
    case "files-tree-hidden":
      await aside.getByRole("button", { name: "显示文件树" }).waitFor({ state: "visible" });
      break;
    case "files-editor":
      await page.getByRole("textbox", { name: "文件内容", exact: true }).waitFor({
        state: "visible",
        timeout: 30_000,
      });
      await page.locator(".monaco-editor .view-lines").getByText(/three/).first().waitFor({
        state: "visible",
        timeout: 30_000,
      });
      await sleep(150);
      break;
    case "conflict": {
      const editor = page.getByRole("textbox", { name: "文件内容", exact: true });
      await editor.waitFor({ state: "visible", timeout: 30_000 });
      await page.locator(".monaco-editor .view-lines").getByText(/seed/).first().waitFor({
        state: "visible",
        timeout: 30_000,
      });
      await editor.focus();
      const modifier = await page.evaluate(() =>
        navigator.userAgent.includes("Macintosh") ? "Meta" : "Control",
      );
      await page.keyboard.press(`${modifier}+A`);
      await page.keyboard.insertText("visual conflict draft\n");
      writeFileSync(path.join(fixture.projectDir, state.conflictFile), "external visual edit\n");
      await page.getByRole("button", { name: "保存文件", exact: true }).click();
      await page.getByText("磁盘文件已变化，草稿已保留。", { exact: true }).waitFor({
        state: "visible",
        timeout: 15_000,
      });
      break;
    }
    case "transfers":
    case "mobile-transfers": {
      if (state.kind === "mobile-transfers") await selectResourceTab(page, state.viewportName, "文件");
      const row = aside.getByRole("button", { name: "打开文件 note.txt", exact: true });
      await row.waitFor({ state: "visible", timeout: 15_000 });
      await row.click({ button: "right" });
      const download = page.waitForEvent("download");
      await page.getByRole("menuitem", { name: "下载文件" }).click();
      await download;
      const status = aside.getByTestId("transfer-status");
      await status.waitFor({ state: "visible", timeout: 10_000 });
      await status.click();
      await aside.locator(".res321-transfers-pane").waitFor({ state: "visible", timeout: 10_000 });
      break;
    }
    case "git-changes":
    case "mobile-git-changes":
      await selectResourceTab(page, state.viewportName, "Git");
      await aside.getByRole("tablist", { name: "Git 视图" }).getByRole("tab", { name: "更改" }).click();
      await page.getByTestId("git-panel").waitFor({ state: "visible", timeout: 15_000 });
      await page.getByTestId("git-panel").getByText("note.txt").first().waitFor({ timeout: 15_000 });
      break;
    case "git-history":
      await selectResourceTab(page, state.viewportName, "Git");
      await aside.getByRole("tablist", { name: "Git 视图" }).getByRole("tab", { name: "历史" }).click();
      await page.getByTestId("git-history-panel").getByRole("list", { name: "提交历史" }).waitFor({
        state: "visible",
        timeout: 15_000,
      });
      await page.getByText("Merge branch 'feat/history'").waitFor({ timeout: 15_000 });
      break;
    case "git-diff":
    case "mobile-git-diff":
      await page.locator(".res321-git-diff-pane").waitFor({ state: "visible", timeout: 20_000 });
      await page
        .locator(".res321-git-diff-pane .res321-diff-line.is-add")
        .filter({ hasText: "three" })
        .waitFor({ timeout: 15_000 });
      if (state.kind === "git-diff") {
        await aside
          .locator(".res321-git-changes .res321-git-tree-row")
          .first()
          .waitFor({ state: "visible", timeout: 15_000 });
      }
      break;
    case "services-list":
    case "services-detail":
    case "mobile-services":
    case "mobile-service-detail":
      await selectResourceTab(page, state.viewportName, "服务");
      await aside.getByRole("button", { name: /web-fixture/ }).waitFor({ state: "visible", timeout: 15_000 });
      if (state.kind === "services-detail" || state.kind === "mobile-service-detail") {
        await aside.getByRole("button", { name: /web-fixture/ }).click();
        if (state.kind === "mobile-service-detail") {
          await aside.getByRole("button", { name: "查看日志" }).waitFor({
            state: "visible",
            timeout: 10_000,
          });
        } else {
          await aside.getByRole("log", { name: "服务输出" }).waitFor({ state: "visible", timeout: 10_000 });
          await aside.getByRole("log", { name: "服务输出" }).getByText(/SERVICE_READY/).waitFor({
            timeout: 15_000,
          });
        }
      }
      break;
    case "preview-list":
    case "mobile-preview":
      await selectResourceTab(page, state.viewportName, "预览");
      await aside.getByRole("button", { name: "预览 web-fixture" }).waitFor({
        state: "visible",
        timeout: 15_000,
      });
      break;
    case "preview-live": {
      const frame = page.frameLocator('iframe[title="项目预览"]');
      await frame.getByRole("heading", { name: "Preview Fixture" }).waitFor({
        state: "visible",
        timeout: 20_000,
      });
      break;
    }
    case "preview-error":
      await aside.getByText("无法访问", { exact: true }).waitFor({ state: "visible", timeout: 20_000 });
      break;
    case "terminal-running":
      await page.getByTestId("live-terminal").waitFor({ state: "visible", timeout: 20_000 });
      await page.getByTestId("live-terminal").locator(".xterm").waitFor({ state: "visible", timeout: 20_000 });
      await page
        .waitForFunction(
          () => document.querySelector('[data-testid="live-terminal"]')?.getAttribute("data-input-state") === "active",
          undefined,
          { timeout: 15_000 },
        )
        .catch(() => undefined);
      await sleep(250);
      break;
    case "terminal-ended":
      await page.getByTestId("live-terminal").getByText("已终止").waitFor({ state: "visible", timeout: 20_000 });
      await sleep(200);
      break;
    case "terminal-unavailable":
      await page.getByTestId("live-terminal").waitFor({ state: "visible", timeout: 20_000 });
      await sleep(800);
      break;
    case "terminal-disconnected":
      await page.getByTestId("live-terminal").waitFor({ state: "visible", timeout: 20_000 });
      await page
        .waitForFunction(
          () =>
            (document.querySelector('[data-testid="live-terminal"] [role="log"]')?.textContent ?? "").trim()
              .length > 0,
          undefined,
          { timeout: 15_000 },
        )
        .catch(() => undefined);
      await sleep(200);
      await page.evaluate(() => window.__stage4DisconnectTerminal?.());
      await page
        .getByRole("alert")
        .filter({ hasText: "连接已断开" })
        .waitFor({ state: "visible", timeout: 15_000 });
      await sleep(700);
      break;
    case "mobile-terminal":
      await page.getByTestId("live-terminal").waitFor({ state: "visible", timeout: 20_000 });
      await page.getByTestId("live-terminal").locator(".xterm").waitFor({ state: "visible", timeout: 20_000 });
      await page
        .waitForFunction(
          () => document.querySelector('[data-testid="live-terminal"]')?.getAttribute("data-input-state") === "active",
          undefined,
          { timeout: 15_000 },
        )
        .catch(() => undefined);
      await sleep(400);
      break;
    case "mobile-editor": {
      await selectResourceTab(page, state.viewportName, "文件");
      const row = aside.getByRole("button", { name: "打开文件 note.txt", exact: true });
      await row.waitFor({ state: "visible", timeout: 15_000 });
      await row.dblclick();
      await page.getByRole("textbox", { name: "文件内容", exact: true }).waitFor({
        state: "visible",
        timeout: 30_000,
      });
      await page.locator(".monaco-editor .view-lines").getByText(/three/).first().waitFor({
        state: "visible",
        timeout: 30_000,
      });
      await sleep(150);
      break;
    }
    case "mobile-open-views":
      await aside.getByRole("button", { name: "已打开的视图" }).click();
      await page.getByRole("dialog", { name: "已打开的视图" }).waitFor({ state: "visible", timeout: 10_000 });
      break;
    default:
      break;
  }
  if (state.kind === "preview-live") {
    await page.evaluate(() => {
      const label = document.querySelector(".res321-preview-url > span");
      if (label) {
        label.textContent = (label.textContent ?? "").replace(
          /^http:\/\/[a-f0-9]+\.preview\.localhost/,
          "http://preview.localhost",
        );
      }
    });
  }
  await page.evaluate(() => window.__stage4StopIntervals?.());
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    const urls = new Set();
    for (const element of document.querySelectorAll("*")) {
      const background = getComputedStyle(element).backgroundImage;
      const match = /url\("?([^")]+)"?\)/.exec(background);
      if (match?.[1]) urls.add(match[1]);
    }
    for (const image of document.querySelectorAll("img")) {
      if (image.currentSrc || image.src) urls.add(image.currentSrc || image.src);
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
  void context;
}

async function sanitizeVisibleFixtureData(page, fixture) {
  await page.evaluate(
    ({ servePort, holdPort, fixtureRoot, projectDir, webProcessPid, workerProcessPid }) => {
      const hostName = document.querySelector('[data-testid="server-host-name"]');
      if (hostName) {
        hostName.textContent = "dev-machine";
        hostName.setAttribute("title", "dev-machine");
      }
      const avatar = document.querySelector('[data-testid="server-host-avatar"]');
      if (avatar) avatar.textContent = "D";
      for (const span of document.querySelectorAll(".xterm-rows span")) {
        if (span.childElementCount !== 0) continue;
        const value = span.textContent ?? "";
        if (value.includes("@")) span.textContent = value.replace(/[^\s]+@[^\s]+/g, "dev@larness");
      }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const text = node.nodeValue ?? "";
        const next = text
          .replaceAll(projectDir, "/home/dev/project")
          .replaceAll(fixtureRoot, "/home/dev")
          .replace(/\/Users\/[^/\s]+/g, "/home/dev")
          .replaceAll(`127.0.0.1:${servePort}`, "127.0.0.1:5173")
          .replaceAll(`127.0.0.1:${holdPort}`, "127.0.0.1:5174")
          .replace(/\bPID \d+\b/g, "PID 4321")
          .replace(/\b2026\/12\/22 \d{2}:\d{2}:\d{2}\b/g, "2026/12/22 18:00:00");
        const sanitized =
          webProcessPid !== null && text.trim() === String(webProcessPid)
            ? "4321"
            : workerProcessPid !== null && text.trim() === String(workerProcessPid)
              ? "4322"
              : next;
        if (sanitized !== text) node.nodeValue = sanitized;
      }
      const conversation = document.querySelector("[data-conversation-pane]");
      if (conversation) {
        const timeWalker = document.createTreeWalker(conversation, NodeFilter.SHOW_TEXT);
        while (timeWalker.nextNode()) {
          const node = timeWalker.currentNode;
          if (/^\d{2}:\d{2}$/.test(node.nodeValue ?? "")) node.nodeValue = "18:00";
        }
      }
    },
    {
      servePort: fixture.servePort,
      holdPort: fixture.holdPort,
      fixtureRoot: fixture.fixtureRoot,
      projectDir: fixture.projectDir,
      webProcessPid: fixture.webProcessPid,
      workerProcessPid: fixture.workerProcessPid,
    },
  );
}

async function collectGeometry(page, state) {
  return page.evaluate(
    ({ resolvedTheme, setting, viewportWidth, viewportHeight, safeArea, hiddenSignedAgain }) => {
      const rect = (element) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height, right: box.right, bottom: box.bottom };
      };
      const root = document.documentElement;
      const body = document.body;
      const aside = document.querySelector('[data-project-resources]');
      const asideVisible = Boolean(aside && !aside.hasAttribute("hidden") && !aside.closest("[hidden]"));
      const splitter = document.querySelector('[role="separator"][aria-label="调整对话与工作空间宽度"]');
      const convPane = document.querySelector("[data-conversation-pane]");
      const mobileBar = document.querySelector(".res321-mobile-bar");
      const tabbar = document.querySelector(".res321-mobile-tabbar");
      const head = document.querySelector(".res321-desktop .res321-head");
      const preview = document.querySelector('[data-testid="resource-panel-preview"]');
      const iframe = preview?.querySelector('iframe[title="项目预览"]');
      const ticketInput = preview?.querySelector('input[name="ticket"]');
      const ticket = ticketInput?.value ?? "";
      const bodyText = body.textContent ?? "";
      const storage = `${Object.values(localStorage).join("\n")}\n${Object.values(sessionStorage).join("\n")}`;
      const touchTargets = [];
      if (viewportWidth < 768) {
        const seen = new Set();
        for (const element of document.querySelectorAll(
          'button, a[href], [role="button"], [role="tab"], [role="switch"]',
        )) {
          if (element.closest('[hidden], [inert], .monaco-editor, .xterm')) continue;
          const box = rect(element);
          if (!box || box.width <= 0 || box.height <= 0) continue;
          if (seen.has(element)) continue;
          seen.add(element);
          const label = (
            element.getAttribute("aria-label") ||
            element.getAttribute("title") ||
            element.textContent ||
            element.tagName
          )
            .trim()
            .slice(0, 40);
          touchTargets.push({ label, width: box.width, height: box.height });
        }
      }
      const tabbarBox = rect(tabbar);
      const mobileBarBox = rect(mobileBar);
      const divider = splitter ? rect(splitter) : null;
      const convBox = rect(convPane);
      const asideBox = rect(aside);
      const previewMeta = preview
        ? {
            sandbox: iframe?.getAttribute("sandbox") ?? null,
            referrerPolicy: iframe?.getAttribute("referrerpolicy") ?? null,
            frameSrc: iframe?.getAttribute("src") ?? null,
            textInputs: preview.querySelectorAll('input:not([type="hidden"]), textarea').length,
            urlContainsTicket: ticket.length > 0 && window.location.href.includes(ticket),
            storageContainsTicket: ticket.length > 0 && storage.includes(ticket),
            bodyContainsTicket: ticket.length > 0 && bodyText.includes(ticket),
            sameOriginFallback: Boolean(
              iframe && iframe.getAttribute("src")?.includes(window.location.origin),
            ),
            hiddenSignedAgain,
            ticketNonEmpty: ticket.length > 0,
          }
        : null;
      const controlText = aside
        ? [...aside.querySelectorAll('button, a[href], [role="button"], [role="menuitem"], [role="tab"]')]
            .map(
              (element) =>
                `${element.textContent ?? ""} ${element.getAttribute("aria-label") ?? ""} ${element.getAttribute("title") ?? ""}`,
            )
            .join(" ")
        : "";
      return {
        document: {
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          bodyScrollWidth: body.scrollWidth,
          bodyClientWidth: body.clientWidth,
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
        },
        theme: {
          dataTheme: root.dataset.theme ?? null,
          colorScheme: getComputedStyle(root).colorScheme,
          stored: localStorage.getItem("larness.theme"),
          expectedResolved: resolvedTheme,
          expectedSetting: setting,
        },
        safeArea: {
          top: getComputedStyle(root).getPropertyValue("--ds-safe-top").trim(),
          bottom: getComputedStyle(root).getPropertyValue("--ds-safe-bottom").trim(),
          left: getComputedStyle(root).getPropertyValue("--ds-safe-left").trim(),
          right: getComputedStyle(root).getPropertyValue("--ds-safe-right").trim(),
        },
        workspace: aside
          ? {
              visible: asideVisible,
              layout: aside.getAttribute("data-resource-layout"),
              tab: aside.getAttribute("data-resource-tab"),
              box: asideBox,
              primaryTabs: [
                ...(aside.querySelectorAll('[role="tablist"][aria-label="工作空间视图"] [role="tab"]') ?? []),
              ].map((tab) => tab.getAttribute("aria-label") ?? tab.textContent?.trim() ?? ""),
              mobile: aside.classList.contains("res321-mobile"),
              conversationHidden:
                Boolean(convPane?.hasAttribute("hidden")) || convBox?.width === 0 || convBox?.height === 0,
              splitter: divider ? { ...divider, ariaNow: splitter.getAttribute("aria-valuenow") } : null,
              conversation: convBox,
              mobileBar: mobileBarBox,
              tabbar: tabbarBox,
              mobileBarHeight: mobileBarBox?.height ?? 0,
              tabbarHeight: tabbarBox?.height ?? 0,
              tabbarLeft: tabbarBox?.x ?? 0,
              tabbarRightGap: tabbarBox ? viewportWidth - tabbarBox.right : 0,
              tabbarBottomGap: tabbarBox ? viewportHeight - tabbarBox.bottom : 0,
              head: head
                ? { scrollWidth: head.scrollWidth, clientWidth: head.clientWidth }
                : null,
              hasForbiddenButtons:
                /PM2/.test(aside.textContent ?? "") ||
                /开始服务|启动服务|登记服务/.test(controlText) ||
                [...aside.querySelectorAll("button")].some((button) =>
                  /启动服务|登记服务|PM2/.test(
                    `${button.getAttribute("aria-label") ?? ""} ${button.textContent ?? ""}`,
                  ),
                ),
              status: aside.querySelector(".res321-status-dot")?.textContent ?? null,
            }
          : null,
        desktopPane: {
          conversationWidth: convBox?.width ?? 0,
          workspaceWidth: asideBox?.width ?? 0,
          dividerVisible: Boolean(divider && divider.width > 0 && divider.height > 0),
        },
        touchTargets,
        preview: previewMeta,
        contentFlags: {
          hasChrome: Boolean(document.querySelector("[data-window-frame], [data-window-layer], [data-resource-dock]")),
          hasResourceWorkspace: Boolean(aside),
          mobile: viewportWidth < 768,
          safeArea,
        },
      };
    },
    {
      resolvedTheme: resolveTheme(state.theme).resolved,
      setting: resolveTheme(state.theme).setting,
      viewportWidth: state.viewport.width,
      viewportHeight: state.viewport.height,
      safeArea: state.safeArea === true,
      hiddenSignedAgain: state.hiddenSignedAgain === true,
    },
  );
}

function evaluateGeometry(state, geometry) {
  const issues = [];
  const { document: doc, theme, workspace, desktopPane, touchTargets, preview, contentFlags } =
    geometry;
  if (doc.scrollWidth > doc.clientWidth + 1 || doc.bodyScrollWidth > doc.bodyClientWidth + 1) {
    issues.push(`horizontal overflow ${doc.scrollWidth}/${doc.clientWidth}`);
  }
  const resolved = resolveTheme(state.theme).resolved;
  if (theme.dataTheme !== resolved) issues.push(`html theme ${theme.dataTheme} != ${resolved}`);
  if (!theme.colorScheme.includes(resolved)) {
    issues.push(`color-scheme ${theme.colorScheme} missing ${resolved}`);
  }
  if (contentFlags.hasChrome) issues.push("legacy floating window/dock chrome rendered");
  if (state.kind === "login") {
    if (contentFlags.hasResourceWorkspace) issues.push("login page rendered private workspace");
    return issues;
  }
  if (state.kind === "settings") return issues;
  if (state.kind === "new-chat") return issues;
  if (state.kind !== "layout-collapsed" && state.showWorkspace !== false) {
    if (!workspace?.visible) issues.push("resource workspace not visible");
  }
  if (state.kind === "layout-collapsed" && workspace?.visible) {
    issues.push("collapsed workspace should be hidden");
  }
  if (workspace?.hasForbiddenButtons) {
    issues.push("services workspace exposed start/register/PM2 controls");
  }
  if (
    workspace?.visible &&
    workspace.head &&
    workspace.head.scrollWidth > workspace.head.clientWidth + 1
  ) {
    issues.push(`resource workspace header overflows ${workspace.head.scrollWidth}/${workspace.head.clientWidth}`);
  }
  if (state.viewport.width < 768) {
    if (!workspace?.mobile) issues.push("mobile viewport did not render mobile workspace");
    const safeTop = state.safeArea ? 47 : 0;
    const safeBottom = state.safeArea ? 34 : 0;
    if (workspace && state.kind !== "layout-collapsed") {
      if (workspace.mobileBarHeight < 52 + safeTop - 1) {
        issues.push(`mobile bar ${workspace.mobileBarHeight}px < ${52 + safeTop}`);
      }
      if (workspace.tabbarHeight < 57) issues.push(`mobile tabbar ${workspace.tabbarHeight}px < 58`);
      if (workspace.tabbarLeft < 11.5) issues.push("mobile tabbar left margin < 12");
      if (workspace.tabbarRightGap < 11.5) issues.push("mobile tabbar right margin < 12");
      if (workspace.tabbarBottomGap < 8 + safeBottom - 1) {
        issues.push("mobile tabbar bottom inset below safe-area formula");
      }
    }
    issues.push(...touchTargetIssues(state.viewport.width, touchTargets));
    if (state.safeArea) {
      if (geometry.safeArea.top !== "47px" || geometry.safeArea.bottom !== "34px") {
        issues.push("safe-area tokens not applied");
      }
    }
  }
  if (state.kind === "layout-fullwidth") {
    if (!workspace?.conversationHidden) issues.push("full-width conversation pane still visible");
  }
  if (
    state.kind === "layout" &&
    state.viewport.width >= 960 &&
    workspace?.layout === "split" &&
    workspace.visible &&
    !desktopPane.dividerVisible
  ) {
    issues.push("split layout missing visible separator");
  }
  if (workspace?.layout === "split" && workspace.visible && desktopPane.dividerVisible) {
    if (desktopPane.conversationWidth < 339) {
      issues.push(`conversation width ${desktopPane.conversationWidth} < 340`);
    }
  }
  if (state.kind === "preview-live" || state.kind === "preview-error") {
    issues.push(...previewIsolationIssues(preview));
  }
  if (state.kind === "preview-list" || state.kind === "mobile-preview") {
    if (preview && preview.textInputs > 0) issues.push("preview list accepts arbitrary URL input");
  }
  return issues;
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
  const add = (theme, fgRole, bgRole, threshold, usage) => {
    const fg = tokensByTheme[theme][fgRole];
    const bg = tokensByTheme[theme][bgRole];
    if (fg === undefined || bg === undefined) throw new Error(`missing token ${theme} ${fgRole}/${bgRole}`);
    const ratio = contrastRatio(fg, bg);
    checks.push({
      theme,
      foregroundRole: fgRole,
      backgroundRole: bgRole,
      foreground: fg,
      background: bg,
      usage,
      threshold,
      ratio: Number(ratio.toFixed(3)),
      passed: ratio >= threshold,
    });
  };
  for (const theme of ["light", "dark"]) {
    for (const bg of ["--ds-bg-content", "--ds-bg-page", "--ds-bg-secondary", "--ds-bg-selected"]) {
      for (const fg of ["--ds-text-primary", "--ds-text-secondary", "--ds-text-tertiary", "--ds-brand-text"]) {
        add(theme, fg, bg, 4.5, `ordinary text on ${bg}`);
      }
    }
    for (const bg of ["--ds-bg-content", "--ds-bg-page", "--ds-bg-secondary"]) {
      for (const fg of ["--ds-border-interactive", "--ds-focus-ring"]) {
        add(theme, fg, bg, 3, "interactive/focus boundary");
      }
    }
    add(theme, "--ds-action-primary-ink", "--ds-action-primary", 4.5, "primary action label");
    add(theme, "--ds-accent-ink", "--ds-accent", 4.5, "accent label");
    add(theme, "--ds-danger-ink", "--ds-danger", 4.5, "danger action label");
    add(theme, "--ds-danger", "--ds-danger-surface", 4.5, "danger text");
    add(theme, "--ds-danger", "--ds-bg-content", 4.5, "error text/icon");
    add(theme, "--ds-danger", "--ds-danger-soft", 4.5, "danger text on soft tag");
    add(theme, "--ds-warning", "--ds-warning-soft", 4.5, "warning text");
    add(theme, "--ds-warning", "--ds-bg-content", 4.5, "warning text/icon");
    add(theme, "--ds-success", "--ds-success-soft", 4.5, "success text on soft tag");
    add(theme, "--ds-success", "--ds-bg-content", 3, "status dot");
    add(theme, "--ds-text-primary", "--ds-bg-content", 4.5, "resource workspace body text");
    add(theme, "--ds-brand-text", "--ds-accent-soft", 4.5, "resource tab/selected label");
  }
  checks.push(
    {
      theme: "terminal-dark",
      foregroundRole: "terminal-ink",
      backgroundRole: "terminal-bg",
      foreground: "#e6e9ef",
      background: "#0f1115",
      usage: "terminal primary text",
      threshold: 7,
      ratio: Number(contrastRatio("#e6e9ef", "#0f1115").toFixed(3)),
      passed: contrastRatio("#e6e9ef", "#0f1115") >= 7,
    },
    {
      theme: "terminal-dark",
      foregroundRole: "terminal-dim",
      backgroundRole: "terminal-bg",
      foreground: "#8c93a0",
      background: "#0f1115",
      usage: "terminal secondary text",
      threshold: 4.5,
      ratio: Number(contrastRatio("#8c93a0", "#0f1115").toFixed(3)),
      passed: contrastRatio("#8c93a0", "#0f1115") >= 4.5,
    },
    {
      theme: "terminal-dark",
      foregroundRole: "terminal-prompt",
      backgroundRole: "terminal-bg",
      foreground: "#a8c4ff",
      background: "#0f1115",
      usage: "terminal prompt text",
      threshold: 4.5,
      ratio: Number(contrastRatio("#a8c4ff", "#0f1115").toFixed(3)),
      passed: contrastRatio("#a8c4ff", "#0f1115") >= 4.5,
    },
  );
  const pairIssues = contrastPairIssues(
    checks.filter((item) => !item.passed).map((item) => ({
      foregroundRole: item.foregroundRole,
      backgroundRole: item.backgroundRole,
      foreground: item.foreground,
      background: item.background,
      threshold: item.threshold,
    })),
  );
  return { checks, pairIssues };
}

async function captureOnce(browser, state, fixture) {
  const { colorScheme } = resolveTheme(state.theme);
  const mobile = state.viewport.width < 768;
  const context = await browser.newContext({
    storageState: storageForState(state, fixture),
    viewport: state.viewport,
    deviceScaleFactor: 1,
    hasTouch: mobile,
    ...(mobile
      ? {
          userAgent:
            "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36",
        }
      : {}),
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme,
    reducedMotion: "reduce",
  });
  const pageErrors = [];
  const conflictPath =
    state.kind === "conflict" ? path.join(fixture.projectDir, state.conflictFile) : null;
  try {
    await addDeterminism(context, state);
    const page = await context.newPage();
    page.on("pageerror", (error) => pageErrors.push(error.message));
    if (state.kind === "conflict") {
      writeFileSync(path.join(fixture.projectDir, state.conflictFile), "seed\n");
    }
    await prepareState(page, state, fixture, context);
    await sanitizeVisibleFixtureData(page, fixture);
    const geometry = await collectGeometry(page, state);
    const buffer = await page.screenshot({ animations: "disabled", caret: "hide" });
    if (pageErrors.length > 0) throw new Error(`page errors: ${pageErrors.join("; ")}`);
    return { buffer, geometry };
  } finally {
    await context.close();
    if (conflictPath) writeFileSync(conflictPath, "seed\n");
  }
}

async function captureAll(browser, states, fixture) {
  const results = new Array(states.length);
  const failures = [];
  let done = 0;
  const captureState = async (state, index) => {
    try {
      let first = await captureOnce(browser, state, fixture);
      let second = await captureOnce(browser, state, fixture);
      let firstHash = sha256(first.buffer);
      let secondHash = sha256(second.buffer);
      let attempts = 1;
      // A freshly loaded page can still be settling a frame after network/text
      // readiness. Retry the pair up to three times; a genuinely animated or
      // unstable state still fails because no two fresh captures agree.
      while (firstHash !== secondHash && attempts < 3) {
        attempts += 1;
        await sleep(250);
        first = await captureOnce(browser, state, fixture);
        second = await captureOnce(browser, state, fixture);
        firstHash = sha256(first.buffer);
        secondHash = sha256(second.buffer);
      }
      const stable = firstHash === secondHash;
      if (!stable && process.env.LARNESS_STAGE4_DEBUG === "1") {
        ensureDir(path.join(RUN_DIR, "screens"));
        writeFileSync(path.join(RUN_DIR, "screens", `${state.id}-second.png`), second.buffer);
      }
      const issues = evaluateGeometry(state, first.geometry);
      if (!stable) issues.push(`double capture hash mismatch ${firstHash} != ${secondHash}`);
      if (issues.length > 0) failures.push({ state: state.id, issues });
      results[index] = { state, firstHash, secondHash, stable, attempts, buffer: first.buffer, geometry: first.geometry, issues };
    } catch (error) {
      const reason = String(error?.stack ?? error)
        .replaceAll(ROOT, "<repo>")
        .split("\n")
        .slice(0, 8)
        .join("\n");
      failures.push({ state: state.id, issues: [reason] });
      results[index] = { state, stable: false, issues: [reason], geometry: null };
    }
    done += 1;
    if (done % 10 === 0 || done === states.length) {
      process.stdout.write(`[stage4] captured ${done}/${states.length} states\n`);
    }
  };
  const indexed = states.map((state, index) => ({ state, index }));
  const regular = indexed.filter((item) => item.state.kind !== "conflict");
  // Conflict states edit a tracked fixture file to trigger the external-change
  // banner. Keep them isolated after the concurrent phase, and reset the file
  // after every capture so Git lists in every other state stay deterministic.
  const exclusive = indexed.filter((item) => item.state.kind === "conflict");
  let next = 0;
  const worker = async () => {
    while (true) {
      const item = regular[next];
      next += 1;
      if (!item) return;
      await captureState(item.state, item.index);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, CONCURRENCY) }, () => worker()));
  for (const item of exclusive) await captureState(item.state, item.index);
  return { results, failures };
}
function writeScreens(results) {
  const screenDir = path.join(RUN_DIR, "screens");
  ensureDir(screenDir);
  for (const entry of results) {
    if (!entry.buffer) continue;
    writeFileSync(path.join(screenDir, `${entry.state.id}.png`), entry.buffer);
  }
  return screenDir;
}

function pngTextChunks(buffer) {
  const chunks = [];
  let offset = 8;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    if (type === "tEXt") {
      const zero = data.indexOf(0);
      if (zero >= 0) chunks.push(data.subarray(zero + 1).toString("utf8"));
    } else if (type === "iTXt") {
      const zero = data.indexOf(0);
      if (zero >= 0) {
        const rest = data.subarray(zero + 3);
        chunks.push(rest.toString("utf8"));
      }
    } else if (type === "zTXt") {
      const zero = data.indexOf(0);
      if (zero >= 0) {
        try {
          chunks.push(inflateSync(data.subarray(zero + 2)).toString("utf8"));
        } catch {
          // ignore malformed compressed metadata
        }
      }
    }
  }
  return chunks.join("\n");
}

function scanEvidenceSecrets(partial) {
  const scope = evidenceScope({
    partial,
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
  const hits = [];
  let scannedText = 0;
  let scannedPng = 0;
  const scanText = (content, file) => {
    for (const pattern of patterns) {
      pattern.regex.lastIndex = 0;
      let match = pattern.regex.exec(content);
      while (match !== null) {
        hits.push({ file, pattern: pattern.name, matchedLength: match[0].length });
        match = pattern.regex.exec(content);
      }
    }
  };
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const rel = path.relative(evidenceRoot, full);
      const ext = path.extname(entry.name);
      if (ext === ".png") {
        scannedPng += 1;
        const metadata = pngTextChunks(readFileSync(full));
        if (metadata) scanText(metadata, rel);
      } else if ([".json", ".md", ".txt"].includes(ext) && full !== reportFile) {
        scannedText += 1;
        scanText(readFileSync(full, "utf8"), rel);
      }
    }
  };
  walk(evidenceRoot);
  const report = {
    schema: 1,
    kind: "stage4-secret-scan",
    generatedAt: new Date().toISOString(),
    method:
      "text scan (.json/.md/.txt) + PNG text metadata scan (tEXt/iTXt/zTXt); no seeded API keys, CSRF, cookie, poll token, secretRef, local absolute path or preview ticket allowed",
    scannedTextFiles: scannedText,
    scannedPngs: scannedPng,
    patterns: patterns.map((pattern) => pattern.name),
    hits,
    conclusion: hits.length === 0 ? "passed" : "failed",
  };
  ensureDir(path.dirname(reportFile));
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

const PROTOTYPE_PAIRS = [
  { id: "collab-1440-light", stateId: "layout-1440x900-light", proto: "validation/collab-1440x900-light.png" },
  { id: "collab-1440-dark", stateId: "layout-1440x900-dark", proto: "validation/collab-1440x900-dark.png" },
  { id: "collab-1024-light", stateId: "layout-1024x768-light", proto: "validation/collab-1024x768-light.png" },
  { id: "collab-1280-light", stateId: "layout-1280x800-light", proto: "validation/collab-1280x800-light.png" },
  { id: "collab-1920-dark", stateId: "layout-1920x1080-dark", proto: "validation/collab-1920x1080-dark.png" },
  { id: "mobile-files-390-light", stateId: "layout-390x844-light", proto: "validation/workspace-tab-files-390x844-light.png" },
  { id: "mobile-files-390-dark", stateId: "layout-390x844-dark", proto: "validation/workspace-tab-files-390x844-dark.png" },
  { id: "mobile-services-390-light", stateId: "mobile-services-390x844-light", proto: "validation/workspace-tab-services-390x844-light.png" },
  { id: "mobile-services-390-dark", stateId: "mobile-services-390x844-dark", proto: "validation/workspace-tab-services-390x844-dark.png" },
];

async function composePrototypeComparisons(browser, stateIds, resultsById) {
  const sideDir = path.join(RUN_DIR, "prototype-side-by-side");
  ensureDir(sideDir);
  const pairs = [];
  const missing = [];
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  try {
    for (const pair of PROTOTYPE_PAIRS) {
      if (!stateIds.has(pair.stateId)) {
        missing.push(`state:${pair.stateId}`);
        continue;
      }
      const protoFile = path.join(PROTOTYPE_DIR, pair.proto);
      if (!existsSync(protoFile)) {
        missing.push(`prototype:${pair.proto}`);
        continue;
      }
      const entry = resultsById.get(pair.stateId);
      const currentFile = path.join(RUN_DIR, "screens", `${pair.stateId}.png`);
      if (!entry?.buffer || !existsSync(currentFile)) {
        missing.push(`capture:${pair.stateId}`);
        continue;
      }
      const protoData = readFileSync(protoFile).toString("base64");
      const currentData = readFileSync(currentFile).toString("base64");
      await page.setContent(`<!doctype html><html><body style="margin:0;background:#111;display:flex;gap:0">
        <figure style="margin:0;width:800px;height:900px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font:14px sans-serif">
          <figcaption style="margin-bottom:8px">frozen prototype v3.2.1</figcaption>
          <img src="data:image/png;base64,${protoData}" style="max-width:780px;max-height:840px;object-fit:contain"/>
        </figure>
        <figure style="margin:0;width:800px;height:900px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font:14px sans-serif">
          <figcaption style="margin-bottom:8px">production stage 4 (${pair.stateId})</figcaption>
          <img src="data:image/png;base64,${currentData}" style="max-width:780px;max-height:840px;object-fit:contain"/>
        </figure>
      </body></html>`);
      await page.evaluate(() => document.fonts.ready);
      const output = path.join(sideDir, `${pair.id}.png`);
      await page.screenshot({ path: output, animations: "disabled", caret: "hide" });
      pairs.push({
        id: pair.id,
        prototype: `docs/prototypes/ui-redesign/v3.2.1/screenshots/${pair.proto}`,
        stateId: pair.stateId,
        output: path.relative(RUN_DIR, output),
      });
    }
  } finally {
    await page.close();
  }
  const report = {
    schema: 1,
    kind: "stage4-prototype-comparison",
    generatedAt: new Date().toISOString(),
    expectedPairs: PROTOTYPE_PAIRS.length,
    composed: pairs.length,
    complete: missing.length === 0 && pairs.length === PROTOTYPE_PAIRS.length,
    missing,
    pairs,
    note: "Left: frozen docs/prototypes/ui-redesign/v3.2.1 screenshots (unmodified). Right: captured production build.",
  };
  writeFileSync(path.join(RUN_DIR, "prototype-comparison.json"), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function validateRegressionBaselines() {
  const errors = [];
  const historicalDir = STAGE3_BASELINE_ABS;
  const historicalManifestPath = path.join(historicalDir, "manifest.json");
  if (!existsSync(historicalManifestPath)) {
    errors.push("missing historical stage3 regression baseline manifest");
  } else {
    const historical = validateBaselineManifest(
      historicalDir,
      JSON.parse(readFileSync(historicalManifestPath, "utf8")),
    );
    errors.push(...historical.errors.map((line) => `historical: ${line}`));
  }
  const stage4ManifestPath = path.join(ROOT, STAGE4_BASELINE_MANIFEST_PATH);
  let stage4Manifest = null;
  if (!existsSync(stage4ManifestPath)) {
    errors.push(`missing stage4 curated baseline manifest: ${STAGE4_BASELINE_MANIFEST_PATH}`);
  } else {
    stage4Manifest = JSON.parse(readFileSync(stage4ManifestPath, "utf8"));
    const own = validateBaselineManifest(
      STAGE4_BASELINE_ABS,
      stage4Manifest,
      STAGE4_CURATED_BASELINE_IDS,
    );
    errors.push(...own.errors.map((line) => `stage4: ${line}`));
    const provenance = validateBaselineProvenance(stage4Manifest);
    errors.push(...provenance.errors.map((line) => `stage4 provenance: ${line}`));
    if (provenance.ok) {
      const sourceCommit = stage4Manifest.provenance.sourceCommit;
      const exists = spawnSync("git", ["cat-file", "-e", `${sourceCommit}^{commit}`], { cwd: ROOT });
      if (exists.status !== 0) {
        errors.push(`stage4 provenance sourceCommit is not in this repository: ${sourceCommit}`);
      } else {
        const ancestor = spawnSync(
          "git",
          ["merge-base", "--is-ancestor", sourceCommit, "HEAD"],
          { cwd: ROOT },
        );
        if (ancestor.status !== 0) {
          errors.push(`stage4 provenance sourceCommit is not an ancestor of HEAD: ${sourceCommit}`);
        }
      }
      const localEvidenceManifestPath = path.join(ROOT, STAGE4_FULL_EVIDENCE_DIR, "manifest.json");
      if (existsSync(localEvidenceManifestPath)) {
        let localManifest = null;
        try {
          localManifest = JSON.parse(readFileSync(localEvidenceManifestPath, "utf8"));
        } catch (error) {
          errors.push(
            `local evidence manifest is not valid JSON: ${localEvidenceManifestPath} (${error instanceof Error ? error.message : String(error)})`,
          );
        }
        if (localManifest !== null) {
          let sourceCommitIsAncestor = false;
          if (
            typeof localManifest.commit === "string" &&
            localManifest.commit !== sourceCommit
          ) {
            const localAncestor = spawnSync(
              "git",
              ["merge-base", "--is-ancestor", sourceCommit, localManifest.commit],
              { cwd: ROOT },
            );
            sourceCommitIsAncestor = localAncestor.status === 0;
          }
          const localCheck = validateLocalEvidenceProvenance(
            localManifest,
            stage4Manifest.provenance,
            { sourceCommitIsAncestor },
          );
          errors.push(...localCheck.errors.map((line) => `local evidence: ${line}`));
        }
      }
    }
    const missing = findMissingFiles(
      (stage4Manifest.files ?? []).map((entry) => entry.id),
      STAGE4_BASELINE_ABS,
    );
    for (const id of missing) errors.push(`stage4 missing baseline file: ${id}`);
  }
  const report = {
    schema: 1,
    kind: "stage4-previous-stage-regression",
    generatedAt: new Date().toISOString(),
    historicalBaseline: {
      path: STAGE3_BASELINE_DIR,
      samples: existsSync(historicalManifestPath)
        ? JSON.parse(readFileSync(historicalManifestPath, "utf8")).samples ?? 0
        : 0,
    },
    stage4Baseline: {
      path: STAGE4_BASELINE_DIR,
      samples: stage4Manifest?.samples ?? 0,
      provenance: stage4Manifest?.provenance ?? null,
    },
    currentRegressionStates: [
      "reg-login-1440x900-light",
      "reg-appearance-1440x900-light",
      "reg-models-1440x900-dark",
      "reg-new-chat-1440x900-light",
      "reg-mobile-settings-390x844-light",
    ],
    errors,
    conclusion: errors.length === 0 ? "passed" : "failed",
  };
  writeFileSync(path.join(RUN_DIR, "regression.json"), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function writeEvidence(states, results, failures, partial) {
  const screenDir = path.join(RUN_DIR, "screens");
  const stateEntries = results.map((entry) => ({
    id: entry.state.id,
    matrix: entry.state.matrix,
    kind: entry.state.kind,
    label: entry.state.label,
    viewportName: entry.state.viewportName,
    viewport: entry.state.viewport,
    theme: entry.state.theme,
    layout: entry.state.layout ?? null,
    safeArea: entry.state.safeArea === true,
    path: `screens/${entry.state.id}.png`,
    sha256: entry.firstHash ?? null,
    bytes: entry.buffer?.length ?? null,
    stable: entry.stable === true,
    issues: entry.issues ?? [],
    geometry: entry.geometry
      ? {
          document: entry.geometry.document,
          theme: entry.geometry.theme,
          safeArea: entry.geometry.safeArea,
          workspace: entry.geometry.workspace,
          desktopPane: entry.geometry.desktopPane,
          touchTargets: entry.geometry.touchTargets,
          preview: entry.geometry.preview,
          contentFlags: entry.geometry.contentFlags,
        }
      : null,
  }));
  const manifest = {
    schema: 1,
    kind: "stage4-visual-manifest",
    generatedAt: new Date().toISOString(),
    scriptVersion: SCRIPT_VERSION,
    branch: gitBranch(),
    commit: gitHead(),
    worktree: gitWorktreeState(),
    partial,
    acceptanceScope: partial ? "partial" : "full",
    expectedStatesManifest: STAGE4_EXPECTED_MANIFEST_PATH,
    build: "production apps/web/dist served by isolated real-server e2e fixture",
    fixture:
      "temporary data dir + git repository fixture + real session/files/terminal/processes/preview gateway; deterministic locale/timezone/DPR/reduced-motion/fixed client time",
    freezePrototype: "docs/prototypes/ui-redesign/v3.2.1 (unmodified)",
    environment: {
      os: `${process.platform} ${process.platform === "darwin" ? process.getSystemVersion?.() ?? "" : ""}`.trim(),
      arch: process.arch,
      node: process.version,
      pnpm: runCommand("pnpm", ["--version"]).trim(),
      playwright: runCommand("pnpm", ["exec", "playwright", "--version"]).trim(),
      chromium: "Playwright bundled Chromium",
      locale: "zh-CN",
      timezone: "Asia/Shanghai",
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
      fixedTime: new Date(FIXED_TIME).toISOString(),
    },
    matrices: {
      formalViewports: FORMAL_VIEWPORTS,
      themes: ["light", "dark", "system-light", "system-dark"],
      stateKinds: [
        "layout 9 viewports x light/dark",
        "system themes",
        "files tree/editor/conflict/transfers",
        "git changes/history/diff",
        "terminal running/ended/unavailable/disconnected/mobile quick keys",
        "services list/detail/error",
        "preview list/error/live isolated iframe",
        "full width/collapsed/file tree hidden",
        "mobile files/editor/transfers/git/terminal/services/preview/open views/safe area/short/landscape",
        "stage 1-3 regression samples",
      ],
    },
    states: stateEntries,
    failures,
    conclusion: partial ? (failures.length === 0 ? "partial-pass" : "partial-failed") : failures.length === 0 ? "stable" : "failed",
  };
  writeFileSync(path.join(RUN_DIR, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  const { checks, pairIssues } = buildContrastChecks();
  const contrastFailures = checks.filter((item) => !item.passed);
  const report = {
    schema: 1,
    kind: "stage4-geometry-contrast-report",
    generatedAt: new Date().toISOString(),
    sourceManifest: `${partial ? STAGE4_PARTIAL_EVIDENCE_DIR : STAGE4_FULL_EVIDENCE_DIR}/manifest.json`,
    partial,
    commit: manifest.commit,
    branch: manifest.branch,
    environment: manifest.environment,
    summary: {
      states: stateEntries.length,
      stable: stateEntries.filter((entry) => entry.stable).length,
      stateFailures: stateEntries.filter((entry) => entry.issues.length > 0).length,
      contrastChecks: checks.length,
      contrastFailures: contrastFailures.length + pairIssues.length,
    },
    contrastChecks: checks,
    contrastIssues: pairIssues.concat(
      contrastFailures.map(
        (item) =>
          `contrast ${item.theme} ${item.foregroundRole}/${item.backgroundRole}: ${item.ratio} < ${item.threshold}`,
      ),
    ),
    stateGeometry: stateEntries.map((entry) => ({
      id: entry.id,
      status: entry.stable && entry.issues.length === 0 ? "pass" : "fail",
      issues: entry.issues,
      geometry: entry.geometry,
    })),
    geometryRules: {
      document: "scrollWidth <= clientWidth + 1",
      workspace: "no legacy floating window/dock chrome; resource workspace visible unless collapsed; no start/register/PM2 controls",
      mobile:
        "52px+safe-top bar, 58px floating tab bar with 12px sides and 8px+safe-bottom, 44px touch targets, safe-area tokens",
      desktop: "split separator visible and conversation >=340px; full-width hides conversation",
      preview: "sandbox exact, referrerPolicy no-referrer, about:blank frame src, no URL/port input, no ticket in URL/storage/text, no same-origin fallback",
    },
  };
  writeFileSync(path.join(RUN_DIR, "geometry-contrast-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  void screenDir;
  return { manifest, geometryReport: report, contrastFailures: report.summary.contrastFailures };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return;
  assertOutputsIgnored();
  const placeholder = {
    fixtureRoot: "",
    projectDir: "",
    projectId: "prj_stage4",
    projectName: "资源工作区验收",
    sessionId: "ses_stage4",
    sessionTitle: "资源工作区验收",
    terminalIds: {
      light: "term_stage4_light",
      dark: "term_stage4_dark",
      mobile: "term_stage4_mobile",
      disconnected: "term_stage4_disconnected",
    },
    endedTerminalId: "term_stage4_ended",
    servePort: 1,
    holdPort: 2,
    webProcessId: "prc_stage4_web",
    workerProcessId: "prc_stage4_worker",
  };
  const plannedStates = buildStates(placeholder);
  if (options.list) {
    for (const state of plannedStates) console.log(state.id);
    return;
  }
  if (options.printIds) {
    console.log(JSON.stringify({ count: plannedStates.length, ids: plannedStates.map((state) => state.id) }, null, 2));
    return;
  }
  const partial = options.only !== null || options.skipComposite;
  RUN_DIR = partial ? PARTIAL_DIR : EVIDENCE_DIR;
  if (options.scanOnly) {
    ensureDir(RUN_DIR);
    ensureDir(SCRATCH_DIR);
    const report = scanEvidenceSecrets(partial);
    console.log(`[stage4] secret scan text=${report.scannedTextFiles} png=${report.scannedPngs} hits=${report.hits.length}`);
    if (report.hits.length > 0) process.exitCode = 1;
    return;
  }
  if (!options.skipBuild) {
    console.log("[stage4] building production web bundle");
    runCommand("pnpm", ["--filter", "@larness/web", "build"]);
  }
  ensureDir(EVIDENCE_DIR);
  ensureDir(RUN_DIR);
  ensureDir(SCRATCH_DIR);
  const server = await startE2eServer();
  let browser;
  let fixture;
  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        "--force-color-profile=srgb",
        "--disable-lcd-text",
        "--disable-gpu",
        "--run-all-compositor-stages-before-draw",
        "--disable-new-content-rendering-timeout",
        "--disable-threaded-animation",
        "--disable-threaded-scrolling",
        "--disable-checker-imaging",
        "--disable-partial-raster",
        "--deterministic-mode",
      ],
    });
    const auth = await bootstrapAuth(browser);
    fixture = await seedFixture(auth.page);
    const states = buildStates(fixture).filter((state) => !options.only || state.id.includes(options.only));
    console.log(`[stage4] capturing ${states.length} states (partial=${partial})`);
    const { results, failures } = await captureAll(browser, states, fixture);
    writeScreens(results);
    const resultsById = new Map(results.map((entry) => [entry.state.id, entry]));
    let expectedErrors = [];
    if (!partial) {
      if (!existsSync(EXPECTED_STATES_FILE)) {
        expectedErrors = [`missing expected state manifest: ${STAGE4_EXPECTED_MANIFEST_PATH}`];
      } else {
        const expected = JSON.parse(readFileSync(EXPECTED_STATES_FILE, "utf8"));
        const checked = validateStateIdSet(
          results.map((entry) => entry.state.id),
          expected.ids ?? [],
        );
        expectedErrors = checked.errors;
        const manifestCheck = validateExpectedManifest(expected, results.map((entry) => entry.state.id));
        expectedErrors.push(...manifestCheck.errors);
      }
      const missingScreens = findMissingFiles(states.map((state) => state.id), path.join(RUN_DIR, "screens"));
      for (const id of missingScreens) expectedErrors.push(`missing captured screenshot: ${id}`);
    }
    if (failures.length > 0) {
      console.error("[stage4] state failures:");
      for (const failure of failures) console.error(`  ${failure.state}: ${failure.issues.join(" | ")}`);
    }
    const evidence = writeEvidence(states, results, failures.concat(expectedErrors.map((line) => ({ state: "expected-matrix", issues: [line] }))), partial);
    let prototype = null;
    if (!partial && !options.skipComposite) {
      prototype = await composePrototypeComparisons(browser, new Set(states.map((state) => state.id)), resultsById);
    }
    let regression = null;
    if (!partial && !options.skipComposite) {
      regression = validateRegressionBaselines();
    }
    const secretScan = scanEvidenceSecrets(partial);
    const conclusion = acceptanceConclusion({
      partial,
      failures: failures.length + expectedErrors.length,
      contrastFailures: evidence.contrastFailures,
      secretHits: secretScan.hits.length,
      prototypeComplete: prototype?.complete === true,
      regressionComplete: regression?.conclusion === "passed",
    });
    console.log(
      `[stage4] ${partial ? "PARTIAL" : "FULL"} conclusion=${conclusion} states=${states.length} failed=${failures.length} expectedErrors=${expectedErrors.length} contrastFailures=${evidence.contrastFailures} prototype=${prototype?.composed ?? 0}/${prototype?.expectedPairs ?? 0} regression=${regression?.conclusion ?? "skipped"} secretHits=${secretScan.hits.length}`,
    );
    if (
      failures.length > 0 ||
      expectedErrors.length > 0 ||
      evidence.contrastFailures > 0 ||
      secretScan.hits.length > 0 ||
      (!partial && (prototype?.complete !== true || regression?.conclusion !== "passed"))
    ) {
      process.exitCode = 1;
    }
  } finally {
    if (fixture) await fixture.cleanup();
    if (browser) await browser.close();
    await server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
