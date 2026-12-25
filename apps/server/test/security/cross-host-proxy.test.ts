import { chmod, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startServer } from "../../src/bootstrap/start.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { connectIpc } from "../../src/ipc/client.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";
import {
  connectWs,
  cookieValue,
  httpCall,
  loginOrigin,
  privateIpv4,
  proxyHeaders,
  registerOrigin,
  setCookieHeader,
  TestRateLimiter,
  wsStatus,
} from "../support/cross-host.js";
import { createSoftwareAuthenticator, registrationResponse } from "../webauthn/authenticator.js";

const A = "https://agent.example.test";
const APORT = "https://agent.example.test:8443";
const B = "https://other.example.test";
const C = "https://third.example.test";

async function startCrossHost(dir: string) {
  const address = privateIpv4();
  if (address === null) return null;
  const port = await getFreePort();
  const running = await startServer({
    env: {
      LARNESS_DATA_DIR: dir,
      LARNESS_PORT: String(port),
      LARNESS_HOST: "0.0.0.0",
    },
    logDestination: createLogSink().stream,
    rateLimiter: new TestRateLimiter(),
    titleSummarizer: false,
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });
  await client.request("init.apply", {
    host: "0.0.0.0",
    port,
    channel: "stable",
  });
  return { address, port, running, client };
}

async function accessList(client: Pick<Awaited<ReturnType<typeof connectIpc>>, "request">) {
  return (await client.request("access.list")) as {
    origins: Array<{ origin: string; enabled: boolean; bindingRevision: number }>;
  };
}

