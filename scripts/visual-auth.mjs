#!/usr/bin/env node
/**
 * Phase 1 visual acceptance harness (DS-1 skeleton and later rounds).
 *
 * - `--capture-baseline` builds the production targets and records the DS-1
 *   old-page / old-component / frozen-prototype baseline into
 *   `.artifacts/visual/154/baseline`.
 * - `--compare-baseline` recaptures the old-page and legacy-component set and
 *   compares every image against the DS-1 baseline using Pillow.
 *
 * Route interception matches exact pathnames / regex pathnames plus HTTP
 * method; any undeclared `/api/*` or `/ws` request is aborted and fails the
 * run instead of silently reaching a real service.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const referenceRoot = path.join(root, "specs/154-web-design-system-auth/evidence");
const evidenceRoot = path.join(root, ".artifacts/visual/154");
const baselineDir = path.join(referenceRoot, "baseline");
const scratchRoot = path.join(root, "test-results/visual-auth");
const SCRIPT_VERSION = "1.0.0-ds1";
const FIXED_TIME = Date.UTC(2026, 11, 20, 10, 0, 0);
const BASELINE_SOURCE_COMMIT = "0f6c0d2";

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
};
const FORMAL_VIEWPORTS = Object.keys(VIEWPORTS);
const EXTRA_VIEWPORTS = {
  "390x420": { width: 390, height: 420 },
  "320x320": { width: 320, height: 320 },
  "844x390": { width: 844, height: 390 },
  "640x400": { width: 640, height: 400 },
};
const ALL_VIEWPORTS = { ...VIEWPORTS, ...EXTRA_VIEWPORTS };
const OLD_PAGE_VIEWPORTS = ["390x844", "1024x768", "1440x900"];
const OLD_AUTH_VIEWPORTS = ["390x844", "1440x900"];
const LEGACY_COMPONENT_VIEWPORTS = ["1440x900"];

const OLD_PAGE_ITEMS = [
  "default-workspace",
  "new-session",
  "existing-session",
  "file-editor",
  "file-tree",
  "terminal",
  "preview",
];
const OLD_AUTH_ITEMS = ["auth-login", "auth-register", "access-notice"];
const LEGACY_COMPONENT_ITEMS = [
  "button",
  "input",
  "toast",
  "toast-success",
  "error-message",
  "dialog",
  "confirm-dialog",
  "confirm-dialog-danger",
];

function parseArgs(argv) {
  const options = { mode: null, skipBuild: false, help: false, compareDir: "baseline", round: null, sections: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--capture-baseline") options.mode = "capture-baseline";
    else if (arg === "--compare-baseline") options.mode = "compare-baseline";
    else if (arg === "--stage2-regression") options.mode = "stage2-regression";
    else if (arg === "--list") options.mode = "list";
    else if (arg === "--self-test") options.mode = "self-test";
    else if (arg === "--review-tokens") options.mode = "review-tokens";
    else if (arg === "--capture-showcase") options.mode = "capture-showcase";
    else if (arg === "--review-auth") options.mode = "review-auth";
    else if (arg === "--review-registration") options.mode = "review-registration";
    else if (arg === "--review-final") options.mode = "review-final";
    else if (arg === "--round") options.round = argv[++index] ?? null;
    else if (arg === "--sections") options.sections = argv[++index] ?? null;
    else if (arg === "--skip-build") options.skipBuild = true;
    else if (arg === "--against") options.compareDir = argv[++index] ?? "baseline";
    else throw new Error(`unknown argument: ${arg}`);
  }
  for (const name of [options.round, options.compareDir]) {
    if (name !== null && !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name)) {
      throw new Error("Expected a round name, not a path");
    }
  }
  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/visual-auth.mjs <command> [options]

Commands:
  --capture-baseline   Write a local candidate (--round NAME); default comparisons keep the tracked baseline
  --compare-baseline   Recapture old pages/components and compare with baseline (0 diff required)
  --stage2-regression  Recapture unmigrated pages/components and compare outside allowed stage-2 masks
  --list               List the DS-1 baseline capture matrix
  --self-test          Validate baseline manifest and route-guard abort/fail behavior
  --review-tokens      Verify computed --ds-* tokens, Portal/Toast inheritance and safe-area math
  --capture-showcase   Capture isolated public-component showcase (C1) screenshots
  --review-auth        Capture Review 3 real production auth states/geometry matrix
  --review-registration  Capture DS-7 registration R1-R9/A1-A4 states and geometry
  --review-final       Capture final M1-M3 production auth matrix (nine viewports/themes)
    --round <name>       Evidence round directory (default: c1)
    --sections <a,b>     Comma-separated showcase sections (default: structure)

Options:
  --skip-build         Reuse existing production/fixture builds under test-results/visual-auth
  --against <round>    Use tracked baseline by default or a named local candidate
  --help               Show this help
`);
}

function runCommand(command, args, { cwd = root, env = {}, capture = true } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  if (result.status !== 0) {
    throw new Error(
      `command failed (${result.status}): ${command} ${args.join(" ")}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`,
    );
  }
  return `${result.stdout ?? ""}${result.stderr ?? ""}`;
}

function gitOutput(args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
  return result.stdout.trim();
}

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function buildTargets() {
  console.log("[visual] building production web app (non-mock)...");
  runCommand("pnpm", ["--filter", "@larness/web", "build"]);
  console.log("[visual] building production web app (mock workspace)...");
  runCommand(
    "pnpm",
    [
      "--filter",
      "@larness/web",
      "exec",
      "vite",
      "build",
      "--outDir",
      "../../test-results/visual-auth/mock-dist",
      "--emptyOutDir",
    ],
    { env: { VITE_USE_MOCKS: "1" } },
  );
  console.log("[visual] building test-only component fixture...");
  runCommand("pnpm", [
    "--filter",
    "@larness/web",
    "exec",
    "vite",
    "build",
    "--config",
    "vite.visual.config.ts",
    "--outDir",
    "../../test-results/visual-auth/fixture-dist",
    "--emptyOutDir",
  ]);
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json",
};

function startStaticServer(directory, { spa = false, tls = null } = {}) {
  const base = path.resolve(directory);
  const handler = (req, res) => {
    try {
      const requestUrl = new URL(req.url ?? "/", "http://127.0.0.1");
      let pathname = decodeURIComponent(requestUrl.pathname);
      if (pathname.endsWith("/")) pathname += "index.html";
      let file = path.resolve(base, `.${pathname}`);
      if (!file.startsWith(base)) {
        res.writeHead(403).end("forbidden");
        return;
      }
      if (!existsSync(file) && spa) file = path.join(base, "index.html");
      if (!existsSync(file)) {
        res.writeHead(404).end("not found");
        return;
      }
      const body = readFileSync(file);
      res.writeHead(200, {
        "content-type": MIME_TYPES[path.extname(file)] ?? "application/octet-stream",
        "cache-control": "no-store",
      });
      res.end(body);
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  };
  const server = tls ? createHttpsServer(tls, handler) : createServer(handler);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        url: `${tls ? "https" : "http"}://127.0.0.1:${address.port}`,
        port: address.port,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

function initScriptPayload({ fixedTime, theme, navState, windowState }) {
  return { fixedTime, theme, navState, windowState };
}

function addDeterministicInitScript(context, payload) {
  return context.addInitScript((data) => {
    const RealDate = window.Date;
    const fixed = data.fixedTime;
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
    if (data.theme) {
      try {
        localStorage.setItem("larness.theme", data.theme);
      } catch {}
    }
    if (data.navState) {
      try {
        localStorage.setItem(
          "larness.nav.v1",
          JSON.stringify({ state: data.navState, version: 1 }),
        );
      } catch {}
    }
    if (data.windowState) {
      try {
        localStorage.setItem(
          "larness.windows.v2",
          JSON.stringify({ state: data.windowState, version: 5 }),
        );
      } catch {}
    }
  }, payload);
}

function createMockRuleTable() {
  const rules = [];
  const calls = [];
  const unexpected = [];
  return {
    calls,
    unexpected,
    add(method, pathMatcher, handler, { id = undefined } = {}) {
      rules.push({
        id: id ?? `${method} ${String(pathMatcher)}`,
        method,
        path: pathMatcher,
        handler,
      });
      return this;
    },
    find(method, pathname) {
      for (const rule of rules) {
        if (rule.method !== method) continue;
        if (typeof rule.path === "string" && rule.path === pathname) return { rule, match: null };
        if (rule.path instanceof RegExp) {
          const match = rule.path.exec(pathname);
          if (match) return { rule, match };
        }
        if (typeof rule.path === "function" && rule.path(pathname)) return { rule, match: null };
      }
      return null;
    },
  };
}

async function installGuards(context, page, { origin, table, allowApi = false }) {
  const websockets = [];
  page.on("websocket", (socket) => websockets.push(socket.url()));
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method().toUpperCase();
    if (url.origin !== origin) {
      table.unexpected.push({ method, path: url.pathname, url: req.url(), reason: "external" });
      await route.abort("blockedbyclient");
      return;
    }
    const isApi = url.pathname.startsWith("/api/") || url.pathname === "/api";
    const isWs = url.pathname === "/ws";
    if (isApi || isWs) {
      if (allowApi) {
        await route.continue();
        return;
      }
      const found = table.find(method, url.pathname);
      if (!found) {
        table.unexpected.push({ method, path: url.pathname, url: req.url(), reason: "undeclared" });
        await route.abort("failed");
        return;
      }
      table.calls.push({ id: found.rule.id, method, path: url.pathname });
      await found.rule.handler({ route, request: req, url, match: found.match });
      return;
    }
    await route.continue();
  });
  return { websockets };
}

function jsonFulfill(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

function apiError(route, code, status, details = undefined) {
  return jsonFulfill(route, { error: { code, message: code, ...(details ? { details } : {}) } }, status);
}

function bootstrapFixture(origin, overrides = {}) {
  return {
    app: { name: "Larness", version: "0.9.0" },
    initialized: true,
    auth: {
      authenticated: false,
      pairingEnabled: true,
      passkeyEnabled: true,
      passkeyOrigin: origin,
      passkeyRegistered: true,
      ...overrides,
    },
    features: { preview: false },
    serverTime: FIXED_TIME,
  };
}

function makeWindowState({ kind, resourceId, title, viewport, extra = {} }) {
  const width = Math.max(420, Math.min(kind === "browser" ? 760 : 720, viewport.width - 48));
  const height = Math.max(280, Math.min(kind === "browser" ? 520 : 460, viewport.height - 140));
  const x = Math.max(8, Math.min(viewport.width - width - 8, Math.round((viewport.width - width) / 2)));
  const y = Math.max(56, Math.min(viewport.height - height - 16, 72));
  const tab = {
    id: "tab_visual_fixture",
    kind,
    resourceId,
    viewKey: `${kind}:${resourceId}`,
    createdAt: FIXED_TIME,
    title,
    projectId: "prj_larness",
    sourceSessionId: null,
    originType: "project",
    ...extra,
  };
  return {
    windows: [
      {
        id: "win_visual_fixture",
        tabs: [tab],
        activeTabId: tab.id,
        filter: { mode: "all" },
        x,
        y,
        width,
        height,
        z: 11,
        minimized: false,
        maximized: false,
        pinned: false,
        restore: null,
      },
    ],
    focusedId: "win_visual_fixture",
    zCounter: 11,
    lastFilters: {},
  };
}

function navStateFixture(preset) {
  const base = {
    projectId: "prj_larness",
    sessionId: "ses_1",
    draftSession: null,
    sidebarWidth: 268,
    resourceWidth: 340,
    sidebarCollapsed: false,
    resourceCollapsed: false,
    expandedProjects: { prj_larness: true, prj_docs: true },
    expandedFileDirectories: {},
    showIgnoredFiles: false,
  };
  if (preset === "default-workspace") {
    return { ...base, projectId: null, sessionId: "ses_4", draftSession: null };
  }
  if (preset === "new-session") {
    const draft = { id: "draft_visual_fixture", projectId: "prj_larness" };
    return { ...base, sessionId: draft.id, draftSession: draft };
  }
  return base;
}

function themeContextOptions(theme, viewport) {
  return {
    viewport,
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: theme === "dark" ? "dark" : "light",
    reducedMotion: "reduce",
  };
}

function fileSlug(state) {
  return `${state.slugPrefix ?? state.id}-${state.viewportName}-${state.theme}`;
}

function relativeEvidencePath(round, state) {
  return path.posix.join(round, state.suite, `${fileSlug(state)}.png`);
}

function describeOldPageItem(item) {
  return {
    id: `old-${item}`,
    suite: "old-pages",
    label: `旧页面 · ${item}`,
    item,
  };
}

function describeOldAuthItem(item) {
  return { id: `old-${item}`, suite: "old-auth", label: `旧认证 · ${item}`, item };
}

function describeLegacyComponentItem(item) {
  return { id: `legacy-${item}`, suite: "legacy-components", label: `旧组件 · ${item}`, item };
}

function buildStateList() {
  const states = [];
  for (const item of OLD_PAGE_ITEMS) {
    for (const viewportName of OLD_PAGE_VIEWPORTS) {
      for (const theme of ["light", "dark"]) {
        states.push({
          ...describeOldPageItem(item),
          state: { id: `old-${item}`, item, variant: "old", viewportName, theme },
          viewportName,
          theme,
          viewport: VIEWPORTS[viewportName],
        });
      }
    }
  }
  for (const item of OLD_AUTH_ITEMS) {
    for (const viewportName of OLD_AUTH_VIEWPORTS) {
      for (const theme of ["light", "dark"]) {
        states.push({
          ...describeOldAuthItem(item),
          state: { id: `old-${item}`, item, variant: "auth", viewportName, theme },
          viewportName,
          theme,
          viewport: VIEWPORTS[viewportName],
        });
      }
    }
  }
  for (const item of LEGACY_COMPONENT_ITEMS) {
    for (const viewportName of LEGACY_COMPONENT_VIEWPORTS) {
      for (const theme of ["light", "dark"]) {
        states.push({
          ...describeLegacyComponentItem(item),
          state: { id: `legacy-${item}`, item, variant: "legacy", viewportName, theme },
          viewportName,
          theme,
          viewport: VIEWPORTS[viewportName],
        });
      }
    }
  }
  return states;
}

function buildPrototypeStates() {
  const states = [];
  for (const protoState of ["login", "help"]) {
    for (const viewportName of FORMAL_VIEWPORTS) {
      for (const theme of ["light", "dark"]) {
        states.push({
          id: `proto-${protoState}-${viewportName}-${theme}`,
          slugPrefix: `proto-${protoState}`,
          suite: "prototype",
          label: `冻结原型 · ${protoState} · ${viewportName} · ${theme}`,
          item: protoState === "help" ? "R9-help" : "L1-login",
          protoState,
          viewportName,
          theme,
          viewport: VIEWPORTS[viewportName],
        });
      }
    }
  }
  return states;
}

async function captureWorkspacePage(browser, appServer, state) {
  const context = await browser.newContext({
    ...themeContextOptions(state.theme, state.viewport),
  });
  await addDeterministicInitScript(
    context,
    initScriptPayload({
      fixedTime: FIXED_TIME,
      theme: state.theme,
      navState: ["default-workspace", "new-session"].includes(state.item)
        ? navStateFixture(state.item)
        : state.item === "file-editor" ||
            state.item === "terminal" ||
            state.item === "preview" ||
            state.item === "file-tree" ||
            state.item === "existing-session"
          ? navStateFixture("default")
          : null,
      windowState:
        state.item === "file-editor"
          ? makeWindowState({
              kind: "files",
              resourceId: "apps/web/src/app/AppShell.tsx",
              title: "AppShell.tsx",
              viewport: state.viewport,
            })
          : state.item === "terminal"
            ? makeWindowState({
                kind: "terminal",
                resourceId: "ter_1",
                title: "pnpm dev",
                viewport: state.viewport,
              })
            : state.item === "preview"
              ? makeWindowState({
                  kind: "browser",
                  resourceId: "browser_preview",
                  title: "web-dev",
                  viewport: state.viewport,
                })
              : null,
    }),
  );
  const page = await context.newPage();
  const table = createMockRuleTable();
  const { websockets } = await installGuards(context, page, {
    origin: appServer.url,
    table,
  });
  try {
    await page.goto(`${appServer.url}/`, { waitUntil: "load" });
    await page.locator('[data-testid="workspace-home"]').waitFor({ state: "visible", timeout: 20_000 });
    if (state.item === "new-session") {
      await page.getByText(/想在 .* 中做些什么/).waitFor({ state: "visible", timeout: 10_000 });
    } else if (state.item === "default-workspace") {
      await page
        .locator("main header h1")
        .filter({ hasText: "调研 DeepSeek 流式工具调用" })
        .first()
        .waitFor({ state: "visible" });
    } else if (state.item === "existing-session" || state.item === "file-tree") {
      await page
        .locator("main header h1")
        .filter({ hasText: "实现 Agent 工具调用审批" })
        .first()
        .waitFor({ state: "visible" });
      if (state.item === "file-tree" && state.viewport.width >= 1280) {
        await page.locator('[data-testid="file-tree-scope"]').waitFor({ state: "visible" });
      }
    } else if (state.item === "file-editor") {
      await page.locator(".monaco-editor").first().waitFor({ state: "visible", timeout: 25_000 });
      await page.waitForFunction(
        () => document.querySelector(".monaco-editor .view-lines")?.textContent?.includes("ConversationWorkspace") === true,
        undefined,
        { timeout: 20_000 },
      );
      // Monaco fades its auto-hide scrollbars shortly after the first layout;
      // wait for that settled state so two captures are byte-identical.
      await page.waitForFunction(
        () => {
          const bars = Array.from(document.querySelectorAll(".monaco-editor .scrollbar"));
          return bars.length >= 2 && bars.every((bar) => bar.classList.contains("invisible"));
        },
        undefined,
        { timeout: 10_000 },
      );
    } else if (state.item === "terminal") {
      await page.locator(".xterm").first().waitFor({ state: "visible", timeout: 15_000 });
    } else if (state.item === "preview") {
      await page.getByText("你的工作空间，已就绪。").waitFor({ state: "visible", timeout: 10_000 });
    }
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))),
        ),
    );
    const buffer = await page.screenshot({
      fullPage: state.fullPage === true,
      animations: "disabled",
    });
    if (table.unexpected.length > 0) {
      throw new Error(`unexpected requests in ${state.id}: ${JSON.stringify(table.unexpected)}`);
    }
    if (websockets.length > 0) {
      throw new Error(`unexpected websocket in ${state.id}: ${JSON.stringify(websockets)}`);
    }
    return { buffer, requests: table.calls, unexpected: table.unexpected, websockets };
  } finally {
    await context.close();
  }
}

async function captureOldAuthPage(browser, appServer, state) {
  const context = await browser.newContext({
    ...themeContextOptions(state.theme, state.viewport),
  });
  await addDeterministicInitScript(
    context,
    initScriptPayload({ fixedTime: FIXED_TIME, theme: state.theme, navState: null, windowState: null }),
  );
  const page = await context.newPage();
  const table = createMockRuleTable();
  table.add("GET", "/api/bootstrap", ({ route }) => {
    const overrides =
      state.item === "auth-register"
        ? { passkeyRegistered: false }
        : state.item === "access-notice"
          ? { pairingEnabled: false, passkeyEnabled: false, passkeyRegistered: false }
          : {};
    return jsonFulfill(route, bootstrapFixture(appServer.url, overrides));
  });
  table.add("GET", "/api/auth/session", ({ route }) => apiError(route, "UNAUTHENTICATED", 401));
  const { websockets } = await installGuards(context, page, {
    origin: appServer.url,
    table,
  });
  try {
    await page.goto(`${appServer.url}/`, { waitUntil: "load" });
    if (state.item === "auth-login") {
      await page.getByRole("button", { name: "使用 Passkey 登录" }).waitFor({ state: "visible" });
    } else if (state.item === "auth-register") {
      await page.getByRole("button", { name: "注册 Passkey" }).waitFor({ state: "visible" });
    } else {
      await page.getByRole("heading", { name: "请使用 localhost 访问" }).waitFor({ state: "visible" });
    }
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))),
        ),
    );
    const buffer = await page.screenshot({ fullPage: false, animations: "disabled" });
    if (table.unexpected.length > 0) {
      throw new Error(`unexpected requests in ${state.id}: ${JSON.stringify(table.unexpected)}`);
    }
    if (websockets.length > 0) {
      throw new Error(`unexpected websocket in ${state.id}: ${JSON.stringify(websockets)}`);
    }
    return { buffer, requests: table.calls, unexpected: table.unexpected, websockets };
  } finally {
    await context.close();
  }
}

async function captureLegacyComponent(browser, fixtureServer, state) {
  const context = await browser.newContext({
    ...themeContextOptions(state.theme, state.viewport),
  });
  await addDeterministicInitScript(
    context,
    initScriptPayload({ fixedTime: FIXED_TIME, theme: state.theme, navState: null, windowState: null }),
  );
  const page = await context.newPage();
  const table = createMockRuleTable();
  const { websockets } = await installGuards(context, page, {
    origin: fixtureServer.url,
    table,
  });
  try {
    await page.goto(`${fixtureServer.url}/visual.html?suite=legacy&item=${state.item}`, {
      waitUntil: "load",
    });
    await page.locator(`[data-visual-fixture]`).waitFor({ state: "visible" });
    if (state.item.startsWith("toast")) {
      await page.locator('[role="alert"], [role="status"]').first().waitFor({ state: "visible" });
    } else if (state.item === "dialog") {
      await page.locator('[role="dialog"]').waitFor({ state: "visible" });
    } else if (state.item.startsWith("confirm-dialog")) {
      await page.locator('[role="dialog"]').waitFor({ state: "visible" });
    } else if (state.item === "error-message") {
      await page.locator('[role="alert"]').waitFor({ state: "visible" });
    }
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))),
        ),
    );
    const buffer = await page.screenshot({ fullPage: false, animations: "disabled" });
    if (table.unexpected.length > 0) {
      throw new Error(`unexpected requests in ${state.id}: ${JSON.stringify(table.unexpected)}`);
    }
    if (websockets.length > 0) {
      throw new Error(`unexpected websocket in ${state.id}: ${JSON.stringify(websockets)}`);
    }
    return { buffer, requests: table.calls, unexpected: table.unexpected, websockets };
  } finally {
    await context.close();
  }
}

async function capturePrototype(browser, protoServer, state) {
  const context = await browser.newContext({
    ...themeContextOptions(state.theme, state.viewport),
  });
  await addDeterministicInitScript(
    context,
    initScriptPayload({ fixedTime: FIXED_TIME, theme: null, navState: null, windowState: null }),
  );
  const page = await context.newPage();
  try {
    const params = new URLSearchParams({
      screen: "login",
      embed: "1",
      theme: state.theme,
    });
    if (state.protoState === "help") params.set("state", "help");
    await page.goto(`${protoServer.url}/prototype.html?${params.toString()}`, {
      waitUntil: "load",
    });
    await page.locator(".login-block").waitFor({ state: "visible" });
    await page.waitForFunction(
      (theme) => document.documentElement.dataset.theme === theme,
      state.theme,
    );
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))),
        ),
    );
    const buffer = await page.screenshot({ fullPage: false, animations: "disabled" });
    return { buffer, requests: [], unexpected: [], websockets: [] };
  } finally {
    await context.close();
  }
}

async function captureState(browser, servers, state) {
  if (state.suite === "old-pages") return captureWorkspacePage(browser, servers.mockApp, state);
  if (state.suite === "old-auth") return captureOldAuthPage(browser, servers.app, state);
  if (state.suite === "legacy-components") {
    return captureLegacyComponent(browser, servers.fixture, state);
  }
  if (state.suite === "prototype") return capturePrototype(browser, servers.prototype, state);
  throw new Error(`unknown suite: ${state.suite}`);
}

function environmentInfo(browser) {
  return {
    os: `${os.platform()} ${os.release()} ${os.arch()}`,
    node: process.version,
    pnpm: runCommand("pnpm", ["--version"]).trim(),
    chromium: browser.version(),
    playwright: runCommand("pnpm", ["exec", "playwright", "--version"]).trim(),
    locale: "zh-CN",
    timezone: "Asia/Shanghai",
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    fixedTime: new Date(FIXED_TIME).toISOString(),
    themeEmulation: "light/dark via localStorage larness.theme and prefers-color-scheme",
    fonts: "system fonts (Playwright Chromium on macOS); document.fonts.ready awaited",
  };
}

async function captureRound({ round, includePrototype }) {
  if (!existsSync(path.join(root, "test-results/visual-auth/mock-dist/index.html"))) {
    throw new Error("mock production build missing; run without --skip-build first");
  }
  if (!existsSync(path.join(root, "apps/web/dist/index.html"))) {
    throw new Error("production build missing; run without --skip-build first");
  }
  if (!existsSync(path.join(root, "test-results/visual-auth/fixture-dist/visual.html"))) {
    throw new Error("fixture build missing; run without --skip-build first");
  }

  const servers = {
    app: await startStaticServer(path.join(root, "apps/web/dist"), { spa: true }),
    mockApp: await startStaticServer(path.join(root, "test-results/visual-auth/mock-dist"), {
      spa: true,
    }),
    fixture: await startStaticServer(path.join(root, "test-results/visual-auth/fixture-dist"), {
      spa: false,
    }),
    prototype: await startStaticServer(
      path.join(root, "docs/prototypes/ui-redesign/v3.2.1"),
      { spa: false },
    ),
  };
  const browser = await chromium.launch({
    headless: true,
    args: ["--disable-gpu", "--disable-partial-raster", "--force-color-profile=srgb"],
  });
  const outDir = path.join(evidenceRoot, round);
  const tmpPass = path.join(scratchRoot, `pass-${Date.now()}`);
  ensureDir(tmpPass);
  const states = [...buildStateList(), ...(includePrototype ? buildPrototypeStates() : [])];
  const entries = [];
  const failures = [];
  try {
    const envInfo = environmentInfo(browser);
    const head = gitOutput(["rev-parse", "HEAD"]);
    const businessDiff = gitOutput([
      "diff",
      "--stat",
      `${BASELINE_SOURCE_COMMIT}..HEAD`,
      "--",
      "apps",
      "packages",
      ":(exclude)apps/web/visual.html",
      ":(exclude)apps/web/vite.visual.config.ts",
      ":(exclude)apps/web/src/test/visualFixture.tsx",
      ":(exclude)apps/web/tsconfig.tools.json",
    ]);
    for (let index = 0; index < states.length; index += 1) {
      const state = states[index];
      process.stdout.write(`[visual] ${index + 1}/${states.length} ${state.id} ${state.viewportName} ${state.theme}\n`);
      try {
        const first = await captureState(browser, servers, state);
        const second = await captureState(browser, servers, state);
        const firstHash = sha256(first.buffer);
        const secondHash = sha256(second.buffer);
        const stable = firstHash === secondHash;
        if (!stable) {
          const mismatchDir = path.join(scratchRoot, "mismatch");
          ensureDir(mismatchDir);
          writeFileSync(path.join(mismatchDir, `${fileSlug(state)}-a.png`), first.buffer);
          writeFileSync(path.join(mismatchDir, `${fileSlug(state)}-b.png`), second.buffer);
          failures.push({
            state: state.id,
            viewport: state.viewportName,
            theme: state.theme,
            reason: "hash mismatch between two captures",
            firstHash,
            secondHash,
          });
          continue;
        }
        const relative = relativeEvidencePath(round, state);
        const absolute = path.join(evidenceRoot, relative);
        ensureDir(path.dirname(absolute));
        writeFileSync(absolute, first.buffer);
        writeFileSync(path.join(tmpPass, `${fileSlug(state)}.png`), second.buffer);
        entries.push({
          id: state.id,
          key: fileSlug(state),
          suite: state.suite,
          label: state.label,
          item: state.item,
          viewportName: state.viewportName,
          viewport: state.viewport,
          theme: state.theme,
          resolvedTheme: state.theme,
          path: relative,
          sha256: firstHash,
          passHashes: [firstHash, secondHash],
          stable,
          bytes: first.buffer.length,
          maskRules: [],
          fixture:
            state.suite === "old-pages"
              ? "local production build with VITE_USE_MOCKS=1"
              : state.suite === "old-auth"
                ? "local production build + deterministic route mock"
                : state.suite === "legacy-components"
                  ? "test-only production fixture build"
                  : "frozen prototype served read-only",
          requestCounts: first.requests,
          unexpectedRequests: first.unexpected,
          websockets: first.websockets,
        });
      } catch (error) {
        failures.push({ state: state.id, viewport: state.viewportName, theme: state.theme, reason: String(error?.stack ?? error) });
      }
    }
    const manifest = {
      schema: 1,
      round,
      generatedAt: new Date().toISOString(),
      scriptVersion: SCRIPT_VERSION,
      branch: gitOutput(["branch", "--show-current"]),
      baselineSourceCommit: BASELINE_SOURCE_COMMIT,
      baselineCaptureCommit: head,
      visualSourceDiffVsBaseline: businessDiff || "(none)",
      freezePrototype: "docs/prototypes/ui-redesign/v3.2.1 (unmodified)",
      environment: envInfo,
      collisionPolicy: "route-mock aborts undeclared /api/* and any external origin; no real auth network",
      states: entries,
      failures,
      conclusion: failures.length === 0 ? "stable" : "failed",
    };
    writeFileSync(path.join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    if (failures.length > 0) {
      throw new Error(`capture failed for ${failures.length} states: ${JSON.stringify(failures.slice(0, 3))}`);
    }
    console.log(`[visual] captured ${entries.length} stable states into ${path.relative(root, outDir)}`);
    return manifest;
  } finally {
    await browser.close();
    await Promise.all(Object.values(servers).map((server) => server.close()));
    rmSync(tmpPass, { recursive: true, force: true });
  }
}

function comparePixelPairs(pairs) {
  const input = path.join(scratchRoot, `compare-${Date.now()}.json`);
  ensureDir(scratchRoot);
  writeFileSync(input, JSON.stringify(pairs));
  const python = `
import json, sys
from PIL import Image, ImageChops
pairs = json.load(open(sys.argv[1]))
results = []
for item in pairs:
    a = Image.open(item['baseline']).convert('RGB')
    b = Image.open(item['current']).convert('RGB')
    if a.size != b.size:
        results.append({'id': item['id'], 'size_mismatch': [a.size, b.size]})
        continue
    diff = ImageChops.difference(a, b)
    bbox = diff.getbbox()
    changed = 0
    max_channel = 0
    if bbox:
        for px in diff.getdata():
            if px != (0, 0, 0):
                changed += 1
                max_channel = max(max_channel, max(px))
    results.append({
        'id': item['id'],
        'bbox': bbox,
        'changed_pixels': changed,
        'max_channel_diff': max_channel,
        'size': list(a.size),
    })
print(json.dumps(results))
`;
  const result = spawnSync("python3", ["-c", python, input], { encoding: "utf8" });
  rmSync(input, { force: true });
  if (result.status !== 0) {
    throw new Error(`Pillow pixel comparison failed (is python3 Pillow installed?): ${result.stderr}`);
  }
  return JSON.parse(result.stdout);
}

async function compareWithBaseline({ against }) {
  const comparisonRoot = against === "baseline" ? referenceRoot : evidenceRoot;
  const target = path.join(comparisonRoot, against, "manifest.json");
  if (!existsSync(target)) throw new Error(`missing manifest: ${target}`);
  const baselineManifest = JSON.parse(readFileSync(target, "utf8"));
  const round = `.compare-${Date.now()}`;
  // Capture without prototype in a temp round directory under evidence, then delete after comparing.
  const current = await captureRound({ round, includePrototype: false });
  const baselineStates = baselineManifest.states.filter((entry) =>
    ["old-pages", "old-auth", "legacy-components"].includes(entry.suite),
  );
  const entryKey = (entry) =>
    entry.key ?? `${entry.id}-${entry.viewportName}-${entry.theme}`;
  const currentById = new Map(current.states.map((entry) => [entryKey(entry), entry]));
  const pairs = [];
  for (const entry of baselineStates) {
    // old-auth states are expected to change once DS-6/7 land; only compare old pages/components when requested.
    if (entry.suite === "old-auth") continue;
    const match = currentById.get(entryKey(entry));
    if (!match) continue;
    pairs.push({
      id: `${entryKey(entry)}`,
      baseline: path.join(comparisonRoot, entry.path),
      current: path.join(evidenceRoot, match.path),
    });
  }
  const results = comparePixelPairs(pairs);
  const differences = results.filter(
    (item) => item.size_mismatch || item.changed_pixels !== 0 || item.max_channel_diff !== 0,
  );
  const reportDir = path.join(evidenceRoot, round);
  ensureDir(reportDir);
  writeFileSync(
    path.join(reportDir, "compare-report.json"),
    `${JSON.stringify(
      {
        against,
        compared: results.length,
        differences: differences.length,
        results,
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    `[visual] compared ${results.length} old-page/component states against ${against}: ${differences.length} differences`,
  );
  if (differences.length > 0) {
    console.log(JSON.stringify(differences.slice(0, 5), null, 2));
  }
  // Remove the temporary capture round; the report is copied to a stable location if needed.
  rmSync(path.join(evidenceRoot, round), { recursive: true, force: true });
  const lines = [
    "# Visual baseline comparison",
    "",
    `- date: ${new Date().toISOString()}`,
    `- against: ${against}`,
    `- compared: ${results.length}`,
    `- differences: ${differences.length}`,
    "",
    "| state | changed_pixels | max_channel_diff | bbox | size |",
    "|---|---:|---:|---|---|",
    ...results.map(
      (item) =>
        `| ${item.id} | ${item.changed_pixels ?? "size-mismatch"} | ${item.max_channel_diff ?? "-"} | ${JSON.stringify(item.bbox ?? null)} | ${JSON.stringify(item.size ?? null)} |`,
    ),
    "",
  ];
  ensureDir(path.join(evidenceRoot, against));
  writeFileSync(path.join(evidenceRoot, against, "last-compare.md"), lines.join("\n"));
  return differences.length;
}

function stage2AllowedMasks(entry) {
  if (entry.suite === "legacy-components") return [];
  if (entry.suite !== "old-pages") return null;
  const width = entry.viewport.width;
  const height = entry.viewport.height;
  const masks = [[0, 0, width, 48]];
  if (width >= 768) masks.push([0, 0, 272, height]);
  return masks;
}

async function compareStage2Regression() {
  const baselineManifest = JSON.parse(
    readFileSync(path.join(baselineDir, "manifest.json"), "utf8"),
  );
  const round = `.stage2-${Date.now()}`;
  const current = await captureRound({ round, includePrototype: false });
  const entryKey = (entry) => entry.key ?? `${entry.id}-${entry.viewportName}-${entry.theme}`;
  const currentById = new Map(current.states.map((entry) => [entryKey(entry), entry]));
  const pairs = [];
  for (const entry of baselineManifest.states) {
    if (entry.suite !== "old-pages" && entry.suite !== "legacy-components") continue;
    const match = currentById.get(entryKey(entry));
    if (!match) continue;
    const masks = stage2AllowedMasks(entry);
    if (masks === null) continue;
    pairs.push({
      id: entryKey(entry),
      suite: entry.suite,
      viewport: entry.viewport,
      theme: entry.theme,
      masks,
      baseline: path.join(referenceRoot, entry.path),
      current: path.join(evidenceRoot, match.path),
    });
  }
  const input = path.join(scratchRoot, `stage2-compare-${Date.now()}.json`);
  writeFileSync(input, JSON.stringify(pairs));
  const python = `
import json, sys
from PIL import Image, ImageChops, ImageDraw
pairs = json.load(open(sys.argv[1]))
results = []
for item in pairs:
    a = Image.open(item['baseline']).convert('RGB')
    b = Image.open(item['current']).convert('RGB')
    if a.size != b.size:
        results.append({'id': item['id'], 'suite': item['suite'], 'size_mismatch': [a.size, b.size]})
        continue
    width, height = a.size
    diff = ImageChops.difference(a, b)
    raw_bbox = diff.getbbox()
    raw_changed = 0
    max_channel = 0
    if raw_bbox:
        for px in diff.getdata():
            if px != (0, 0, 0):
                raw_changed += 1
                max_channel = max(max_channel, max(px))
    mask = Image.new('L', (width, height), 255)
    draw = ImageDraw.Draw(mask)
    for rect in item['masks']:
        x0, y0, x1, y1 = rect
        draw.rectangle([max(0, x0), max(0, y0), min(width, x1) - 1, min(height, y1) - 1], fill=0)
    mask_rgb = Image.merge('RGB', (mask, mask, mask))
    outside = ImageChops.multiply(diff, mask_rgb)
    outside_bbox = outside.getbbox()
    outside_changed = 0
    outside_max = 0
    if outside_bbox:
        for px in outside.getdata():
            if px != (0, 0, 0):
                outside_changed += 1
                outside_max = max(outside_max, max(px))
    results.append({
        'id': item['id'],
        'suite': item['suite'],
        'viewport': item['viewport'],
        'theme': item['theme'],
        'size': [width, height],
        'masks': item['masks'],
        'raw_bbox': raw_bbox,
        'raw_changed_pixels': raw_changed,
        'max_channel_diff': max_channel,
        'outside_changed_pixels': outside_changed,
        'outside_bbox': outside_bbox,
        'outside_max_channel_diff': outside_max,
    })
print(json.dumps(results))
`;
  const pythonResult = spawnSync("python3", ["-c", python, input], { encoding: "utf8" });
  rmSync(input, { force: true });
  rmSync(path.join(evidenceRoot, round), { recursive: true, force: true });
  if (pythonResult.status !== 0) {
    throw new Error(`Pillow pixel comparison failed: ${pythonResult.stderr}`);
  }
  const results = JSON.parse(pythonResult.stdout);
  const differences = results.filter(
    (item) =>
      item.size_mismatch !== undefined ||
      item.outside_changed_pixels !== 0 ||
      item.outside_max_channel_diff !== 0,
  );
  const outDir = path.join(root, ".artifacts/visual/155");
  ensureDir(outDir);
  const report = {
    against: "154 baseline",
    date: new Date().toISOString(),
    compared: results.length,
    differencesOutsideMask: differences.length,
    allowedMask: {
      "old-pages": "top 48px full width + left 272px when viewport >= 768px",
      "legacy-components": "none",
    },
    results,
  };
  const reportJson = path.join(outDir, "unmigrated-regression.json");
  writeFileSync(reportJson, `${JSON.stringify(report, null, 2)}\n`);
  spawnSync("pnpm", ["exec", "biome", "format", "--write", reportJson], {
    cwd: root,
    stdio: "ignore",
  });
  const lines = [
    "# Stage 2 unmigrated-area regression",
    "",
    `- date: ${report.date}`,
    `- against: 154 baseline (${results.length} old-page/component states)`,
    `- allowed mask: ${JSON.stringify(report.allowedMask)}`,
    `- differences outside mask: ${differences.length}`,
    "",
    "| state | suite | raw_changed | outside_changed | outside_bbox | max_channel |",
    "|---|---|---:|---:|---|---:|",
    ...results.map(
      (item) =>
        `| ${item.id} | ${item.suite} | ${item.raw_changed_pixels ?? "size-mismatch"} | ${item.outside_changed_pixels ?? "-"} | ${JSON.stringify(item.outside_bbox ?? null)} | ${item.outside_max_channel_diff ?? "-"} |`,
    ),
    "",
  ];
  writeFileSync(path.join(outDir, "unmigrated-regression.md"), lines.join("\n"));
  console.log(
    `[visual] stage-2 unmigrated regression: compared ${results.length} states, ${differences.length} differences outside allowed masks`,
  );
  if (differences.length > 0) {
    console.log(JSON.stringify(differences.slice(0, 8), null, 2));
  }
  return differences.length;
}

async function runSelfTest() {
  const manifestPath = path.join(baselineDir, "manifest.json");
  if (!existsSync(manifestPath)) throw new Error("baseline manifest missing");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const requiredEnv = ["os", "node", "pnpm", "chromium", "playwright", "locale", "timezone", "deviceScaleFactor", "reducedMotion", "fixedTime", "fonts"];
  for (const field of requiredEnv) {
    if (!(field in manifest.environment)) throw new Error(`manifest environment missing ${field}`);
  }
  if (manifest.states.length !== 106) throw new Error(`expected 106 baseline states, got ${manifest.states.length}`);
  for (const entry of manifest.states) {
    if (!entry.stable || entry.passHashes.length !== 2 || entry.passHashes[0] !== entry.passHashes[1]) {
      throw new Error(`state not stable: ${entry.key}`);
    }
    const file = path.join(referenceRoot, entry.path);
    if (!existsSync(file)) throw new Error(`missing evidence image: ${entry.path}`);
    const hash = sha256(readFileSync(file));
    if (hash !== entry.sha256) throw new Error(`hash mismatch on disk for ${entry.key}`);
    if (entry.unexpectedRequests.length > 0) throw new Error(`unexpected requests recorded for ${entry.key}`);
  }
  const manifestText = readFileSync(manifestPath, "utf8");
  const secretPatterns = [/pollToken/i, /Bearer\s+[A-Za-z0-9]/, /sk-[A-Za-z0-9-]{8,}/, /\/Users\//, /csrfToken/i];
  for (const pattern of secretPatterns) {
    if (pattern.test(manifestText)) throw new Error(`secret-like pattern in manifest: ${pattern}`);
  }

  const server = await startStaticServer(path.join(root, "test-results/visual-auth/fixture-dist"), {
    spa: false,
  });
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
    const page = await context.newPage();
    const table = createMockRuleTable();
    table.add("GET", "/api/bootstrap", ({ route }) => jsonFulfill(route, { ok: true }));
    await installGuards(context, page, { origin: server.url, table });
    await page.goto(`${server.url}/visual.html?suite=legacy&item=button`, { waitUntil: "load" });
    const declared = await page.evaluate(async () => {
      const response = await fetch("/api/bootstrap", { method: "GET" });
      return { status: response.status, body: await response.json() };
    });
    if (declared.status !== 200 || declared.body.ok !== true) {
      throw new Error("declared route did not receive the synthetic response");
    }
    if (table.calls.length !== 1 || table.calls[0].path !== "/api/bootstrap") {
      throw new Error("declared route call was not recorded");
    }
    const aborted = await page.evaluate(async () => {
      try {
        await fetch("/api/undeclared", { method: "GET" });
        return false;
      } catch {
        return true;
      }
    });
    if (!aborted) throw new Error("undeclared /api request was not aborted");
    if (table.unexpected.length !== 1 || table.unexpected[0].path !== "/api/undeclared") {
      throw new Error("undeclared /api request was not recorded as failure");
    }
    const wrongMethod = await page.evaluate(async () => {
      try {
        await fetch("/api/bootstrap", { method: "POST" });
        return false;
      } catch {
        return true;
      }
    });
    if (!wrongMethod) throw new Error("wrong HTTP method was not treated as unexpected");
    console.log("[visual] self-test passed: manifest 106/106 stable, route guard aborts undeclared requests");
  } finally {
    await browser.close();
    await server.close();
  }
}



async function captureShowcase({ round, sections }) {
  if (!existsSync(path.join(root, "test-results/visual-auth/fixture-dist/visual.html"))) {
    throw new Error("fixture build missing; run without --skip-build first");
  }
  const fixtureServer = await startStaticServer(
    path.join(root, "test-results/visual-auth/fixture-dist"),
    { spa: false },
  );
  const browser = await chromium.launch({
    headless: true,
    args: ["--disable-gpu", "--disable-partial-raster", "--force-color-profile=srgb"],
  });
  const outDir = path.join(evidenceRoot, round);
  ensureDir(outDir);
  const viewportNames = ["1440x900", "390x844", "320x568"];
  const themes = ["light", "dark"];
  const entries = [];
  const failures = [];
  try {
    for (const section of sections) {
      for (const viewportName of viewportNames) {
        const viewport = VIEWPORTS[viewportName];
        for (const theme of themes) {
          const captureOnce = async () => {
            const context = await browser.newContext({
              ...themeContextOptions(theme, viewport),
            });
            await addDeterministicInitScript(
              context,
              initScriptPayload({
                fixedTime: FIXED_TIME,
                theme,
                navState: null,
                windowState: null,
              }),
            );
            const page = await context.newPage();
            const table = createMockRuleTable();
            const { websockets } = await installGuards(context, page, {
              origin: fixtureServer.url,
              table,
            });
            try {
              await page.goto(
                `${fixtureServer.url}/visual.html?suite=v321&section=${section}`,
                { waitUntil: "load" },
              );
              await page.locator('[data-visual-fixture="v321"]').waitFor({ state: "visible" });
              await page.waitForFunction(
                (resolved) => document.documentElement.dataset.theme === resolved,
                theme,
              );
              await page.evaluate(() => document.fonts.ready);
              await page.evaluate(
                () =>
                  new Promise((resolve) =>
                    requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))),
                  ),
              );
              const buffer = await page.screenshot({ fullPage: true, animations: "disabled" });
              if (table.unexpected.length > 0 || websockets.length > 0) {
                throw new Error(
                  `unexpected network in showcase ${section}: ${JSON.stringify(table.unexpected)}`,
                );
              }
              return { buffer, requests: table.calls };
            } finally {
              await context.close();
            }
          };
          try {
            const first = await captureOnce();
            const second = await captureOnce();
            const firstHash = sha256(first.buffer);
            const secondHash = sha256(second.buffer);
            if (firstHash !== secondHash) {
              failures.push({ section, viewport: viewportName, theme, reason: "hash mismatch" });
              continue;
            }
            const relative = path.posix.join(round, `${section}-${viewportName}-${theme}.png`);
            writeFileSync(path.join(evidenceRoot, relative), first.buffer);
            entries.push({
              id: `c1-${section}-${viewportName}-${theme}`,
              suite: "component-showcase",
              section,
              viewportName,
              viewport,
              theme,
              resolvedTheme: theme,
              path: relative,
              sha256: firstHash,
              passHashes: [firstHash, secondHash],
              stable: true,
              bytes: first.buffer.length,
              fixture: "test-only production fixture build (visual.html?suite=v321)",
              requestCounts: first.requests,
            });
          } catch (error) {
            failures.push({ section, viewport: viewportName, theme, reason: String(error) });
          }
        }
      }
    }
    const manifest = {
      schema: 1,
      round,
      kind: "component-showcase",
      generatedAt: new Date().toISOString(),
      scriptVersion: SCRIPT_VERSION,
      branch: gitOutput(["branch", "--show-current"]),
      commit: gitOutput(["rev-parse", "HEAD"]),
      environment: environmentInfo(browser),
      sections,
      states: entries,
      failures,
      conclusion: failures.length === 0 ? "stable" : "failed",
    };
    writeFileSync(path.join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    if (failures.length > 0) {
      throw new Error(`showcase capture failed: ${JSON.stringify(failures)}`);
    }
    console.log(
      `[visual] captured ${entries.length} showcase states into ${path.relative(root, outDir)}`,
    );
  } finally {
    await browser.close();
    await fixtureServer.close();
  }
}




function buildFinalReviewStates() {
  const states = [];
  const add = (
    kind,
    label,
    viewportNames,
    themes,
    {
      matrix = "M2",
      idPrefix = null,
      safeArea = false,
      fullPage = false,
      zoomSimulation = false,
    } = {},
  ) => {
    for (const viewportName of viewportNames) {
      for (const theme of themes) {
        states.push({
          id: `${idPrefix ?? `auth-${kind}`}-${viewportName}-${theme}`,
          kind,
          label,
          matrix,
          viewportName,
          theme,
          viewport: ALL_VIEWPORTS[viewportName],
          safeArea,
          fullPage,
          zoomSimulation,
        });
      }
    }
  };
  const fourThemes = ["light", "dark", "system-light", "system-dark"];
  // M1: L1, R1, S1 across all nine formal viewports and four themes.
  for (const [kind, label] of [
    ["l1", "M1 L1 登录默认"],
    ["r1", "M1 R1 首次注册默认"],
    ["s1", "M1 S1 服务不可用"],
  ]) {
    add(kind, label, FORMAL_VIEWPORTS, fourThemes, { matrix: "M1" });
  }
  // M2: every other formal auth state, nine viewports light/dark plus
  // 390x844 and 1440x900 system-light/system-dark.
  const m2 = [
    ["l2", "M2 L2 登录中"],
    ["l3", "M2 L3 登录取消/失败"],
    ["l4", "M2 L4 浏览器不支持 WebAuthn"],
    ["r2", "M2 R2 候选域名注册默认"],
    ["r3", "M2 R3 显式发起注册（创建中）"],
    ["r4", "M2 R4 等待本机批准"],
    ["r5", "M2 R5 输入配对码"],
    ["r6", "M2 R6 配对码错误（FieldError）"],
    ["r7-prep", "M2 R7 创建 Passkey（准备中）"],
    ["r7-ready", "M2 R7 创建 Passkey（就绪）"],
    ["r7-creating", "M2 R7 创建 Passkey（创建中）"],
    ["r8", "M2 R8 注册未完成"],
    ["r9", "M2 R9 帮助展开（登录）"],
    ["a1", "M2 A1 工作空间尚未初始化"],
    ["a2", "M2 A2 回环 IP 访问提示"],
    ["a3", "M2 A3 需要 HTTPS 域名"],
    ["a4", "M2 A4 当前域名不可用"],
  ];
  for (const [kind, label] of m2) {
    add(kind, label, FORMAL_VIEWPORTS, ["light", "dark"]);
    add(kind, `${label}（跟随系统）`, ["390x844", "1440x900"], ["system-light", "system-dark"]);
  }
  // M3: reduced-height soft keyboard, landscape, simulated 200% layout width,
  // and non-zero safe area coverage.
  for (const viewportName of ["390x420", "320x320", "844x390"]) {
    for (const [kind, tag, label] of [
      ["l1", "keyboard-l1", "M3 L1 短视口/横屏"],
      ["r5", "keyboard-r5", "M3 R5 短视口/横屏"],
      ["r6", "keyboard-r6", "M3 R6 短视口/横屏 FieldError"],
    ]) {
      add(kind, label, [viewportName], ["light", "dark"], {
        matrix: "M3",
        idPrefix: `m3-${tag}`,
        fullPage: true,
      });
    }
  }
  for (const [kind, tag, label] of [
    ["l1", "zoom200-l1", "M3 L1 模拟 200% 缩放"],
    ["r6", "zoom200-r6", "M3 R6 模拟 200% 缩放 FieldError"],
  ]) {
    add(kind, label, ["640x400"], ["light", "dark"], {
      matrix: "M3",
      idPrefix: `m3-${tag}`,
      fullPage: true,
      zoomSimulation: true,
    });
  }
  for (const viewportName of ["390x844", "844x390"]) {
    add("l1", "M3 L1 非零安全区模拟", [viewportName], ["light", "dark"], {
      matrix: "M3",
      idPrefix: "m3-safearea-l1",
      safeArea: true,
      fullPage: true,
    });
  }
  return states;
}

const REGISTRATION_KINDS = new Set([
  "r1",
  "r1-help",
  "r2",
  "r3",
  "r4",
  "r5",
  "r6",
  "r7-prep",
  "r7-ready",
  "r7-creating",
  "r8",
]);

function reviewTheme(theme) {
  const setting = theme.startsWith("system") ? "system" : theme;
  const colorScheme = theme === "dark" || theme === "system-dark" ? "dark" : "light";
  return { setting, colorScheme, resolved: colorScheme };
}

function buildAuthReviewStates() {
  const states = [];
  const add = (kind, label, viewportNames, themes) => {
    for (const viewportName of viewportNames) {
      for (const theme of themes) {
        states.push({
          id: `auth-${kind}-${viewportName}-${theme}`,
          kind,
          label,
          viewportName,
          theme,
          viewport: VIEWPORTS[viewportName],
        });
      }
    }
  };
  const seven = [
    "320x568",
    "390x844",
    "768x1024",
    "1024x768",
    "1280x800",
    "1440x900",
    "1920x1080",
  ];
  const three = ["320x568", "390x844", "1440x900"];
  add("l1", "L1 登录默认", seven, ["light", "dark"]);
  add("l1", "L1 登录默认（跟随系统）", ["390x844", "1440x900"], [
    "system-light",
    "system-dark",
  ]);
  add("r9", "R9 帮助展开", three, ["light", "dark"]);
  add("l2", "L2 登录中", three, ["light", "dark"]);
  add("l3", "L3 登录取消/失败", three, ["light", "dark"]);
  add("l4", "L4 浏览器不支持 WebAuthn", three, ["light", "dark"]);
  add("s1", "S1 首次服务不可用", three, ["light", "dark"]);
  add("a1", "A1 工作空间尚未初始化", three, ["light", "dark"]);
  add("a2", "A2 回环 IP 访问提示", three, ["light", "dark"]);
  add("a3", "A3 需要 HTTPS 域名", three, ["light", "dark"]);
  add("a4", "A4 当前域名不可用", three, ["light", "dark"]);
  return states;
}

function makeSelfSignedCert(directory) {
  ensureDir(directory);
  const keyPath = path.join(directory, "review-key.pem");
  const certPath = path.join(directory, "review-cert.pem");
  runCommand("openssl", [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    keyPath,
    "-out",
    certPath,
    "-days",
    "2",
    "-subj",
    "/CN=127.0.0.1",
    "-addext",
    "subjectAltName=IP:127.0.0.1",
  ]);
  return { key: readFileSync(keyPath), cert: readFileSync(certPath) };
}


function buildRegistrationReviewStates() {
  const states = [];
  const add = (kind, label, viewportNames, themes) => {
    for (const viewportName of viewportNames) {
      for (const theme of themes) {
        states.push({
          id: `auth-${kind}-${viewportName}-${theme}`,
          kind,
          label,
          viewportName,
          theme,
          viewport: VIEWPORTS[viewportName],
        });
      }
    }
  };
  const three = ["320x568", "390x844", "1440x900"];
  const two = ["390x844", "1440x900"];
  add("r1", "R1 首次注册默认", three, ["light", "dark"]);
  add("r1", "R1 首次注册默认（跟随系统）", two, ["system-light", "system-dark"]);
  add("r1-help", "R9 帮助展开（注册）", three, ["light", "dark"]);
  add("r2", "R2 候选域名注册默认", three, ["light", "dark"]);
  add("r3", "R3 显式发起注册（创建中）", three, ["light", "dark"]);
  add("r4", "R4 等待本机批准", three, ["light", "dark"]);
  add("r5", "R5 输入配对码", three, ["light", "dark"]);
  add("r6", "R6 配对码错误（FieldError）", three, ["light", "dark"]);
  add("r7-prep", "R7 创建 Passkey（准备中）", two, ["light", "dark"]);
  add("r7-ready", "R7 创建 Passkey（就绪）", ["390x844"], ["light", "dark"]);
  add("r7-creating", "R7 创建 Passkey（创建中）", ["390x844"], ["light", "dark"]);
  add("r8", "R8 注册未完成", three, ["light", "dark"]);
  add("a1", "A1 工作空间尚未初始化", two, ["light", "dark"]);
  add("a2", "A2 回环 IP 访问提示", two, ["light", "dark"]);
  add("a3", "A3 需要 HTTPS 域名", two, ["light", "dark"]);
  add("a4", "A4 当前域名不可用", two, ["light", "dark"]);
  return states;
}

async function captureAuthReviewState(browser, servers, state) {
  const { setting, colorScheme, resolved } = reviewTheme(state.theme);
  const context = await browser.newContext({
    ...themeContextOptions(colorScheme, state.viewport),
    ignoreHTTPSErrors: state.kind === "a4",
  });
  await addDeterministicInitScript(
    context,
    initScriptPayload({
      fixedTime: FIXED_TIME,
      theme: setting,
      navState: null,
      windowState: null,
    }),
  );
  if (state.kind === "l4") {
    await context.addInitScript(() => {
      Object.defineProperty(window, "PublicKeyCredential", {
        value: undefined,
        configurable: true,
      });
    });
  }
  if (state.safeArea) {
    await context.addInitScript(() => {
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
    });
  }
  if (["r4", "r5", "r6", "r7-prep", "r7-ready", "r7-creating", "r8"].includes(state.kind)) {
    await context.addInitScript((expiresAt) => {
      try {
        sessionStorage.setItem(
          "larness.pairing.request",
          JSON.stringify({
            requestId: "req_restore",
            shortCode: "123456",
            pollToken: "poll-synthetic-token",
            expiresAt,
          }),
        );
      } catch {}
    }, FIXED_TIME + 600_000);
  }
  if (state.kind === "r7-creating") {
    await context.addInitScript(() => {
      try {
        Object.defineProperty(navigator.credentials, "create", {
          value: () => new Promise(() => {}),
          configurable: true,
        });
      } catch {}
    });
  }
  let origin = servers.app.url;
  let baseUrl = servers.app.url;
  if (state.kind === "a3") {
    origin = `http://localhost:${servers.app.port}`;
    baseUrl = origin;
  } else if (state.kind === "a4") {
    origin = servers.https.url;
    baseUrl = origin;
  }
  const page = await context.newPage();
  const table = createMockRuleTable();
  if (state.kind === "s1") {
    table.add("GET", "/api/bootstrap", ({ route }) => route.abort("failed"));
  } else {
    table.add("GET", "/api/bootstrap", ({ route }) => {
      const authOff = {
        pairingEnabled: false,
        passkeyEnabled: false,
        passkeyRegistered: false,
      };
      let payload;
      if (state.kind === "a1") {
        payload = { ...bootstrapFixture(origin, authOff), initialized: false };
      } else if (state.kind === "a2" || state.kind === "a3" || state.kind === "a4") {
        payload = bootstrapFixture(origin, authOff);
      } else if (state.kind === "r2") {
        payload = bootstrapFixture(origin, {
          pairingEnabled: true,
          passkeyEnabled: false,
          passkeyRegistered: false,
          passkeyOrigin: "https://candidate.example.test",
        });
      } else if (REGISTRATION_KINDS.has(state.kind)) {
        payload = bootstrapFixture(origin, { passkeyRegistered: false });
      } else {
        payload = bootstrapFixture(origin);
      }
      return jsonFulfill(route, payload);
    });
    if (!["s1", "a1", "a2", "a3", "a4"].includes(state.kind)) {
      table.add("GET", "/api/auth/session", ({ route }) =>
        apiError(route, "UNAUTHENTICATED", 401),
      );
    }
  }
  let releaseGate = null;
  if (state.kind === "l2") {
    const gate = Promise.withResolvers();
    releaseGate = () => gate.resolve();
    table.add("POST", "/api/webauthn/authentication/options", async ({ route }) => {
      await gate.promise;
      await apiError(route, "INTERNAL", 500);
    });
  } else if (state.kind === "l3") {
    table.add("POST", "/api/webauthn/authentication/options", ({ route }) =>
      apiError(route, "INTERNAL", 500),
    );
  } else if (state.kind === "r3") {
    const gate = Promise.withResolvers();
    releaseGate = () => gate.resolve();
    table.add("POST", "/api/pairing/requests", async ({ route }) => {
      await gate.promise;
      await jsonFulfill(
        route,
        {
          requestId: "req_restore",
          shortCode: "123456",
          pollToken: "poll-synthetic-token",
          expiresAt: FIXED_TIME + 600_000,
        },
        201,
      );
    });
  } else if (state.kind === "r4") {
    table.add("GET", "/api/pairing/requests/req_restore", ({ route }) =>
      jsonFulfill(route, { status: "pending", expiresAt: FIXED_TIME + 600_000 }),
    );
  } else if (state.kind === "r5" || state.kind === "r6") {
    table.add("GET", "/api/pairing/requests/req_restore", ({ route }) =>
      jsonFulfill(route, { status: "approved", expiresAt: FIXED_TIME + 600_000 }),
    );
    if (state.kind === "r6") {
      table.add("POST", "/api/pairing/redeem", ({ route }) =>
        apiError(route, "CODE_INVALID", 400, { attemptsLeft: 4 }),
      );
    }
  } else if (state.kind.startsWith("r7-")) {
    table.add("GET", "/api/pairing/requests/req_restore", ({ route }) =>
      jsonFulfill(route, { status: "enrollment_pending", expiresAt: FIXED_TIME + 600_000 }),
    );
    if (state.kind === "r7-prep") {
      const gate = Promise.withResolvers();
      releaseGate = () => gate.resolve();
      table.add("POST", "/api/webauthn/registration/options", async ({ route }) => {
        await gate.promise;
        await apiError(route, "INTERNAL", 500);
      });
    } else {
      table.add("POST", "/api/webauthn/registration/options", ({ route }) =>
        jsonFulfill(route, {
          challengeId: "reg_ch_fixture",
          options: {
            challenge: "Y2hhbGxlbmdl",
            rp: { id: "localhost", name: "Larness" },
            user: { id: "dXNlcg", name: "user", displayName: "User" },
            pubKeyCredParams: [{ type: "public-key", alg: -7 }],
            authenticatorSelection: {
              residentKey: "preferred",
              userVerification: "preferred",
            },
            attestation: "none",
          },
        }),
      );
    }
  } else if (state.kind === "r8") {
    table.add("GET", "/api/pairing/requests/req_restore", ({ route }) =>
      jsonFulfill(route, { status: "denied", expiresAt: FIXED_TIME + 600_000 }),
    );
  }
  const { websockets } = await installGuards(context, page, { origin, table });
  try {
    await page.goto(`${baseUrl}/`, { waitUntil: "load" });
    if (state.kind === "l1" || state.kind === "r9") {
      await page.getByRole("button", { name: "使用 Passkey 登录" }).waitFor({ state: "visible" });
      if (state.kind === "r9") {
        const toggle = page.getByRole("button", { name: "无法登录？" });
        await toggle.click();
        await page.waitForFunction(
          () => document.getElementById("login-help")?.getBoundingClientRect().height > 40,
        );
      }
    } else if (state.kind === "l2") {
      await page.getByRole("button", { name: "使用 Passkey 登录" }).click();
      await page.getByRole("button", { name: "正在验证…" }).waitFor({ state: "visible" });
    } else if (state.kind === "l3") {
      await page.getByRole("button", { name: "使用 Passkey 登录" }).click();
      await page.getByRole("alert").waitFor({ state: "visible" });
    } else if (state.kind === "l4") {
      await page.getByRole("heading", { name: "无法使用 Passkey" }).waitFor({ state: "visible" });
    } else if (state.kind === "s1") {
      await page.getByRole("heading", { name: "无法连接本机服务" }).waitFor({ state: "visible" });
    } else if (state.kind === "a1") {
      await page.getByRole("heading", { name: "工作空间尚未初始化" }).waitFor({ state: "visible" });
    } else if (state.kind === "a2") {
      await page.getByRole("heading", { name: "请使用 localhost 访问" }).waitFor({ state: "visible" });
    } else if (state.kind === "a3") {
      await page.getByRole("heading", { name: "需要 HTTPS 域名" }).waitFor({ state: "visible" });
    } else if (state.kind === "a4") {
      await page.getByRole("heading", { name: "当前域名不可用" }).waitFor({ state: "visible" });
    } else if (state.kind === "r1") {
      await page.getByRole("heading", { name: "注册 Passkey" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "注册 Passkey" }).waitFor({ state: "visible" });
    } else if (state.kind === "r1-help") {
      await page.getByRole("heading", { name: "注册 Passkey" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "如何注册？" }).click();
      await page.waitForFunction(
        () =>
          document.querySelector("[data-auth-help-content]")?.getBoundingClientRect().height > 40,
      );
    } else if (state.kind === "r2") {
      await page.getByRole("heading", { name: "注册 Passkey" }).waitFor({ state: "visible" });
      await page.getByText("此域名需要在本机确认。").waitFor({ state: "visible" });
    } else if (state.kind === "r3") {
      await page.getByRole("button", { name: "注册 Passkey" }).click();
      await page.getByRole("button", { name: "正在创建申请…" }).waitFor({ state: "visible" });
    } else if (state.kind === "r4") {
      await page.getByRole("heading", { name: "等待本机批准" }).waitFor({ state: "visible" });
      await page.getByText("123456").waitFor({ state: "visible" });
    } else if (state.kind === "r5") {
      await page.getByRole("heading", { name: "输入配对码" }).waitFor({ state: "visible" });
    } else if (state.kind === "r6") {
      await page.getByRole("heading", { name: "输入配对码" }).waitFor({ state: "visible" });
      await page.locator("#pair-code").fill("WRONG");
      await page.getByRole("button", { name: "兑换配对码" }).click();
      await page.getByText("配对码不正确，剩余 4 次尝试").waitFor({ state: "visible" });
    } else if (state.kind === "r7-prep") {
      await page.getByRole("heading", { name: "创建 Passkey" }).waitFor({ state: "visible" });
      await page.getByText("已恢复同一注册申请的注册窗口。").waitFor({ state: "visible" });
      await page.getByRole("button", { name: "正在准备…" }).waitFor({ state: "visible" });
    } else if (state.kind === "r7-ready") {
      await page.getByRole("heading", { name: "创建 Passkey" }).waitFor({ state: "visible" });
      await page.getByText("已恢复同一注册申请的注册窗口。").waitFor({ state: "visible" });
      await page.getByRole("button", { name: "创建 Passkey" }).waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const button = Array.from(document.querySelectorAll("button")).find(
          (element) => element.textContent?.trim() === "创建 Passkey",
        );
        return button instanceof HTMLButtonElement && !button.disabled;
      });
    } else if (state.kind === "r7-creating") {
      await page.getByRole("heading", { name: "创建 Passkey" }).waitFor({ state: "visible" });
      const create = page.getByRole("button", { name: "创建 Passkey" });
      await create.waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const button = Array.from(document.querySelectorAll("button")).find(
          (element) => element.textContent?.trim() === "创建 Passkey",
        );
        return button instanceof HTMLButtonElement && !button.disabled;
      });
      await create.click();
      await page.getByRole("button", { name: "正在创建…" }).waitFor({ state: "visible" });
    } else if (state.kind === "r8") {
      await page.getByRole("heading", { name: "注册未完成" }).waitFor({ state: "visible" });
      await page.getByText("本机已拒绝该注册申请，可重新申请。").waitFor({ state: "visible" });
    }

    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () =>
        new Promise((resolveFn) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolveFn(undefined))),
        ),
    );
    const geometry = await page.evaluate(() => {
      const rect = (el) => {
        if (!el) return null;
        const box = el.getBoundingClientRect();
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          right: box.right,
          bottom: box.bottom,
        };
      };
      const styles = (el, props) => {
        if (!el) return null;
        const computed = getComputedStyle(el);
        return Object.fromEntries(props.map((prop) => [prop, computed[prop]]));
      };
      const block = document.querySelector("[data-auth-block]");
      const safeWrap = document.querySelector("main > div");
      const padWrap = safeWrap?.firstElementChild ?? null;
      const title = block?.querySelector("h1") ?? null;
      const domain = title?.nextElementSibling ?? null;
      const logo = document.querySelector("[data-auth-logo]");
      const actions = document.querySelector("[data-auth-actions]");
      const buttons = Array.from(block?.querySelectorAll("button") ?? []).map((button) => ({
        text: button.textContent?.trim() ?? "",
        disabled: button.disabled,
        ariaBusy: button.getAttribute("aria-busy"),
        className: button.className,
        rect: rect(button),
        style: styles(button, [
          "height",
          "borderRadius",
          "backgroundColor",
          "color",
          "fontSize",
          "lineHeight",
          "fontWeight",
        ]),
      }));
      const helpButton =
        block?.querySelector(
          'button[aria-controls="login-help"], button[aria-controls="register-help"]',
        ) ?? null;
      const helpWrapper = helpButton?.parentElement ?? null;
      const helpPanel = document.querySelector("[data-auth-help-panel]");
      const alert = document.querySelector('[role="alert"]');
      const shortCode = document.querySelector("[data-auth-short-code]");
      const codeInput = document.querySelector("#pair-code");
      const codeLabel = document.querySelector('label[for="pair-code"]');
      const codeError = document.querySelector("#pair-code-error");
      const errorPanel = document.querySelector("[data-auth-error-panel]");
      const toastLayer = document.querySelector("[data-larness-toast-layer]");
      return {
        document: {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          theme: document.documentElement.dataset.theme,
        },
        main: styles(document.querySelector("main"), ["backgroundColor", "minHeight"]),
        block: {
          rect: rect(block),
          style: styles(block, ["maxWidth", "transform"]),
        },
        logo: {
          rect: rect(logo),
          style: styles(logo, ["borderRadius", "backgroundColor", "boxShadow"]),
        },
        title: {
          text: title?.textContent ?? null,
          rect: rect(title),
          style: styles(title, [
            "fontSize",
            "lineHeight",
            "fontWeight",
            "marginTop",
            "color",
            "letterSpacing",
          ]),
        },
        domain: {
          text: domain?.textContent ?? null,
          rect: rect(domain),
          style: styles(domain, ["fontSize", "lineHeight", "marginTop", "color"]),
        },
        actions: {
          rect: rect(actions),
          style: styles(actions, ["marginTop", "rowGap"]),
        },
        buttons,
        help: {
          buttonRect: rect(helpButton),
          wrapperMarginTop: helpWrapper ? getComputedStyle(helpWrapper).marginTop : null,
          expanded: helpButton?.getAttribute("aria-expanded") ?? null,
          panelRect: rect(helpPanel),
          panelStyle: styles(helpPanel, [
            "paddingTop",
            "paddingRight",
            "paddingBottom",
            "paddingLeft",
            "borderRadius",
            "backgroundColor",
            "boxShadow",
          ]),
        },
        alert: {
          rect: rect(alert),
          style: styles(alert, ["borderRadius", "backgroundColor", "color"]),
        },
        shortCode: {
          text: shortCode?.textContent ?? null,
          rect: rect(shortCode),
          style: styles(shortCode, [
            "fontFamily",
            "fontSize",
            "lineHeight",
            "fontWeight",
            "color",
          ]),
        },
        code: {
          input: codeInput
            ? {
                rect: rect(codeInput),
                style: styles(codeInput, [
                  "height",
                  "borderRadius",
                  "fontFamily",
                  "fontSize",
                  "lineHeight",
                  "paddingLeft",
                  "paddingRight",
                ]),
                ariaInvalid: codeInput.getAttribute("aria-invalid"),
                describedBy: codeInput.getAttribute("aria-describedby"),
              }
            : null,
          label: codeLabel
            ? {
                rect: rect(codeLabel),
                style: styles(codeLabel, [
                  "fontSize",
                  "lineHeight",
                  "fontWeight",
                  "color",
                  "textAlign",
                ]),
              }
            : null,
          error: codeError
            ? {
                text: codeError.textContent ?? "",
                rect: rect(codeError),
                style: styles(codeError, [
                  "fontSize",
                  "lineHeight",
                  "fontWeight",
                  "color",
                ]),
                gap:
                  codeInput && codeError
                    ? codeError.getBoundingClientRect().top - codeInput.getBoundingClientRect().bottom
                    : null,
              }
            : null,
        },
        errorPanel: errorPanel
          ? {
              text: errorPanel.textContent ?? "",
              rect: rect(errorPanel),
              style: styles(errorPanel, [
                "borderRadius",
                "backgroundColor",
                "paddingTop",
                "paddingRight",
                "paddingBottom",
                "paddingLeft",
                "boxShadow",
              ]),
              bodyStyle: styles(errorPanel.querySelector("p"), [
                "fontSize",
                "lineHeight",
                "color",
              ]),
            }
          : null,
        toastLayerText: toastLayer?.textContent ?? "",
        safeArea: {
          top: getComputedStyle(document.documentElement).getPropertyValue("--ds-safe-top").trim(),
          bottom: getComputedStyle(document.documentElement)
            .getPropertyValue("--ds-safe-bottom")
            .trim(),
          left: getComputedStyle(document.documentElement).getPropertyValue("--ds-safe-left").trim(),
          right: getComputedStyle(document.documentElement)
            .getPropertyValue("--ds-safe-right")
            .trim(),
          outerPaddingLeft: safeWrap ? getComputedStyle(safeWrap).paddingLeft : null,
          outerPaddingRight: safeWrap ? getComputedStyle(safeWrap).paddingRight : null,
          innerPaddingTop: padWrap ? getComputedStyle(padWrap).paddingTop : null,
          innerPaddingBottom: padWrap ? getComputedStyle(padWrap).paddingBottom : null,
        },
      };
    });
    const buffer = await page.screenshot({
      fullPage: state.fullPage === true,
      animations: "disabled",
    });
    if (table.unexpected.length > 0) {
      throw new Error(`unexpected requests in ${state.id}: ${JSON.stringify(table.unexpected)}`);
    }
    if (websockets.length > 0) {
      throw new Error(`unexpected websocket in ${state.id}: ${JSON.stringify(websockets)}`);
    }
    return { buffer, geometry, resolved, requests: table.calls };
  } finally {
    if (releaseGate) releaseGate();
    await context.close();
  }
}

function validateAuthReviewGeometry(state, result) {
  const { geometry } = result;
  const expectedBg =
    result.resolved === "dark" ? "rgb(16, 17, 20)" : "rgb(245, 246, 248)";
  const issues = [];
  const close = (value, expected, name) => {
    if (value !== expected) issues.push(`${name}: expected ${expected}, got ${value}`);
  };
  const near = (value, expected, tolerance, name) => {
    if (value === null || Math.abs(value - expected) > tolerance) {
      issues.push(`${name}: expected ${expected}±${tolerance}, got ${value}`);
    }
  };
  close(geometry.main.backgroundColor, expectedBg, "main background");
  close(geometry.document.theme, result.resolved, "resolved theme");
  if (geometry.document.scrollWidth > geometry.document.clientWidth + 1) {
    issues.push(
      `horizontal overflow: ${geometry.document.scrollWidth} > ${geometry.document.clientWidth}`,
    );
  }
  const safeHorizontal = state.safeArea ? 48 : 0;
  const expectedWidth = Math.min(state.viewport.width - 48 - safeHorizontal, 360);
  near(geometry.block.rect.width, expectedWidth, 1, "block width");
  const blockCenter = geometry.block.rect.x + geometry.block.rect.width / 2;
  near(blockCenter, state.viewport.width / 2, 1, "block horizontal center");
  if (state.safeArea) {
    close(geometry.safeArea.top, "47px", "safe top token");
    close(geometry.safeArea.bottom, "34px", "safe bottom token");
    close(geometry.safeArea.left, "24px", "safe left token");
    close(geometry.safeArea.right, "24px", "safe right token");
    close(geometry.safeArea.outerPaddingLeft, "24px", "safe outer left padding");
    close(geometry.safeArea.outerPaddingRight, "24px", "safe outer right padding");
    near(
      Number.parseFloat(geometry.safeArea.innerPaddingTop),
      47 + 28 + state.viewport.height * 0.03,
      0.75,
      "safe inner top padding",
    );
    near(
      Number.parseFloat(geometry.safeArea.innerPaddingBottom),
      34 + 16 + state.viewport.height * 0.03,
      0.75,
      "safe inner bottom padding",
    );
  }
  near(geometry.logo.rect.width, 64, 0.5, "logo width");
  near(geometry.logo.rect.height, 64, 0.5, "logo height");
  close(geometry.logo.style.borderRadius, "19px", "logo radius");
  if (geometry.logo.style.boxShadow === "none") issues.push("logo shadow missing");
  close(geometry.title.style.fontSize, "28px", "title font-size");
  close(geometry.title.style.lineHeight, "36px", "title line-height");
  close(geometry.title.style.fontWeight, "600", "title weight");
  close(geometry.title.style.marginTop, "22px", "title margin-top");
  close(geometry.domain.style.fontSize, "15px", "domain font-size");
  close(geometry.domain.style.lineHeight, "22px", "domain line-height");
  close(geometry.domain.style.marginTop, "6px", "domain margin-top");
  if (geometry.actions.style) {
    close(geometry.actions.style.marginTop, "36px", "actions margin-top");
    close(geometry.actions.style.rowGap, "8px", "actions row-gap");
  }
  for (const button of geometry.buttons) {
    if (button.className.includes("min-h-[52px]")) {
      near(button.rect.height, 52, 0.5, `primary button height (${button.text})`);
      close(button.style.borderRadius, "15px", `primary button radius (${button.text})`);
    }
    if (button.className.includes("min-h-[46px]")) {
      near(button.rect.height, 46, 0.5, `secondary button height (${button.text})`);
      close(button.style.borderRadius, "13px", `secondary button radius (${button.text})`);
    }
  }
  if (state.kind === "l1" || state.kind === "r9") {
    near(geometry.buttons[0]?.rect.height, 52, 0.5, "login primary height");
    close(geometry.buttons[0]?.style.fontSize, "16px", "login primary font-size");
    close(geometry.buttons[0]?.style.lineHeight, "22px", "login primary line-height");
    close(geometry.buttons[1]?.style.fontSize, "15.5px", "register secondary font-size");
    near(geometry.help.buttonRect.height, 44, 0.5, "help toggle height");
    close(geometry.help.wrapperMarginTop, "10px", "help wrapper margin-top");
  }
  if (state.kind === "r9") {
    close(geometry.help.expanded, "true", "help expanded");
    close(geometry.help.panelStyle.paddingTop, "14px", "help panel padding-top");
    close(geometry.help.panelStyle.paddingRight, "16px", "help panel padding-right");
    close(geometry.help.panelStyle.paddingBottom, "15px", "help panel padding-bottom");
    close(geometry.help.panelStyle.paddingLeft, "16px", "help panel padding-left");
    close(geometry.help.panelStyle.borderRadius, "16px", "help panel radius");
    if (geometry.help.panelRect.height <= 0) issues.push("help panel has no height");
  }
  if (state.kind === "l2") {
    const busy = geometry.buttons.find((button) => button.text === "正在验证…");
    if (!busy) issues.push("loading button not found");
    else {
      if (!busy.disabled) issues.push("loading button not disabled");
      close(busy.ariaBusy, "true", "loading aria-busy");
      near(busy.rect.height, 52, 0.5, "loading button height");
    }
  }
  if (state.kind === "l3") {
    if (!geometry.alert.rect) issues.push("error Toast missing");
    else if (geometry.alert.rect.right > state.viewport.width + 0.5) {
      issues.push("error Toast overflows viewport");
    }
  }
  if (state.kind === "s1") {
    if (geometry.buttons.length !== 1) {
      issues.push(`S1 should expose one retry action, got ${geometry.buttons.length}`);
    }
  }
  if (state.kind.startsWith("a")) {
    if (geometry.buttons.length !== 0) {
      issues.push(`${state.kind} should expose no buttons`);
    }
  }
  if (["r1", "r1-help", "r2"].includes(state.kind)) {
    const registerButton = geometry.buttons.find((button) => button.text === "注册 Passkey");
    if (!registerButton) issues.push("registration primary button missing");
    else {
      near(registerButton.rect.height, 52, 0.5, "registration primary height");
      close(registerButton.style.fontSize, "16px", "registration primary font-size");
      close(registerButton.style.lineHeight, "22px", "registration primary line-height");
      close(registerButton.style.borderRadius, "15px", "registration primary radius");
    }
    near(geometry.help.buttonRect?.height, 44, 0.5, "registration help toggle height");
    close(geometry.help.wrapperMarginTop, "10px", "registration help wrapper margin");
    if (state.kind === "r1-help") {
      close(geometry.help.expanded, "true", "registration help expanded");
      close(geometry.help.panelStyle.paddingTop, "14px", "registration help panel padding-top");
      close(geometry.help.panelStyle.paddingRight, "16px", "registration help panel padding-right");
      close(geometry.help.panelStyle.paddingBottom, "15px", "registration help panel padding-bottom");
      close(geometry.help.panelStyle.paddingLeft, "16px", "registration help panel padding-left");
      close(geometry.help.panelStyle.borderRadius, "16px", "registration help panel radius");
      if (geometry.help.panelRect.height <= 0) issues.push("registration help panel has no height");
    }
  }
  if (state.kind === "r3") {
    const busy = geometry.buttons.find((button) => button.text === "正在创建申请…");
    if (!busy) issues.push("creating button not found");
    else {
      if (!busy.disabled) issues.push("creating button not disabled");
      close(busy.ariaBusy, "true", "creating aria-busy");
      near(busy.rect.height, 52, 0.5, "creating button height");
    }
  }
  if (state.kind === "r4") {
    close(geometry.shortCode.text?.trim(), "123456", "short code text");
    if (!geometry.shortCode.style?.fontFamily?.toLowerCase().includes("mono")) {
      issues.push(`short code is not mono: ${geometry.shortCode.style?.fontFamily}`);
    }
    close(geometry.shortCode.style?.fontSize, "32px", "short code font-size");
    close(geometry.shortCode.style?.lineHeight, "40px", "short code line-height");
    if (geometry.buttons.length !== 0) {
      issues.push(`R4 without credentials should expose no buttons, got ${geometry.buttons.length}`);
    }
  }
  if (state.kind === "r5" || state.kind === "r6") {
    const code = geometry.code;
    if (!code.input) issues.push("pair-code input missing");
    else {
      near(code.input.rect.height, 52, 0.5, "code input height");
      close(code.input.style.borderRadius, "12px", "code input radius");
      close(code.input.style.fontSize, "20px", "code input font-size");
      close(code.input.style.lineHeight, "28px", "code input line-height");
      if (!code.input.style.fontFamily?.toLowerCase().includes("mono")) {
        issues.push(`code input is not mono: ${code.input.style.fontFamily}`);
      }
      if (!code.label) issues.push("pair-code label missing");
      else {
        close(code.label.style.fontSize, "13px", "code label font-size");
        close(code.label.style.lineHeight, "18px", "code label line-height");
        close(code.label.style.fontWeight, "500", "code label weight");
        close(code.label.style.textAlign, "left", "code label alignment");
      }
      const redeem = geometry.buttons.find((button) => button.text === "兑换配对码");
      if (!redeem) issues.push("redeem button missing");
      else near(redeem.rect.height, 52, 0.5, "redeem button height");
      if (state.kind === "r5") {
        if (code.input.ariaInvalid !== null) issues.push("R5 should not set aria-invalid");
        if (code.error !== null) issues.push("R5 should not show field error");
        if (geometry.toastLayerText.trim() !== "") issues.push("R5 should not show Toast");
        if (!redeem?.disabled) issues.push("R5 empty code should disable redeem button");
      } else {
        close(code.input.ariaInvalid, "true", "R6 aria-invalid");
        if (!code.input.describedBy?.includes("pair-code-error")) {
          issues.push(`R6 missing aria-describedby: ${code.input.describedBy}`);
        }
        if (!code.error) issues.push("R6 field error missing");
        else {
          if (!code.error.text.includes("配对码不正确，剩余 4 次尝试")) {
            issues.push(`R6 field error text: ${code.error.text}`);
          }
          near(code.error.gap, 6, 0.75, "R6 field error gap");
          close(code.error.style.fontSize, "12.5px", "R6 field error font-size");
          close(code.error.style.lineHeight, "18px", "R6 field error line-height");
          const dangerColor =
            result.resolved === "dark" ? "rgb(255, 146, 146)" : "rgb(180, 35, 40)";
          close(code.error.style.color, dangerColor, "R6 field error color");
        }
        if (geometry.toastLayerText.includes("配对码不正确")) {
          issues.push("R6 field error leaked into Toast layer");
        }
      }
    }
  }
  if (["r7-prep", "r7-ready", "r7-creating"].includes(state.kind)) {
    const expected =
      state.kind === "r7-prep"
        ? { text: "正在准备…", disabled: true, busy: "true" }
        : state.kind === "r7-creating"
          ? { text: "正在创建…", disabled: true, busy: "true" }
          : { text: "创建 Passkey", disabled: false, busy: null };
    const button = geometry.buttons.find((item) => item.text === expected.text);
    if (!button) issues.push(`R7 button missing: ${expected.text}`);
    else {
      near(button.rect.height, 52, 0.5, "R7 button height");
      if (button.disabled !== expected.disabled) {
        issues.push(`R7 ${expected.text} disabled expected ${expected.disabled}, got ${button.disabled}`);
      }
      close(button.ariaBusy, expected.busy, `R7 ${expected.text} aria-busy`);
    }
  }
  if (state.kind === "r8") {
    const panel = geometry.errorPanel;
    if (!panel) issues.push("R8 error panel missing");
    else {
      const contentBg = result.resolved === "dark" ? "rgb(25, 27, 31)" : "rgb(255, 255, 255)";
      close(panel.style.backgroundColor, contentBg, "R8 panel background");
      close(panel.style.borderRadius, "16px", "R8 panel radius");
      close(panel.style.paddingTop, "14px", "R8 panel padding-top");
      close(panel.style.paddingRight, "16px", "R8 panel padding-right");
      close(panel.style.paddingBottom, "15px", "R8 panel padding-bottom");
      close(panel.style.paddingLeft, "16px", "R8 panel padding-left");
      if (panel.style.boxShadow === "none") issues.push("R8 panel shadow missing");
      close(panel.bodyStyle.fontSize, "13.5px", "R8 body font-size");
      close(panel.bodyStyle.lineHeight, "21px", "R8 body line-height");
      if (!panel.text.includes("本机已拒绝该注册申请，可重新申请。")) {
        issues.push(`R8 panel text missing: ${panel.text}`);
      }
    }
    const reapply = geometry.buttons.find((button) => button.text === "重新申请");
    if (!reapply) issues.push("R8 reapply button missing");
    else near(reapply.rect.height, 52, 0.5, "R8 reapply height");
    if (geometry.toastLayerText.trim() !== "") issues.push("R8 should use panel, not Toast");
  }
  return issues;
}


async function runAuthReviewAuxiliaryChecks(browser, servers) {
  const context = await browser.newContext({
    ...themeContextOptions("light", VIEWPORTS["390x844"]),
  });
  await addDeterministicInitScript(
    context,
    initScriptPayload({
      fixedTime: FIXED_TIME,
      theme: "light",
      navState: null,
      windowState: null,
    }),
  );
  const page = await context.newPage();
  const table = createMockRuleTable();
  table.add("GET", "/api/bootstrap", ({ route }) =>
    jsonFulfill(route, bootstrapFixture(servers.app.url)),
  );
  table.add("GET", "/api/auth/session", ({ route }) =>
    apiError(route, "UNAUTHENTICATED", 401),
  );
  const { websockets } = await installGuards(context, page, {
    origin: servers.app.url,
    table,
  });
  const checks = { focusOrder: [], focusRing: [], safeArea: null, helpInert: null };
  const errors = [];
  try {
    await page.goto(`${servers.app.url}/`, { waitUntil: "load" });
    await page.getByRole("button", { name: "使用 Passkey 登录" }).waitFor({ state: "visible" });
    await page.evaluate(() => document.fonts.ready);
    const ringOfActive = () =>
      page.evaluate(() => {
        const el = document.activeElement;
        if (!(el instanceof HTMLElement)) return null;
        const style = getComputedStyle(el);
        return {
          text: el.textContent?.trim() ?? "",
          role: el.tagName.toLowerCase(),
          outlineStyle: style.outlineStyle,
          outlineWidth: style.outlineWidth,
          outlineColor: style.outlineColor,
          outlineOffset: style.outlineOffset,
        };
      });
    for (const expected of ["使用 Passkey 登录", "注册 Passkey", "无法登录？"]) {
      await page.keyboard.press("Tab");
      const active = await ringOfActive();
      checks.focusOrder.push(active?.text ?? null);
      if (active?.text !== expected) {
        errors.push(`focus order: expected ${expected}, got ${active?.text}`);
      }
      checks.focusRing.push(active);
      if (
        active?.outlineStyle !== "solid" ||
        active?.outlineWidth !== "2px" ||
        active?.outlineOffset !== "2px" ||
        active?.outlineColor !== "rgb(71, 105, 178)"
      ) {
        errors.push(`focus ring invalid for ${expected}: ${JSON.stringify(active)}`);
      }
    }
    checks.helpInert = await page.evaluate(() => {
      const panel = document.querySelector("[data-auth-help-content]");
      const toggle = document.querySelector('button[aria-controls="login-help"]');
      return {
        expanded: toggle?.getAttribute("aria-expanded") ?? null,
        hasInert: panel?.hasAttribute("inert") ?? false,
        ariaHidden: panel?.getAttribute("aria-hidden") ?? null,
      };
    });
    if (
      checks.helpInert.expanded !== "false" ||
      checks.helpInert.hasInert !== true ||
      checks.helpInert.ariaHidden !== "true"
    ) {
      errors.push(`closed help state invalid: ${JSON.stringify(checks.helpInert)}`);
    }

    await page.evaluate(() => {
      const root = document.documentElement;
      root.style.setProperty("--ds-safe-top", "47px");
      root.style.setProperty("--ds-safe-bottom", "34px");
      root.style.setProperty("--ds-safe-left", "12px");
      root.style.setProperty("--ds-safe-right", "14px");
    });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))),
        ),
    );
    checks.safeArea = await page.evaluate(() => {
      const main = document.querySelector("main");
      const safeWrap = main?.firstElementChild;
      const padWrap = safeWrap?.firstElementChild;
      const block = document.querySelector("[data-auth-block]");
      const safeStyle = safeWrap ? getComputedStyle(safeWrap) : null;
      const padStyle = padWrap ? getComputedStyle(padWrap) : null;
      const box = block?.getBoundingClientRect() ?? null;
      return {
        paddingLeft: safeStyle?.paddingLeft ?? null,
        paddingRight: safeStyle?.paddingRight ?? null,
        paddingTop: padStyle?.paddingTop ?? null,
        paddingBottom: padStyle?.paddingBottom ?? null,
        blockRect: box
          ? {
              x: box.x,
              y: box.y,
              width: box.width,
              height: box.height,
              right: box.right,
              bottom: box.bottom,
            }
          : null,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    if (
      checks.safeArea.paddingLeft !== "12px" ||
      checks.safeArea.paddingRight !== "14px" ||
      Math.abs(Number.parseFloat(checks.safeArea.paddingTop) - (47 + 28 + 844 * 0.03)) > 0.6 ||
      Math.abs(Number.parseFloat(checks.safeArea.paddingBottom) - (34 + 16 + 844 * 0.03)) > 0.6
    ) {
      errors.push(`safe area formula mismatch: ${JSON.stringify(checks.safeArea)}`);
    }
    if (checks.safeArea.scrollWidth > checks.safeArea.clientWidth + 1) {
      errors.push("safe-area simulation caused horizontal overflow");
    }
    if (table.unexpected.length > 0) {
      errors.push(`auxiliary unexpected requests: ${JSON.stringify(table.unexpected)}`);
    }
    if (websockets.length > 0) errors.push(`auxiliary websockets: ${JSON.stringify(websockets)}`);
    return { checks, errors };
  } finally {
    await context.close();
  }
}

async function captureAuthReview({
  round = "review-3",
  kind = "auth-review-3",
  states = buildAuthReviewStates(),
} = {}) {
  if (!existsSync(path.join(root, "apps/web/dist/index.html"))) {
    throw new Error("production build missing; run without --skip-build first");
  }
  ensureDir(scratchRoot);
  const cert = makeSelfSignedCert(path.join(scratchRoot, "review-cert"));
  const servers = {
    app: await startStaticServer(path.join(root, "apps/web/dist"), { spa: true }),
    https: await startStaticServer(path.join(root, "apps/web/dist"), { spa: true, tls: cert }),
  };
  const browser = await chromium.launch({
    headless: true,
    args: ["--disable-gpu", "--disable-partial-raster", "--force-color-profile=srgb"],
  });
  const outDir = path.join(evidenceRoot, round);
  ensureDir(outDir);
  const filter = process.env.VISUAL_STATE_FILTER?.trim();
  const selectedStates = filter
    ? states.filter((state) => new RegExp(filter).test(state.id))
    : states;
  const entries = [];
  const failures = [];
  try {
    for (const state of selectedStates) {
      process.stdout.write(`[visual] ${state.id}\n`);
      try {
        const first = await captureAuthReviewState(browser, servers, state);
        const second = await captureAuthReviewState(browser, servers, state);
        const firstHash = sha256(first.buffer);
        const secondHash = sha256(second.buffer);
        if (firstHash !== secondHash) {
          failures.push({
            id: state.id,
            reason: "hash mismatch",
            firstHash,
            secondHash,
          });
          continue;
        }
        const issues = validateAuthReviewGeometry(state, first);
        if (issues.length > 0) {
          failures.push({ id: state.id, reason: "geometry", issues });
          continue;
        }
        const relative = path.posix.join(round, `${state.id}.png`);
        writeFileSync(path.join(evidenceRoot, relative), first.buffer);
        entries.push({
          id: state.id,
          label: state.label,
          kind: state.kind,
          viewportName: state.viewportName,
          viewport: state.viewport,
          matrix: state.matrix ?? null,
          theme: state.theme,
          resolvedTheme: first.resolved,
          safeArea: state.safeArea === true,
          zoomSimulation: state.zoomSimulation === true,
          fullPage: state.fullPage === true,
          path: relative,
          sha256: firstHash,
          passHashes: [firstHash, secondHash],
          stable: true,
          bytes: first.buffer.length,
          fixture: "local production build + deterministic route mock",
          geometry: first.geometry,
          requestCounts: first.requests,
        });
      } catch (error) {
        failures.push({ id: state.id, reason: String(error?.stack ?? error) });
      }
    }
    const auxiliary = await runAuthReviewAuxiliaryChecks(browser, servers);
    if (auxiliary.errors.length > 0) {
      failures.push({ id: "auxiliary-browser-checks", reason: "auxiliary", issues: auxiliary.errors });
    }
    const manifest = {
      schema: 1,
      round,
      kind,
      generatedAt: new Date().toISOString(),
      scriptVersion: SCRIPT_VERSION,
      branch: gitOutput(["branch", "--show-current"]),
      commit: gitOutput(["rev-parse", "HEAD"]),
      environment: environmentInfo(browser),
      states: entries,
      auxiliaryChecks: auxiliary.checks,
      failures,
      conclusion: failures.length === 0 ? "stable" : "failed",
    };
    writeFileSync(path.join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    if (failures.length > 0) {
      throw new Error(`auth review failed: ${JSON.stringify(failures.slice(0, 5))}`);
    }
    console.log(`[visual] captured ${entries.length} stable auth review states into ${path.relative(root, outDir)}`);
  } finally {
    await browser.close();
    await Promise.all(Object.values(servers).map((server) => server.close()));
  }
}

const TOKEN_EXPECTATIONS = {
  light: {
    "--ds-bg-page": "#f5f6f8",
    "--ds-bg-content": "#ffffff",
    "--ds-bg-secondary": "#f0f2f5",
    "--ds-text-primary": "#1d1d1f",
    "--ds-text-secondary": "#646972",
    "--ds-text-tertiary": "#656a74",
    "--ds-border-interactive": "#838b98",
    "--ds-border-interactive-selected": "#4769b2",
    "--ds-focus-ring": "#4769b2",
    "--ds-action-primary": "#202124",
    "--ds-action-primary-ink": "#ffffff",
    "--ds-accent": "#4769b2",
    "--ds-danger": "#b42328",
    "--ds-divider": "#e9ebef",
    "--ds-radius-button": "12px",
    "--ds-radius-dialog": "22px",
    "--ds-type-auth-title-size": "28px",
    "--ds-type-auth-title-leading": "36px",
    "--ds-duration-toggle": "180ms",
    "--ds-z-toast": "360",
    "--ds-auth-pad-top": "28px",
  },
  dark: {
    "--ds-bg-page": "#101114",
    "--ds-bg-content": "#191b1f",
    "--ds-bg-secondary": "#24272d",
    "--ds-text-primary": "#f5f5f7",
    "--ds-text-secondary": "#a3a8b2",
    "--ds-text-tertiary": "#949aa5",
    "--ds-border-interactive": "rgba(255, 255, 255, 0.34)",
    "--ds-border-interactive-selected": "#a8c4ff",
    "--ds-focus-ring": "#a8c4ff",
    "--ds-action-primary": "#eef0f3",
    "--ds-action-primary-ink": "#17191c",
    "--ds-accent": "#a8c4ff",
    "--ds-danger": "#ff9292",
    "--ds-divider": "rgba(255, 255, 255, 0.075)",
    "--ds-radius-button": "12px",
    "--ds-radius-dialog": "22px",
    "--ds-type-auth-title-size": "28px",
    "--ds-type-auth-title-leading": "36px",
    "--ds-duration-toggle": "180ms",
    "--ds-z-toast": "360",
    "--ds-auth-pad-top": "28px",
  },
};

const EXPECTED_RGB = {
  light: {
    page: "rgb(245, 246, 248)",
    content: "rgb(255, 255, 255)",
    secondary: "rgb(240, 242, 245)",
    selected: "rgb(229, 236, 252)",
    textPrimary: "rgb(29, 29, 31)",
  },
  dark: {
    page: "rgb(16, 17, 20)",
    content: "rgb(25, 27, 31)",
    secondary: "rgb(36, 39, 45)",
    selected: "rgb(34, 48, 76)",
    textPrimary: "rgb(245, 245, 247)",
  },
};

function parseCssColorForCompare(value) {
  const text = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(text);
  if (hex) {
    const raw = hex[1];
    const expanded =
      raw.length === 3 || raw.length === 4
        ? [...raw].map((char) => `${char}${char}`).join("")
        : raw;
    return {
      r: Number.parseInt(expanded.slice(0, 2), 16),
      g: Number.parseInt(expanded.slice(2, 4), 16),
      b: Number.parseInt(expanded.slice(4, 6), 16),
      a: expanded.length === 8 ? Number.parseInt(expanded.slice(6, 8), 16) / 255 : 1,
    };
  }
  const match = /^rgba?\(([^)]+)\)$/.exec(text);
  if (match) {
    const parts = match[1].split(/[,/]/).map((part) => part.trim());
    return {
      r: Number.parseFloat(parts[0] ?? "0"),
      g: Number.parseFloat(parts[1] ?? "0"),
      b: Number.parseFloat(parts[2] ?? "0"),
      a: parts[3] === undefined ? 1 : Number.parseFloat(parts[3]),
    };
  }
  return null;
}

function cssColorsMatch(actual, expected) {
  const a = parseCssColorForCompare(actual);
  const b = parseCssColorForCompare(expected);
  if (!a || !b) return null;
  return (
    Math.abs(a.r - b.r) <= 1 &&
    Math.abs(a.g - b.g) <= 1 &&
    Math.abs(a.b - b.b) <= 1 &&
    Math.abs(a.a - b.a) <= 0.005
  );
}

function normalizeCssValue(value) {
  const text = value.trim().replace(/\s+/g, " ").toLowerCase();
  if (parseCssColorForCompare(text)) return text;
  if (text.endsWith("ms")) return `${Number.parseFloat(text)}ms`;
  if (text.endsWith("s")) return `${Number.parseFloat(text) * 1000}ms`;
  return text;
}

async function verifyTokens() {
  if (!existsSync(path.join(root, "test-results/visual-auth/fixture-dist/visual.html"))) {
    throw new Error("fixture build missing; run without --skip-build first");
  }
  const fixtureServer = await startStaticServer(
    path.join(root, "test-results/visual-auth/fixture-dist"),
    { spa: false },
  );
  const browser = await chromium.launch({
    headless: true,
    args: ["--disable-gpu", "--disable-partial-raster", "--force-color-profile=srgb"],
  });
  const outDir = path.join(evidenceRoot, "review-1");
  ensureDir(outDir);
  const cases = [
    { token: "light", setting: "light", colorScheme: "light", resolved: "light" },
    { token: "dark", setting: "dark", colorScheme: "dark", resolved: "dark" },
    { token: "system-light", setting: "system", colorScheme: "light", resolved: "light" },
    { token: "system-dark", setting: "system", colorScheme: "dark", resolved: "dark" },
  ];
  const results = [];
  try {
    for (const item of cases) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        locale: "zh-CN",
        timezoneId: "Asia/Shanghai",
        colorScheme: item.colorScheme,
        reducedMotion: "reduce",
      });
      await addDeterministicInitScript(
        context,
        initScriptPayload({
          fixedTime: FIXED_TIME,
          theme: item.setting,
          navState: null,
          windowState: null,
        }),
      );
      const page = await context.newPage();
      const table = createMockRuleTable();
      const { websockets } = await installGuards(context, page, {
        origin: fixtureServer.url,
        table,
      });
      await page.goto(`${fixtureServer.url}/visual.html?suite=tokens`, { waitUntil: "load" });
      await page.locator('[data-visual-fixture="tokens"]').waitFor({ state: "visible" });
      await page.waitForFunction(
        (resolved) => document.documentElement.dataset.theme === resolved,
        item.resolved,
      );
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))),
          ),
      );

      const snapshot = await page.evaluate(() => {
        const rootStyle = getComputedStyle(document.documentElement);
        const readTokens = (names) =>
          Object.fromEntries(
            names.map((name) => [name, rootStyle.getPropertyValue(name).trim()]),
          );
        const tokenNames = [
          "--ds-bg-page", "--ds-bg-content", "--ds-bg-secondary", "--ds-text-primary",
          "--ds-text-secondary", "--ds-text-tertiary", "--ds-border-interactive",
          "--ds-border-interactive-selected", "--ds-focus-ring", "--ds-action-primary",
          "--ds-action-primary-ink", "--ds-accent", "--ds-danger", "--ds-divider",
          "--ds-radius-button", "--ds-radius-dialog", "--ds-type-auth-title-size",
          "--ds-type-auth-title-leading", "--ds-duration-toggle", "--ds-z-toast",
          "--ds-auth-pad-top", "--ds-font-sans", "--ds-shadow-soft",
        ];
        const probe = document.querySelector('[data-token-probe="true"]');
        const dialogProbe = document.querySelector('[data-dialog-token-probe="true"]');
        const bodyPortal = document.querySelector('[data-body-portal-probe="true"]');
        const portalProbe = document.querySelector('[data-portal-probe="true"]');
        const toast = document.querySelector('[role="status"]');
        const toastLayer = document.querySelector("[data-larness-toast-layer]");
        const styles = (el) => (el ? getComputedStyle(el) : null);
        const main = document.querySelector('[data-visual-fixture="tokens"]');
        const before = styles(main)?.backgroundColor;
        const dialog = styles(dialogProbe);
        const bodyPortalStyle = styles(bodyPortal);
        const portal = styles(portalProbe);
        const pageRoot = document.documentElement;
        return {
          dataTheme: pageRoot.dataset.theme,
          colorScheme: pageRoot.style.colorScheme,
          tokens: readTokens(tokenNames),
          colors: {
            page: before,
            content: portalProbe ? portal?.backgroundColor : undefined,
            secondary: portal?.backgroundColor,
            selected: bodyPortalStyle?.backgroundColor,
            dialogBackground: dialog?.backgroundColor,
            dialogColor: dialog?.color,
            dialogInRoot: dialogProbe ? dialogProbe.closest("#root") !== null : null,
            bodyPortalInRoot: bodyPortal ? bodyPortal.closest("#root") !== null : null,
            portalBackground: portal?.backgroundColor,
            portalProbeBackground: bodyPortalStyle?.backgroundColor,
          },
          toastLayerParent: toastLayer?.parentElement?.tagName ?? null,
          toastInLayer: toast ? toastLayer?.contains(toast) ?? false : false,
        };
      });

      // Repair the "colors" capture: each probe reads the declaration we set on it.
      const colorFix = await page.evaluate(async () => {
        const style = (selector) => {
          const el = document.querySelector(selector);
          return el ? getComputedStyle(el).backgroundColor : null;
        };
        const root = document.documentElement;
        const previousSafe = root.style.getPropertyValue("--ds-safe-top");
        root.style.setProperty("--ds-safe-top", "47px");
        await new Promise((resolve) => setTimeout(resolve, 50));
        const safeEl = document.querySelector('[data-safe-probe="true"]');
        const safePadding = safeEl ? getComputedStyle(safeEl).paddingTop : null;
        if (previousSafe) root.style.setProperty("--ds-safe-top", previousSafe);
        else root.style.removeProperty("--ds-safe-top");
        return {
          page: style('[data-visual-fixture="tokens"]'),
          content: style('[data-token-probe="true"]'),
          secondary: style('[data-portal-probe="true"]'),
          selected: style('[data-body-portal-probe="true"]'),
          dialogBackground: style('[data-dialog-token-probe="true"]'),
          dialogInRoot: document.querySelector('[data-dialog-token-probe="true"]')?.closest("#root") !== null,
          bodyPortalInRoot: document.querySelector('[data-body-portal-probe="true"]')?.closest("#root") !== null,
          dialogInPortal: document.querySelector('[data-dialog-token-probe="true"]')?.closest("#root") === null,
          safePadding,
        };
      });
      const expectations = TOKEN_EXPECTATIONS[item.resolved];
      const mismatches = [];
      for (const [name, expected] of Object.entries(expectations)) {
        const rawActual = snapshot.tokens[name] ?? "";
        const colorMatch = cssColorsMatch(rawActual, expected);
        if (colorMatch !== null) {
          if (!colorMatch) mismatches.push({ name, expected, actual: rawActual });
          continue;
        }
        const actual = normalizeCssValue(rawActual);
        if (actual !== normalizeCssValue(expected)) {
          mismatches.push({ name, expected, actual: rawActual });
        }
      }
      const expectedRgb = EXPECTED_RGB[item.resolved];
      const colorChecks = {
        page: [colorFix.page, expectedRgb.page],
        content: [colorFix.content, expectedRgb.content],
        portalSecondary: [colorFix.secondary, expectedRgb.secondary],
        bodyPortalSelected: [colorFix.selected, expectedRgb.selected],
        dialogBackground: [colorFix.dialogBackground, expectedRgb.content],
      };
      for (const [name, [actual, expected]] of Object.entries(colorChecks)) {
        if (actual !== expected) mismatches.push({ name, expected, actual });
      }
      if (snapshot.dataTheme !== item.resolved) {
        mismatches.push({ name: "dataTheme", expected: item.resolved, actual: snapshot.dataTheme });
      }
      if (snapshot.colorScheme !== item.resolved) {
        mismatches.push({
          name: "colorScheme",
          expected: item.resolved,
          actual: snapshot.colorScheme,
        });
      }
      if (snapshot.toastLayerParent !== "BODY" || !snapshot.toastInLayer) {
        mismatches.push({
          name: "toastPortal",
          expected: "body-level toast layer contains role=status",
          actual: { parent: snapshot.toastLayerParent, inLayer: snapshot.toastInLayer },
        });
      }
      if (colorFix.dialogInRoot || colorFix.bodyPortalInRoot || !colorFix.dialogInPortal) {
        mismatches.push({ name: "portalLocation", expected: "outside #root under body", actual: colorFix });
      }
      if (colorFix.safePadding !== "75px") {
        mismatches.push({
          name: "safeAreaFormula",
          expected: "75px",
          actual: colorFix.safePadding,
        });
      }
      if (!snapshot.tokens["--ds-font-sans"]?.includes("SF Pro Text")) {
        mismatches.push({ name: "fontSans", expected: "SF Pro Text", actual: snapshot.tokens["--ds-font-sans"] });
      }
      if (!snapshot.tokens["--ds-shadow-soft"]?.includes("0 1px 2px")) {
        mismatches.push({
          name: "shadowSoft",
          expected: "non-empty soft shadow token",
          actual: snapshot.tokens["--ds-shadow-soft"],
        });
      }
      if (table.unexpected.length > 0 || websockets.length > 0) {
        mismatches.push({ name: "network", expected: "none", actual: { unexpected: table.unexpected, websockets } });
      }
      const shotPath = `review-1/tokens-${item.token}-1440x900.png`;
      const buffer = await page.screenshot({ fullPage: false, animations: "disabled" });
      writeFileSync(path.join(evidenceRoot, shotPath), buffer);
      results.push({
        token: item.token,
        setting: item.setting,
        resolved: item.resolved,
        screenshot: shotPath,
        mismatches,
      });
      await context.close();
    }
    const report = [
      "# Review 1 · browser token verification",
      "",
      `- script: ${SCRIPT_VERSION}`,
      `- date: ${new Date().toISOString()}`,
      `- chromium: ${browser.version()}`,
      `- fixed time: ${new Date(FIXED_TIME).toISOString()}`,
      "- fixture: test-only production build (`visual.html?suite=tokens`)",
      "",
      "| theme token | localStorage | resolved data-theme | mismatches | screenshot |",
      "|---|---|---|---:|---|",
      ...results.map(
        (item) =>
          `| ${item.token} | ${item.setting} | ${item.resolved} | ${item.mismatches.length} | ${item.screenshot} |`,
      ),
      "",
      "Checks: computed --ds-* values from token-mapping (Q14 values included), page/content/secondary/selected colors, Radix Dialog portal and body-level Toast/portal inherit root theme, Toast stays in body-level layer, safe-area padding calc(47px + 28px) = 75px, fonts and shadows, no undeclared API/websocket requests.",
      "",
      ...results.flatMap((item) =>
        item.mismatches.length
          ? [`## ${item.token} mismatches`, "", "```json", JSON.stringify(item.mismatches, null, 2), "```", ""]
          : [],
      ),
      "",
    ];
    writeFileSync(path.join(outDir, "browser-token-report.md"), report.join("\n"));
    const failures = results.flatMap((item) =>
      item.mismatches.map((mismatch) => ({ theme: item.token, ...mismatch })),
    );
    if (failures.length > 0) {
      throw new Error(`token verification failed: ${JSON.stringify(failures.slice(0, 5))}`);
    }
    console.log("[visual] browser token verification passed for light/dark/system-light/system-dark");
  } finally {
    await browser.close();
    await fixtureServer.close();
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help || options.mode === null) {
    printHelp();
    process.exit(options.help ? 0 : 1);
  }
  if (options.mode === "self-test") {
    await runSelfTest();
    return;
  }
  if (options.mode === "review-tokens") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    await verifyTokens();
    return;
  }
  if (options.mode === "capture-showcase") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    await captureShowcase({
      round: options.round ?? "c1",
      sections: (options.sections ?? "structure").split(",").filter(Boolean),
    });
    return;
  }
  if (options.mode === "review-auth") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    await captureAuthReview();
    return;
  }
  if (options.mode === "review-registration") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    await captureAuthReview({
      round: "ds-7",
      kind: "registration-review",
      states: buildRegistrationReviewStates(),
    });
    return;
  }
  if (options.mode === "review-final") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    await captureAuthReview({
      round: options.round ?? "final",
      kind: "final-auth-matrix",
      states: buildFinalReviewStates(),
    });
    return;
  }
  if (options.mode === "list") {
    const states = [...buildStateList(), ...buildPrototypeStates()];
    for (const state of states) {
      console.log(`${state.id} ${state.viewportName} ${state.theme}`);
    }
    return;
  }
  if (options.mode === "capture-baseline") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    await captureRound({ round: options.round ?? "baseline", includePrototype: true });
    return;
  }
  if (options.mode === "compare-baseline") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    const differences = await compareWithBaseline({ against: options.compareDir });
    if (differences > 0) process.exitCode = 1;
  }
  if (options.mode === "stage2-regression") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    const differences = await compareStage2Regression();
    if (differences > 0) process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
