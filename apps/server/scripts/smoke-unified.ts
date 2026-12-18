// Real managed dev -> built -> dev acceptance in a disposable workspace.
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  type Browser,
  type WebSocket as BrowserSocket,
  chromium,
  type Page,
} from "@playwright/test";
import { z } from "zod";
import { openDatabase } from "../src/db/client.js";
import { touchSession } from "../src/db/repositories/browser-sessions.js";
import { connectIpc, type IpcClient } from "../src/ipc/client.js";
import { getSecretRow } from "../src/modules/models/repository.js";
import { SecretStore } from "../src/security/secretStore.js";
import type { ManagedRuntime } from "../src/tui/supervisor.js";
import { getFreePort } from "../test/helpers.js";
import { startUnifiedTlsFixture } from "./unified-tls-fixture.js";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const root = await mkdtemp(path.join(tmpdir(), "larness-unified-smoke-"));
const workspace = path.join(root, "source");
const recordDirectory = process.env.LARNESS_UNIFIED_RECORD_DIR;
let stage = "fixture preparation";
class VerificationError extends Error {}
const fakeKey = "sk-unified-test-only-never-real";
const hiddenValues = new Set<string>([fakeKey]);
function check(value: unknown, label: string): asserts value {
  if (!value) throw new VerificationError(label);
}
function parse<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  check(result.success, label);
  return result.data;
}
async function waitFor(test: () => Promise<boolean> | boolean, label: string, timeout = 20_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await test()) return;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new VerificationError(label);
}
async function copyWorkspace() {
  for (const item of [
    "package.json",
    "pnpm-workspace.yaml",
    "tsconfig.base.json",
    "apps/server/src",
    "apps/server/dist",
    "apps/server/drizzle",
    "apps/server/package.json",
    "apps/web/index.html",
    "apps/web/src",
    "apps/web/scripts",
    "apps/web/public",
    "apps/web/dist",
    "apps/web/vite.config.ts",
    "apps/web/package.json",
    "packages/ui",
    "packages/shared",
  ]) {
    const destination = path.join(workspace, item);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(path.join(repo, item), destination, {
      recursive: true,
      filter: (file) => path.basename(file) !== "node_modules",
    });
  }
  for (const item of [
    "node_modules",
    "apps/server/node_modules",
    "apps/web/node_modules",
    "packages/ui/node_modules",
    "packages/shared/node_modules",
  ]) {
    await symlink(path.join(repo, item), path.join(workspace, item));
  }
}
async function virtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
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
}
async function pageFetch(
  page: Page,
  route: string,
  init: { method?: string; origin?: string; csrf?: string; body?: unknown } = {},
): Promise<{ ok: boolean; status: number; text: string }> {
  return page.evaluate(
    async (input) => {
      const headers: Record<string, string> = {};
      if (input.body !== null) headers["content-type"] = "application/json";
      if (input.origin !== null) headers.Origin = input.origin;
      if (input.csrf !== null) headers["x-csrf-token"] = input.csrf;
      const response = await fetch(input.route, {
        method: input.method,
        headers,
        credentials: "same-origin",
        ...(input.body === null ? {} : { body: JSON.stringify(input.body) }),
      });
      return { ok: response.ok, status: response.status, text: await response.text() };
    },
    {
      route,
      method: init.method ?? "GET",
      origin: init.origin ?? null,
      csrf: init.csrf ?? null,
      body: init.body ?? null,
    },
  );
}
async function pair(page: Page, client: IpcClient, origin: string, candidate: boolean) {
  await page.waitForSelector('[data-request-id][data-stage="waiting"]', { timeout: 20_000 });
  const requestId = await page.locator("[data-request-id]").getAttribute("data-request-id");
  check(requestId, "pair request missing");
  if (candidate) {
    const session = await pageFetch(page, "/api/auth/session");
    check(session.status === 401, "candidate entry authenticated before confirmation");
    const workspace = await pageFetch(page, "/api/projects");
    check(workspace.status === 403, "candidate entry reached workspace data");
    const bootstrapResponse = await pageFetch(page, "/api/bootstrap");
    check(bootstrapResponse.ok, "candidate bootstrap unavailable");
    const bootstrap = parse(
      z.object({
        auth: z.object({ passkeyEnabled: z.boolean(), passkeyOrigin: z.string() }),
      }),
      JSON.parse(bootstrapResponse.text) as unknown,
      "candidate bootstrap response",
    );
    check(
      bootstrap.auth.passkeyEnabled === false && bootstrap.auth.passkeyOrigin === origin,
      "candidate bootstrap exposed passkey state",
    );
  }
  const list = parse(
    z.object({
      requests: z.array(
        z.object({
          requestId: z.string(),
          clientOrigin: z.string(),
          accessKind: z.string(),
          bindingRevision: z.number(),
        }),
      ),
    }),
    await client.request("pairing.list", { status: "pending" }),
    "pairing list",
  );
  const item = list.requests.find((entry) => entry.requestId === requestId);
  check(item, "pairing request missing from IPC list");
  const needsConfirmation = item.accessKind === "lan-http" || item.accessKind === "https-candidate";
  if (needsConfirmation) check(item.clientOrigin === origin, "pairing origin mismatch");
  const approved = parse(
    z.object({ code: z.string() }),
    await client.request("pairing.approve", {
      requestId,
      decision: "trust",
      ...(needsConfirmation
        ? {
            accessConfirmation: {
              origin: item.clientOrigin,
              accessKind: item.accessKind,
              bindingRevision: item.bindingRevision,
            },
          }
        : {}),
    }),
    "approval response",
  );
  hiddenValues.add(approved.code);
  await page.getByLabel("配对码").fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  await page.getByRole("button", { name: "创建 Passkey" }).click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 20_000 });
  return approved.code;
}
async function ensureWorkspace(page: Page, origin: string) {
  await page.goto(origin);
  await waitFor(
    async () =>
      /\/(?:login|pair)$/.test(new URL(page.url()).pathname) ||
      (await page.getByTestId("workspace-home").count()) > 0,
    "auth route did not settle",
  );
  if (new URL(page.url()).pathname === "/login") {
    await page.getByRole("button", { name: "使用 Passkey 登录" }).click();
  }
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
}
async function api(page: Page, origin: string, route: string, body?: unknown) {
  const session = await pageFetch(page, "/api/auth/session");
  check(session.ok, "authenticated session missing");
  const auth = parse(
    z.object({ csrfToken: z.string() }),
    JSON.parse(session.text) as unknown,
    "session response",
  );
  const result =
    body === undefined
      ? await pageFetch(page, route)
      : await pageFetch(page, route, {
          method: "POST",
          origin,
          csrf: auth.csrfToken,
          body,
        });
  check(result.ok, `API failed: ${route}`);
  check(!result.text.includes(fakeKey), "credential leaked in API");
  return JSON.parse(result.text) as unknown;
}
async function businessSocket(page: Page, sessionId: string) {
  const result = await page.evaluate<boolean>(
    `new Promise((resolve) => { const socket = new WebSocket(location.origin.replace(/^http/,"ws")+"/ws"); window.unifiedBusiness=socket; socket.onmessage = event => { const message=JSON.parse(event.data); if(message.kind==="hello")socket.send(JSON.stringify({type:"subscribe",subscriptions:[{topic:"agent",resourceId:${JSON.stringify(sessionId)}}]})); if(message.kind==="subscribed"){window.unifiedSubscribed=true;resolve(true);} };socket.onerror=()=>resolve(false);setTimeout(()=>resolve(false),10000); })`,
  );
  check(result, "business websocket did not subscribe");
}
async function verifyMonaco(page: Page) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ok = await Promise.race([
      page.evaluate<boolean>('import("/src/unified-monaco.ts").then(module=>module.verify())'),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new VerificationError("Monaco worker timed out")), 25_000);
      }),
    ]);
    check(ok, "Monaco worker unavailable");
  } catch (error) {
    if (error instanceof VerificationError) throw error;
    const message = error instanceof Error ? error.message : "";
    const code = /[Cc]ontext.*destroyed|navigation|navigating/.test(message)
      ? "navigation interrupted worker verification"
      : /[Ff]ailed to fetch|dynamically imported/.test(message)
        ? "worker module fetch failed"
        : /source file/.test(message)
          ? "worker model sync failed"
          : "worker RPC failed";
    let detail = message.split("\n")[0] ?? "unknown";
    for (const value of hiddenValues) detail = detail.replaceAll(value, "[redacted]");
    detail = detail
      .replace(/\?[^ "'\n]*/g, "?[redacted]")
      .replace(/nonce-[^ "']+/g, "nonce-[redacted]");
    throw new VerificationError(`${code}: ${detail.slice(0, 240)}`);
  } finally {
    clearTimeout(timer);
  }
}

async function verifyStoredSecret(dataDir: string, ref: string, originalKey: Buffer) {
  check(
    (await readFile(path.join(dataDir, "secrets/master.key"))).equals(originalKey),
    "master key changed across modes",
  );
  const opened = openDatabase(path.join(dataDir, "larness.db"));
  try {
    const row = getSecretRow(opened.db, ref);
    check(row, "stored secret missing");
    const store = await SecretStore.open(dataDir, [row]);
    check(store.decrypt(row) === fakeKey, "stored credential cannot decrypt");
  } finally {
    opened.close();
  }
}
function privateIpv4(): string | null {
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family !== "IPv4" || entry.internal) continue;
      const [first, second] = entry.address.split(".").map(Number);
      if (
        first === 10 ||
        (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
        (first === 192 && second === 168)
      ) {
        return entry.address;
      }
    }
  }
  return null;
}

async function runLanSequence(browser: Browser, load: typeof import("../src/tui/supervisor.js")) {
  stage = "LAN browser preparation";
  const lanAddress = privateIpv4();
  if (lanAddress === null) {
    console.log("SKIP LAN browser: no RFC1918 IPv4 interface");
    return;
  }
  const directory = path.join(root, "lan-data");
  await mkdir(directory);
  const projectDir = path.join(root, "lan-project");
  await mkdir(projectDir);
  const port = await getFreePort();
  await writeFile(
    path.join(directory, "config.json"),
    `${JSON.stringify({ server: { host: "0.0.0.0", port } }, null, 2)}\n`,
    { mode: 0o600 },
  );
  process.env.LARNESS_DATA_DIR = directory;
  const runtime = await load.startManagedRuntime({ dev: false, out: () => undefined });
  const origin = `http://${lanAddress}:${port}`;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors: string[] = [];
  const socketOrigins: string[] = [];
  let socketFrames = 0;
  let client: IpcClient | undefined;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("websocket", (socket) => {
    const url = new URL(socket.url());
    if (url.pathname !== "/ws") return;
    socketOrigins.push(url.origin);
    socket.on("framereceived", () => {
      socketFrames += 1;
    });
  });
  try {
    check(runtime.webUrl === `http://localhost:${port}`, "LAN browser address changed");
    client = await connectIpc({ dataDir: directory, client: "lan-smoke" });
    await client.request("init.apply", {});
    stage = "LAN non-secure pairing";
    await page.goto(origin);
    await page.waitForSelector('[data-request-id][data-stage="waiting"]', { timeout: 20_000 });
    check(
      (await page.evaluate<boolean>("window.isSecureContext")) === false,
      "LAN private IP unexpectedly counted as a secure context",
    );
    check(
      (await page.evaluate<boolean>('typeof crypto.randomUUID === "function"')) === false,
      "insecure LAN context unexpectedly exposes crypto.randomUUID",
    );
    check(
      (await page.evaluate<boolean>('typeof navigator.clipboard?.writeText === "function"')) ===
        false,
      "insecure LAN context unexpectedly exposes the Clipboard API",
    );
    const requestId = await page.locator("[data-request-id]").getAttribute("data-request-id");
    check(requestId, "LAN pair request missing");
    const list = parse(
      z.object({
        requests: z.array(
          z.object({
            requestId: z.string(),
            clientOrigin: z.string(),
            accessKind: z.string(),
            bindingRevision: z.number(),
            currentExternalOrigin: z.string().nullable(),
            trustAvailable: z.boolean(),
          }),
        ),
      }),
      await client.request("pairing.list", { status: "pending" }),
      "LAN pairing list",
    );
    const item = list.requests.find((entry) => entry.requestId === requestId);
    check(item, "LAN pairing request missing from IPC list");
    check(
      item.clientOrigin === origin &&
        item.accessKind === "lan-http" &&
        item.trustAvailable === false &&
        item.currentExternalOrigin === null,
      "LAN pairing metadata mismatch",
    );
    let missingConfirmationRejected = false;
    try {
      await client.request("pairing.approve", { requestId, decision: "allow_once" });
    } catch (error) {
      missingConfirmationRejected = (error as { code?: string }).code === "FORBIDDEN";
    }
    check(missingConfirmationRejected, "LAN approval without confirmation was accepted");
    let trustRejected = false;
    try {
      await client.request("pairing.approve", {
        requestId,
        decision: "trust",
        accessConfirmation: {
          origin,
          accessKind: "lan-http",
          bindingRevision: item.bindingRevision,
        },
      });
    } catch (error) {
      trustRejected = (error as { code?: string }).code === "FORBIDDEN";
    }
    check(trustRejected, "LAN persistent trust was accepted");
    const approved = parse(
      z.object({ code: z.string() }),
      await client.request("pairing.approve", {
        requestId,
        decision: "allow_once",
        accessConfirmation: {
          origin,
          accessKind: "lan-http",
          bindingRevision: item.bindingRevision,
        },
      }),
      "LAN approval response",
    );
    hiddenValues.add(approved.code);
    await page.getByLabel("配对码").fill(approved.code);
    await page.getByRole("button", { name: "兑换配对码" }).click();
    await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    const cookies = await context.cookies(origin);
    const sessionCookie = cookies.find((cookie) => cookie.name === "larness_session");
    check(
      sessionCookie !== undefined && sessionCookie.secure === false,
      "LAN HTTP session cookie must not be Secure",
    );
    const bootstrap = parse(
      z.object({
        auth: z.object({
          passkeyEnabled: z.boolean(),
          passkeyRegistered: z.boolean(),
          passkeyOrigin: z.string(),
        }),
      }),
      JSON.parse((await pageFetch(page, "/api/bootstrap")).text) as unknown,
      "LAN bootstrap response",
    );
    check(
      bootstrap.auth.passkeyEnabled === false &&
        bootstrap.auth.passkeyRegistered === false &&
        bootstrap.auth.passkeyOrigin === origin,
      "LAN bootstrap exposed Passkey capability",
    );
    const passkeyAttempt = await pageFetch(page, "/api/webauthn/authentication/options", {
      method: "POST",
      origin,
    });
    check(passkeyAttempt.status === 403, "LAN Passkey request was not rejected");
    const status = parse(
      z.object({ externalOrigin: z.string().nullable(), bindingRevision: z.number() }),
      await client.request("system.status"),
      "LAN status response",
    );
    check(
      status.externalOrigin === null && status.bindingRevision === 0,
      "LAN pairing changed the external binding",
    );

    stage = "LAN workspace and realtime";
    await page.getByRole("button", { name: "添加项目", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "添加项目" });
    await dialog.getByLabel("项目目录").fill(projectDir);
    await dialog.getByRole("button", { name: "添加项目", exact: true }).click();
    await dialog.waitFor({ state: "hidden", timeout: 15_000 });
    const projectName = path.basename(projectDir);
    const sessionButton = page.getByRole("button", { name: `在 ${projectName} 中新建会话` });
    await sessionButton.waitFor({ state: "visible", timeout: 15_000 });
    await sessionButton.click();
    await page.getByLabel("对话输入").waitFor({ state: "visible", timeout: 15_000 });
    const projects = parse(
      z.object({
        projects: z.array(z.object({ id: z.string(), name: z.string() })),
      }),
      await api(page, origin, "/api/projects"),
      "LAN projects response",
    );
    const project =
      projects.projects.find((entry) => entry.name === projectName) ?? projects.projects[0];
    check(project, "LAN project missing after UI creation");
    const session = parse(
      z.object({ id: z.string() }),
      await api(page, origin, "/api/sessions", { projectId: project.id, title: "LAN realtime" }),
      "LAN session response",
    );
    const subscribed = await page.evaluate<boolean>(
      `new Promise((resolve) => { const socket = new WebSocket(location.origin.replace(/^http/,"ws")+"/ws"); window.lanSocket = socket; window.lanEvents = []; socket.onmessage = event => { const message = JSON.parse(event.data); window.lanEvents.push(message); if (message.kind === "hello") socket.send(JSON.stringify({ type: "subscribe", subscriptions: [{ topic: "agent", resourceId: ${JSON.stringify(session.id)} }] })); if (message.kind === "subscribed") resolve(true); }; socket.onerror = () => resolve(false); setTimeout(() => resolve(false), 10000); })`,
    );
    check(subscribed, "LAN business WebSocket did not subscribe");
    const framesBeforeTurn = socketFrames;
    const eventsBeforeTurn = await page.evaluate<number>("window.lanEvents.length");
    const turn = await api(page, origin, `/api/sessions/${session.id}/turns`, {
      input: "LAN realtime check",
    });
    check(
      typeof turn === "object" && turn !== null && "turnId" in turn,
      "LAN turn response missing turnId",
    );
    await waitFor(
      async () =>
        socketFrames > framesBeforeTurn ||
        (await page.evaluate<number>("window.lanEvents.length")) > eventsBeforeTurn,
      "LAN realtime event missing after sending message",
    );
    if (recordDirectory) {
      await mkdir(recordDirectory, { recursive: true });
      await page.screenshot({ path: path.join(recordDirectory, "lan-1-ui.png") });
    }

    stage = "LAN terminal";
    await page.getByRole("button", { name: "打开终端窗口" }).click();
    await page
      .getByRole("dialog", { name: "终端", exact: true })
      .getByRole("button", { name: "新建终端", exact: true })
      .click();
    await page.getByRole("button", { name: "确认创建" }).click();
    const terminal = page.getByTestId("live-terminal");
    await terminal.waitFor({ state: "visible", timeout: 15_000 });
    let terminalId = "";
    await waitFor(async () => {
      terminalId = (await terminal.getAttribute("data-terminal-id")) ?? "";
      return /^term_/.test(terminalId);
    }, "LAN terminal id missing");
    await terminal
      .locator(".xterm-helper-textarea")
      .pressSequentially("printf 'LAN_PTY_%s\\n' ok", { delay: 10 });
    await terminal.locator(".xterm-helper-textarea").press("Enter");
    await waitFor(
      async () => ((await terminal.getByRole("log").textContent()) ?? "").includes("LAN_PTY_ok"),
      "LAN terminal output missing",
    );
    const closeButton = page.getByRole("button", {
      name: `关闭 Shell ${terminalId.slice(-6)}`,
      exact: true,
    });
    await closeButton.waitFor({ state: "visible", timeout: 10_000 });
    await closeButton.click();
    await waitFor(
      async () => (await page.getByTestId("live-terminal").count()) === 0,
      "LAN terminal was not closed",
    );
    check(
      socketOrigins.length > 0 &&
        socketOrigins.every((value) => value === origin.replace(/^http/, "ws")),
      "LAN browser connected to an unexpected WebSocket origin",
    );
    check(errors.length === 0, "LAN browser reported page errors");
    console.log(
      "PASS LAN HTTP real browser: non-secure pairing, allow_once REST/WS/turn/terminal, trust and Passkey rejected",
    );
  } finally {
    client?.close();
    await context.close();
    await runtime.stop();
  }
}

async function verifyLegacy(load: typeof import("../src/tui/supervisor.js")) {
  stage = "legacy configuration";
  const directory = path.join(root, "legacy");
  await mkdir(directory);
  const port = await getFreePort();
  let oldPort = await getFreePort();
  while (oldPort === port) oldPort = await getFreePort();
  const legacyFile = path.join(directory, "config.json");
  const legacyRaw = JSON.stringify({
    server: {
      host: "127.0.0.1",
      port: oldPort,
      publicUrl: "https://old.example.test",
      trustedProxies: ["127.0.0.1"],
    },
    auth: { sessionTtlMinutes: 60 },
    webauthn: { rpName: "Old Fixture" },
  });
  await writeFile(legacyFile, legacyRaw, { mode: 0o600 });
  process.env.LARNESS_DATA_DIR = directory;
  for (const dev of [true, false]) {
    let diagnostic = "";
    try {
      const unexpected = await load.startManagedRuntime({ dev, out: () => undefined });
      await unexpected.stop();
    } catch (error) {
      diagnostic = error instanceof Error ? error.message : String(error);
    }
    for (const key of ["server.publicUrl", "server.trustedProxies", "auth", "webauthn"]) {
      check(diagnostic.includes(key), `legacy diagnostic missed ${key}`);
    }
    check(diagnostic.includes("minimal example"), "legacy diagnostic missed minimal example");
    check(!diagnostic.includes("old.example.test"), "legacy diagnostic printed removed values");
    check((await readFile(legacyFile, "utf8")) === legacyRaw, "legacy config was silently changed");
    check((await readdir(directory)).length === 1, "legacy rejection created runtime data");
  }
  const minimal = `${JSON.stringify({ server: { host: "127.0.0.1", port } }, null, 2)}\n`;
  await writeFile(legacyFile, minimal, { mode: 0o600 });
  for (const dev of [true, false]) {
    const runtime = await load.startManagedRuntime({ dev, out: () => undefined });
    try {
      check(runtime.webUrl === `http://localhost:${port}`, "local web address changed");
      const client = await connectIpc({ dataDir: directory, client: "unified-smoke" });
      try {
        const init = parse(
          z.object({ initialized: z.boolean() }),
          await client.request("init.status"),
          "init status",
        );
        if (!init.initialized) await client.request("init.apply", {});
      } finally {
        client.close();
      }
    } finally {
      await runtime.stop();
    }
  }
  const saved = JSON.parse(await readFile(legacyFile, "utf8")) as {
    server: Record<string, unknown>;
  };
  check(
    Object.keys(saved.server).sort().join(",") === "host,port",
    "saved server section kept removed keys",
  );
  console.log(
    "PASS legacy config: removed keys rejected without mutation, minimal two-setting config works in both modes",
  );
}

async function runSequence(
  browser: Browser,
  load: typeof import("../src/tui/supervisor.js"),
  dataDir: string,
  origin: string,
  options: { modes?: boolean[]; tls?: boolean; localUrl?: string } = {},
) {
  const modes = options.modes ?? [true, false, true];
  const tls = options.tls === true;
  const localUrl = options.localUrl ?? origin;
  const context = await browser.newContext({ ignoreHTTPSErrors: tls });
  const page = await context.newPage();
  await virtualAuthenticator(page);
  const violations: string[] = [];
  let hmrConnected = false;
  let lastHmr: BrowserSocket | undefined;
  const socketOrigins: string[] = [];
  await page.exposeFunction("unifiedCsp", (directive: string) => violations.push(directive));
  await page.addInitScript(
    'document.addEventListener("securitypolicyviolation", event=>window.unifiedCsp(event.violatedDirective));',
  );
  page.on("websocket", (socket) => {
    const url = new URL(socket.url());
    socketOrigins.push(url.origin);
    if (url.pathname === "/_larness/dev/hmr") {
      socket.on("framereceived", (event) => {
        try {
          const value = JSON.parse(String(event.payload));
          if (z.object({ type: z.literal("connected") }).safeParse(value).success) {
            hmrConnected = true;
            lastHmr = socket;
          }
        } catch {}
      });
    }
  });
  let runtime: ManagedRuntime | undefined;
  let client: IpcClient | undefined;
  let pairCode = "";
  let projectId = "";
  let sessionId = "";
  let credentialId = "";
  let secretRef = "";
  let deviceId = "";
  let originalKey = Buffer.alloc(0);
  try {
    for (const [index, dev] of modes.entries()) {
      hmrConnected = false;
      process.env.LARNESS_DATA_DIR = dataDir;
      stage = `startup ${index + 1}/${modes.length}`;
      const nodeOptions = process.env.NODE_OPTIONS;
      if (!dev)
        process.env.NODE_OPTIONS = `${nodeOptions ?? ""} --import=${pathToFileURL(path.join(root, "deny-vite.mjs")).href}`;
      try {
        runtime = await load.startManagedRuntime({ dev, out: () => undefined });
      } finally {
        if (nodeOptions === undefined) delete process.env.NODE_OPTIONS;
        else process.env.NODE_OPTIONS = nodeOptions;
      }
      check(runtime.webUrl === localUrl, "local browser address changed across modes");
      client = await connectIpc({ dataDir, client: "unified-smoke" });
      if (index === 0) {
        await client.request("init.apply", {});
        await page.goto(origin);
        stage = "pair and Passkey registration";
        pairCode = await pair(page, client, origin, tls);
      }
      stage = `workspace ${index + 1}/${modes.length}`;
      if (index === 1 && !tls)
        check(
          (await pageFetch(page, "/api/auth/session")).status === 401,
          "idle-expired session was revived by a mode switch",
        );
      await ensureWorkspace(page, origin);
      if (tls && index === 0) {
        const cookies = await context.cookies(origin);
        const sessionCookie = cookies.find((cookie) => cookie.name === "larness_session");
        check(sessionCookie?.secure === true, "HTTPS session cookie is missing Secure");
      }
      const authResponse = await pageFetch(page, "/api/auth/session");
      check(authResponse.ok, "authenticated session missing");
      const auth = parse(
        z.object({ deviceId: z.string(), clientSessionId: z.string() }),
        JSON.parse(authResponse.text) as unknown,
        "missing trusted device",
      );
      if (index === 0) {
        deviceId = auth.deviceId;
        const project = await api(page, origin, "/api/projects", {
          rootPath: path.join(root, "project"),
          name: "Unified fixture",
        });
        projectId = parse(z.object({ id: z.string() }), project, "project response").id;
        sessionId = parse(
          z.object({ id: z.string() }),
          await api(page, origin, "/api/sessions", { projectId, title: "Unified session" }),
          "workspace session response",
        ).id;
        const credential = parse(
          z.object({ id: z.string(), secretRef: z.string() }),
          await api(page, origin, "/api/credentials", {
            provider: "deepseek",
            label: "Unified fixture",
            apiKey: fakeKey,
          }),
          "credential response",
        );
        credentialId = credential.id;
        secretRef = credential.secretRef;
        originalKey = await readFile(path.join(dataDir, "secrets/master.key"));
      }
      check(auth.deviceId === deviceId, "trusted device changed");
      if (index > 0) {
        await page.getByTestId("logout-button").click();
        await page.waitForURL((url) => url.pathname === "/login");
        await page.getByRole("button", { name: "使用 Passkey 登录" }).click();
        await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
      }
      const projects = parse(
        z.object({ projects: z.array(z.object({ id: z.string() })) }),
        await api(page, origin, "/api/projects"),
        "projects response",
      );
      check(
        projects.projects.some((item) => item.id === projectId),
        "project lost across modes",
      );
      const sessions = parse(
        z.object({ sessions: z.array(z.object({ id: z.string() })) }),
        await api(page, origin, "/api/sessions"),
        "sessions response",
      );
      check(
        sessions.sessions.some((item) => item.id === sessionId),
        "session lost across modes",
      );
      const credentials = parse(
        z.object({ credentials: z.array(z.object({ id: z.string() })) }),
        await api(page, origin, "/api/credentials"),
        "credentials response",
      );
      check(
        credentials.credentials.some((item) => item.id === credentialId),
        "credential lost across modes",
      );
      if (index === 0 && !tls) {
        stage = "single-instance lock";
        const alternate = await getFreePort();
        process.env.LARNESS_PORT = String(alternate);
        let rejected = false;
        try {
          const extra = await load.startManagedRuntime({ dev: true, out: () => undefined });
          await extra.stop();
        } catch {
          rejected = true;
        } finally {
          delete process.env.LARNESS_PORT;
        }
        check(rejected, "same-directory concurrent startup was accepted");
        check(
          (await context.request.get(`${origin}/api/health`)).ok(),
          "existing instance was stopped by rejected startup",
        );
      }
      await businessSocket(page, sessionId);
      if (dev) {
        await waitFor(() => hmrConnected, "HMR connection missing");
        stage = "Monaco worker";
        await verifyMonaco(page);
        if (index === 2) {
          stage = "real HMR";
          await page.evaluate('window.unifiedSentinel="preserved"');
          const file = path.join(workspace, "apps/web/src/features/workspace/WorkspaceHome.tsx");
          const text = await readFile(file, "utf8");
          check(text.includes('data-unified-hmr="before"'), "HMR fixture missing");
          await writeFile(
            file,
            text.replace('data-unified-hmr="before"', 'data-unified-hmr="after"'),
          );
          await waitFor(
            async () =>
              (await page.locator("[data-unified-hmr]").getAttribute("data-unified-hmr")) ===
              "after",
            "HMR did not update the mounted component",
          );
          check(
            await page.evaluate<boolean>('window.unifiedSentinel==="preserved"'),
            "HMR unexpectedly reloaded the document",
          );
          check(
            await page.evaluate<boolean>("window.unifiedBusiness.readyState===WebSocket.OPEN"),
            "HMR disrupted business WS",
          );
        }
      } else {
        const response = await pageFetch(page, "/@vite/client");
        check(response.status === 404, "production served development client");
      }
      check(violations.length === 0, `CSP violations in ${dev ? "dev" : "built"} mode`);
      check(
        socketOrigins.every((value) => value === origin.replace(/^http/, "ws")),
        "browser connected to an internal address",
      );
      if (recordDirectory) {
        await mkdir(recordDirectory, { recursive: true });
        await page.screenshot({
          path: path.join(
            recordDirectory,
            `${tls ? "https" : "http"}-${index + 1}-${dev ? "dev" : "built"}.png`,
          ),
        });
      }
      if (index === 2 && dev) {
        stage = "real revocation";
        const activeHmr = lastHmr;
        check(activeHmr, "active HMR missing");
        await client.request("devices.revoke", { deviceId });
        await waitFor(() => activeHmr.isClosed(), "revocation did not close HMR");
        await waitFor(
          async () =>
            page.evaluate<boolean>(
              "!window.unifiedBusiness || window.unifiedBusiness.readyState===WebSocket.CLOSED",
            ),
          "revocation did not close business WS",
        );
        check(
          (await pageFetch(page, "/api/auth/session")).status === 401,
          "revoked session still authenticates",
        );
      }
      client.close();
      client = undefined;
      await runtime.stop();
      runtime = undefined;
      await verifyStoredSecret(dataDir, secretRef, originalKey);
      if (index === 0 && !tls) {
        const opened = openDatabase(path.join(dataDir, "larness.db"));
        try {
          touchSession(opened.db, auth.clientSessionId, Date.now() - 31 * 60_000);
        } finally {
          opened.close();
        }
      }
      console.log(
        `PASS ${tls ? "HTTPS" : "HTTP"} same-directory ${index + 1}/${modes.length}: ${dev ? "dev" : "built"}, Passkey/data/key/WS/CSP preserved`,
      );
    }
    const logs = (
      await Promise.all(
        (
          await readdir(path.join(dataDir, "logs"))
        )
          .filter((name) => name.endsWith(".log"))
          .map((name) => readFile(path.join(dataDir, "logs", name), "utf8")),
      )
    ).join("\n");
    check(!logs.includes(fakeKey) && !logs.includes(pairCode), "secret leaked into logs");
  } finally {
    client?.close();
    await context.close();
    await runtime?.stop();
  }
}

const originalEnv = { ...process.env };
let browser: Browser | undefined;
try {
  for (const key of Object.keys(process.env))
    if (key.startsWith("LARNESS_")) delete process.env[key];
  await writeFile(
    path.join(root, "deny-vite.mjs"),
    `import { register } from "node:module";
register("data:text/javascript,"+encodeURIComponent('export async function resolve(specifier,context,next){if(specifier==="vite"||specifier.startsWith("vite/")||specifier.replaceAll(String.fromCharCode(92),"/").includes("/node_modules/vite/"))throw new Error("Vite unavailable in packaged acceptance");return next(specifier,context);}'),import.meta.url);`,
  );
  await copyWorkspace();
  await mkdir(path.join(root, "project"));
  const home = path.join(workspace, "apps/web/src/features/workspace/WorkspaceHome.tsx");
  const source = await readFile(home, "utf8");
  check(source.includes("return <AppShell version={version} />;"), "workspace fixture changed");
  await writeFile(
    home,
    source.replace(
      "return <AppShell version={version} />;",
      'return <div data-unified-hmr="before"><AppShell version={version} /></div>;',
    ),
  );
  await writeFile(
    path.join(workspace, "apps/web/src/unified-monaco.ts"),
    'import "./lib/monaco";import * as monaco from "monaco-editor";export async function verify(){const node=document.createElement("div");node.style.cssText="height:120px;width:300px";document.body.append(node);const model=monaco.editor.createModel("const count: number = 1;","typescript");const editor=monaco.editor.create(node,{model});try{const deadline=Date.now()+10000;let worker;while(!worker){try{worker=await monaco.typescript.getTypeScriptWorker();}catch(error){if(error!=="TypeScript not registered!"||Date.now()>deadline)throw error;await new Promise(done=>setTimeout(done,50));}}const client=await worker(model.uri);return (await client.getSyntacticDiagnostics(model.uri.toString())).length===0;}finally{editor.dispose();model.dispose();node.remove();}}',
  );
  const supervisor = (await import(
    pathToFileURL(path.join(workspace, "apps/server/src/tui/supervisor.ts")).href
  )) as typeof import("../src/tui/supervisor.js");
  const port = await getFreePort();
  const dataDir = path.join(root, "data");
  await mkdir(dataDir);
  await writeFile(
    path.join(dataDir, "config.json"),
    `${JSON.stringify({ server: { host: "127.0.0.1", port } }, null, 2)}\n`,
    { mode: 0o600 },
  );
  browser = await chromium.launch({
    headless: true,
    args: [
      "--proxy-server=direct://",
      "--proxy-bypass-list=*",
      "--ignore-certificate-errors",
      "--host-resolver-rules=MAP agent.example.test 127.0.0.1, MAP other.example.test 127.0.0.1",
    ],
  });
  await runSequence(browser, supervisor, dataDir, `http://localhost:${port}`);
  await runLanSequence(browser, supervisor);
  stage = "HTTPS fixture";
  const tlsServerPort = await getFreePort();
  const tlsProxy = await startUnifiedTlsFixture(root, tlsServerPort, [
    "agent.example.test",
    "other.example.test",
  ]);
  try {
    const tlsData = path.join(root, "tls-data");
    await mkdir(tlsData);
    await writeFile(
      path.join(tlsData, "config.json"),
      `${JSON.stringify({ server: { host: "127.0.0.1", port: tlsServerPort } }, null, 2)}\n`,
      { mode: 0o600 },
    );
    await runSequence(browser, supervisor, tlsData, tlsProxy.origin, {
      modes: [true, false],
      tls: true,
      localUrl: `http://localhost:${tlsServerPort}`,
    });
  } finally {
    await tlsProxy.close();
  }
  await verifyLegacy(supervisor);
  console.log("PASS unified entry real browser acceptance");
} catch (error) {
  console.error(
    error instanceof VerificationError
      ? `FAIL ${stage}: ${error.message}`
      : `FAIL ${stage}: diagnostic withheld to protect pairing material`,
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  await rm(root, { recursive: true, force: true });
  for (const key of Object.keys(process.env))
    if (key.startsWith("LARNESS_")) delete process.env[key];
  Object.assign(process.env, originalEnv);
}
