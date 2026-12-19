#!/usr/bin/env node
// Isolated real Caddy + Linux backend verification for 152.
// Requires: Docker daemon running, built repo (`pnpm build`), Node 22/24, openssl, Playwright Chromium.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const repo = fileURLToPath(new URL("../", import.meta.url));
const suffix = randomUUID().slice(0, 8);
const imageName = `larness-prx3-${suffix}:latest`;
const backendName = `larness-prx3-${suffix}-backend`;
const caddyName = `larness-prx3-${suffix}-caddy`;
const backendNetwork = `larness-prx3-${suffix}-backend-net`;
const edgeNetwork = `larness-prx3-${suffix}-edge-net`;
const nodeImage = "node:24-bookworm";
const caddyImage = "caddy:2.11.9";
const originHost = "agent.example.test";
const hiddenValues = new Set();
const ipcScript = `
const fs = require("node:fs");
const net = require("node:net");
const dataDir = process.env.LARNESS_DATA_DIR;
const token = fs.readFileSync(dataDir + "/ipc/token", "utf8").trim();
const method = process.env.IPC_METHOD;
const params = JSON.parse(process.env.IPC_PARAMS || "{}");
const socket = net.connect(dataDir + "/ipc/larness.sock");
let buffer = "";
let stage = "hello";
const send = (id, m, p) => socket.write(JSON.stringify({ id, method: m, params: p }) + "\\n");
socket.setEncoding("utf8");
socket.on("connect", () => send("1", "hello", { token, client: "caddy-verifier", pid: process.pid }));
socket.on("data", (chunk) => {
  buffer += chunk;
  let newline = buffer.indexOf("\\n");
  while (newline >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    newline = buffer.indexOf("\\n");
    if (!line) continue;
    let message;
    try { message = JSON.parse(line); } catch { continue; }
    if (!("id" in message)) continue;
    if (stage === "hello" && message.id === "1") {
      if (!message.ok) {
        process.stdout.write(JSON.stringify(message) + "\\n");
        socket.destroy();
        return;
      }
      stage = "request";
      send("2", method, params);
    } else if (stage === "request" && message.id === "2") {
      process.stdout.write(JSON.stringify(message) + "\\n");
      socket.end();
    }
  }
});
socket.on("error", (error) => {
  process.stderr.write(String(error.message));
  process.exitCode = 1;
});
setTimeout(() => {
  process.stderr.write("IPC timeout");
  process.exit(1);
}, 12000).unref();
`;
let tempDir = "";
let browser;
let createdContainers = [];
let createdNetworks = [];
let createdImage = false;
let caddyPort = 3210;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    timeout: options.timeout ?? 120_000,
    input: options.input,
    env: { ...process.env, DOCKER_CLI_HINTS: "false", ...(options.env ?? {}) },
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = `${result.stderr ?? ""}\n${result.stdout ?? ""}`.trim().slice(-1200);
    throw new Error(`${command} ${args.slice(0, 3).join(" ")} exited ${result.status}: ${detail}`);
  }
  return result.stdout ?? "";
}

function docker(...args) {
  return run("docker", args);
}

function dockerStatus(...args) {
  return spawnSync("docker", args, { encoding: "utf8", stdio: "ignore" }).status ?? 1;
}

