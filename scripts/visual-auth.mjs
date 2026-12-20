#!/usr/bin/env node
/**
 * Phase 1 visual acceptance harness (DS-1 skeleton and later rounds).
 *
 * - `--capture-baseline` builds the production targets and records the DS-1
 *   old-page / old-component / frozen-prototype baseline into
 *   `specs/154-web-design-system-auth/evidence/baseline`.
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
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const evidenceRoot = path.join(root, "specs/154-web-design-system-auth/evidence");
const baselineDir = path.join(evidenceRoot, "baseline");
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
  const options = { mode: null, skipBuild: false, help: false, compareDir: "baseline" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--capture-baseline") options.mode = "capture-baseline";
    else if (arg === "--compare-baseline") options.mode = "compare-baseline";
    else if (arg === "--list") options.mode = "list";
    else if (arg === "--self-test") options.mode = "self-test";
    else if (arg === "--skip-build") options.skipBuild = true;
    else if (arg === "--against") options.compareDir = argv[++index] ?? "baseline";
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/visual-auth.mjs <command> [options]

Commands:
  --capture-baseline   Build production targets and record DS-1 evidence/baseline
  --compare-baseline   Recapture old pages/components and compare with baseline (0 diff required)
  --list               List the DS-1 baseline capture matrix
  --self-test          Validate baseline manifest and route-guard abort/fail behavior

Options:
  --skip-build         Reuse existing production/fixture builds under test-results/visual-auth
  --against <round>    Compare against evidence/<round> (default: baseline)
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

function startStaticServer(directory, { spa = false } = {}) {
  const base = path.resolve(directory);
  const server = createServer((req, res) => {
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
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        url: `http://127.0.0.1:${address.port}`,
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
  const target = path.join(evidenceRoot, against, "manifest.json");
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
      baseline: path.join(evidenceRoot, entry.path),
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
  writeFileSync(path.join(evidenceRoot, against, "last-compare.md"), lines.join("\n"));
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
    const file = path.join(evidenceRoot, entry.path);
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
    await captureRound({ round: "baseline", includePrototype: true });
    return;
  }
  if (options.mode === "compare-baseline") {
    if (!options.skipBuild) buildTargets();
    ensureDir(scratchRoot);
    const differences = await compareWithBaseline({ against: options.compareDir });
    if (differences > 0) process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
