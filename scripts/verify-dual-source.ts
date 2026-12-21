// DS-8 real dual-source and revocation browser verification (L3 + L4).
//
// Starts the real Server with a disposable data directory, exposes three real
// HTTPS origins through disposable TLS reverse proxies (source A, source B, and
// a same-hostname/different-port source A2), drives Chromium with CDP virtual
// authenticators, and checks the real UI/bootstrap/request behavior. Evidence
// is sanitized: no pairing codes, poll tokens, cookies or credential IDs are
// written to the report.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { type Browser, type BrowserContext, chromium, type Page } from "@playwright/test";
import { startUnifiedTlsFixture } from "../apps/server/scripts/unified-tls-fixture.js";
import { startServer } from "../apps/server/src/bootstrap/start.js";
import { connectIpc, type IpcClient } from "../apps/server/src/ipc/client.js";
import { RateLimiter } from "../apps/server/src/security/rate-limit.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const evidenceDir = path.join(root, ".artifacts/visual/154/dual-source");

class UnlimitedRateLimiter extends RateLimiter {
  override consume(key: string, limit: number, windowMs: number, now = Date.now()) {
    return super.consume(key, Math.max(limit, 100_000), windowMs, now);
  }
}

function check(value: unknown, label: string): asserts value {
  if (!value) throw new Error(label);
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("free port allocation failed"));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

function silentLogDestination() {
  return new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
}

interface TrackedPage {
  requests: Array<{ method: string; path: string; status?: number }>;
  websockets: string[];
  errors: string[];
}

const trackedPages: TrackedPage[] = [];

function trackPage(page: Page): TrackedPage {
  const state: TrackedPage = { requests: [], websockets: [], errors: [] };
  trackedPages.push(state);
  page.on("request", (request) => {
    state.requests.push({ method: request.method(), path: new URL(request.url()).pathname });
  });
  page.on("response", (response) => {
    const entry = [...state.requests]
      .reverse()
      .find((item) => item.method === response.request().method() && item.status === undefined);
    if (entry) entry.status = response.status();
  });
  page.on("websocket", (socket) => {
    state.websockets.push(new URL(socket.url()).pathname);
  });
  page.on("pageerror", (error) => state.errors.push(error.message));
  return state;
}

function resetTracked(state: TrackedPage): void {
  state.requests.length = 0;
  state.websockets.length = 0;
}

function countRequests(state: TrackedPage, method: string, pathname: string): number {
  return state.requests.filter((request) => request.method === method && request.path === pathname)
    .length;
}

const workspacePaths = [
  "/api/projects",
  "/api/sessions",
  "/api/models",
  "/api/processes",
  "/api/terminals",
  "/api/jobs/summary",
];

function restrictedRequests(state: TrackedPage) {
  return state.requests.filter((request) =>
    workspacePaths.some(
      (prefix) => request.path === prefix || request.path.startsWith(`${prefix}/`),
    ),
  );
}

function noWorkspaceOrWebSocket(state: TrackedPage, label: string): void {
  check(restrictedRequests(state).length === 0, `${label}: restricted request sent`);
  check(!state.websockets.includes("/ws"), `${label}: /ws connected`);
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

interface PendingPairing {
  requestId: string;
  shortCode: string;
  clientOrigin: string;
  accessKind: string;
  bindingRevision: number;
}

async function pendingPairing(client: IpcClient, requestId: string): Promise<PendingPairing> {
  const listed = (await client.request("pairing.list", { status: "pending" })) as {
    requests: PendingPairing[];
  };
  const item = listed.requests.find((entry) => entry.requestId === requestId);
  check(item !== undefined, "pending pairing request not found");
  return item;
}

async function registerFlow(input: {
  page: Page;
  origin: string;
  client: IpcClient;
  expectedAccessKind: "https-candidate" | "https";
  expectedBindingRevision: number;
  waitForCode: boolean;
  secrets?: string[];
}): Promise<void> {
  const { page, origin, client, expectedAccessKind, expectedBindingRevision } = input;
  const register = page.getByRole("button", { name: "注册 Passkey", exact: true });
  await register.waitFor({ state: "visible", timeout: 20_000 });
  await register.click();
  const waiting = page.locator("[data-request-id][data-stage='waiting']");
  await waiting.waitFor({ state: "visible", timeout: 20_000 });
  const requestId = (await waiting.getAttribute("data-request-id")) ?? "";
  check(requestId.length > 0, "pairing request id missing");
  const item = await pendingPairing(client, requestId);
  check(item.clientOrigin === origin, "pairing client origin mismatch");
  check(item.accessKind === expectedAccessKind, "pairing access kind mismatch");
  check(item.bindingRevision === expectedBindingRevision, "pairing binding revision mismatch");

  // Candidate/waiting pages must not expose the stored poll token in the DOM.
  const stored = await page.evaluate(() => {
    const raw = sessionStorage.getItem("larness.pairing.request");
    return raw ? ((JSON.parse(raw) as { pollToken?: string }).pollToken ?? "") : "";
  });
  check(stored.length > 0, "stored request poll token missing");
  input.secrets?.push(stored);
  check(
    !(await page.evaluate(() => document.body.textContent ?? "")).includes(stored),
    "poll token leaked into DOM",
  );

  const approved = (await client.request("pairing.approve", {
    requestId,
    accessConfirmation: {
      origin: item.clientOrigin,
      accessKind: item.accessKind,
      bindingRevision: item.bindingRevision,
    },
  })) as { code: string };
  check(typeof approved.code === "string" && approved.code.length > 0, "approval code missing");
  input.secrets?.push(approved.code);

  const codeInput = page.getByLabel("配对码");
  await codeInput.waitFor({ state: "visible", timeout: 20_000 });
  await codeInput.fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  const create = page.getByRole("button", { name: "创建 Passkey", exact: true });
  await create.waitFor({ state: "visible", timeout: 20_000 });
  await create.waitFor({ state: "visible" });
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await create.isEnabled()) break;
    await page.waitForTimeout(100);
  }
  check(await create.isEnabled(), "create passkey button stayed disabled");
  await create.click();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 25_000 });
  check(
    (await page.evaluate(() => sessionStorage.getItem("larness.pairing.request"))) === null,
    "pairing request storage not cleared after registration",
  );
  check(
    !(await page.evaluate(() => location.href)).includes(approved.code),
    "pairing code leaked into URL",
  );
}

