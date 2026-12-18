import { execFileSync } from "node:child_process";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { type IncomingHttpHeaders, request } from "node:http";
import { createServer } from "node:https";
import { connect } from "node:net";
import path from "node:path";
import type { Duplex } from "node:stream";

// Disposable loopback TLS reverse proxy; never consumes user certificates.
export async function startUnifiedTlsFixture(
  root: string,
  targetPort: number,
  hosts: readonly string[] = ["agent.example.test"],
) {
  const primaryHost = hosts[0];
  if (primaryHost === undefined) throw new Error("TLS fixture requires at least one host");
  const directory = path.join(root, "tls");
  await mkdir(directory, { recursive: true });
  const config = path.join(directory, "fixture.cnf");
  const subjectAltName = hosts.map((host) => `DNS:${host}`).join(",");
  await writeFile(
    config,
    `[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=${primaryHost}\n[ext]\nsubjectAltName=${subjectAltName}\n`,
  );
  const keyFile = path.join(directory, "fixture.key");
  const certFile = path.join(directory, "fixture.crt");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-sha256",
      "-days",
      "1",
      "-config",
      config,
      "-keyout",
      keyFile,
      "-out",
      certFile,
    ],
    { stdio: "ignore" },
  );
  await chmod(keyFile, 0o600);

  // Overwrite client forwarding headers as a correctly configured proxy would:
  // preserve the external Host, declare HTTPS and set the real client address.
  const forwardedHeaders = (
    headers: IncomingHttpHeaders,
    remoteAddress: string | undefined,
  ): IncomingHttpHeaders => {
    const cleaned: IncomingHttpHeaders = {};
    for (const [name, value] of Object.entries(headers)) {
      const lower = name.toLowerCase();
      if (
        value === undefined ||
        lower === "forwarded" ||
        lower === "x-real-ip" ||
        lower === "x-forwarded-for" ||
        lower === "x-forwarded-host" ||
        lower === "x-forwarded-port" ||
        lower === "x-forwarded-proto"
      ) {
        continue;
      }
      cleaned[name] = value;
    }
    cleaned["x-forwarded-proto"] = "https";
    cleaned["x-forwarded-for"] = remoteAddress ?? "127.0.0.1";
    return cleaned;
  };

  const sockets = new Set<Duplex>();
  const server = createServer(
    { key: await readFile(keyFile), cert: await readFile(certFile) },
    (req, res) => {
      const upstream = request(
        {
          host: "127.0.0.1",
          port: targetPort,
          path: req.url,
          method: req.method,
          headers: forwardedHeaders(req.headers, req.socket.remoteAddress),
          agent: false,
        },
        (response) => {
          res.writeHead(response.statusCode ?? 503, response.headers);
          response.pipe(res);
        },
      );
      upstream.on("error", () => {
        if (!res.headersSent) res.writeHead(503);
        res.end();
      });
      req.on("aborted", () => upstream.destroy());
      req.pipe(upstream);
    },
  );
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  server.on("upgrade", (req, socket, head) => {
    const upstream = connect(targetPort, "127.0.0.1");
    sockets.add(upstream);
    upstream.on("close", () => {
      sockets.delete(upstream);
      socket.destroy();
    });
    socket.on("close", () => upstream.destroy());
    upstream.on("error", () => socket.destroy());
    socket.on("error", () => upstream.destroy());
    upstream.once("connect", () => {
      const headers = forwardedHeaders(req.headers, req.socket.remoteAddress);
      const lines = Object.entries(headers).flatMap(([name, value]) =>
        value === undefined ? [] : [`${name}: ${Array.isArray(value) ? value.join(", ") : value}`],
      );
      upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${lines.join("\r\n")}\r\n\r\n`);
      if (head.length) upstream.write(head);
      socket.pipe(upstream);
      upstream.pipe(socket);
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("TLS fixture failed to listen");
  const originFor = (host: string = primaryHost) => `https://${host}:${address.port}`;
  return {
    hosts,
    port: address.port,
    origin: originFor(),
    originFor,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}