function count(
  running: Awaited<ReturnType<typeof startServer>>,
  table:
    | "device_requests"
    | "browser_sessions"
    | "trusted_devices"
    | "webauthn_credentials"
    | "projects"
    | "__drizzle_migrations",
): number {
  return (running.sqlite.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
}

function authCookie(token: string): string {
  return `larness_session=${token}`;
}

describe("cross-host management proxy request chains", () => {
  it("opens only the candidate flow, rejects aborted registration and enables the origin only after verification", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startCrossHost(dir);
      if (ctx === null) return;
      const { address, port, running, client } = ctx;
      const projectRoot = path.join(dir, "project");
      await mkdir(projectRoot);
      await mkdir(path.join(projectRoot, "src"));
      await writeFile(path.join(projectRoot, "README.md"), "project contents");
      try {
        const unknownHeaders = proxyHeaders(A, { "x-forwarded-for": "127.0.0.1" });
        const firstBootstrap = await httpCall(address, port, {
          path: "/api/bootstrap",
          headers: unknownHeaders,
        });
        expect(firstBootstrap.statusCode).toBe(200);
        expect(firstBootstrap.json()).toMatchObject({
          initialized: true,
          auth: {
            authenticated: false,
            pairingEnabled: true,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: A,
          },
        });
        const refreshBootstrap = await httpCall(address, port, {
          path: "/api/bootstrap",
          headers: unknownHeaders,
        });
        expect(refreshBootstrap.statusCode).toBe(200);
        expect(count(running, "device_requests")).toBe(0);

        const candidateProjects = await httpCall(address, port, {
          path: "/api/projects",
          headers: unknownHeaders,
        });
        expect(candidateProjects.statusCode).toBe(403);
        expect(candidateProjects.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        const candidateDirectories = await httpCall(address, port, {
          path: "/api/fs/directories",
          headers: unknownHeaders,
        });
        expect(candidateDirectories.statusCode).toBe(403);
        expect(candidateDirectories.json()).not.toHaveProperty("entries");
        const candidateSession = await httpCall(address, port, {
          path: "/api/auth/session",
          headers: unknownHeaders,
        });
        expect(candidateSession.statusCode).toBe(401);
        expect(candidateSession.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
        const candidateShell = await httpCall(address, port, {
          path: "/",
          headers: unknownHeaders,
        });
        expect([200, 404]).toContain(candidateShell.statusCode);
        if (candidateShell.statusCode === 200) {
          expect(candidateShell.headers["content-type"]).toContain("text/html");
        }

        const denied = await httpCall(address, port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: entryHeadersFor(A),
          body: {},
        });
        expect(denied.statusCode).toBe(201);
        const deniedRequest = denied.json() as { requestId: string };
        await client.request("pairing.deny", { requestId: deniedRequest.requestId });
        expect(
          running.sqlite
            .prepare("SELECT status FROM device_requests WHERE id = ?")
            .get(deniedRequest.requestId),
        ).toEqual({ status: "denied" });
        expect((await accessList(client)).origins).toEqual([]);
        expect(count(running, "browser_sessions")).toBe(0);

        const wrongCodeRequest = await httpCall(address, port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: entryHeadersFor(A),
          body: {},
        });
        const wrongCodeBody = wrongCodeRequest.json() as {
          requestId: string;
          pollToken: string;
        };
        const wrongCodeApproved = (await client.request("pairing.approve", {
          requestId: wrongCodeBody.requestId,
          accessConfirmation: {
            origin: A,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
        })) as { code: string };
        const wrongCode = await httpCall(address, port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers: entryHeadersFor(A, { "x-pairing-token": wrongCodeBody.pollToken }),
          body: { requestId: wrongCodeBody.requestId, code: "WRONG00000" },
        });
        expect(wrongCode.statusCode).toBe(400);
        expect(wrongCode.json()).toMatchObject({
          error: { code: "CODE_INVALID", details: { attemptsLeft: 4 } },
        });
        expect((await accessList(client)).origins).toEqual([]);
        expect(count(running, "browser_sessions")).toBe(0);

        running.sqlite
          .prepare("UPDATE device_requests SET expires_at = 1 WHERE id = ?")
          .run(wrongCodeBody.requestId);
        const expired = await httpCall(address, port, {
          method: "POST",
          path: "/api/pairing/redeem",
          headers: entryHeadersFor(A, { "x-pairing-token": wrongCodeBody.pollToken }),
          body: { requestId: wrongCodeBody.requestId, code: wrongCodeApproved.code },
        });
        expect(expired.statusCode).toBe(410);
        expect(expired.json()).toMatchObject({ error: { code: "PAIRING_EXPIRED" } });
        expect((await accessList(client)).origins).toEqual([]);
        expect(count(running, "browser_sessions")).toBe(0);

        const registration = await registerOrigin({
          address,
          port,
          origin: A,
          client,
          clientLabel: "Cross-host browser",
          afterRedeem: async (redeem) => {
            expect(redeem.statusCode).toBe(200);
            const enrollmentCookieHeader = setCookieHeader(redeem.headers["set-cookie"]);
            expect(enrollmentCookieHeader).toMatch(/larness_enrollment=[^;]+/);
            expect(enrollmentCookieHeader).toContain("HttpOnly");
            expect(enrollmentCookieHeader).toContain("SameSite=Lax");
            expect(enrollmentCookieHeader).toContain("Path=/api/webauthn/registration");
            expect(enrollmentCookieHeader).toContain("Secure");
            expect(enrollmentCookieHeader).not.toContain("larness_session=");
            expect((await accessList(client)).origins).toEqual([]);
            expect(count(running, "browser_sessions")).toBe(0);
          },
        });
        expect(registration.redeemResponse.statusCode).toBe(200);

        expect(registration.optionsResponse.statusCode).toBe(200);
        expect(registration.optionsResponse.json()).toMatchObject({
          options: { rp: { id: "agent.example.test" } },
        });
        const verify = registration.verifyResponse;
        expect(verify.statusCode).toBe(201);
        const verifyCookies = setCookieHeader(verify.headers["set-cookie"]);
        expect(verifyCookies).toMatch(/larness_session=[^;]+/);
        expect(verifyCookies).toContain("HttpOnly");
        expect(verifyCookies).toContain("SameSite=Lax");
        expect(verifyCookies).toContain("Path=/");
        expect(verifyCookies).toContain("Max-Age=");
        expect(verifyCookies).toContain("Secure");
        expect(verifyCookies).toContain("larness_enrollment=;");
        expect(verifyCookies).toContain("Path=/api/webauthn/registration");
        expect((await accessList(client)).origins).toEqual([
          { origin: A, enabled: true, bindingRevision: 1 },
        ]);
        expect(count(running, "browser_sessions")).toBe(1);
        expect(count(running, "trusted_devices")).toBe(1);
        expect(count(running, "webauthn_credentials")).toBe(1);

        const cookie = authCookie(registration.sessionCookie);
        const projects = await httpCall(address, port, {
          path: "/api/projects",
          headers: proxyHeaders(A, { cookie }),
        });
        expect(projects.statusCode).toBe(200);
        expect(projects.json()).toMatchObject({ projects: expect.any(Array) });

        const directoryPath = `/api/fs/directories?path=${encodeURIComponent(projectRoot)}`;
        const canonicalProject = await realpath(projectRoot);
        for (const target of [address, "127.0.0.1"]) {
          const listing = await httpCall(target, port, {
            path: directoryPath,
            headers: proxyHeaders(A, { cookie }),
          });
          expect(listing.statusCode).toBe(200);
          expect(listing.json()).toMatchObject({
            path: canonicalProject,
            entries: [{ name: "src", path: path.join(canonicalProject, "src") }],
            truncated: false,
          });
          expect(listing.body).not.toContain("project contents");
        }
        const noOriginListing = await httpCall(address, port, {
          path: directoryPath,
          headers: { host: new URL(A).host, "x-forwarded-proto": "https", cookie },
        });
        expect(noOriginListing.statusCode).toBe(200);
        for (const [requestedPath, status] of [
          ["relative/path", 400],
          [path.join(projectRoot, "README.md"), 400],
          [path.join(projectRoot, "missing"), 404],
        ] as const) {
          const invalid = await httpCall(address, port, {
            path: `/api/fs/directories?path=${encodeURIComponent(requestedPath)}`,
            headers: proxyHeaders(A, { cookie }),
          });
          expect(invalid.statusCode).toBe(status);
          expect(invalid.json()).not.toHaveProperty("entries");
        }
        if (process.platform !== "win32" && process.getuid?.() !== 0) {
          await chmod(projectRoot, 0o000);
          try {
            const inaccessible = await httpCall(address, port, {
              path: directoryPath,
              headers: proxyHeaders(A, { cookie }),
            });
            expect(inaccessible.statusCode).toBe(403);
            expect(inaccessible.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
            expect(inaccessible.json()).not.toHaveProperty("entries");
          } finally {
            await chmod(projectRoot, 0o700);
          }
        }

        const noCsrf = await httpCall(address, port, {
          method: "POST",
          path: "/api/projects",
          headers: proxyHeaders(A, { cookie }),
          body: { rootPath: projectRoot, name: "Cross-host project" },
        });
        expect(noCsrf.statusCode).toBe(403);
        expect(noCsrf.json()).toMatchObject({ error: { code: "CSRF_INVALID" } });
        const wrongOrigin = await httpCall(address, port, {
          method: "POST",
          path: "/api/projects",
          headers: proxyHeaders(A, {
            cookie,
            origin: B,
            "x-csrf-token": registration.csrfToken,
          }),
          body: { rootPath: projectRoot, name: "Cross-host project" },
        });
        expect(wrongOrigin.statusCode).toBe(403);
        expect(wrongOrigin.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        expect(count(running, "projects")).toBe(0);
        const created = await httpCall(address, port, {
          method: "POST",
          path: "/api/projects",
          headers: proxyHeaders(A, {
            cookie,
            "x-csrf-token": registration.csrfToken,
          }),
          body: { rootPath: canonicalProject, name: "Cross-host project" },
        });
        expect(created.statusCode).toBe(201);
        expect(created.json()).toMatchObject({ id: expect.any(String) });
        expect(count(running, "projects")).toBe(1);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("rejects explicit conflicting Origin on HTTPS proxy GET, HEAD and navigation while keeping optional-Origin reads", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startCrossHost(dir);
      if (ctx === null) return;
      const { address, port, running, client } = ctx;
      try {
        const registered = await registerOrigin({ address, port, origin: A, client });
        const cookie = authCookie(registered.sessionCookie);
        const targets = [
          { name: "cross-host", host: address },
          { name: "same-host", host: "127.0.0.1" },
        ] as const;

        for (const { name, host } of targets) {
          const headers = proxyHeaders(A, { cookie });
          const withoutOrigin = Object.fromEntries(
            Object.entries(headers).filter(([key]) => key !== "origin"),
          );

          const noOrigin = await httpCall(host, port, {
            path: "/api/projects",
            headers: withoutOrigin,
          });
          expect(noOrigin.statusCode, `${name} GET no Origin`).toBe(200);
          expect(noOrigin.json()).toMatchObject({ projects: expect.any(Array) });

          const matching = await httpCall(host, port, {
            path: "/api/projects",
            headers,
          });
          expect(matching.statusCode, `${name} GET matching Origin`).toBe(200);
          expect(matching.json()).toMatchObject({ projects: expect.any(Array) });

          const noOriginHead = await httpCall(host, port, {
            method: "HEAD",
            path: "/api/projects",
            headers: withoutOrigin,
          });
          expect(noOriginHead.statusCode, `${name} HEAD no Origin`).toBe(200);
          const matchingHead = await httpCall(host, port, {
            method: "HEAD",
            path: "/api/projects",
            headers,
          });
          expect(matchingHead.statusCode, `${name} HEAD matching Origin`).toBe(200);

          for (const method of ["GET", "HEAD"] as const) {
            const requestId = `a9-${name}-${method.toLowerCase()}-conflict`;
            const conflict = await httpCall(host, port, {
              method,
              path: "/api/projects",
              headers: { ...headers, origin: B, "x-request-id": requestId },
            });
            expect(conflict.statusCode, `${name} ${method} conflicting Origin`).toBe(403);
            expect(conflict.headers["x-request-id"]).toBe(requestId);
            if (method === "GET") {
              expect(conflict.json()).toMatchObject({
                error: { code: "ORIGIN_INVALID", requestId },
              });
            } else {
              expect(conflict.body).toBe("");
            }
            const audit = listRecentAudit(running.db, 200).find(
              (row) =>
                row.action === "security.access_denied" &&
                row.detailsJson.includes(`"requestId":"${requestId}"`),
            );
            expect(audit?.detailsJson).toContain('"code":"ORIGIN_INVALID"');
            expect(audit?.detailsJson).toContain('"reason":"origin_invalid"');
            expect(audit?.detailsJson).toContain(`"method":"${method}"`);
          }

          const navConflictId = `a9-${name}-navigation-conflict`;
          const navConflict = await httpCall(host, port, {
            path: "/",
            headers: { ...headers, origin: B, "x-request-id": navConflictId },
          });
          expect(navConflict.statusCode, `${name} navigation conflicting Origin`).toBe(403);
          expect(navConflict.json()).toMatchObject({
            error: { code: "ORIGIN_INVALID", requestId: navConflictId },
          });
        }

        const serializedAudit = JSON.stringify(listRecentAudit(running.db, 300));
        expect(serializedAudit).not.toContain(registered.sessionCookie);
        expect(serializedAudit).not.toContain(B);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("enforces session, CSRF, Origin and WebSocket boundaries and clears cookies on logout", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startCrossHost(dir);
      if (ctx === null) return;
      const { address, port, running, client } = ctx;
      try {
        const registered = await registerOrigin({ address, port, origin: A, client });
        const cookie = authCookie(registered.sessionCookie);
        const login = await loginOrigin({
          address,
          port,
          origin: A,
          authenticator: registered.authenticator,
          counter: 1,
        });
        expect(login.verifyResponse.statusCode).toBe(200);
        const loginCookies = setCookieHeader(login.verifyResponse.headers["set-cookie"]);
        expect(loginCookies).toMatch(/larness_session=[^;]+/);
        expect(loginCookies).toContain("HttpOnly");
        expect(loginCookies).toContain("SameSite=Lax");
        expect(loginCookies).toContain("Path=/");
        expect(loginCookies).toContain("Secure");
        expect(count(running, "webauthn_credentials")).toBe(1);
        expect(count(running, "trusted_devices")).toBe(1);

        const missingSession = await httpCall(address, port, {
          path: "/api/projects",
          headers: proxyHeaders(A),
        });
        expect(missingSession.statusCode).toBe(401);
        expect(missingSession.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });

        const invalidCsrf = await httpCall(address, port, {
          method: "POST",
          path: "/api/projects",
          headers: proxyHeaders(A, { cookie, "x-csrf-token": "invalid-csrf" }),
          body: { rootPath: path.join(dir, "project"), name: "Nope" },
        });
        expect(invalidCsrf.statusCode).toBe(403);
        expect(invalidCsrf.json()).toMatchObject({ error: { code: "CSRF_INVALID" } });
        const crossOriginWrite = await httpCall(address, port, {
          method: "POST",
          path: "/api/projects",
          headers: proxyHeaders(A, {
            cookie,
            origin: B,
            "x-csrf-token": registered.csrfToken,
          }),
          body: { rootPath: path.join(dir, "project"), name: "Nope" },
        });
        expect(crossOriginWrite.statusCode).toBe(403);
        expect(crossOriginWrite.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        const noOriginWrite = await httpCall(address, port, {
          method: "POST",
          path: "/api/projects",
          headers: {
            host: "agent.example.test",
            "x-forwarded-proto": "https",
            "x-forwarded-for": "203.0.113.50",
            cookie,
            "x-csrf-token": registered.csrfToken,
          },
          body: { rootPath: path.join(dir, "project"), name: "Nope" },
        });
        expect(noOriginWrite.statusCode).toBe(403);
        expect(noOriginWrite.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        expect(count(running, "projects")).toBe(0);

        const fsCrossHost = await httpCall(address, port, {
          path: "/api/fs/directories",
          headers: proxyHeaders(A, {
            cookie: authCookie(login.sessionCookie),
            "x-forwarded-for": "127.0.0.1",
          }),
        });
        expect(fsCrossHost.statusCode).toBe(200);
        expect(fsCrossHost.json()).toMatchObject({ entries: expect.any(Array) });
        const fsLoopbackProxy = await httpCall("127.0.0.1", port, {
          path: "/api/fs/directories",
          headers: proxyHeaders(A, { cookie }),
        });
        expect(fsLoopbackProxy.statusCode).toBe(200);
        expect(fsLoopbackProxy.json()).toMatchObject({ entries: expect.any(Array) });
        const noSessionDirectory = await httpCall(address, port, {
          path: "/api/fs/directories",
          headers: proxyHeaders(A, { "x-forwarded-for": "127.0.0.1" }),
        });
        expect(noSessionDirectory.statusCode).toBe(401);
        expect(noSessionDirectory.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
        expect(noSessionDirectory.json()).not.toHaveProperty("entries");
        running.sqlite
          .prepare("UPDATE browser_sessions SET expires_at = 1 WHERE id = ?")
          .run(login.sessionId);
        const expiredDirectory = await httpCall(address, port, {
          path: "/api/fs/directories",
          headers: proxyHeaders(A, { cookie: authCookie(login.sessionCookie) }),
        });
        expect(expiredDirectory.statusCode).toBe(401);
        expect(expiredDirectory.json()).not.toHaveProperty("entries");

        const plainWsGet = await httpCall(address, port, {
          path: "/ws",
          headers: proxyHeaders(A),
        });
        expect(plainWsGet.statusCode).toBe(404);
        const fakeUpgrade = await httpCall(address, port, {
          path: "/api/projects",
          headers: { ...proxyHeaders(A), upgrade: "websocket" },
        });
        expect(fakeUpgrade.statusCode).toBe(401);
        expect(fakeUpgrade.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
        expect(
          await wsStatus(address, port, "/ws", {
            ...proxyHeaders(A),
            origin: A,
          }),
        ).toBe(401);
        expect(
          await wsStatus(address, port, "/ws", {
            ...proxyHeaders(A),
            origin: B,
            cookie,
          }),
        ).toBe(403);
        expect(
          await wsStatus(address, port, "/ws", {
            host: "agent.example.test",
            "x-forwarded-proto": "https",
            "x-forwarded-for": "203.0.113.50",
            cookie,
          }),
        ).toBe(403);
        expect(
          await wsStatus(address, port, "/ws", {
            ...proxyHeaders(A),
            origin: A,
            cookie,
          }),
        ).toBe(101);

        const connected = await connectWs(address, port, "/ws", {
          ...proxyHeaders(A),
          origin: A,
          cookie,
        });
        expect(await connected.hello).toMatchObject({
          kind: "hello",
          protocolVersion: 1,
          clientSessionId: registered.clientSessionId,
        });
        const logout = await httpCall(address, port, {
          method: "POST",
          path: "/api/auth/logout",
          headers: proxyHeaders(A, {
            cookie,
            "x-csrf-token": registered.csrfToken,
          }),
          body: {},
        });
        expect(logout.statusCode).toBe(204);
        const cleared = setCookieHeader(logout.headers["set-cookie"]);
        expect(cleared).toContain("larness_session=;");
        expect(cleared).toContain("Path=/");
        expect(cleared).toContain("Secure");
        const closed = await Promise.race([
          connected.closed,
          new Promise<never>((_resolve, reject) => {
            setTimeout(() => reject(new Error("cross-host WS stayed open after logout")), 1_500);
          }),
        ]);
        expect(closed.code).toBe(1008);
        expect(closed.reason).toContain("revoked");
        const afterLogout = await httpCall(address, port, {
          path: "/api/auth/session",
          headers: proxyHeaders(A, { cookie }),
        });
        expect(afterLogout.statusCode).toBe(401);
        const directoryAfterLogout = await httpCall(address, port, {
          path: "/api/fs/directories",
          headers: proxyHeaders(A, { cookie }),
        });
        expect(directoryAfterLogout.statusCode).toBe(401);
        expect(directoryAfterLogout.json()).not.toHaveProperty("entries");
        expect(
          await wsStatus(address, port, "/ws", {
            ...proxyHeaders(A),
            origin: A,
            cookie,
          }),
        ).toBe(401);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("keeps credentials and sessions when the proxy address changes, treats a new port as a new origin, and scopes disable/re-enable/kick/revoke", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startCrossHost(dir);
      if (ctx === null) return;
      const { address, port, running, client } = ctx;
      const localOrigin = `http://localhost:${port}`;
      const projectRoot = path.join(dir, "project");
      await mkdir(projectRoot);
      try {
        const registrationA = await registerOrigin({ address, port, origin: A, client });
        const registrationB = await registerOrigin({ address, port, origin: B, client });
        const registrationLocal = await registerOrigin({
          address: "127.0.0.1",
          port,
          origin: localOrigin,
          client,
        });
        expect((await accessList(client)).origins).toEqual([
          { origin: A, enabled: true, bindingRevision: 1 },
          { origin: B, enabled: true, bindingRevision: 1 },
        ]);
        expect(count(running, "webauthn_credentials")).toBe(3);
        expect(count(running, "trusted_devices")).toBe(3);

        const cookieA = authCookie(registrationA.sessionCookie);
        const cookieB = authCookie(registrationB.sessionCookie);
        const cookieLocal = authCookie(registrationLocal.sessionCookie);
        const created = await httpCall(address, port, {
          method: "POST",
          path: "/api/projects",
          headers: proxyHeaders(A, {
            cookie: cookieA,
            "x-csrf-token": registrationA.csrfToken,
          }),
          body: { rootPath: projectRoot, name: "Shared project" },
        });
        expect(created.statusCode).toBe(201);
        const projectId = (created.json() as { id: string }).id;

        const wsA = await connectWs(address, port, "/ws", {
          ...proxyHeaders(A),
          origin: A,
          cookie: cookieA,
        });
        const wsB = await connectWs(address, port, "/ws", {
          ...proxyHeaders(B),
          origin: B,
          cookie: cookieB,
        });
        const wsLocal = await connectWs("127.0.0.1", port, "/ws", {
          host: `localhost:${port}`,
          origin: localOrigin,
          cookie: cookieLocal,
        });
        await Promise.all([wsA.hello, wsB.hello, wsLocal.hello]);
        const directoryPath = `/api/fs/directories?path=${encodeURIComponent(projectRoot)}`;
        const listings = await Promise.all([
          httpCall(address, port, {
            path: directoryPath,
            headers: proxyHeaders(A, { cookie: cookieA }),
          }),
          httpCall(address, port, {
            path: directoryPath,
            headers: proxyHeaders(B, { cookie: cookieB }),
          }),
          httpCall("127.0.0.1", port, {
            path: directoryPath,
            headers: { host: `localhost:${port}`, cookie: cookieLocal },
          }),
        ]);
        for (const listing of listings) {
          expect(listing.statusCode).toBe(200);
          expect(listing.json()).toMatchObject({ path: await realpath(projectRoot), entries: [] });
        }
        const rejectedDirectories: Array<{ headers: Record<string, string>; status: number }> = [
          { headers: proxyHeaders(B, { cookie: cookieA }), status: 401 },
          { headers: proxyHeaders(APORT, { cookie: cookieA }), status: 403 },
          { headers: proxyHeaders(A, { cookie: cookieA, origin: B }), status: 403 },
          { headers: proxyHeaders(A, { cookie: cookieA, host: `localhost:${port}` }), status: 403 },
          { headers: { host: `${address}:${port}`, cookie: cookieA }, status: 403 },
        ];
        for (const { headers, status } of rejectedDirectories) {
          const denied = await httpCall(address, port, { path: directoryPath, headers });
          expect(denied.statusCode).toBe(status);
          expect(denied.json()).not.toHaveProperty("entries");
          expect(denied.json()).not.toHaveProperty("roots");
        }
        for (const cookie of [cookieA, cookieB, cookieLocal]) {
          const headers =
            cookie === cookieLocal
              ? { host: `localhost:${port}`, origin: localOrigin, cookie }
              : proxyHeaders(cookie === cookieA ? A : B, { cookie });
          const response = await httpCall(cookie === cookieLocal ? "127.0.0.1" : address, port, {
            path: "/api/projects",
            headers,
          });
          expect(response.statusCode).toBe(200);
          expect(response.json()).toMatchObject({
            projects: expect.arrayContaining([expect.objectContaining({ id: projectId })]),
          });
        }

        const originsBeforeProxyChange = (await accessList(client)).origins;
        const credentialsBefore = count(running, "webauthn_credentials");
        for (const [target, forwardedFor] of [
          [address, "198.51.100.10"],
          ["127.0.0.1", "198.51.100.11"],
        ] as const) {
          const request = await httpCall(target, port, {
            path: "/api/projects",
            headers: proxyHeaders(A, {
              cookie: cookieA,
              "x-forwarded-for": forwardedFor,
            }),
          });
          expect(request.statusCode).toBe(200);
        }
        expect((await accessList(client)).origins).toEqual(originsBeforeProxyChange);
        expect(count(running, "webauthn_credentials")).toBe(credentialsBefore);
        const reloginA = await loginOrigin({
          address,
          port,
          origin: A,
          authenticator: registrationA.authenticator,
          counter: 1,
        });
        expect(reloginA.verifyResponse.statusCode).toBe(200);
        expect(reloginA.sessionCookie).not.toBe(registrationA.sessionCookie);
        expect(count(running, "webauthn_credentials")).toBe(credentialsBefore);

        const portHeaders = proxyHeaders(APORT);
        const portBootstrap = await httpCall(address, port, {
          path: "/api/bootstrap",
          headers: portHeaders,
        });
        expect(portBootstrap.statusCode).toBe(200);
        expect(portBootstrap.json()).toMatchObject({
          auth: {
            authenticated: false,
            pairingEnabled: true,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: APORT,
          },
        });
        const portOptions = await httpCall(address, port, {
          method: "POST",
          path: "/api/webauthn/authentication/options",
          headers: portHeaders,
        });
        expect(portOptions.statusCode).toBe(403);
        expect(portOptions.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        const portProjects = await httpCall(address, port, {
          path: "/api/projects",
          headers: proxyHeaders(APORT, { cookie: cookieA }),
        });
        expect(portProjects.statusCode).toBe(403);
        expect(portProjects.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
        const portRequest = await httpCall(address, port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: portHeaders,
          body: {},
        });
        expect(portRequest.statusCode).toBe(201);
        expect((await accessList(client)).origins).toEqual(originsBeforeProxyChange);
        const pending = (await client.request("pairing.list", { status: "pending" })) as {
          requests: Array<{ clientOrigin: string; accessKind: string; bindingRevision: number }>;
        };
        expect(pending.requests.find((item) => item.clientOrigin === APORT)).toMatchObject({
          accessKind: "https-candidate",
          bindingRevision: 0,
        });

        const disabledB = await client.request("access.setEnabled", {
          origin: B,
          enabled: false,
          bindingRevision: 1,
        });
        expect(disabledB).toEqual({ origin: B, enabled: false, bindingRevision: 2 });
        const disabledDirectory = await httpCall(address, port, {
          path: directoryPath,
          headers: proxyHeaders(B, { cookie: cookieB }),
        });
        expect(disabledDirectory.statusCode).toBe(403);
        expect(disabledDirectory.json()).not.toHaveProperty("entries");
        const closedB = await Promise.race([
          wsB.closed,
          new Promise<never>((_resolve, reject) => {
            setTimeout(() => reject(new Error("disabled B WebSocket stayed open")), 1_500);
          }),
        ]);
        expect(closedB.code).toBe(1008);
        expect(closedB.reason).toContain("origin_disabled");
        expect(
          (
            await httpCall(address, port, {
              path: "/api/auth/session",
              headers: proxyHeaders(B, { cookie: cookieB }),
            })
          ).statusCode,
        ).toBe(401);
        expect(
          (
            await httpCall(address, port, {
              path: "/api/projects",
              headers: proxyHeaders(B, { cookie: cookieB }),
            })
          ).statusCode,
        ).toBe(403);
        expect(
          (
            await httpCall(address, port, {
              method: "POST",
              path: "/api/pairing/requests",
              headers: proxyHeaders(B),
              body: {},
            })
          ).statusCode,
        ).toBe(403);
        expect(
          (
            await httpCall(address, port, {
              method: "POST",
              path: "/api/webauthn/authentication/options",
              headers: proxyHeaders(B),
            })
          ).statusCode,
        ).toBe(403);
        const disabledBootstrap = await httpCall(address, port, {
          path: "/api/bootstrap",
          headers: proxyHeaders(B),
        });
        expect(disabledBootstrap.json()).toMatchObject({
          auth: {
            authenticated: false,
            pairingEnabled: false,
            passkeyEnabled: false,
            passkeyRegistered: false,
          },
        });
        expect(
          (
            await httpCall(address, port, {
              path: "/api/projects",
              headers: proxyHeaders(A, { cookie: cookieA }),
            })
          ).statusCode,
        ).toBe(200);
        expect(
          (
            await httpCall("127.0.0.1", port, {
              path: "/api/projects",
              headers: { host: `localhost:${port}`, cookie: cookieLocal },
            })
          ).statusCode,
        ).toBe(200);
        expect(wsA.socket.readyState).toBe(1);
        expect(wsLocal.socket.readyState).toBe(1);

        const reenabledB = await client.request("access.setEnabled", {
          origin: B,
          enabled: true,
          bindingRevision: 2,
        });
        expect(reenabledB).toEqual({ origin: B, enabled: true, bindingRevision: 3 });
        expect(
          (
            await httpCall(address, port, {
              path: "/api/auth/session",
              headers: proxyHeaders(B, { cookie: cookieB }),
            })
          ).statusCode,
        ).toBe(401);
        const firstBLogin = await loginOrigin({
          address,
          port,
          origin: B,
          authenticator: registrationB.authenticator,
          counter: 1,
        });
        expect(firstBLogin.verifyResponse.statusCode).toBe(200);
        const reenabledDirectory = await httpCall(address, port, {
          path: directoryPath,
          headers: proxyHeaders(B, { cookie: authCookie(firstBLogin.sessionCookie) }),
        });
        expect(reenabledDirectory.statusCode).toBe(200);
        const staleDirectory = await httpCall(address, port, {
          path: directoryPath,
          headers: proxyHeaders(B, { cookie: cookieB }),
        });
        expect(staleDirectory.statusCode).toBe(401);
        expect(staleDirectory.json()).not.toHaveProperty("entries");
        const secondBLogin = await loginOrigin({
          address,
          port,
          origin: B,
          authenticator: registrationB.authenticator,
          counter: 2,
        });
        expect(secondBLogin.verifyResponse.statusCode).toBe(200);
        expect(count(running, "webauthn_credentials")).toBe(credentialsBefore);
        const wsBFirst = await connectWs(address, port, "/ws", {
          ...proxyHeaders(B),
          origin: B,
          cookie: authCookie(firstBLogin.sessionCookie),
        });
        await wsBFirst.hello;
        await client.request("sessions.revoke", { sessionId: firstBLogin.sessionId });
        const kicked = await Promise.race([
          wsBFirst.closed,
          new Promise<never>((_resolve, reject) => {
            setTimeout(() => reject(new Error("kicked B WebSocket stayed open")), 1_500);
          }),
        ]);
        expect(kicked.code).toBe(1008);
        expect(
          (
            await httpCall(address, port, {
              path: "/api/auth/session",
              headers: proxyHeaders(B, { cookie: authCookie(firstBLogin.sessionCookie) }),
            })
          ).statusCode,
        ).toBe(401);
        expect(
          (
            await httpCall(address, port, {
              path: "/api/auth/session",
              headers: proxyHeaders(B, { cookie: authCookie(secondBLogin.sessionCookie) }),
            })
          ).statusCode,
        ).toBe(200);
        expect(
          (
            await httpCall(address, port, {
              path: "/api/auth/session",
              headers: proxyHeaders(A, { cookie: cookieA }),
            })
          ).statusCode,
        ).toBe(200);
        expect(
          (
            await httpCall("127.0.0.1", port, {
              path: "/api/auth/session",
              headers: { host: `localhost:${port}`, cookie: cookieLocal },
            })
          ).statusCode,
        ).toBe(200);

        const devices = (await client.request("devices.list")) as {
          devices: Array<{
            id: string;
            credentials: Array<{ id: string; revokedAt: number | null }>;
          }>;
        };
        const deviceA = devices.devices.find((item) => item.id === registrationA.deviceId);
        const credentialA = deviceA?.credentials[0];
        expect(credentialA?.revokedAt).toBeNull();
        const revokedA = await client.request("devices.revoke", {
          deviceId: registrationA.deviceId,
          credentialId: credentialA?.id ?? "",
        });
        expect(revokedA).toMatchObject({ revokedCredentials: 1 });
        const revokedDirectory = await httpCall(address, port, {
          path: directoryPath,
          headers: proxyHeaders(A, { cookie: cookieA }),
        });
        expect(revokedDirectory.statusCode).toBe(401);
        expect(revokedDirectory.json()).not.toHaveProperty("entries");
        const closedA = await Promise.race([
          wsA.closed,
          new Promise<never>((_resolve, reject) => {
            setTimeout(() => reject(new Error("revoked A WebSocket stayed open")), 1_500);
          }),
        ]);
        expect(closedA.code).toBe(1008);
        expect(
          (
            await httpCall(address, port, {
              path: "/api/auth/session",
              headers: proxyHeaders(A, { cookie: cookieA }),
            })
          ).statusCode,
        ).toBe(401);
        expect(
          (
            await httpCall(address, port, {
              path: "/api/auth/session",
              headers: proxyHeaders(A, { cookie: authCookie(reloginA.sessionCookie) }),
            })
          ).statusCode,
        ).toBe(401);
        expect(
          (
            await httpCall(address, port, {
              path: "/api/auth/session",
              headers: proxyHeaders(B, { cookie: authCookie(secondBLogin.sessionCookie) }),
            })
          ).statusCode,
        ).toBe(200);
        expect(
          (
            await httpCall("127.0.0.1", port, {
              path: "/api/auth/session",
              headers: { host: `localhost:${port}`, cookie: cookieLocal },
            })
          ).statusCode,
        ).toBe(200);
        const revokedLogin = await loginOrigin({
          address,
          port,
          origin: A,
          authenticator: registrationA.authenticator,
          counter: 2,
        });
        expect(revokedLogin.verifyResponse.statusCode).toBe(401);
        expect(revokedLogin.verifyResponse.json()).toMatchObject({
          error: { code: "PASSKEY_AUTH_FAILED" },
        });
        const audit = JSON.stringify(listRecentAudit(running.db, 200));
        for (const secret of [
          registrationA.sessionCookie,
          registrationB.sessionCookie,
          registrationLocal.sessionCookie,
          reloginA.sessionCookie,
          firstBLogin.sessionCookie,
          secondBLogin.sessionCookie,
          registrationA.code,
          registrationA.request.pollToken,
        ]) {
          expect(audit).not.toContain(secret);
        }
        wsLocal.socket.close();
        await wsLocal.closed;
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("rejects contradictory or fake forwarded headers and keeps private LAN HTTP notice-only", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startCrossHost(dir);
      if (ctx === null) return;
      const { address, port, running, client } = ctx;
      try {
        const cases: Array<{
          headers: Record<string, string>;
          code: "HTTPS_REQUIRED" | "ORIGIN_INVALID";
          reason: string;
        }> = [
          {
            headers: {
              host: "agent.example.test",
              origin: A,
              "x-forwarded-for": "203.0.113.50",
            },
            code: "ORIGIN_INVALID",
            reason: "forwarded_headers_invalid",
          },
          {
            headers: { ...proxyHeaders(A), "x-forwarded-proto": "http" },
            code: "HTTPS_REQUIRED",
            reason: "https_required",
          },
          {
            headers: { ...proxyHeaders(A), "x-forwarded-host": "other.example.test" },
            code: "ORIGIN_INVALID",
            reason: "forwarded_headers_invalid",
          },
          {
            headers: {
              ...proxyHeaders(A),
              "x-forwarded-for": "203.0.113.50",
              "x-real-ip": "203.0.113.51",
            },
            code: "ORIGIN_INVALID",
            reason: "forwarded_headers_invalid",
          },
          {
            headers: proxyHeaders(A, { host: `localhost:${port}` }),
            code: "ORIGIN_INVALID",
            reason: "host_not_allowed",
          },
          {
            headers: {
              host: "203.0.113.50",
              origin: "https://203.0.113.50",
              "x-forwarded-proto": "https",
              "x-forwarded-for": "203.0.113.50",
            },
            code: "ORIGIN_INVALID",
            reason: "host_not_allowed",
          },
          {
            headers: {
              host: "agent.example.test",
              origin: A,
              "x-forwarded-proto": "https",
              "x-forwarded-for": "203.0.113.7, 10.0.0.1",
              cookie: "larness_session=secret-proxy-cookie",
            },
            code: "ORIGIN_INVALID",
            reason: "forwarded_headers_invalid",
          },
        ];
        for (const [index, entry] of cases.entries()) {
          const requestId = `cross-host-bad-${index}`;
          const response = await httpCall(address, port, {
            path: "/api/bootstrap",
            headers: { ...entry.headers, "x-request-id": requestId },
          });
          expect(response.statusCode, requestId).toBe(403);
          expect(response.json(), requestId).toMatchObject({
            error: { code: entry.code, requestId },
          });
          const audit = listRecentAudit(running.db, 200).find(
            (row) =>
              row.action === "security.access_denied" &&
              row.detailsJson.includes(`"requestId":"${requestId}"`),
          );
          expect(audit?.detailsJson, requestId).toContain(`"reason":"${entry.reason}"`);
        }
        const serializedAudit = JSON.stringify(listRecentAudit(running.db, 200));
        expect(serializedAudit).not.toContain("secret-proxy-cookie");
        expect(serializedAudit).not.toContain("203.0.113.7");
        expect(serializedAudit).not.toContain("10.0.0.1");
        expect(serializedAudit).not.toContain("x-forwarded");
        expect(serializedAudit).not.toContain("larness_session");

        const lanOrigin = `http://${address}:${port}`;
        const lanBootstrap = await httpCall(address, port, {
          path: "/api/bootstrap",
          headers: { host: `${address}:${port}` },
        });
        expect(lanBootstrap.statusCode).toBe(200);
        expect(lanBootstrap.json()).toMatchObject({
          auth: {
            authenticated: false,
            pairingEnabled: false,
            passkeyEnabled: false,
            passkeyRegistered: false,
            passkeyOrigin: lanOrigin,
          },
        });
        const lanPairing = await httpCall(address, port, {
          method: "POST",
          path: "/api/pairing/requests",
          headers: { host: `${address}:${port}`, origin: lanOrigin },
          body: {},
        });
        expect(lanPairing.statusCode).toBe(403);
        expect(lanPairing.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("commits only one concurrent first registration through the cross-host proxy", async () => {
    await withTempDir(async (dir) => {
      const ctx = await startCrossHost(dir);
      if (ctx === null) return;
      const { address, port, running, client } = ctx;
      try {
        const created1 = (
          await httpCall(address, port, {
            method: "POST",
            path: "/api/pairing/requests",
            headers: entryHeadersFor(C),
            body: {},
          })
        ).json() as { requestId: string; pollToken: string };
        const created2 = (
          await httpCall(address, port, {
            method: "POST",
            path: "/api/pairing/requests",
            headers: entryHeadersFor(C),
            body: {},
          })
        ).json() as { requestId: string; pollToken: string };
        const approved1 = (await client.request("pairing.approve", {
          requestId: created1.requestId,
          accessConfirmation: {
            origin: C,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
        })) as { code: string };
        const approved2 = (await client.request("pairing.approve", {
          requestId: created2.requestId,
          accessConfirmation: {
            origin: C,
            accessKind: "https-candidate",
            bindingRevision: 0,
          },
        })) as { code: string };
        const enrollment = async (
          request: { requestId: string; pollToken: string },
          code: string,
        ) => {
          const redeemed = await httpCall(address, port, {
            method: "POST",
            path: "/api/pairing/redeem",
            headers: entryHeadersFor(C, { "x-pairing-token": request.pollToken }),
            body: { requestId: request.requestId, code },
          });
          expect(redeemed.statusCode).toBe(200);
          return `larness_enrollment=${cookieValue(
            setCookieHeader(redeemed.headers["set-cookie"]),
            "larness_enrollment",
          )}`;
        };
        const enrollment1 = await enrollment(created1, approved1.code);
        const enrollment2 = await enrollment(created2, approved2.code);
        const options = async (cookie: string) => {
          const response = await httpCall(address, port, {
            method: "POST",
            path: "/api/webauthn/registration/options",
            headers: entryHeadersFor(C, { cookie }),
          });
          expect(response.statusCode).toBe(200);
          return response.json() as {
            challengeId: string;
            options: { challenge: string };
          };
        };
        const options1 = await options(enrollment1);
        const options2 = await options(enrollment2);
        const verify = (
          cookie: string,
          challengeId: string,
          challenge: string,
          authenticator: ReturnType<typeof createSoftwareAuthenticator>,
        ) =>
          httpCall(address, port, {
            method: "POST",
            path: "/api/webauthn/registration/verify",
            headers: entryHeadersFor(C, { cookie }),
            body: {
              challengeId,
              response: registrationResponse(authenticator, {
                challenge,
                origin: C,
                rpId: "third.example.test",
              }),
            },
          });
        const authenticator1 = createSoftwareAuthenticator();
        const authenticator2 = createSoftwareAuthenticator();
        const [result1, result2] = await Promise.all([
          verify(enrollment1, options1.challengeId, options1.options.challenge, authenticator1),
          verify(enrollment2, options2.challengeId, options2.options.challenge, authenticator2),
        ]);
        expect(
          [result1.statusCode, result2.statusCode].sort((left, right) => left - right),
        ).toEqual([201, 410]);
        const rejected = result1.statusCode === 410 ? result1 : result2;
        expect(rejected.json()).toMatchObject({ error: { code: "ENROLLMENT_EXPIRED" } });
        expect((await accessList(client)).origins).toEqual([
          { origin: C, enabled: true, bindingRevision: 1 },
        ]);
        expect(count(running, "webauthn_credentials")).toBe(1);
        expect(count(running, "trusted_devices")).toBe(1);
        expect(count(running, "browser_sessions")).toBe(1);
      } finally {
        client.close();
        await running.shutdown("test");
      }
    });
  });

  it("keeps 0.8.0 schema data, projects, credentials and disabled origins across a restart without reset", async () => {
    await withTempDir(async (dir) => {
      const first = await startCrossHost(dir);
      if (first === null) return;
      let registeredA: Awaited<ReturnType<typeof registerOrigin>> | undefined;
      let registeredB: Awaited<ReturnType<typeof registerOrigin>> | undefined;
      let projectId = "";
      let migrations = 0;
      let configBefore = "";
      try {
        registeredA = await registerOrigin({
          address: first.address,
          port: first.port,
          origin: A,
          client: first.client,
        });
        registeredB = await registerOrigin({
          address: first.address,
          port: first.port,
          origin: B,
          client: first.client,
        });
        const projectRoot = path.join(dir, "project");
        await mkdir(projectRoot);
        const created = await httpCall(first.address, first.port, {
          method: "POST",
          path: "/api/projects",
          headers: proxyHeaders(A, {
            cookie: authCookie(registeredA.sessionCookie),
            "x-csrf-token": registeredA.csrfToken,
          }),
          body: { rootPath: projectRoot, name: "Upgrade project" },
        });
        expect(created.statusCode).toBe(201);
        projectId = (created.json() as { id: string }).id;
        await first.client.request("access.setEnabled", {
          origin: B,
          enabled: false,
          bindingRevision: 1,
        });
        migrations = count(first.running, "__drizzle_migrations");
        configBefore = await readFile(path.join(dir, "config.json"), "utf8");
      } finally {
        first.client.close();
        await first.running.shutdown("test");
      }
      expect(registeredA).toBeDefined();
      expect(registeredB).toBeDefined();
      if (registeredA === undefined || registeredB === undefined) return;

      const second = await startCrossHostExisting(dir);
      if (second === null) return;
      try {
        expect(second.running.schemaVersion).toBe(41);
        expect(count(second.running, "__drizzle_migrations")).toBe(migrations);
        expect(await readFile(path.join(dir, "config.json"), "utf8")).toBe(configBefore);
        const bootstrapA = await httpCall(second.address, second.port, {
          path: "/api/bootstrap",
          headers: proxyHeaders(A),
        });
        expect(bootstrapA.json()).toMatchObject({
          initialized: true,
          auth: { pairingEnabled: true, passkeyEnabled: true, passkeyRegistered: true },
        });
        const projects = await httpCall(second.address, second.port, {
          path: "/api/projects",
          headers: proxyHeaders(A, {
            cookie: authCookie(registeredA.sessionCookie),
          }),
        });
        expect(projects.statusCode).toBe(200);
        expect(projects.json()).toMatchObject({
          projects: expect.arrayContaining([expect.objectContaining({ id: projectId })]),
        });
        expect((await accessList(second.client)).origins).toEqual([
          { origin: A, enabled: true, bindingRevision: 1 },
          { origin: B, enabled: false, bindingRevision: 2 },
        ]);
        expect(
          (
            await httpCall(second.address, second.port, {
              path: "/api/auth/session",
              headers: proxyHeaders(B, {
                cookie: authCookie(registeredB.sessionCookie),
              }),
            })
          ).statusCode,
        ).toBe(401);
        const disabledBootstrap = await httpCall(second.address, second.port, {
          path: "/api/bootstrap",
          headers: proxyHeaders(B),
        });
        expect(disabledBootstrap.json()).toMatchObject({
          auth: { pairingEnabled: false, passkeyEnabled: false, passkeyRegistered: false },
        });
        const loginA = await loginOrigin({
          address: second.address,
          port: second.port,
          origin: A,
          authenticator: registeredA.authenticator,
          counter: 1,
        });
        expect(loginA.verifyResponse.statusCode).toBe(200);
        expect(count(second.running, "webauthn_credentials")).toBe(2);

        await second.client.request("access.setEnabled", {
          origin: B,
          enabled: true,
          bindingRevision: 2,
        });
        expect(
          (
            await httpCall(second.address, second.port, {
              path: "/api/auth/session",
              headers: proxyHeaders(B, {
                cookie: authCookie(registeredB.sessionCookie),
              }),
            })
          ).statusCode,
        ).toBe(401);
        const loginB = await loginOrigin({
          address: second.address,
          port: second.port,
          origin: B,
          authenticator: registeredB.authenticator,
          counter: 1,
        });
        expect(loginB.verifyResponse.statusCode).toBe(200);
        expect(count(second.running, "webauthn_credentials")).toBe(2);
        const projectsB = await httpCall(second.address, second.port, {
          path: "/api/projects",
          headers: proxyHeaders(B, { cookie: authCookie(loginB.sessionCookie) }),
        });
        expect(projectsB.statusCode).toBe(200);
        expect(projectsB.json()).toMatchObject({
          projects: expect.arrayContaining([expect.objectContaining({ id: projectId })]),
        });
      } finally {
        second.client.close();
        await second.running.shutdown("test");
      }
    });
  });
});

function entryHeadersFor(origin: string, extra: Record<string, string> = {}) {
  const url = new URL(origin);
  if (url.protocol === "https:") return proxyHeaders(origin, extra);
  return { host: url.host, origin, ...extra };
}

async function startCrossHostExisting(dir: string) {
  const address = privateIpv4();
  if (address === null) return null;
  const config = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8")) as {
    server: { host: string; port: number };
  };
  const running = await startServer({
    env: {
      LARNESS_DATA_DIR: dir,
      LARNESS_PORT: String(config.server.port),
      LARNESS_HOST: "0.0.0.0",
    },
    logDestination: createLogSink().stream,
    rateLimiter: new TestRateLimiter(),
    titleSummarizer: false,
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });
  return { address, port: config.server.port, running, client };
}
