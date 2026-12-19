// Real managed dev -> built -> dev acceptance in a disposable workspace.
import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import {
  type Browser,
  type BrowserContext,
  type WebSocket as BrowserSocket,
  chromium,
  type Page,
} from "@playwright/test";
import { type IPty, spawn as spawnPty } from "node-pty";
import { z } from "zod";
import { openDatabase } from "../src/db/client.js";
import { touchSession } from "../src/db/repositories/browser-sessions.js";
import { connectIpc, type IpcClient } from "../src/ipc/client.js";
import { getSecretRow } from "../src/modules/models/repository.js";
import { shortMarkers } from "../src/security/record-markers.js";
import { SecretStore } from "../src/security/secretStore.js";
import type { ManagedRuntime } from "../src/tui/supervisor.js";
import { getFreePort } from "../test/helpers.js";
import { startUnifiedTlsFixture } from "./unified-tls-fixture.js";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const root = await mkdtemp(path.join(tmpdir(), "larness-unified-smoke-"));
const workspace = path.join(root, "source");
const recordDirectory =
  process.env.LARNESS_UNIFIED_RECORD_DIR === undefined
    ? undefined
    : path.resolve(repo, process.env.LARNESS_UNIFIED_RECORD_DIR);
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
  return { cdp, authenticatorId };
}
class AttachedTui {
  private readonly proc: IPty;
  private output = "";
  private exited: Promise<number>;
  private closed = false;

  constructor(dataDir: string) {
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (value !== undefined && !key.startsWith("LARNESS_")) env[key] = value;
    }
    env.LARNESS_DATA_DIR = dataDir;
    env.LARNESS_PM2_AUTO_INSTALL = "0";
    env.TERM = "xterm-256color";
    env.NO_COLOR = "1";
    this.proc = spawnPty(
      process.execPath,
      [path.join(workspace, "apps/server/dist/tui.js"), "--attach"],
      {
        name: "xterm-256color",
        cols: 100,
        rows: 30,
        cwd: workspace,
        env,
      },
    );
    this.exited = new Promise<number>((resolve) => {
      this.proc.onExit(({ exitCode }) => resolve(exitCode));
    });
    this.proc.onData((chunk) => {
      this.output += chunk;
    });
  }

  private frame(): string {
    const latest = this.output.split("\x1b[2J").at(-1) ?? "";
    return stripVTControlCharacters(latest).replace(/\r/g, "");
  }

  private selectedLines(): string[] {
    return this.frame()
      .split("\n")
      .filter((line) => line.startsWith("› "));
  }

  async wait(text: string, after = 0, timeout = 20_000): Promise<string> {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (this.output.slice(after).includes(text)) return this.output;
      await new Promise((done) => setTimeout(done, 25));
    }
    throw new VerificationError(`attached TUI did not show ${JSON.stringify(text)}`);
  }

  async waitSelected(prefix: string, timeout = 20_000): Promise<void> {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const rows = this.selectedLines();
      if (rows.length === 1 && rows[0]?.startsWith(`› ${prefix}`)) return;
      await new Promise((done) => setTimeout(done, 25));
    }
    throw new VerificationError(`attached TUI did not select ${JSON.stringify(prefix)}`);
  }

  async start(): Promise<void> {
    await this.wait("Larness · 控制面板");
  }

  async tap(key: string, expected: string): Promise<void> {
    const start = this.output.length;
    this.proc.write(key);
    await this.wait(expected, start);
  }

  async move(key: "\x1b[A" | "\x1b[B", expectedPrefixes: Array<[number, string]>): Promise<void> {
    for (const [count, prefix] of expectedPrefixes) {
      this.proc.write(key.repeat(count));
      await this.waitSelected(prefix);
    }
  }

  frameContains(text: string): boolean {
    return this.frame().includes(text);
  }

  pairingCode(): string {
    const match = /([A-Z0-9]{5}-[A-Z0-9]{5})/.exec(this.frame());
    const code = match?.[1];
    if (code === undefined) {
      throw new VerificationError("pairing code missing from attached TUI");
    }
    return code;
  }

  selected(): string[] {
    return this.selectedLines();
  }

  async quit(): Promise<void> {
    const start = this.output.length;
    this.proc.write("q");
    await this.wait("退出确认", start);
    this.proc.write("\x1b[B\r");
    const code = await Promise.race([
      this.exited,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new VerificationError("attached TUI did not exit")), 20_000),
      ),
    ]);
    this.closed = true;
    check(code === 0, "attached TUI exited with an error");
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.proc.kill();
    } catch {}
  }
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
  await page.getByRole("button", { name: "注册 Passkey", exact: true }).click();
  await page.waitForSelector('[data-request-id][data-stage="waiting"]', { timeout: 20_000 });
  const requestId = await page.locator("[data-request-id]").getAttribute("data-request-id");
  check(requestId, "pair request missing");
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
  check(item.clientOrigin === origin, "pairing origin mismatch");
  const approved = parse(
    z.object({ code: z.string() }),
    await client.request("pairing.approve", {
      requestId,
      accessConfirmation: {
        origin: item.clientOrigin,
        accessKind: item.accessKind,
        bindingRevision: item.bindingRevision,
      },
    }),
    "approval response",
  );
  hiddenValues.add(approved.code);
  const codeInput = page.getByLabel("配对码");
  await codeInput.waitFor({ state: "visible", timeout: 20_000 });
  await codeInput.fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  const create = page.getByRole("button", { name: "创建 Passkey", exact: true });
  await create.waitFor({ state: "visible", timeout: 20_000 });
  await create.click();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
  return approved.code;
}
async function ensureWorkspace(page: Page, origin: string) {
  await page.goto(origin);
  const login = page.getByRole("button", { name: "使用 Passkey 登录", exact: true });
  await waitFor(
    async () => (await page.getByTestId("workspace-home").count()) > 0 || (await login.count()) > 0,
    "auth screen did not settle",
  );
  if ((await login.count()) > 0) {
    await login.click();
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
async function verifyTerminal(page: Page) {
  stage = "HTTPS terminal";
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
  }, "HTTPS terminal id missing");
  await waitFor(
    async () => (await terminal.getAttribute("data-input-state")) === "active",
    "HTTPS terminal input was not ready",
  );
  const textarea = terminal.locator(".xterm-helper-textarea");
  await textarea.click();
  await textarea.pressSequentially("printf 'HTTPS_PTY_%s\\n' ok", { delay: 10 });
  await textarea.press("Enter");
  await waitFor(
    async () => ((await terminal.getByRole("log").textContent()) ?? "").includes("HTTPS_PTY_ok"),
    "HTTPS terminal output missing",
  );
  const closeButton = page.getByRole("button", {
    name: `关闭 Shell ${terminalId.slice(-6)}`,
    exact: true,
  });
  await closeButton.waitFor({ state: "visible", timeout: 10_000 });
  await closeButton.click();
  await waitFor(
    async () => (await page.getByTestId("live-terminal").count()) === 0,
    "HTTPS terminal was not closed",
  );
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

function addressCategory(address: string): "loopback" | "non-loopback-ipv4" | "non-loopback-ipv6" {
  const normalized = address.replace(/^\[/, "").replace(/\]$/, "");
  if (normalized === "::1" || normalized.startsWith("127.")) return "loopback";
  return normalized.includes(":") ? "non-loopback-ipv6" : "non-loopback-ipv4";
}

/** Read live TCP endpoints from the OS and report whether the backend accepted a non-loopback peer. */
function nonLoopbackSocketEvidence(port: number, expectedHost: string): string | null {
  try {
    const output = execFileSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:ESTABLISHED"], {
      encoding: "utf8",
    });
    for (const line of output.split("\n")) {
      const match = /(\S+):(\d+)->(\S+):(\d+)/.exec(line);
      if (match === null) continue;
      const leftHost = match[1] ?? "";
      const leftPort = Number(match[2] ?? 0);
      const rightHost = match[3] ?? "";
      const rightPort = Number(match[4] ?? 0);
      if (leftPort !== port && rightPort !== port) continue;
      const serverHost = leftPort === port ? leftHost : rightHost;
      const peerHost = leftPort === port ? rightHost : leftHost;
      const serverAddress = serverHost.replace(/^\[/, "").replace(/\]$/, "");
      const peerAddress = peerHost.replace(/^\[/, "").replace(/\]$/, "");
      if (serverAddress !== expectedHost && peerAddress !== expectedHost) continue;
      const serverCategory = addressCategory(serverAddress);
      const peerCategory = addressCategory(peerAddress);
      if (serverCategory === "loopback" || peerCategory === "loopback") continue;
      return `peer=${peerCategory} local=${serverCategory}`;
    }
  } catch {
    return null;
  }
  return null;
}

