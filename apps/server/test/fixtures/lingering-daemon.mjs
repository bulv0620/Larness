import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createServer as createNetServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

const dataDir = process.env.LARNESS_DATA_DIR;
const port = Number(process.env.LARNESS_PORT);

if (!dataDir || !Number.isInteger(port)) {
  console.error("fixture requires LARNESS_DATA_DIR and LARNESS_PORT");
  process.exit(1);
}

const token = "fixture-token";
const lockPath = path.join(dataDir, "larness.lock");
const tokenPath = path.join(dataDir, "ipc", "token");

await mkdir(path.dirname(tokenPath), { recursive: true, mode: 0o700 });
await writeFile(tokenPath, token, { mode: 0o600 });
await writeFile(
  lockPath,
  `${JSON.stringify({
    pid: process.pid,
    startedAt: Date.now(),
    version: "fixture",
    mode: "background",
  })}\n`,
  { mode: 0o600 },
);

const httpServer = createHttpServer((request, response) => {
  if (request.url === "/api/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end('{"status":"ok"}');
    return;
  }

  response.writeHead(404);
  response.end();
});

await new Promise((resolve, reject) => {
  httpServer.once("error", reject);
  httpServer.listen(port, "127.0.0.1", () => {
    httpServer.removeListener("error", reject);
    resolve();
  });
});

function ipcPath() {
  const hash = createHash("sha256").update(dataDir).digest("hex").slice(0, 16);

  if (process.platform === "win32") {
    return `\\\\.\\pipe\\larness-${hash}`;
  }

  const local = path.join(dataDir, "ipc", "larness.sock");
  if (Buffer.byteLength(local, "utf8") <= 100) return local;

  return path.join(tmpdir(), `larness-${hash}`, "larness.sock");
}

const address = ipcPath();
if (process.platform !== "win32") {
  await mkdir(path.dirname(address), { recursive: true, mode: 0o700 });
  await rm(address, { force: true });
}

let lingering = false;

const ipcServer = createNetServer((socket) => {
  socket.setEncoding("utf8");
  let buffer = "";
  let handshaken = false;

  const send = (payload) => socket.write(`${JSON.stringify(payload)}\n`);

  const handleLine = (line) => {
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      socket.destroy();
      return;
    }

    if (!handshaken) {
      if (parsed.method !== "hello" || parsed.params?.token !== token) {
        send({
          id: parsed.id,
          ok: false,
          error: { code: "INVALID_TOKEN", message: "IPC hello with a valid token is required" },
        });
        socket.destroy();
        return;
      }

      handshaken = true;
      send({
        id: parsed.id,
        ok: true,
        result: { protocolVersion: 1, serverVersion: "fixture" },
      });
      return;
    }

    if (parsed.method === "server.shutdown" && parsed.params?.confirm === true) {
      send({ id: parsed.id, ok: true, result: { ok: true } });
      void linger();
      return;
    }

    send({
      id: parsed.id,
      ok: false,
      error: { code: "METHOD_NOT_FOUND", message: "unknown IPC method" },
    });
  };

  socket.on("data", (chunk) => {
    buffer += chunk;

    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line.length > 0) handleLine(line);
      newline = buffer.indexOf("\n");
    }
  });
  socket.on("error", () => socket.destroy());
});

await new Promise((resolve, reject) => {
  ipcServer.once("error", reject);
  ipcServer.listen(address, () => {
    ipcServer.removeListener("error", reject);
    resolve();
  });
});

async function linger() {
  if (lingering) return;
  lingering = true;

  await rm(lockPath, { force: true });
  await rm(tokenPath, { force: true });
  httpServer.close();
  ipcServer.close();
  setInterval(() => undefined, 1_000);
  console.log("fixture lingering after shutdown");
}

process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));
console.log("fixture ready");