function ipcRequest(method, params = {}) {
  const result = spawnSync(
    "docker",
    [
      "exec",
      "-e",
      "LARNESS_DATA_DIR=/data",
      "-e",
      `IPC_METHOD=${method}`,
      "-e",
      `IPC_PARAMS=${JSON.stringify(params)}`,
      backendName,
      "node",
      "-e",
      ipcScript,
    ],
    { encoding: "utf8", timeout: 20_000, maxBuffer: 8 * 1024 * 1024 },
  );
  if (result.error) throw result.error;
  const line = (result.stdout ?? "")
    .trim()
    .split("\n")
    .filter((item) => item.trim().length > 0)
    .at(-1);
  if (line === undefined) {
    throw new Error(`IPC ${method} returned no response (${result.status})`);
  }
  const response = JSON.parse(line);
  if (!response.ok) {
    throw new Error(`IPC ${method} rejected: ${response.error?.code ?? "INTERNAL"}`);
  }
  return response.result;
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(checkFn, label, timeoutMs = 30_000, intervalMs = 200) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      if (await checkFn()) return;
    } catch {}
    if (Date.now() >= deadline) throw new Error(`timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("failed to allocate local port"));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

function probeHttps(port, hostname) {
  return import("node:https").then(
    (https) =>
      new Promise((resolve) => {
        const request = https.request(
          {
            hostname: "127.0.0.1",
            port,
            path: "/api/health",
            method: "GET",
            servername: hostname,
            rejectUnauthorized: false,
            headers: { host: `${hostname}:${port}` },
            timeout: 1_500,
          },
          (response) => {
            response.resume();
            resolve(response.statusCode === 200);
          },
        );
        request.on("timeout", () => {
          request.destroy();
          resolve(false);
        });
        request.on("error", () => resolve(false));
        request.end();
      }),
  );
}

function hexIpv4(hex) {
  const bytes = [];
  for (let index = 6; index >= 0; index -= 2) {
    bytes.push(Number.parseInt(hex.slice(index, index + 2), 16));
  }
  return bytes.join(".");
}

function isLoopbackIpv4(address) {
  return address.startsWith("127.");
}

function backendSocketEvidence(caddyIp) {
  const content = docker("exec", backendName, "cat", "/proc/net/tcp");
  for (const line of content.split("\n").slice(1)) {
    const fields = line.trim().split(/\s+/);
    if (fields.length < 4 || fields[3] !== "01") continue;
    const [localHex, localPortHex] = (fields[1] ?? "").split(":");
    const [remoteHex, remotePortHex] = (fields[2] ?? "").split(":");
    if (!localHex || !localPortHex || !remoteHex || !remotePortHex) continue;
    const localPort = Number.parseInt(localPortHex, 16);
    const remotePort = Number.parseInt(remotePortHex, 16);
    if (localPort !== 3210 && remotePort !== 3210) continue;
    const localIp = hexIpv4(localHex);
    const remoteIp = hexIpv4(remoteHex);
    if (localIp !== caddyIp && remoteIp !== caddyIp) continue;
    if (localIp !== caddyIp && localPort !== 3210) continue;
    if (remoteIp !== caddyIp && remotePort !== 3210) continue;
    if (isLoopbackIpv4(localIp) || isLoopbackIpv4(remoteIp)) continue;
    return `peer=non-loopback-ipv4 local=non-loopback-ipv4`;
  }
  return null;
}

async function virtualAuthenticator(page) {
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

function pageFetch(page, route, init = {}) {
  return page.evaluate(
    async (input) => {
      const headers = {};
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

async function main() {
  const health = spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], {
    encoding: "utf8",
  });
  if (health.status !== 0) {
    throw new Error("Docker daemon is unavailable; start Docker before running this script");
  }
  for (const artifact of ["apps/server/dist/cli.js", "apps/web/dist/index.html"]) {
    try {
      await readFile(path.join(repo, artifact));
    } catch {
      throw new Error(`missing ${artifact}; run pnpm build first`);
    }
  }
  for (const image of [nodeImage, caddyImage]) {
    if (dockerStatus("image", "inspect", image) !== 0) {
      console.log(`PULL ${image}`);
      docker("pull", image);
    }
  }
  tempDir = await mkdtemp(path.join(tmpdir(), "larness-caddy-verify-"));
  const packOutput = run("npm", ["pack", "--silent", "--pack-destination", tempDir], {
    timeout: 120_000,
  });
  const tarballName = packOutput
    .trim()
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.endsWith(".tgz"))
    .at(-1);
  check(tarballName !== undefined, "npm pack did not produce a tarball");
  await rename(path.join(tempDir, tarballName), path.join(tempDir, "larness.tgz"));
  await writeFile(
    path.join(tempDir, "Dockerfile"),
    [
      `FROM ${nodeImage}`,
      "RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/*",
      "COPY larness.tgz /tmp/larness.tgz",
      "RUN npm install -g --no-audit --no-fund /tmp/larness.tgz && rm -f /tmp/larness.tgz",
      "",
    ].join("\n"),
  );
  docker("build", "--quiet", "--tag", imageName, tempDir);
  createdImage = true;
  docker("network", "create", backendNetwork);
  createdNetworks.push(backendNetwork);
  docker("network", "create", edgeNetwork);
  createdNetworks.push(edgeNetwork);

  docker(
    "run",
    "-d",
    "--name",
    backendName,
    "--hostname",
    "backend",
    "--network",
    backendNetwork,
    "--network-alias",
    "backend",
    "--entrypoint",
    "sleep",
    imageName,
    "infinity",
  );
  createdContainers.push(backendName);
  const configJson = JSON.stringify({ server: { host: "0.0.0.0", port: 3210 } }, null, 2);
  docker(
    "exec",
    backendName,
    "sh",
    "-c",
    `mkdir -p /data && printf '%s\\n' '${configJson}' > /data/config.json && chmod 600 /data/config.json`,
  );
  docker(
    "exec",
    "-e",
    "LARNESS_DATA_DIR=/data",
    "-e",
    "LARNESS_PM2_AUTO_INSTALL=0",
    backendName,
    "larness",
    "start",
  );
  const init = ipcRequest("init.apply", { host: "0.0.0.0", port: 3210, channel: "stable" });
  check(
    init?.origin === "http://localhost:3210" && init?.rpId === "localhost",
    "Linux backend initialization failed",
  );
  if (init.restartRequired === true) {
    docker(
      "exec",
      "-e",
      "LARNESS_DATA_DIR=/data",
      backendName,
      "larness",
      "restart",
    );
  }

  const certDir = path.join(tempDir, "certs");
  await mkdir(certDir, { recursive: true, mode: 0o755 });
  const cnf = path.join(certDir, "fixture.cnf");
  await writeFile(
    cnf,
    `[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=${originHost}\n[ext]\nsubjectAltName=DNS:${originHost}\n`,
  );
  const certFile = path.join(certDir, "agent.crt");
  const keyFile = path.join(certDir, "agent.key");
  run("openssl", [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-sha256",
    "-days",
    "1",
    "-config",
    cnf,
    "-keyout",
    keyFile,
    "-out",
    certFile,
  ]);
  await chmod(certFile, 0o644);
  await chmod(keyFile, 0o644);
  caddyPort = await freePort();
  const caddyDir = path.join(tempDir, "caddy");
  await mkdir(caddyDir, { recursive: true, mode: 0o755 });
  await writeFile(
    path.join(caddyDir, "Caddyfile"),
    `{
    auto_https off
}
https://${originHost}:${caddyPort} {
    tls /certs/agent.crt /certs/agent.key
    reverse_proxy backend:3210 {
        header_up -Forwarded
        header_up -X-Real-IP
        header_up -X-Forwarded-Port
    }
}
`,
  );
  docker(
    "run",
    "-d",
    "--name",
    caddyName,
    "--hostname",
    "caddy",
    "--network",
    backendNetwork,
    "--network-alias",
    "caddy",
    "-p",
    `127.0.0.1:${caddyPort}:${caddyPort}`,
    "-v",
    `${path.join(caddyDir, "Caddyfile")}:/etc/caddy/Caddyfile:ro`,
    "-v",
    `${certDir}:/certs:ro`,
    caddyImage,
  );
  createdContainers.push(caddyName);
  docker("network", "connect", "--alias", "caddy", edgeNetwork, caddyName);
  await waitFor(() => probeHttps(caddyPort, originHost), "Caddy HTTPS origin", 40_000);
  console.log(`PASS caddy ready: HTTPS ${originHost} on isolated containers`);

  const caddyIp = docker(
    "inspect",
    caddyName,
    "--format",
    `{{(index .NetworkSettings.Networks "${backendNetwork}").IPAddress}}`,
  ).trim();
  const backendIp = docker(
    "inspect",
    backendName,
    "--format",
    `{{(index .NetworkSettings.Networks "${backendNetwork}").IPAddress}}`,
  ).trim();
  check(caddyIp.length > 0 && backendIp.length > 0, "missing container addresses");
  const publishedBackend = docker("port", backendName).trim();
  check(publishedBackend.length === 0, "backend container unexpectedly published a host port");
  const fromCaddy = docker(
    "exec",
    caddyName,
    "curl",
    "-fsS",
    "-H",
    `Host: ${originHost}`,
    "-H",
    "X-Forwarded-Proto: https",
    "http://backend:3210/api/health",
  );
  check(fromCaddy.length > 0, "proxy container could not reach backend");
  const thirdResult = run(
    "docker",
    [
      "run",
      "--rm",
      "--network",
      edgeNetwork,
      "-e",
      `BACKEND_IP=${backendIp}`,
      "-e",
      `CADDY_PORT=${caddyPort}`,
      "-e",
      `ORIGIN_HOST=${originHost}`,
      nodeImage,
      "node",
      "-e",
      `
const net = require("node:net");
const dns = require("node:dns/promises");
const https = require("node:https");
(async () => {
  let resolved = [];
  try {
    resolved = await Promise.race([
      dns.lookup("backend", { all: true }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500)),
    ]);
  } catch {}
  // An external DNS search/wildcard may map a single-label name to an unrelated IP;
  // isolation requires that no returned address is the backend container address.
  const dnsBackendLeaked = resolved.some((entry) => entry.address === process.env.BACKEND_IP);
  const directBlocked = await new Promise((resolve) => {
    let settled = false;
    const socket = net.connect({ host: process.env.BACKEND_IP, port: 3210 });
    const finish = (blocked) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(blocked);
    };
    socket.once("connect", () => finish(false));
    socket.once("error", () => finish(true));
    setTimeout(() => finish(true), 1500);
  });
  const proxyStatus = await new Promise((resolve) => {
    const request = https.request({
      host: "caddy",
      port: Number(process.env.CADDY_PORT),
      path: "/api/health",
      method: "GET",
      servername: process.env.ORIGIN_HOST,
      rejectUnauthorized: false,
      headers: { host: process.env.ORIGIN_HOST + ":" + process.env.CADDY_PORT },
    }, (response) => { response.resume(); resolve(response.statusCode); });
    request.setTimeout(3000, () => { request.destroy(); resolve(null); });
    request.on("error", () => resolve(null));
    request.end();
  });
  console.log(JSON.stringify({ dnsBackendLeaked, directBlocked, proxyStatus }));
  process.exit(dnsBackendLeaked || !directBlocked || proxyStatus !== 200 ? 1 : 0);
})().catch((error) => { console.error(error.message); process.exit(1); });
`,
    ],
    { timeout: 30_000 },
  );
  const third = JSON.parse(thirdResult.trim().split("\n").at(-1));
  check(
    third.dnsBackendLeaked === false && third.directBlocked === true && third.proxyStatus === 200,
    "third network endpoint isolation check failed",
  );
  console.log(
    "PASS caddy network isolation: proxy->backend reachable; third container on edge cannot resolve the backend container address or connect to backend:3210 directly; backend has no published host port",
  );

  browser = await chromium.launch({
    headless: true,
    args: [
      "--proxy-server=direct://",
      "--proxy-bypass-list=*",
      "--ignore-certificate-errors",
      `--host-resolver-rules=MAP ${originHost} 127.0.0.1`,
    ],
  });
  const origin = `https://${originHost}:${caddyPort}`;
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  await virtualAuthenticator(page);
  await page.goto(origin);
  await page
    .getByRole("button", { name: "注册 Passkey", exact: true })
    .waitFor({ state: "visible", timeout: 30_000 });
  const bootstrapResponse = await pageFetch(page, "/api/bootstrap");
  check(bootstrapResponse.ok, "caddy candidate bootstrap unavailable");
  const bootstrap = JSON.parse(bootstrapResponse.text);
  check(
    bootstrap.auth.pairingEnabled === true &&
      bootstrap.auth.passkeyEnabled === false &&
      bootstrap.auth.passkeyOrigin === origin,
    "caddy candidate bootstrap mismatch",
  );
  await page.reload();
  await page
    .getByRole("button", { name: "注册 Passkey", exact: true })
    .waitFor({ state: "visible", timeout: 20_000 });
  const pendingBeforeClick = ipcRequest("pairing.list", { status: "pending" });
  check(pendingBeforeClick.requests.length === 0, "refresh created a pairing request");
  await page.getByRole("button", { name: "注册 Passkey", exact: true }).click();
  await page.waitForSelector('[data-request-id][data-stage="waiting"]', { timeout: 20_000 });
  const requestId = await page.locator("[data-request-id]").getAttribute("data-request-id");
  check(requestId, "pairing request missing in browser");
  const pending = ipcRequest("pairing.list", { status: "pending" });
  check(
    pending.requests.length === 1 &&
      pending.requests[0].requestId === requestId &&
      pending.requests[0].clientOrigin === origin &&
      pending.requests[0].accessKind === "https-candidate" &&
      pending.requests[0].bindingRevision === 0,
    "caddy pending pairing mismatch",
  );
  const approved = ipcRequest("pairing.approve", {
    requestId,
    accessConfirmation: {
      origin,
      accessKind: "https-candidate",
      bindingRevision: 0,
    },
  });
  hiddenValues.add(approved.code);
  await page.getByLabel("配对码").waitFor({ state: "visible", timeout: 20_000 });
  await page.getByLabel("配对码").fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  await page.getByRole("button", { name: "创建 Passkey", exact: true }).click();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 20_000 });
  const origins = ipcRequest("access.list");
  check(
    origins.origins.length === 1 &&
      origins.origins[0].origin === origin &&
      origins.origins[0].enabled === true &&
      origins.origins[0].bindingRevision === 1,
    "caddy origin was not enabled after registration",
  );
  const cookies = await context.cookies(origin);
  check(
    cookies.find((cookie) => cookie.name === "larness_session")?.secure === true,
    "caddy session cookie missing Secure",
  );
  docker("exec", backendName, "mkdir", "-p", "/tmp/prx3-project");
  const sessionResponse = await pageFetch(page, "/api/auth/session");
  check(sessionResponse.ok, "caddy session missing");
  const session = JSON.parse(sessionResponse.text);
  const created = await pageFetch(page, "/api/projects", {
    method: "POST",
    origin,
    csrf: session.csrfToken,
    body: { rootPath: "/tmp/prx3-project", name: "Caddy project" },
  });
  check(created.status === 201, "caddy authenticated project creation failed");
  const wsOk = await page.evaluate(
    `new Promise((resolve) => {
      const socket = new WebSocket(location.origin.replace(/^http/, "ws") + "/ws");
      window.prx3Socket = socket;
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.kind === "hello") socket.send(JSON.stringify({ type: "subscribe", subscriptions: [{ topic: "system", resourceId: "system" }] }));
        if (message.kind === "subscribed") resolve(true);
      };
      socket.onerror = () => resolve(false);
      setTimeout(() => resolve(false), 10000);
    })`,
  );
  check(wsOk === true, "caddy WSS subscription failed");
  const socketEvidence = backendSocketEvidence(caddyIp);
  check(socketEvidence !== null, "Linux backend did not observe the Caddy socket");
  await page.evaluate("window.prx3Socket?.close()");
  console.log(`PASS caddy Linux backend browser flow: CONNECTED ${socketEvidence}, Secure cookie, REST and WSS through Caddy`);
  await page
    .getByTestId("logout-button")
    .click()
    .catch(async () => {
      const response = await pageFetch(page, "/api/auth/logout", {
        method: "POST",
        origin,
        csrf: session.csrfToken,
        body: {},
      });
      check(response.status === 204, "caddy logout failed");
    });
}

let failure;
try {
  await main();
} catch (error) {
  failure = error;
} finally {
  try {
    await browser?.close();
  } catch {}
  for (const container of createdContainers.reverse()) {
    spawnSync("docker", ["rm", "-f", container], { stdio: "ignore" });
  }
  for (const network of createdNetworks.reverse()) {
    spawnSync("docker", ["network", "rm", network], { stdio: "ignore" });
  }
  if (createdImage) {
    spawnSync("docker", ["rmi", imageName], { stdio: "ignore" });
  }
  if (tempDir.length > 0) {
    await rm(tempDir, { recursive: true, force: true });
  }
  console.log("CLEANUP cross-host caddy resources removed");
}
if (failure !== undefined) {
  let message = failure instanceof Error ? failure.message : String(failure);
  for (const secret of hiddenValues) message = message.replaceAll(secret, "[redacted]");
  console.error(`FAIL cross-host caddy: ${message}`);
  process.exitCode = 1;
}