async function runManagementSequence(
  browser: Browser,
  load: typeof import("../src/tui/supervisor.js"),
) {
  stage = "browser session management preparation";
  const directory = path.join(root, "management-data");
  await mkdir(directory);
  const port = await getFreePort();
  await writeFile(
    path.join(directory, "config.json"),
    `${JSON.stringify({ server: { host: "127.0.0.1", port } }, null, 2)}\n`,
    { mode: 0o600 },
  );
  process.env.LARNESS_DATA_DIR = directory;
  const runtime = await load.startManagedRuntime({ dev: true, out: () => undefined });
  const origin = `http://localhost:${port}`;
  const contextA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const contextB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pageA1 = await contextA.newPage();
  let client: IpcClient | undefined;
  let tui: AttachedTui | undefined;
  interface Tracked {
    hmr: BrowserSocket[];
    business: BrowserSocket[];
    hmrConnected: number;
  }
  const track = (page: Page): Tracked => {
    const state: Tracked = { hmr: [], business: [], hmrConnected: 0 };
    page.on("websocket", (socket) => {
      const pathname = new URL(socket.url()).pathname;
      if (pathname === "/_larness/dev/hmr") {
        state.hmr.push(socket);
        socket.on("framereceived", (event) => {
          try {
            if (
              z
                .object({ type: z.literal("connected") })
                .safeParse(JSON.parse(String(event.payload))).success
            )
              state.hmrConnected += 1;
          } catch {}
        });
      } else if (pathname === "/ws") {
        state.business.push(socket);
      }
    });
    return state;
  };
  try {
    check(runtime.webUrl === origin, "management browser address changed");
    client = await connectIpc({ dataDir: directory, client: "management-smoke" });
    await client.request("init.apply", {});
    const trackedA1 = track(pageA1);
    const authenticatorA = await virtualAuthenticator(pageA1);
    stage = "browser A registration";
    await pageA1.goto(origin);
    const pairCode = await pair(pageA1, client, origin, false);
    hiddenValues.add(pairCode);
    await waitFor(() => trackedA1.hmrConnected > 0, "browser A HMR missing");

    const exportedCredentials = (
      await authenticatorA.cdp.send("WebAuthn.getCredentials", {
        authenticatorId: authenticatorA.authenticatorId,
      })
    ).credentials;
    check(exportedCredentials.length === 1, "browser A credential missing");

    const pageA2 = await contextA.newPage();
    const trackedA2 = track(pageA2);
    stage = "same-session second tab";
    await pageA2.goto(origin);
    await pageA2.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await waitFor(() => trackedA2.hmrConnected > 0, "browser A second tab HMR missing");

    stage = "browser B login with the same passkey";
    const pageB = await contextB.newPage();
    const trackedB = track(pageB);
    const cdpB = await contextB.newCDPSession(pageB);
    await cdpB.send("WebAuthn.enable");
    const { authenticatorId: authenticatorB } = await cdpB.send(
      "WebAuthn.addVirtualAuthenticator",
      {
        options: {
          protocol: "ctap2",
          transport: "internal",
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      },
    );
    for (const credential of exportedCredentials) {
      await cdpB.send("WebAuthn.addCredential", { authenticatorId: authenticatorB, credential });
    }
    await pageB.goto(origin);
    const loginB = pageB.getByRole("button", { name: "使用 Passkey 登录", exact: true });
    await loginB.waitFor({ state: "visible", timeout: 20_000 });
    const requestsBeforeLogin = (
      (await client.request("pairing.list", { status: "pending" })) as {
        requests: unknown[];
      }
    ).requests.length;
    await loginB.click();
    await pageB.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await waitFor(() => trackedB.hmrConnected > 0, "browser B HMR missing");
    check(
      (
        (await client.request("pairing.list", { status: "pending" })) as {
          requests: unknown[];
        }
      ).requests.length === requestsBeforeLogin,
      "browser B login created a registration request",
    );

    const workspaceSession = parse(
      z.object({ id: z.string() }),
      await api(pageB, origin, "/api/sessions", { title: "Browser session management" }),
      "management workspace session",
    );
    await businessSocket(pageA1, workspaceSession.id);
    await businessSocket(pageA2, workspaceSession.id);
    await businessSocket(pageB, workspaceSession.id);

    const sessionA = parse(
      z.object({ clientSessionId: z.string() }),
      await api(pageA1, origin, "/api/auth/session"),
      "browser A session",
    );
    const sessionB = parse(
      z.object({ clientSessionId: z.string() }),
      await api(pageB, origin, "/api/auth/session"),
      "browser B session",
    );
    check(sessionA.clientSessionId !== sessionB.clientSessionId, "browsers shared a session");

    const listState = async () => {
      check(client, "management IPC client missing");
      return parse(
        z.object({
          sessions: z.array(
            z.object({
              id: z.string(),
              origin: z.string().nullable(),
              browser: z.string().nullable(),
              system: z.string().nullable(),
              credentialId: z.string().nullable(),
              credentialMarker: z.string().nullable(),
              status: z.string(),
            }),
          ),
        }),
        await client.request("sessions.list"),
        "sessions list",
      );
    };
    const deviceState = async () => {
      check(client, "management IPC client missing");
      return parse(
        z.object({
          devices: z.array(
            z.object({
              id: z.string(),
              credentials: z.array(
                z.object({
                  id: z.string(),
                  marker: z.string(),
                  rpId: z.string().nullable(),
                  activeSessionCount: z.number(),
                  revokedAt: z.number().nullable(),
                }),
              ),
            }),
          ),
        }),
        await client.request("devices.list"),
        "devices list",
      );
    };
    const initialDevices = await deviceState();
    check(initialDevices.devices.length === 1, "expected one registration record");
    const device = initialDevices.devices[0];
    const credential = device?.credentials[0];
    const initialSessions = await listState();
    check(initialSessions.sessions.length === 2, "expected two active browser sessions");
    check(
      initialSessions.sessions.every(
        (item) =>
          item.origin === origin &&
          /^Chrome \d+$/.test(item.browser ?? "") &&
          item.system === "macOS" &&
          item.credentialId === credential?.id &&
          item.credentialMarker === credential?.marker &&
          item.credentialMarker !== null &&
          item.status === "active",
      ),
      "session listing did not report origin/browser/credential",
    );
    check(
      device !== undefined &&
        credential !== undefined &&
        credential.rpId === "localhost" &&
        credential.activeSessionCount === 2,
      "device listing session count mismatch",
    );

    stage = "real attached TUI session kick for browser A";
    const sessionMarkers = shortMarkers(initialSessions.sessions.map((item) => item.id));
    const markerA = sessionMarkers.get(sessionA.clientSessionId);
    const firstSession = initialSessions.sessions[0];
    check(markerA !== undefined && firstSession !== undefined, "session marker missing");
    const targetIndex = initialSessions.sessions.findIndex(
      (item) => item.id === sessionA.clientSessionId,
    );
    tui = new AttachedTui(directory);
    await tui.start();
    await tui.tap("s", "Larness · 登录会话管理");
    await tui.waitSelected(sessionMarkers.get(firstSession.id) ?? "");
    if (targetIndex > 0) await tui.move("\x1b[B", [[targetIndex, markerA]]);
    await tui.tap("\r", "登录会话详情");
    await tui.wait(`会话标识：${markerA}`);
    await tui.tap("\r", "踢出会话确认");
    await tui.waitSelected("取消");
    check(!tui.frameContains("› 确认踢出"), "TUI kick confirmation did not default to cancel");
    await tui.tap("\r", "登录会话详情");
    check(
      (await pageFetch(pageA1, "/api/auth/session")).ok,
      "cancelled TUI kick ended browser A session",
    );
    await tui.tap("\r", "踢出会话确认");
    await tui.move("\x1b[B", [[1, "确认踢出"]]);
    await tui.tap("\r", `已踢出会话 ${markerA}`);
    await waitFor(
      async () =>
        (await pageFetch(pageA1, "/api/auth/session")).status === 401 &&
        (await pageFetch(pageA2, "/api/auth/session")).status === 401,
      "kicked browser A still authenticates",
    );
    await waitFor(
      async () =>
        (await pageA1.evaluate<boolean>(
          "!window.unifiedBusiness || window.unifiedBusiness.readyState===WebSocket.CLOSED",
        )) &&
        (await pageA2.evaluate<boolean>(
          "!window.unifiedBusiness || window.unifiedBusiness.readyState===WebSocket.CLOSED",
        )),
      "kicked browser A WS did not close",
    );
    await waitFor(
      () =>
        trackedA1.hmr.length > 0 &&
        trackedA1.hmr.every((socket) => socket.isClosed()) &&
        trackedA2.hmr.length > 0 &&
        trackedA2.hmr.every((socket) => socket.isClosed()),
      "kicked browser A HMR did not close",
    );
    check(
      (await pageFetch(pageB, "/api/auth/session")).ok &&
        (await pageB.evaluate<boolean>(
          "window.unifiedBusiness && window.unifiedBusiness.readyState===WebSocket.OPEN",
        )) &&
        trackedB.hmr.some((socket) => !socket.isClosed()),
      "kicking browser A affected browser B",
    );
    const afterKick = await listState();
    check(
      afterKick.sessions.length === 1 && afterKick.sessions[0]?.id === sessionB.clientSessionId,
      "kicked session remained in list or browser B disappeared",
    );
    check(
      (await deviceState()).devices[0]?.credentials[0]?.activeSessionCount === 1,
      "device active session count did not update after kick",
    );

    stage = "browser A re-login with the existing passkey";
    await pageA1.goto(origin);
    const relogin = pageA1.getByRole("button", { name: "使用 Passkey 登录", exact: true });
    await relogin.waitFor({ state: "visible", timeout: 20_000 });
    await relogin.click();
    await pageA1.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    const reloggedSession = parse(
      z.object({ clientSessionId: z.string() }),
      await api(pageA1, origin, "/api/auth/session"),
      "relogged browser A session",
    );
    check(
      reloggedSession.clientSessionId !== sessionA.clientSessionId,
      "browser A re-login reused the revoked session",
    );
    const afterRelogin = await listState();
    check(afterRelogin.sessions.length === 2, "expected two active sessions after re-login");
    check((await deviceState()).devices[0]?.credentials.length === 1, "re-login added a key");

    stage = "real attached TUI passkey revoke for both browsers";
    const credentialMarker = credential.marker;
    check(credentialMarker.length > 0, "credential marker missing");
    await tui.tap("\x1b", "Larness · 控制面板");
    await tui.tap("d", "Larness · Passkey 管理");
    await tui.waitSelected(credentialMarker);
    await tui.tap("\r", "Passkey 详情");
    await tui.tap("\r", "撤销 Passkey 确认");
    await tui.waitSelected("取消");
    check(!tui.frameContains("› 确认撤销"), "TUI revoke confirmation did not default to cancel");
    await tui.tap("\r", "Passkey 详情");
    await tui.tap("\r", "撤销 Passkey 确认");
    await tui.move("\x1b[B", [[1, "确认撤销"]]);
    await tui.tap("\r", `已撤销 Passkey ${credentialMarker}：结束 2 个会话`);
    await waitFor(
      async () =>
        (await pageFetch(pageA1, "/api/auth/session")).status === 401 &&
        (await pageFetch(pageB, "/api/auth/session")).status === 401,
      "revoked passkey sessions still authenticate",
    );
    check((await listState()).sessions.length === 0, "revoked passkey left active sessions");
    const revokedDevices = await deviceState();
    check(
      revokedDevices.devices[0]?.credentials[0]?.revokedAt !== null &&
        revokedDevices.devices[0]?.credentials[0]?.activeSessionCount === 0,
      "revoked passkey state mismatch",
    );
    await pageB.goto(origin);
    await pageB
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    await pageA1.goto(origin);
    await pageA1
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    await tui.tap("\x1b", "Larness · Passkey 管理");
    await tui.tap("\x1b", "Larness · 控制面板");
    await tui.quit();
    tui = undefined;
    console.log(
      "PASS browser management: real attached TUI defaults to cancel, kicks only A tabs, re-login keeps key count, revokes passkey for both",
    );
  } finally {
    tui?.close();
    client?.close();
    await contextA.close();
    await contextB.close();
    await runtime.stop();
  }
}

async function runDualTlsSequence(
  browser: Browser,
  load: typeof import("../src/tui/supervisor.js"),
  dataDir: string,
  serverPort: number,
  proxy: Awaited<ReturnType<typeof startUnifiedTlsFixture>>,
) {
  stage = "dual TLS domain preparation";
  const localOrigin = `http://localhost:${serverPort}`;
  const originA = proxy.originFor("agent.example.test");
  const originB = proxy.originFor("other.example.test");
  process.env.LARNESS_DATA_DIR = dataDir;
  const runtime = await load.startManagedRuntime({ dev: true, out: () => undefined });
  let client: IpcClient | undefined;
  let tui: AttachedTui | undefined;
  const contexts = await Promise.all(
    [0, 1, 2].map(() =>
      browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } }),
    ),
  );
  const [contextA, contextB, contextL] = contexts;
  try {
    check(contextA && contextB && contextL, "dual TLS browser contexts missing");
    check(runtime.webUrl === localOrigin, "dual TLS local browser address changed");
    client = await connectIpc({ dataDir, client: "dual-tls-smoke" });
    await client.request("init.apply", {});
    const track = (page: Page) => {
      const state = {
        hmr: [] as BrowserSocket[],
        hmrConnected: 0,
        business: [] as BrowserSocket[],
      };
      page.on("websocket", (socket) => {
        const pathname = new URL(socket.url()).pathname;
        if (pathname === "/_larness/dev/hmr") {
          state.hmr.push(socket);
          socket.on("framereceived", (event) => {
            try {
              if (
                z
                  .object({ type: z.literal("connected") })
                  .safeParse(JSON.parse(String(event.payload))).success
              )
                state.hmrConnected += 1;
            } catch {}
          });
        } else if (pathname === "/ws") {
          state.business.push(socket);
        }
      });
      return state;
    };
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const pageL = await contextL.newPage();
    const trackA = track(pageA);
    const trackB = track(pageB);
    const trackL = track(pageL);
    await virtualAuthenticator(pageA);
    await virtualAuthenticator(pageB);
    await virtualAuthenticator(pageL);

    stage = "dual TLS domain A registration";
    await pageA.goto(originA);
    await pair(pageA, client, originA, true);
    await waitFor(() => trackA.hmrConnected > 0, "dual TLS domain A HMR missing");
    stage = "dual TLS domain B registration";
    await pageB.goto(originB);
    await pair(pageB, client, originB, true);
    await waitFor(() => trackB.hmrConnected > 0, "dual TLS domain B HMR missing");
    stage = "dual TLS localhost registration";
    await pageL.goto(localOrigin);
    await pair(pageL, client, localOrigin, false);
    await waitFor(() => trackL.hmrConnected > 0, "dual TLS localhost HMR missing");

    const project = parse(
      z.object({ id: z.string() }),
      await api(pageA, originA, "/api/projects", {
        rootPath: path.join(root, "project"),
        name: "Dual TLS fixture",
      }),
      "dual TLS project",
    );
    const workspaceSession = parse(
      z.object({ id: z.string() }),
      await api(pageA, originA, "/api/sessions", {
        projectId: project.id,
        title: "Dual TLS session",
      }),
      "dual TLS session",
    );
    await businessSocket(pageA, workspaceSession.id);
    await businessSocket(pageB, workspaceSession.id);
    await businessSocket(pageL, workspaceSession.id);
    const credentialsBefore = parse(
      z.object({
        devices: z.array(z.object({ credentials: z.array(z.object({ id: z.string() })) })),
      }),
      await client.request("devices.list"),
      "dual TLS devices",
    ).devices.flatMap((device) => device.credentials).length;
    check(credentialsBefore === 3, "expected three per-domain credentials");

    stage = "dual TLS TUI disable domain A";
    tui = new AttachedTui(dataDir);
    await tui.start();
    await tui.tap("m", "Larness · 访问域名");
    await tui.waitSelected(originA);
    await tui.tap("\r", "域名详情");
    await tui.wait(`域名：${originA}`);
    await tui.tap("\r", "停用域名确认");
    await tui.waitSelected("取消");
    check(!tui.frameContains("› 确认停用"), "TUI domain disable did not default to cancel");
    await tui.move("\x1b[B", [[1, "确认停用"]]);
    await tui.tap("\r", `已停用 ${originA}`);

    await waitFor(
      async () => (await pageFetch(pageA, "/api/auth/session")).status === 401,
      "disabled domain A session still authenticates",
    );
    await waitFor(
      async () =>
        await pageA.evaluate<boolean>(
          "!window.unifiedBusiness || window.unifiedBusiness.readyState===WebSocket.CLOSED",
        ),
      "disabled domain A business WS did not close",
    );
    await waitFor(
      () => trackA.hmr.length > 0 && trackA.hmr.every((socket) => socket.isClosed()),
      "disabled domain A HMR did not close",
    );
    check(
      (await pageFetch(pageB, "/api/auth/session")).ok &&
        (await pageFetch(pageL, "/api/auth/session")).ok,
      "disabling domain A affected domain B or localhost",
    );
    check(
      (await pageB.evaluate<boolean>(
        "window.unifiedBusiness && window.unifiedBusiness.readyState===WebSocket.OPEN",
      )) &&
        (await pageL.evaluate<boolean>(
          "window.unifiedBusiness && window.unifiedBusiness.readyState===WebSocket.OPEN",
        )) &&
        trackB.hmr.some((socket) => !socket.isClosed()) &&
        trackL.hmr.some((socket) => !socket.isClosed()),
      "disabling domain A closed domain B or localhost connections",
    );

    stage = "dual TLS TUI re-enable domain A";
    await tui.tap("\r", "启用域名确认");
    await tui.waitSelected("取消");
    await tui.move("\x1b[B", [[1, "确认启用"]]);
    await tui.tap("\r", `已启用 ${originA}`);
    check(
      (await pageFetch(pageA, "/api/auth/session")).status === 401,
      "re-enabled domain A revived an old session",
    );
    check(
      (await pageFetch(pageB, "/api/auth/session")).ok &&
        (await pageFetch(pageL, "/api/auth/session")).ok,
      "re-enabling domain A affected other origins",
    );
    await pageA.goto(originA);
    const reloginA = pageA.getByRole("button", { name: "使用 Passkey 登录", exact: true });
    await reloginA.waitFor({ state: "visible", timeout: 20_000 });
    await reloginA.click();
    await pageA.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    check(
      (await pageFetch(pageA, "/api/auth/session")).ok,
      "re-enabled domain A could not log in with the existing passkey",
    );
    const pending = parse(
      z.object({ requests: z.array(z.object({ requestId: z.string() })) }),
      await client.request("pairing.list", { status: "pending" }),
      "dual TLS pending pairings",
    );
    const credentialsAfter = parse(
      z.object({
        devices: z.array(z.object({ credentials: z.array(z.object({ id: z.string() })) })),
      }),
      await client.request("devices.list"),
      "dual TLS devices after re-enable",
    ).devices.flatMap((device) => device.credentials).length;
    check(
      pending.requests.length === 0 && credentialsAfter === credentialsBefore,
      "domain A re-login created a registration request or credential",
    );
    await tui.tap("\x1b", "Larness · 访问域名");
    await tui.tap("\x1b", "Larness · 控制面板");
    await tui.quit();
    tui = undefined;
    console.log(
      "PASS dual TLS domains A/B + localhost: real attached TUI defaults to cancel, disables only A connections, re-enable keeps old sessions dead and existing passkey login works",
    );
  } finally {
    tui?.close();
    client?.close();
    await Promise.all(contexts.map((context) => context?.close()));
    await runtime.stop();
  }
}