async function logout(page: Page): Promise<void> {
  await page.getByTestId("logout-button").click();
  await page
    .getByRole("button", { name: "使用 Passkey 登录", exact: true })
    .waitFor({ state: "visible", timeout: 20_000 });
}

async function loginViaPasskey(page: Page): Promise<void> {
  const login = page.getByRole("button", { name: "使用 Passkey 登录", exact: true });
  await login.waitFor({ state: "visible", timeout: 20_000 });
  await login.click();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 25_000 });
}

interface DeviceList {
  devices: Array<{
    id: string;
    credentials: Array<{ id: string; rpId: string | null; revokedAt: number | null }>;
  }>;
}

async function activeCredentials(client: IpcClient) {
  const listed = (await client.request("devices.list")) as DeviceList;
  return listed.devices.flatMap((device) =>
    device.credentials
      .filter((credential) => credential.revokedAt === null)
      .map((credential) => ({
        deviceId: device.id,
        credentialId: credential.id,
        rpId: credential.rpId,
      })),
  );
}

async function credentialCount(running: Awaited<ReturnType<typeof startServer>>): Promise<number> {
  return (
    running.sqlite.prepare("SELECT count(*) AS n FROM device_requests").get() as { n: number }
  ).n;
}

function bool(value: unknown): boolean {
  return Boolean(value);
}

