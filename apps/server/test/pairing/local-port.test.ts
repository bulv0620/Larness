import { randomBytes } from "node:crypto";
import path from "node:path";
import { deriveWebAuthn } from "@larness/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import { createAuthSettings } from "../../src/db/repositories/auth-settings.js";
import { createDeviceRequest } from "../../src/db/repositories/device-requests.js";
import { createIpcHandler } from "../../src/ipc/handlers.js";
import { testConfig, withTempDir } from "../helpers.js";
import {
  authenticationResponse,
  createSoftwareAuthenticator,
  registrationResponse,
} from "../webauthn/authenticator.js";

function setCookieHeader(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join("; ") : (value ?? "");
}

function cookieValue(header: string, name: string): string {
  return new RegExp(`${name}=([^;]+)`).exec(header)?.[1] ?? "";
}

describe("localhost default port normalization", () => {
  it("supports TUI approval, registration and login on port 80 without binding it", async () => {
    await withTempDir(async (dir) => {
      const opened = openDatabase(path.join(dir, "larness.db"));
      runMigrations(opened.db);
      createAuthSettings(opened.db, { adminHash: "hash", initializedAt: 1, now: 1 });
      const config = testConfig({ server: { host: "127.0.0.1", port: 80 } });
      const webAuthn = deriveWebAuthn({ port: 80 });
      const csrfKey = randomBytes(32);
      const app = createApp({
        services: { db: opened.db, dataDir: dir, config, webAuthn, csrfKey },
      });
      const ipc = createIpcHandler({
        db: opened.db,
        dataDir: dir,
        config,
        webAuthn,
        csrfKey,
        requestShutdown: () => undefined,
        env: {},
      });
      const context = { client: "tui", ipcClients: 1 };
      try {
        const host = "localhost";
        const origin = "http://localhost";
        const createdResponse = await app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { host, origin },
          payload: {},
        });
        expect(createdResponse.statusCode).toBe(201);
        const created = createdResponse.json() as { requestId: string; pollToken: string };

        const listed = (await ipc(
          { id: "1", method: "pairing.list", params: { status: "pending" } },
          context,
        )) as {
          requests: Array<{
            requestId: string;
            clientOrigin: string;
            accessKind: string;
            bindingRevision: number;
          }>;
        };
        expect(listed.requests.find((item) => item.requestId === created.requestId)).toMatchObject({
          clientOrigin: origin,
          accessKind: "localhost",
          bindingRevision: 0,
        });

        const approved = (await ipc(
          {
            id: "2",
            method: "pairing.approve",
            params: {
              requestId: created.requestId,
              accessConfirmation: {
                origin,
                accessKind: "localhost",
                bindingRevision: 0,
              },
            },
          },
          context,
        )) as { code: string };

        const redeemed = await app.inject({
          method: "POST",
          url: "/api/pairing/redeem",
          headers: { host, origin, "x-pairing-token": created.pollToken },
          payload: { requestId: created.requestId, code: approved.code },
        });
        expect(redeemed.statusCode).toBe(200);
        expect(redeemed.json()).toMatchObject({ status: "passkey_required" });
        const enrollmentCookie = cookieValue(
          setCookieHeader(redeemed.headers["set-cookie"]),
          "larness_enrollment",
        );
        expect(enrollmentCookie).toBeTruthy();

        const authenticator = createSoftwareAuthenticator();
        const cookie = `larness_enrollment=${enrollmentCookie}`;
        const optionsResponse = await app.inject({
          method: "POST",
          url: "/api/webauthn/registration/options",
          headers: { host, origin, cookie },
        });
        expect(optionsResponse.statusCode).toBe(200);
        const options = optionsResponse.json() as {
          challengeId: string;
          options: { challenge: string; rp: { id: string } };
        };
        expect(options.options.rp.id).toBe("localhost");

        const registered = await app.inject({
          method: "POST",
          url: "/api/webauthn/registration/verify",
          headers: { host, origin, cookie },
          payload: {
            challengeId: options.challengeId,
            response: registrationResponse(authenticator, {
              challenge: options.options.challenge,
              origin,
              rpId: "localhost",
            }),
          },
        });
        expect(registered.statusCode).toBe(201);
        expect(registered.json()).toMatchObject({ kind: "passkey" });
        expect(setCookieHeader(registered.headers["set-cookie"])).toContain("larness_session=");
        expect(opened.sqlite.prepare("SELECT origin FROM browser_sessions LIMIT 1").get()).toEqual({
          origin,
        });

        const authOptionsResponse = await app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/options",
          headers: { host, origin },
        });
        expect(authOptionsResponse.statusCode).toBe(200);
        const authOptions = authOptionsResponse.json() as {
          challengeId: string;
          options: { challenge: string };
        };
        const loggedIn = await app.inject({
          method: "POST",
          url: "/api/webauthn/authentication/verify",
          headers: { host, origin },
          payload: {
            challengeId: authOptions.challengeId,
            response: authenticationResponse(authenticator, {
              challenge: authOptions.options.challenge,
              origin,
              rpId: "localhost",
              counter: 1,
            }),
          },
        });
        expect(loggedIn.statusCode).toBe(200);
        expect(loggedIn.json()).toMatchObject({ kind: "passkey" });
      } finally {
        await app.close();
        opened.close();
      }
    });
  });

  it("still rejects a localhost origin on the wrong port", async () => {
    await withTempDir(async (dir) => {
      const opened = openDatabase(path.join(dir, "larness.db"));
      runMigrations(opened.db);
      createAuthSettings(opened.db, { adminHash: "hash", initializedAt: 1, now: 1 });
      const config = testConfig({ server: { host: "127.0.0.1", port: 80 } });
      const webAuthn = deriveWebAuthn({ port: 80 });
      const csrfKey = randomBytes(32);
      const app = createApp({
        services: { db: opened.db, dataDir: dir, config, webAuthn, csrfKey },
      });
      const ipc = createIpcHandler({
        db: opened.db,
        dataDir: dir,
        config,
        webAuthn,
        csrfKey,
        requestShutdown: () => undefined,
        env: {},
      });
      const context = { client: "tui", ipcClients: 1 };
      try {
        const rejected = await app.inject({
          method: "POST",
          url: "/api/pairing/requests",
          headers: { host: "localhost", origin: "http://localhost:3210" },
          payload: {},
        });
        expect(rejected.statusCode).toBe(403);
        expect(rejected.json()).toMatchObject({ error: { code: "ORIGIN_INVALID" } });

        const wrong = createDeviceRequest(opened.db, {
          shortCode: "200001",
          pollTokenHash: "poll-wrong-port",
          clientOrigin: "http://localhost:3210",
          accessKind: "localhost",
          bindingRevision: 0,
          createdAt: 1,
          expiresAt: Date.now() + 600_000,
        });
        const listed = (await ipc(
          { id: "3", method: "pairing.list", params: { status: "pending" } },
          context,
        )) as { requests: Array<{ requestId: string; bindingRevision: number }> };
        expect(listed.requests.find((item) => item.requestId === wrong.id)?.bindingRevision).toBe(
          0,
        );
        await expect(
          ipc(
            {
              id: "4",
              method: "pairing.approve",
              params: {
                requestId: wrong.id,
                accessConfirmation: {
                  origin: "http://localhost:3210",
                  accessKind: "localhost",
                  bindingRevision: 0,
                },
              },
            },
            context,
          ),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
      } finally {
        await app.close();
        opened.close();
      }
    });
  });
});