async function runCrossHostTlsSequence(
  browser: Browser,
  load: typeof import("../src/tui/supervisor.js"),
  rootDirectory: string,
) {
  stage = "cross-host TLS preparation";
  const upstreamHost = privateIpv4();
  if (upstreamHost === null) {
    console.log("SKIP cross-host TLS: no RFC1918 IPv4 interface");
    return;
  }
  const serverPort = await getFreePort();
  const dataDir = path.join(rootDirectory, "cross-host-data");
  await mkdir(dataDir);
  await writeFile(
    path.join(dataDir, "config.json"),
    `${JSON.stringify({ server: { host: "0.0.0.0", port: serverPort } }, null, 2)}\n`,
    { mode: 0o600 },
  );
  const projectRoot = path.join(rootDirectory, "cross-host-project");
  await mkdir(projectRoot);
  let proxy: Awaited<ReturnType<typeof startUnifiedTlsFixture>> | undefined =
    await startUnifiedTlsFixture(
      path.join(rootDirectory, "cross-host-tls"),
      serverPort,
      ["agent.example.test"],
      { targetHost: upstreamHost },
    );
  const origin = proxy.origin;
  process.env.LARNESS_DATA_DIR = dataDir;
  const runtime = await load.startManagedRuntime({ dev: true, out: () => undefined });
  let client: IpcClient | undefined;
  let tui: AttachedTui | undefined;
  const contexts: BrowserContext[] = [];
  try {
    check(
      runtime.webUrl === `http://localhost:${serverPort}`,
      "cross-host local browser address changed",
    );
    client = await connectIpc({ dataDir, client: "cross-host-smoke" });
    await client.request("init.apply", {});
    tui = new AttachedTui(dataDir);
    await tui.start();
    const contextA = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    });
    const contextB = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    });
    contexts.push(contextA, contextB);
    const track = (page: Page) => {
      const state = {
        hmr: [] as BrowserSocket[],
        hmrConnected: 0,
        business: [] as BrowserSocket[],
      };
      page.on("websocket", (socket) => {
        const pathname = new URL(socket.url()).pathname;
        if (pathname === "/_larness/dev/hmr") {
          state.hmr.push(socket);
          socket.on("framereceived", (event) => {
            try {
              if (
                z
                  .object({ type: z.literal("connected") })
                  .safeParse(JSON.parse(String(event.payload))).success
              ) {
                state.hmrConnected += 1;
              }
            } catch {}
          });
        } else if (pathname === "/ws") {
          state.business.push(socket);
        }
      });
      return state;
    };
    const pageA = await contextA.newPage();
    const trackA = track(pageA);
    const authA = await virtualAuthenticator(pageA);
    stage = "cross-host candidate shell";
    await pageA.goto(origin);
    await pageA
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    const bootstrapResponse = await pageFetch(pageA, "/api/bootstrap");
    check(bootstrapResponse.ok, "cross-host candidate bootstrap unavailable");
    const bootstrap = parse(
      z.object({
        initialized: z.boolean(),
        auth: z.object({
          authenticated: z.boolean(),
          pairingEnabled: z.boolean(),
          passkeyEnabled: z.boolean(),
          passkeyRegistered: z.boolean(),
          passkeyOrigin: z.string(),
        }),
      }),
      JSON.parse(bootstrapResponse.text) as unknown,
      "cross-host candidate bootstrap",
    );
    check(
      bootstrap.initialized &&
        bootstrap.auth.pairingEnabled &&
        !bootstrap.auth.passkeyEnabled &&
        !bootstrap.auth.authenticated &&
        bootstrap.auth.passkeyOrigin === origin,
      "cross-host candidate bootstrap mismatch",
    );
    await pageA.reload();
    await pageA
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    const pendingBefore = parse(
      z.object({ requests: z.array(z.object({ requestId: z.string() })) }),
      await client.request("pairing.list", { status: "pending" }),
      "cross-host pending pairings before click",
    );
    check(pendingBefore.requests.length === 0, "candidate refresh created a pairing request");
    await pageA.getByRole("button", { name: "注册 Passkey", exact: true }).click();
    await pageA.waitForSelector('[data-request-id][data-stage="waiting"]', { timeout: 20_000 });
    const requestId = await pageA.locator("[data-request-id]").getAttribute("data-request-id");
    check(requestId, "cross-host pair request missing");
    const pending = parse(
      z.object({
        requests: z.array(
          z.object({
            requestId: z.string(),
            shortCode: z.string(),
            clientOrigin: z.string(),
            accessKind: z.string(),
            bindingRevision: z.number(),
          }),
        ),
      }),
      await client.request("pairing.list", { status: "pending" }),
      "cross-host pending pairings",
    );
    const item = pending.requests[0];
    if (
      pending.requests.length !== 1 ||
      item === undefined ||
      item.requestId !== requestId ||
      item.clientOrigin !== origin ||
      item.accessKind !== "https-candidate" ||
      item.bindingRevision !== 0
    ) {
      throw new VerificationError("cross-host pairing request mismatch");
    }
    stage = "cross-host attached TUI approval";
    await tui.tap("p", "待审批配对");
    await tui.waitSelected(item.shortCode);
    await tui.tap("\r", "配对操作");
    await tui.wait(origin);
    check(tui.frameContains(origin), "attached TUI did not show the external origin");
    await tui.tap("\r", "批准确认");
    await tui.waitSelected("取消");
    check(!tui.frameContains("› 确认"), "attached TUI approval did not default to cancel");
    await tui.move("\x1b[B", [[1, "确认"]]);
    await tui.tap("\r", "仅显示本次");
    const pairCode = tui.pairingCode();
    hiddenValues.add(pairCode);
    await tui.tap("\r", "Larness · 控制面板");
    const approved = parse(
      z.object({ requests: z.array(z.object({ requestId: z.string() })) }),
      await client.request("pairing.list", { status: "approved" }),
      "cross-host approved pairings",
    );
    check(
      approved.requests.length === 1 && approved.requests[0]?.requestId === requestId,
      "expected exactly one TUI approval",
    );
    const codeInput = pageA.getByLabel("配对码");
    await codeInput.waitFor({ state: "visible", timeout: 20_000 });
    await codeInput.fill(pairCode);
    await pageA.getByRole("button", { name: "兑换配对码" }).click();
    const create = pageA.getByRole("button", { name: "创建 Passkey", exact: true });
    await create.waitFor({ state: "visible", timeout: 20_000 });
    await create.click();
    await pageA.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    const origins = parse(
      z.object({
        origins: z.array(
          z.object({ origin: z.string(), enabled: z.boolean(), bindingRevision: z.number() }),
        ),
      }),
      await client.request("access.list"),
      "cross-host access origins",
    );
    check(
      origins.origins.length === 1 &&
        origins.origins[0]?.origin === origin &&
        origins.origins[0]?.enabled === true &&
        origins.origins[0]?.bindingRevision === 1,
      "cross-host origin was not enabled after verification",
    );
    const cookiesA = await contextA.cookies(origin);
    check(
      cookiesA.find((cookie) => cookie.name === "larness_session")?.secure === true,
      "cross-host session cookie missing Secure",
    );
    stage = "cross-host live connections";
    await waitFor(() => trackA.hmrConnected > 0, "cross-host HMR missing");
    const socketEvidence = nonLoopbackSocketEvidence(serverPort, upstreamHost);
    check(socketEvidence !== null, "backend did not observe a non-loopback proxy socket");
    const project = parse(
      z.object({ id: z.string() }),
      await api(pageA, origin, "/api/projects", {
        rootPath: projectRoot,
        name: "Cross-host fixture",
      }),
      "cross-host project",
    );
    const workspaceSession = parse(
      z.object({ id: z.string() }),
      await api(pageA, origin, "/api/sessions", {
        projectId: project.id,
        title: "Cross-host session",
      }),
      "cross-host session",
    );
    await businessSocket(pageA, workspaceSession.id);
    await verifyTerminal(pageA);
    stage = "cross-host Monaco";
    await verifyMonaco(pageA);
    const exportedCredentials = (
      await authA.cdp.send("WebAuthn.getCredentials", {
        authenticatorId: authA.authenticatorId,
      })
    ).credentials;
    check(exportedCredentials.length === 1, "cross-host credential missing");
    stage = "cross-host TUI exit and second browser login";
    await tui.quit();
    tui = undefined;
    check(
      (await pageFetch(pageA, "/api/auth/session")).ok,
      "attached TUI exit stopped the cross-host service",
    );
    const pageB = await contextB.newPage();
    const trackB = track(pageB);
    const cdpB = await contextB.newCDPSession(pageB);
    await cdpB.send("WebAuthn.enable");
    const { authenticatorId: authenticatorB } = await cdpB.send(
      "WebAuthn.addVirtualAuthenticator",
      {
        options: {
          protocol: "ctap2",
          transport: "internal",
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      },
    );
    for (const credential of exportedCredentials) {
      await cdpB.send("WebAuthn.addCredential", { authenticatorId: authenticatorB, credential });
    }
    await pageB.goto(origin);
    const loginB = pageB.getByRole("button", { name: "使用 Passkey 登录", exact: true });
    await loginB.waitFor({ state: "visible", timeout: 20_000 });
    await loginB.click();
    await pageB.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    await waitFor(() => trackB.hmrConnected > 0, "cross-host second browser HMR missing");
    await businessSocket(pageB, workspaceSession.id);
    const allPairsBeforeProxyChange = parse(
      z.object({ requests: z.array(z.object({ requestId: z.string() })) }),
      await client.request("pairing.list", {}),
      "all cross-host pairings before proxy change",
    );
    check(
      allPairsBeforeProxyChange.requests.length === 1,
      "cross-host login created another pairing request",
    );
    const devicesBefore = parse(
      z.object({
        devices: z.array(z.object({ credentials: z.array(z.object({ id: z.string() })) })),
      }),
      await client.request("devices.list"),
      "cross-host devices before proxy change",
    );
    check(
      devicesBefore.devices.length === 1 && devicesBefore.devices[0]?.credentials.length === 1,
      "cross-host login added credentials or devices",
    );
    stage = "cross-host proxy replacement";
    const hmrBeforeReconnect = trackB.hmrConnected;
    const oldProxy = proxy;
    const replacementPort = oldProxy.port;
    await oldProxy.close();
    proxy = undefined;
    proxy = await startUnifiedTlsFixture(
      path.join(rootDirectory, "cross-host-tls-replacement"),
      serverPort,
      ["agent.example.test"],
      { targetHost: upstreamHost, listenPort: replacementPort },
    );
    check(proxy.origin === origin, "replacement proxy changed the external origin");
    await pageB.goto(origin);
    await pageB.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    const sessionAfterProxy = await pageFetch(pageB, "/api/auth/session");
    check(sessionAfterProxy.ok, "cross-host session was lost after proxy replacement");
    await waitFor(
      () => trackB.hmrConnected > hmrBeforeReconnect,
      "cross-host HMR did not reconnect after proxy replacement",
    );
    await businessSocket(pageB, workspaceSession.id);
    const contextC = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    });
    contexts.push(contextC);
    const pageC = await contextC.newPage();
    const virtualC = await virtualAuthenticator(pageC);
    for (const credential of exportedCredentials) {
      await virtualC.cdp.send("WebAuthn.addCredential", {
        authenticatorId: virtualC.authenticatorId,
        credential,
      });
    }
    await pageC.goto(origin);
    await pageC.getByRole("button", { name: "使用 Passkey 登录", exact: true }).click();
    await pageC.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
    const originsAfter = parse(
      z.object({
        origins: z.array(
          z.object({ origin: z.string(), enabled: z.boolean(), bindingRevision: z.number() }),
        ),
      }),
      await client.request("access.list"),
      "cross-host access origins after proxy replacement",
    );
    check(
      originsAfter.origins.length === 1 &&
        originsAfter.origins[0]?.origin === origin &&
        originsAfter.origins[0]?.bindingRevision === 1,
      "proxy replacement changed access origin state",
    );
    const devicesAfter = parse(
      z.object({
        devices: z.array(z.object({ credentials: z.array(z.object({ id: z.string() })) })),
      }),
      await client.request("devices.list"),
      "cross-host devices after proxy replacement",
    );
    check(
      devicesAfter.devices.length === 1 && devicesAfter.devices[0]?.credentials.length === 1,
      "proxy replacement changed credentials",
    );
    const allPairsAfter = parse(
      z.object({ requests: z.array(z.object({ requestId: z.string() })) }),
      await client.request("pairing.list", {}),
      "all cross-host pairings after proxy replacement",
    );
    check(allPairsAfter.requests.length === 1, "proxy replacement created another pairing request");
    stage = "cross-host logout";
    await pageC.getByTestId("logout-button").click();
    await pageC
      .getByRole("button", { name: "使用 Passkey 登录", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      !(await pageFetch(pageC, "/api/auth/session")).ok,
      "cross-host logout did not revoke the current session",
    );
    check(
      (await pageFetch(pageB, "/api/auth/session")).ok,
      "cross-host logout revoked another browser session",
    );
    const logs = (
      await Promise.all(
        (
          await readdir(path.join(dataDir, "logs"))
        )
          .filter((name) => name.endsWith(".log"))
          .map((name) => readFile(path.join(dataDir, "logs", name), "utf8")),
      )
    ).join("\n");
    check(
      !logs.includes(fakeKey) && !logs.includes(pairCode),
      "cross-host secret leaked into logs",
    );
    console.log(
      `PASS cross-host TLS reverse proxy: backend socket ${socketEvidence}, attached TUI single approval/manual code, TUI exit then second browser reuses credential, proxy replacement reconnect, REST/WSS/HMR/terminal/Monaco, logout`,
    );
  } finally {
    tui?.close();
    client?.close();
    await Promise.all(contexts.map((context) => context.close()));
    if (proxy !== undefined) await proxy.close();
    await runtime.stop();
  }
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
  let client: IpcClient | undefined;
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    check(runtime.webUrl === `http://localhost:${port}`, "LAN browser address changed");
    client = await connectIpc({ dataDir: directory, client: "lan-smoke" });
    await client.request("init.apply", {});
    stage = "LAN notice only";
    await page.goto(origin);
    await page.getByRole("heading", { name: "需要 HTTPS 域名" }).waitFor({
      state: "visible",
      timeout: 20_000,
    });
    check(
      (await page.evaluate<boolean>("window.isSecureContext")) === false,
      "LAN private IP unexpectedly counted as a secure context",
    );
    check(
      (await page.getByText(/局域网明文 HTTP 连接/).count()) > 0,
      "LAN HTTPS notice text missing",
    );
    check((await page.locator("[data-request-id]").count()) === 0, "LAN notice created a request");
    check(
      (await page.getByRole("button", { name: /注册 Passkey|使用 Passkey 登录/ }).count()) === 0,
      "LAN notice exposed registration or login actions",
    );
    const bootstrap = parse(
      z.object({
        auth: z.object({
          authenticated: z.boolean(),
          pairingEnabled: z.boolean(),
          passkeyEnabled: z.boolean(),
          passkeyRegistered: z.boolean(),
          passkeyOrigin: z.string(),
        }),
      }),
      JSON.parse((await pageFetch(page, "/api/bootstrap")).text) as unknown,
      "LAN bootstrap response",
    );
    check(
      bootstrap.auth.authenticated === false &&
        bootstrap.auth.pairingEnabled === false &&
        bootstrap.auth.passkeyEnabled === false &&
        bootstrap.auth.passkeyRegistered === false &&
        bootstrap.auth.passkeyOrigin === origin,
      "LAN bootstrap exposed capabilities or a different origin",
    );
    const pairingAttempt = await pageFetch(page, "/api/pairing/requests", {
      method: "POST",
      origin,
      body: { clientLabel: "LAN reject" },
    });
    check(pairingAttempt.status === 403, "LAN pairing request was not rejected");
    const passkeyAttempt = await pageFetch(page, "/api/webauthn/authentication/options", {
      method: "POST",
      origin,
    });
    check(passkeyAttempt.status === 403, "LAN Passkey request was not rejected");
    const workspaceAttempt = await pageFetch(page, "/api/projects");
    check(workspaceAttempt.status === 403, "LAN workspace API was not rejected");
    const sessionAttempt = await pageFetch(page, "/api/auth/session");
    check(
      sessionAttempt.status === 401 || sessionAttempt.status === 403,
      "LAN session endpoint unexpectedly succeeded",
    );
    const wsRejected = await page.evaluate<boolean, string>(
      (url) =>
        new Promise((resolve) => {
          const socket = new WebSocket(url);
          socket.onopen = () => {
            socket.close();
            resolve(false);
          };
          socket.onerror = () => resolve(true);
          setTimeout(() => resolve(false), 5_000);
        }),
      `ws://${lanAddress}:${port}/ws`,
    );
    check(wsRejected, "LAN WebSocket upgrade was not rejected");
    const listed = parse(
      z.object({ requests: z.array(z.object({ requestId: z.string() })) }),
      await client.request("pairing.list", { status: "pending" }),
      "LAN pairing list",
    );
    check(listed.requests.length === 0, "LAN created a pairing request");
    const sessions = parse(
      z.object({ sessions: z.array(z.object({ id: z.string() })) }),
      await client.request("sessions.list"),
      "LAN session list",
    );
    check(sessions.sessions.length === 0, "LAN created a browser session");
    const status = parse(
      z.object({
        accessOrigins: z.array(
          z.object({ origin: z.string(), enabled: z.boolean(), bindingRevision: z.number() }),
        ),
        sessions: z.object({ online: z.number(), pendingPairings: z.number() }),
      }),
      await client.request("system.status"),
      "LAN status response",
    );
    check(
      status.accessOrigins.length === 0 &&
        status.sessions.online === 0 &&
        status.sessions.pendingPairings === 0,
      "LAN registration changed persisted access state",
    );
    check(errors.length === 0, "LAN browser reported page errors");
    if (recordDirectory) {
      await mkdir(recordDirectory, { recursive: true });
      await page.screenshot({ path: path.join(recordDirectory, "lan-reject.png") });
    }
    console.log(
      "PASS LAN HTTP real browser: notice only, pairing/Passkey/session/workspace/WS rejected",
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
        const login = page.getByRole("button", { name: "使用 Passkey 登录", exact: true });
        await login.waitFor({ state: "visible", timeout: 20_000 });
        await login.click();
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
      if (tls && index === 0) await verifyTerminal(page);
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
        const devices = parse(
          z.object({
            devices: z.array(
              z.object({
                id: z.string(),
                credentials: z.array(z.object({ id: z.string() })),
              }),
            ),
          }),
          await client.request("devices.list"),
          "devices list",
        );
        const credentialRecordId = devices.devices.find((entry) => entry.id === deviceId)
          ?.credentials[0]?.id;
        check(credentialRecordId, "device credential record missing");
        await client.request("devices.revoke", { deviceId, credentialId: credentialRecordId });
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
  await runManagementSequence(browser, supervisor);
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
  stage = "dual TLS domains";
  {
    const dualPort = await getFreePort();
    const dualData = path.join(root, "dual-data");
    await mkdir(dualData);
    await writeFile(
      path.join(dualData, "config.json"),
      `${JSON.stringify({ server: { host: "127.0.0.1", port: dualPort } }, null, 2)}\n`,
      { mode: 0o600 },
    );
    const dualProxy = await startUnifiedTlsFixture(path.join(root, "dual-tls"), dualPort, [
      "agent.example.test",
      "other.example.test",
    ]);
    try {
      await runDualTlsSequence(browser, supervisor, dualData, dualPort, dualProxy);
    } finally {
      await dualProxy.close();
    }
  }
  stage = "cross-host TLS";
  await runCrossHostTlsSequence(browser, supervisor, root);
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