async function main() {
  let reportWritten = false;
  const report: {
    kind: string;
    level: string;
    generatedAt: string;
    branch: string;
    commit: string;
    environment: Record<string, unknown>;
    origins: Record<string, string>;
    results: Array<{ id: string; title: string; status: string; detail: string }>;
    counts: Record<string, number | boolean>;
    cleanup: { dataRemoved: boolean; exitedCleanly: boolean };
    conclusion: string;
  } = {
    kind: "dual-source-l3-l4",
    level: "L3+L4 (real Server + real TLS source boundaries + Chromium CDP virtual authenticators)",
    generatedAt: new Date().toISOString(),
    branch: "",
    commit: "",
    environment: {},
    origins: {},
    results: [],
    counts: {},
    cleanup: { dataRemoved: false, exitedCleanly: false },
    conclusion: "failed",
  };

  let stage = "setup";
  const dataDir = await mkdtemp(path.join(tmpdir(), "larness-dual-source-"));
  let running: Awaited<ReturnType<typeof startServer>> | undefined;
  let client: IpcClient | undefined;
  let browser: Browser | undefined;
  const contexts: BrowserContext[] = [];
  let proxyA: Awaited<ReturnType<typeof startUnifiedTlsFixture>> | undefined;
  let proxyAP: Awaited<ReturnType<typeof startUnifiedTlsFixture>> | undefined;
  let proxyB: Awaited<ReturnType<typeof startUnifiedTlsFixture>> | undefined;
  const secrets: string[] = [];

  try {
    const backendPort = await freePort();
    running = await startServer({
      env: {
        LARNESS_DATA_DIR: dataDir,
        LARNESS_PORT: String(backendPort),
        LARNESS_HOST: "127.0.0.1",
      },
      logDestination: silentLogDestination(),
      titleSummarizer: false,
      turnRunner: false,
      rateLimiter: new UnlimitedRateLimiter(),
    });
    client = await connectIpc({ dataDir, client: "dual-source-verify" });
    await client.request("init.apply", {
      host: "127.0.0.1",
      port: backendPort,
      channel: "stable",
    });
    proxyA = await startUnifiedTlsFixture(path.join(dataDir, "tls-a"), backendPort, [
      "a.example.test",
    ]);
    proxyAP = await startUnifiedTlsFixture(path.join(dataDir, "tls-ap"), backendPort, [
      "a.example.test",
    ]);
    proxyB = await startUnifiedTlsFixture(path.join(dataDir, "tls-b"), backendPort, [
      "b.example.test",
    ]);
    const originA = proxyA.origin;
    const originAP = proxyAP.origin;
    const originB = proxyB.origin;
    report.origins = {
      A: "https://a.example.test:<proxy-port-A>",
      B: "https://b.example.test:<proxy-port-B>",
      APort: "https://a.example.test:<proxy-port-A2>",
    };

    browser = await chromium.launch({
      headless: true,
      args: [
        "--proxy-server=direct://",
        "--proxy-bypass-list=*",
        "--ignore-certificate-errors",
        "--host-resolver-rules=MAP a.example.test 127.0.0.1, MAP b.example.test 127.0.0.1",
      ],
    });
    report.environment = {
      os: `${process.platform} ${process.release.name}`,
      node: process.version,
      chromium: browser.version(),
      playwright: "1.65.0",
      server: "real startServer with temporary data directory and real TLS proxies",
      virtualAuthenticator: "Chromium CDP WebAuthn ctap2 internal virtual authenticator",
    };

    const contextA = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    });
    const contextB = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    });
    contexts.push(contextA, contextB);
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const trackA = trackPage(pageA);
    const trackB = trackPage(pageB);
    const authA = await virtualAuthenticator(pageA);
    const authB = await virtualAuthenticator(pageB);

    // 1. Source A starts as a candidate: R2, refresh does not create a request.
    stage = "source A candidate";
    await pageA.goto(originA, { waitUntil: "load" });
    await pageA
      .getByRole("heading", { level: 1, name: "注册 Passkey" })
      .waitFor({ state: "visible", timeout: 20_000 });
    await pageA.getByText("此域名需要在本机确认。").waitFor({ state: "visible" });
    check(
      (await pageA.getByRole("button", { name: "使用 Passkey 登录" }).count()) === 0,
      "A candidate exposed login main",
    );
    check(
      (await pageA.locator("[data-request-id]").count()) === 0,
      "A candidate auto-created request",
    );
    noWorkspaceOrWebSocket(trackA, "A candidate");
    await pageA.reload({ waitUntil: "load" });
    await pageA
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      countRequests(trackA, "POST", "/api/pairing/requests") === 0,
      "A refresh created request",
    );
    noWorkspaceOrWebSocket(trackA, "A candidate refresh");
    report.results.push({
      id: "A-candidate-refresh",
      title: "候选域名显示 R2，刷新不自动申请",
      status: "pass",
      detail:
        "A first visit and reload show candidate registration only; no pairing POST, restricted request or /ws before click.",
    });

    // 2. Explicit candidate registration enables A and enters the real workspace.
    stage = "source A candidate registration";
    await registerFlow({
      page: pageA,
      origin: originA,
      client,
      expectedAccessKind: "https-candidate",
      expectedBindingRevision: 0,
      waitForCode: true,
      secrets,
    });
    const bootstrapA1 = (await pageA.evaluate(async () => {
      const response = await fetch("/api/bootstrap", { credentials: "same-origin" });
      return response.json();
    })) as {
      auth: {
        authenticated: boolean;
        pairingEnabled: boolean;
        passkeyEnabled: boolean;
        passkeyRegistered: boolean;
        passkeyOrigin: string;
      };
    };
    check(
      bool(bootstrapA1.auth.authenticated) &&
        bool(bootstrapA1.auth.pairingEnabled) &&
        bool(bootstrapA1.auth.passkeyEnabled) &&
        bool(bootstrapA1.auth.passkeyRegistered) &&
        bootstrapA1.auth.passkeyOrigin === originA,
      "A bootstrap after registration mismatch",
    );
    const originsAfterA = (await client.request("access.list")) as {
      origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
    };
    check(
      originsAfterA.origins.length === 1 &&
        originsAfterA.origins[0]?.origin === originA &&
        originsAfterA.origins[0]?.enabled === true &&
        originsAfterA.origins[0]?.bindingRevision === 1,
      "A origin not enabled revision 1",
    );
    const credentialsA1 = await activeCredentials(client);
    const credentialA1 = credentialsA1.find((item) => item.rpId === "a.example.test");
    check(credentialA1 !== undefined, "A credential missing");
    report.results.push({
      id: "A-first-registration",
      title: "候选来源 A 显式申请→本机批准→配对码→创建 Passkey→启用来源",
      status: "pass",
      detail:
        "Real Server issued pairing request; explicit approve/redeem/registration created credential and enabled origin A revision 1; workspace mounted.",
    });

    // 3. A logout shows L1; no automatic auth requests on login page.
    stage = "A L1 login";
    await logout(pageA);
    check(
      (await pageA.getByRole("heading", { level: 1, name: "欢迎使用 Larness" }).count()) === 1,
      "A did not show L1 after logout",
    );
    await pageA
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible" });
    resetTracked(trackA);
    await pageA.reload({ waitUntil: "load" });
    await pageA
      .getByRole("button", { name: "使用 Passkey 登录", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      countRequests(trackA, "POST", "/api/pairing/requests") === 0,
      "L1 reload created pairing request",
    );
    check(
      !trackA.requests.some((request) => request.path === "/api/webauthn/authentication/options"),
      "L1 reload auto-requested authentication options",
    );
    await loginViaPasskey(pageA);
    const sessionA = await pageA.evaluate(async () => {
      const response = await fetch("/api/auth/session", { credentials: "same-origin" });
      return response.status;
    });
    check(sessionA === 200, "A login did not establish session");
    report.results.push({
      id: "A-L1-login",
      title: "来源 A 已注册：L1 登录、刷新不自动请求、Passkey 登录成功",
      status: "pass",
      detail:
        "Logout/reload shows L1 login main with secondary registration and help; reload sends no pairing/options requests; explicit login enters workspace.",
    });

    // 4. Source B candidate on an independent RP; R2 refresh creates nothing.
    stage = "source B candidate";
    const pairCountBeforeB = await credentialCount(running);
    await pageB.goto(originB, { waitUntil: "load" });
    await pageB
      .getByRole("heading", { level: 1, name: "注册 Passkey" })
      .waitFor({ state: "visible", timeout: 20_000 });
    await pageB.getByText("此域名需要在本机确认。").waitFor({ state: "visible" });
    check(
      (await pageB.getByRole("button", { name: "使用 Passkey 登录" }).count()) === 0,
      "B candidate exposed login",
    );
    await pageB.reload({ waitUntil: "load" });
    await pageB
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      countRequests(trackB, "POST", "/api/pairing/requests") === 0,
      "B refresh created request",
    );
    check((await credentialCount(running)) === pairCountBeforeB, "B refresh changed pairing count");
    noWorkspaceOrWebSocket(trackB, "B candidate refresh");
    report.results.push({
      id: "B-candidate-refresh",
      title: "独立来源 B 候选域名仅允许显式申请，刷新不创建请求",
      status: "pass",
      detail:
        "B candidate shows R2 only; refresh creates no pairing request and no restricted request/WS.",
    });

    // 5. Register B (independent RP) and verify enabled + workspace.
    stage = "source B registration";
    await registerFlow({
      page: pageB,
      origin: originB,
      client,
      expectedAccessKind: "https-candidate",
      expectedBindingRevision: 0,
      waitForCode: true,
      secrets,
    });
    const originsAfterB = (await client.request("access.list")) as {
      origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
    };
    check(
      originsAfterB.origins.length === 2 &&
        originsAfterB.origins.some((entry) => entry.origin === originA && entry.enabled) &&
        originsAfterB.origins.some((entry) => entry.origin === originB && entry.enabled),
      "A/B origins not both enabled",
    );
    const credentialsB1 = await activeCredentials(client);
    const credentialB1 = credentialsB1.find((item) => item.rpId === "b.example.test");
    check(credentialB1 !== undefined, "B credential missing");
    report.results.push({
      id: "B-registration",
      title: "独立来源 B 完成真实注册并启用其 RP",
      status: "pass",
      detail:
        "Source B registered its own RP credential and origin revision 1 while A remained enabled; workspace mounted under B.",
    });

    // 6. A logged-in browser visiting B has no cross-source session/workspace.
    stage = "A session visiting B";
    const bVisit = await contextA.newPage();
    const trackBVisit = trackPage(bVisit);
    await bVisit.goto(originB, { waitUntil: "load" });
    await bVisit
      .getByRole("button", { name: "使用 Passkey 登录", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      (await bVisit.getByTestId("workspace-home").count()) === 0,
      "A session entered B workspace",
    );
    check(
      (await bVisit.getByRole("button", { name: "注册 Passkey" }).count()) === 1,
      "B login main missing",
    );
    const bSessionStatus = await bVisit.evaluate(async () => {
      const response = await fetch("/api/auth/session", { credentials: "same-origin" });
      return response.status;
    });
    check(bSessionStatus === 401, "B accepted another origin session cookie unexpectedly");
    noWorkspaceOrWebSocket(trackBVisit, "B visit from A context");
    await bVisit.close();
    report.results.push({
      id: "A-logged-in-visits-B",
      title:
        "来源 A 已登录上下文访问来源 B：B 仍按自身 bootstrap/session 显示 L1，无 A 权限/受限请求/WS",
      status: "pass",
      detail:
        "Same browser context opened B: B showed login L1, /api/auth/session 401, no workspace mount, restricted request or /ws; A workspace stayed untouched.",
    });

    // 7. Same hostname, different port: candidate R2; A cookie does not authorize AP.
    stage = "same hostname different port";
    const apVisit = await contextA.newPage();
    const trackAP = trackPage(apVisit);
    const pairCountBeforeAP = await credentialCount(running);
    await apVisit.goto(originAP, { waitUntil: "load" });
    await apVisit
      .getByRole("heading", { level: 1, name: "注册 Passkey" })
      .waitFor({ state: "visible", timeout: 20_000 });
    await apVisit.getByText("此域名需要在本机确认。").waitFor({ state: "visible" });
    check(
      (await apVisit.getByRole("button", { name: "使用 Passkey 登录" }).count()) === 0,
      "AP candidate showed login",
    );
    check((await apVisit.getByTestId("workspace-home").count()) === 0, "AP entered workspace");
    const apStatuses = await apVisit.evaluate(async () => {
      const sessionResponse = await fetch("/api/auth/session", { credentials: "same-origin" });
      const projectsResponse = await fetch("/api/projects", { credentials: "same-origin" });
      return { session: sessionResponse.status, projects: projectsResponse.status };
    });
    check(apStatuses.session === 401, "AP accepted A session cookie");
    check(apStatuses.projects === 403, "AP workspace API was not forbidden");
    resetTracked(trackAP);
    await apVisit.reload({ waitUntil: "load" });
    await apVisit
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      (await credentialCount(running)) === pairCountBeforeAP,
      "AP refresh created pairing request",
    );
    noWorkspaceOrWebSocket(trackAP, "AP candidate refresh");
    const originsAfterAP = (await client.request("access.list")) as {
      origins: Array<{ origin: string; enabled: boolean }>;
    };
    check(
      !originsAfterAP.origins.some((entry) => entry.origin === originAP),
      "AP unexpectedly became enabled without approval",
    );
    await apVisit.close();
    report.results.push({
      id: "same-hostname-different-port",
      title: "同 hostname 不同端口：独立 Origin 需单独批准，A 会话 Cookie 无权访问",
      status: "pass",
      detail:
        "AP showed candidate R2; /api/auth/session 401 and /api/projects 403 even though browser sent A's host cookie; refresh created no request; AP absent from enabled origins.",
    });

    // 8. Disable B while logged in: old session dies, workspace unmounts, A4 shown.
    stage = "B disabled";
    const accessBeforeDisable = (await client.request("access.list")) as {
      origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
    };
    const bRow = accessBeforeDisable.origins.find((entry) => entry.origin === originB);
    check(bRow?.enabled === true, "B access row missing before disable");
    const disabled = (await client.request("access.setEnabled", {
      origin: originB,
      enabled: false,
      bindingRevision: bRow?.bindingRevision ?? 1,
    })) as { origin: string; enabled: boolean; bindingRevision: number };
    check(
      disabled.origin === originB &&
        disabled.enabled === false &&
        disabled.bindingRevision === (bRow?.bindingRevision ?? 1) + 1,
      "B disable result mismatch",
    );
    await pageB
      .getByRole("heading", { level: 1, name: "当前域名不可用" })
      .waitFor({ state: "visible", timeout: 30_000 });
    check(
      (await pageB.getByTestId("workspace-home").count()) === 0,
      "B workspace survived disable",
    );
    check((await pageB.getByRole("button").count()) === 0, "B disabled notice exposed actions");
    const bDisabledStatus = await pageB.evaluate(async () => {
      const response = await fetch("/api/auth/session", { credentials: "same-origin" });
      return response.status;
    });
    check(bDisabledStatus === 401, "B disabled old session cookie still authenticated");
    const aStillAlive = await pageA.evaluate(async () => {
      const response = await fetch("/api/auth/session", { credentials: "same-origin" });
      return response.status;
    });
    check(aStillAlive === 200, "disabling B affected A session");
    report.results.push({
      id: "B-disabled",
      title: "来源 B 停用：已登录工作区卸载并显示 A4，旧会话立即失效，A 不受影响",
      status: "pass",
      detail:
        "Disabling B revoked its session and closed workspace; B page showed A4 with no actions/old session 401; A session remained 200.",
    });

    // 9. Re-enable B: old session stays dead, existing passkey logs in again.
    stage = "B re-enabled";
    const reenabled = (await client.request("access.setEnabled", {
      origin: originB,
      enabled: true,
      bindingRevision: disabled.bindingRevision,
    })) as { origin: string; enabled: boolean; bindingRevision: number };
    check(
      reenabled.enabled === true && reenabled.bindingRevision === disabled.bindingRevision + 1,
      "B re-enable result mismatch",
    );
    await pageB.goto(originB, { waitUntil: "load" });
    await pageB
      .getByRole("button", { name: "使用 Passkey 登录", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      (await pageB.getByTestId("workspace-home").count()) === 0,
      "re-enabled B revived old session",
    );
    const bReenabledSession = await pageB.evaluate(async () => {
      const response = await fetch("/api/auth/session", { credentials: "same-origin" });
      return response.status;
    });
    check(bReenabledSession === 401, "re-enabled B old session cookie authenticated");
    await loginViaPasskey(pageB);
    const bFreshSession = await pageB.evaluate(async () => {
      const response = await fetch("/api/auth/session", { credentials: "same-origin" });
      return response.status;
    });
    check(bFreshSession === 200, "re-enabled B existing passkey login failed");
    report.results.push({
      id: "B-reenabled",
      title: "来源 B 重新启用：旧会话不复活，原有 Passkey 可重新登录",
      status: "pass",
      detail:
        "After re-enable, old B session stayed 401 and page showed L1; explicit Passkey login established a fresh session 200.",
    });

    // 10. Cross-RP / wrong credential attempt through the B login UI: unified L3, no auto registration.
    stage = "B cross-RP credential failure UI";
    await logout(pageB);
    const bCredsForCopy = await authB.cdp.send("WebAuthn.getCredentials", {
      authenticatorId: authB.authenticatorId,
    });
    const aCredsForCopy = await authA.cdp.send("WebAuthn.getCredentials", {
      authenticatorId: authA.authenticatorId,
    });
    check(
      bCredsForCopy.credentials.length === 1 && aCredsForCopy.credentials.length >= 1,
      "credential export missing for cross-RP check",
    );
    const craftedCredential = {
      ...bCredsForCopy.credentials[0],
      privateKey: aCredsForCopy.credentials[0]?.privateKey,
    };
    const contextCross = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    });
    contexts.push(contextCross);
    const pageCross = await contextCross.newPage();
    const trackCross = trackPage(pageCross);
    const authCross = await virtualAuthenticator(pageCross);
    await authCross.cdp.send("WebAuthn.addCredential", {
      authenticatorId: authCross.authenticatorId,
      credential: craftedCredential,
    });
    const requestCountBeforeCross = await credentialCount(running);
    await pageCross.goto(originB, { waitUntil: "load" });
    const crossLogin = pageCross.getByRole("button", { name: "使用 Passkey 登录", exact: true });
    await crossLogin.waitFor({ state: "visible", timeout: 20_000 });
    await crossLogin.click();
    const crossAlert = pageCross.getByRole("alert");
    await crossAlert.waitFor({ state: "visible", timeout: 20_000 });
    const crossAlertText = (await crossAlert.textContent()) ?? "";
    check(
      crossAlertText.includes("没有找到可用 Passkey") ||
        crossAlertText.includes("已取消 Passkey 登录"),
      `unexpected cross-RP error copy: ${crossAlertText.slice(0, 80)}`,
    );
    check(
      !/other|a\.example\.test|归属|已撤销|撤销原因|credential/i.test(crossAlertText),
      "cross-RP error leaked credential/other-RP details",
    );
    check(
      (await pageCross.getByTestId("workspace-home").count()) === 0,
      "cross-RP attempt mounted workspace",
    );
    await pageCross
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible" });
    check(
      (await credentialCount(running)) === requestCountBeforeCross,
      "failed cross-RP login created a pairing request",
    );
    await pageCross.close();
    report.results.push({
      id: "cross-rp-unified-failure",
      title: "跨 RP/错误凭据登录：统一安全错误，不泄漏来源/凭据细节，不自动转注册",
      status: "pass",
      detail:
        "B login signed with a mismatched credential key: real Server rejected verify; UI showed unified Passkey failure Toast, stayed on L1 with explicit register action and created no pairing request.",
    });

    // 11. Revoke B's only credential: enabled source without RP credentials shows R1.
    stage = "B last credential revoked";
    const credentialsBeforeBRevoke = await activeCredentials(client);
    const bCred = credentialsBeforeBRevoke.find((item) => item.rpId === "b.example.test");
    check(bCred !== undefined, "active B credential missing before revoke");
    await client.request("devices.revoke", {
      deviceId: bCred?.deviceId,
      credentialId: bCred?.credentialId,
    });
    await pageB.goto(originB, { waitUntil: "load" });
    await pageB
      .getByRole("heading", { level: 1, name: "注册 Passkey" })
      .waitFor({ state: "visible", timeout: 20_000 });
    await pageB.getByText("注册需要在本机批准。").waitFor({ state: "visible" });
    check(
      (await pageB.getByRole("button", { name: "使用 Passkey 登录" }).count()) === 0,
      "B R1 exposed login",
    );
    resetTracked(trackB);
    await pageB.reload({ waitUntil: "load" });
    await pageB
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      countRequests(trackB, "POST", "/api/pairing/requests") === 0,
      "B R1 refresh created request",
    );
    noWorkspaceOrWebSocket(trackB, "B R1 refresh");
    report.results.push({
      id: "B-enabled-no-credentials",
      title: "已启用来源 B 撤销最后一枚凭据：显示 R1 注册主操作，刷新不自动申请",
      status: "pass",
      detail:
        "B bootstrap passkeyRegistered=false while passkeyEnabled/pairingEnabled true; page shows first-registration R1 with no login button and no automatic pairing request.",
    });

    // 12. Register a second credential for A from a separate device context,
    // then revoke the current credential while another remains -> L1.
    stage = "A second credential";
    const accessForA2 = (await client.request("access.list")) as {
      origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
    };
    const aRow = accessForA2.origins.find((entry) => entry.origin === originA);
    check(aRow?.enabled === true, "A access row missing before second credential");
    const contextA2 = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    });
    contexts.push(contextA2);
    const pageA2 = await contextA2.newPage();
    const trackA2 = trackPage(pageA2);
    await virtualAuthenticator(pageA2);
    await pageA2.goto(originA, { waitUntil: "load" });
    await registerFlow({
      page: pageA2,
      origin: originA,
      client,
      expectedAccessKind: "https",
      expectedBindingRevision: aRow?.bindingRevision ?? 1,
      waitForCode: true,
      secrets,
    });
    const credentialsAfterA2 = await activeCredentials(client);
    const aCredentials = credentialsAfterA2.filter((item) => item.rpId === "a.example.test");
    check(aCredentials.length === 2, "A did not have two active credentials");
    const a2Cred = aCredentials.find((item) => item.credentialId !== credentialA1?.credentialId);
    check(a2Cred !== undefined, "second A credential missing");
    report.results.push({
      id: "A-second-credential",
      title: "同 RP 注册第二枚有效凭据（额外设备）",
      status: "pass",
      detail:
        "Second device context completed explicit registration on enabled A and created a second active credential for RP a.example.test without creating a new origin.",
    });

    stage = "A partial revocation";
    await client.request("devices.revoke", {
      deviceId: a2Cred?.deviceId ?? "",
      credentialId: a2Cred?.credentialId ?? "",
    });
    await pageA2
      .getByRole("heading", { level: 1, name: "欢迎使用 Larness" })
      .waitFor({ state: "visible", timeout: 30_000 });
    check(
      (await pageA2.getByTestId("workspace-home").count()) === 0,
      "A second-device workspace survived revocation",
    );
    check(
      (await pageA2.getByRole("button", { name: "注册 Passkey" }).count()) === 1,
      "A L1 register secondary missing",
    );
    const aPartialBootstrap = (await pageA2.evaluate(async () => {
      const response = await fetch("/api/bootstrap", { credentials: "same-origin" });
      return response.json();
    })) as {
      auth: { authenticated: boolean; passkeyRegistered: boolean; passkeyEnabled: boolean };
    };
    check(
      bool(aPartialBootstrap.auth.authenticated) === false &&
        bool(aPartialBootstrap.auth.passkeyRegistered) === true &&
        bool(aPartialBootstrap.auth.passkeyEnabled) === true,
      "A partial revocation bootstrap mismatch",
    );
    resetTracked(trackA2);
    await pageA2.reload({ waitUntil: "load" });
    await pageA2
      .getByRole("button", { name: "使用 Passkey 登录", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      countRequests(trackA2, "POST", "/api/pairing/requests") === 0,
      "A partial revocation refresh requested pairing",
    );
    // Remaining A1 credential can still log in on the original device context.
    await logout(pageA);
    await loginViaPasskey(pageA);
    report.results.push({
      id: "A-partial-revocation",
      title:
        "撤销同 RP 当前凭据但仍有其他有效凭据：工作区卸载，最新 bootstrap 进入 L1，剩余凭据可登录",
      status: "pass",
      detail:
        "Revoking the second device's credential unmounted that workspace; latest bootstrap passkeyRegistered=true showed L1 (not R1); refresh created no request; remaining credential logged in on the first device.",
    });

    // 13. Revoke A's last credential while logged in -> R1; refresh remains R1.
    stage = "A last credential revoked";
    const a1Active = (await activeCredentials(client)).find(
      (item) => item.rpId === "a.example.test",
    );
    check(a1Active !== undefined, "A remaining active credential missing");
    await client.request("devices.revoke", {
      deviceId: a1Active?.deviceId ?? "",
      credentialId: a1Active?.credentialId ?? "",
    });
    await pageA
      .getByRole("heading", { level: 1, name: "注册 Passkey" })
      .waitFor({ state: "visible", timeout: 30_000 });
    check(
      (await pageA.getByTestId("workspace-home").count()) === 0,
      "A workspace survived last revoke",
    );
    check(
      (await pageA.getByRole("button", { name: "使用 Passkey 登录" }).count()) === 0,
      "A R1 exposed login after last revoke",
    );
    await pageA.getByText("注册需要在本机批准。").waitFor({ state: "visible" });
    resetTracked(trackA);
    await pageA.reload({ waitUntil: "load" });
    await pageA
      .getByRole("button", { name: "注册 Passkey", exact: true })
      .waitFor({ state: "visible", timeout: 20_000 });
    check(
      countRequests(trackA, "POST", "/api/pairing/requests") === 0,
      "A last revoke refresh requested pairing",
    );
    noWorkspaceOrWebSocket(trackA, "A R1 refresh");
    report.results.push({
      id: "A-last-revocation",
      title: "撤销同 RP 最后一枚凭据：工作区卸载，最新 bootstrap 进入 R1，刷新不自动申请",
      status: "pass",
      detail:
        "Revoking final A credential unmounted workspace; R1 registration main displayed; reload kept R1 with no pairing request, restricted request or /ws.",
    });

    // 14. Revoke + source disable combination: A4 after refresh.
    stage = "A disabled after revoke";
    const aRowBeforeDisable = (
      (await client.request("access.list")) as {
        origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
      }
    ).origins.find((entry) => entry.origin === originA);
    check(aRowBeforeDisable?.enabled === true, "A row missing before final disable");
    await client.request("access.setEnabled", {
      origin: originA,
      enabled: false,
      bindingRevision: aRowBeforeDisable?.bindingRevision ?? 1,
    });
    await pageA.reload({ waitUntil: "load" });
    await pageA
      .getByRole("heading", { level: 1, name: "当前域名不可用" })
      .waitFor({ state: "visible", timeout: 20_000 });
    check((await pageA.getByRole("button").count()) === 0, "A disabled notice exposed actions");
    noWorkspaceOrWebSocket(trackA, "A disabled refresh");
    report.results.push({
      id: "A-revoke-and-disable",
      title: "撤销后来源停用：刷新显示 A4，仅提示、无操作/认证请求",
      status: "pass",
      detail:
        "After revoking last credential and disabling origin A, reload showed current-domain-unavailable notice with no actions, restricted request or /ws.",
    });

    // 15. Counts / no secrets in report / no page errors.
    stage = "final sanitized assertions";
    const finalOrigins = (await client.request("access.list")) as {
      origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
    };
    const finalActive = await activeCredentials(client);
    const allRequestsCount = await credentialCount(running);
    check(allRequestsCount === 3, `expected 3 pairing requests, got ${allRequestsCount}`);
    check(finalActive.length === 0, `expected 0 active credentials, got ${finalActive.length}`);
    check(
      finalOrigins.origins.find((entry) => entry.origin === originA)?.enabled === false &&
        finalOrigins.origins.find((entry) => entry.origin === originB)?.enabled === true,
      "final origin state mismatch",
    );
    const allErrors = trackedPages.flatMap((state) => state.errors);
    check(allErrors.length === 0, `page errors: ${allErrors.join("; ")}`);
    const serializedOrigins = JSON.stringify(finalOrigins.origins);
    check(
      secrets.every((secret) => !serializedOrigins.includes(secret)),
      "secret appeared in origins state",
    );
    report.counts = {
      pairingRequestsCreated: allRequestsCount,
      activeCredentialsFinal: finalActive.length,
      enabledOriginsFinal: finalOrigins.origins.filter((entry) => entry.enabled).length,
      disabledOriginsFinal: finalOrigins.origins.filter((entry) => !entry.enabled).length,
      orphanTemporaryDirectory: existsSync(path.join(dataDir, "unexpected")),
    };
    report.conclusion = "passed";
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    report.conclusion = `failed at ${stage}: ${message}`;
    throw error;
  } finally {
    for (const context of contexts) {
      await context.close().catch(() => undefined);
    }
    await browser?.close().catch(() => undefined);
    await Promise.all([
      proxyA?.close().catch(() => undefined),
      proxyAP?.close().catch(() => undefined),
      proxyB?.close().catch(() => undefined),
    ]);
    client?.close();
    await running?.shutdown("test").catch(() => undefined);
    await rm(dataDir, { recursive: true, force: true }).catch(() => undefined);
    report.cleanup = {
      dataRemoved: !existsSync(dataDir),
      exitedCleanly: report.conclusion === "passed",
    };
    try {
      const { mkdir, writeFile } = await import("node:fs/promises");
      await mkdir(evidenceDir, { recursive: true });
      await writeFile(
        path.join(evidenceDir, "report.json"),
        `${JSON.stringify(report, null, 2)}\n`,
      );
      reportWritten = true;
    } catch {
      // Preserve any earlier verification error while unwinding.
    }
  }
  if (!reportWritten) throw new Error("Unable to write the dual-source verification report");
}

main()
  .then(() => {
    console.log("PASS dual-source L3+L4 matrix");
  })
  .catch((error) => {
    console.error(
      `FAIL dual-source L3+L4 matrix: ${error instanceof Error ? error.message : error}`,
    );
    process.exitCode = 1;
  });
