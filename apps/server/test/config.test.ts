import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_APP_CONFIG,
  deriveWebAuthn,
  localBrowserUrl,
  serializeConfig,
} from "@larness/shared";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/bootstrap/config.js";
import { testConfig, withTempDir, writeConfig } from "./helpers.js";

describe("loadConfig", () => {
  it("uses defaults when config.json is absent", async () => {
    await withTempDir(async (dir) => {
      const loaded = await loadConfig({ dataDir: dir, env: {} });

      expect(loaded.source).toBe("defaults");
      expect(loaded.config.version).toBe(1);
      expect(loaded.config.server).toEqual({ host: "127.0.0.1", port: 3210 });
      expect(loaded.config.preview).toEqual({ enabled: true, port: 3211 });
      expect(loaded.config.logging).toEqual({ level: "info", retentionDays: 14 });
      expect(loaded.config.updates).toEqual({
        channel: "stable",
        autoCheck: true,
        autoInstall: false,
      });
      expect(loaded.config).not.toHaveProperty("auth");
      expect(loaded.config).not.toHaveProperty("webauthn");
      expect(loaded.webAuthn).toMatchObject({
        enabled: true,
        origin: "http://localhost:3210",
        rpId: "localhost",
        rpName: "Larness",
        reason: null,
      });
    });
  });

  it("normalizes localhost origins and browser URLs for the default HTTP port 80", async () => {
    expect(deriveWebAuthn({ port: 80 })).toMatchObject({
      enabled: true,
      origin: "http://localhost",
      rpId: "localhost",
      reason: null,
    });
    expect(deriveWebAuthn({ port: 3210 }).origin).toBe("http://localhost:3210");
    expect(localBrowserUrl("127.0.0.1", 80)).toBe("http://localhost");
    expect(localBrowserUrl("0.0.0.0", 80)).toBe("http://localhost");
    expect(localBrowserUrl("127.0.0.1", 3210)).toBe("http://localhost:3210");
    expect(localBrowserUrl("192.168.1.20", 80)).toBe("http://192.168.1.20");

    await withTempDir(async (dir) => {
      await writeConfig(dir, { server: { host: "127.0.0.1", port: 80 } });
      const loaded = await loadConfig({ dataDir: dir, env: {} });
      expect(loaded.webAuthn.origin).toBe("http://localhost");
    });
  });

  it("accepts a minimal two-field access configuration", async () => {
    await withTempDir(async (dir) => {
      await writeFile(
        path.join(dir, "config.json"),
        JSON.stringify({ server: { host: "0.0.0.0", port: 4000 } }),
        { mode: 0o600 },
      );

      const loaded = await loadConfig({ dataDir: dir, env: {} });

      expect(loaded.source).toBe("file");
      expect(loaded.config.server).toEqual({ host: "0.0.0.0", port: 4000 });
      expect(loaded.config.logging).toEqual({ level: "info", retentionDays: 14 });
      expect(loaded.config.updates).toEqual({
        channel: "stable",
        autoCheck: true,
        autoInstall: false,
      });
      expect(loaded.config.preview).toEqual({ enabled: true, port: 3211 });
      expect(loaded.config).not.toHaveProperty("auth");
      expect(loaded.config).not.toHaveProperty("webauthn");
      expect(loaded.config.server).not.toHaveProperty("publicUrl");
      expect(loaded.config.server).not.toHaveProperty("trustedProxies");
      expect(loaded.webAuthn.origin).toBe("http://localhost:4000");
    });
  });

  it("defaults omitted access fields and other sections", async () => {
    await withTempDir(async (dir) => {
      await writeConfig(dir, { server: { port: 4321 } });
      const partial = await loadConfig({ dataDir: dir, env: {} });
      expect(partial.config.server).toEqual({ host: "127.0.0.1", port: 4321 });

      await writeConfig(dir, {});
      const empty = await loadConfig({ dataDir: dir, env: {} });
      expect(empty.config).toEqual(DEFAULT_APP_CONFIG);
    });
  });

  it("loads non-access settings while keeping only host and port in server", async () => {
    await withTempDir(async (dir) => {
      await writeConfig(
        dir,
        testConfig({
          server: { host: "127.0.0.1", port: 4000 },
          logging: { level: "debug", retentionDays: 30 },
          preview: { enabled: false, port: 4211 },
        }),
      );

      const loaded = await loadConfig({ dataDir: dir, env: {} });

      expect(loaded.source).toBe("file");
      expect(loaded.config.server).toEqual({ host: "127.0.0.1", port: 4000 });
      expect(loaded.config.logging.retentionDays).toBe(30);
      expect(loaded.config.preview).toEqual({ enabled: false, port: 4211 });
    });
  });

  it("lets only access environment variables override the file without ignoring bad values", async () => {
    await withTempDir(async (dir) => {
      await writeConfig(dir, testConfig({ server: { host: "127.0.0.1", port: 3210 } }));

      const loaded = await loadConfig({
        dataDir: dir,
        env: {
          LARNESS_HOST: "0.0.0.0",
          LARNESS_PORT: "4321",
          LARNESS_PUBLIC_URL: "https://ignored.example.com",
          LARNESS_LOG_LEVEL: "warn",
        },
      });

      expect(loaded.config.server).toEqual({ host: "0.0.0.0", port: 4321 });
      expect(loaded.config.logging.level).toBe("warn");
      expect(loaded.webAuthn.origin).toBe("http://localhost:4321");
      expect(loaded.config).not.toHaveProperty("publicUrl");

      await expect(loadConfig({ dataDir: dir, env: { LARNESS_PORT: "70000" } })).rejects.toThrow(
        /LARNESS_PORT/,
      );
      await expect(loadConfig({ dataDir: dir, env: { LARNESS_PORT: "abc" } })).rejects.toThrow(
        /LARNESS_PORT/,
      );
    });
  });

  it("rejects every removed access key with removal paths and a minimal example", async () => {
    await withTempDir(async (dir) => {
      const oldConfig = {
        version: 1,
        server: {
          host: "127.0.0.1",
          port: 3210,
          publicUrl: "https://private.example.com",
          trustedProxies: ["10.9.8.7"],
        },
        auth: {
          sessionTtlMinutes: 720,
          idleTtlMinutes: 30,
          requireHttpsForRemote: true,
        },
        webauthn: {
          rpId: "private.example.com",
          rpName: "Larness",
          origin: "https://private.example.com",
        },
      };
      const file = await writeConfig(dir, oldConfig);
      const before = await readFile(file, "utf8");

      let error: unknown;
      try {
        await loadConfig({ dataDir: dir, env: {} });
      } catch (caught) {
        error = caught;
      }

      expect(error).toBeInstanceOf(ConfigError);
      const message = (error as ConfigError).message;
      for (const pathName of ["server.publicUrl", "server.trustedProxies", "auth", "webauthn"]) {
        expect(message).toContain(pathName);
      }
      expect(message).toContain('"server"');
      expect(message).toContain('"host"');
      expect(message).toContain('"port"');
      expect(message).not.toContain("private.example.com");
      expect(message).not.toContain("10.9.8.7");
      expect(await readFile(file, "utf8")).toBe(before);
    });
  });

  it.each([
    ["server.publicUrl", { server: { host: "127.0.0.1", port: 3210, publicUrl: null } }],
    ["server.trustedProxies", { server: { host: "127.0.0.1", port: 3210, trustedProxies: [] } }],
    ["auth", { auth: {} }],
    ["webauthn", { webauthn: {} }],
  ])("rejects legacy config key %s", async (key, raw) => {
    await withTempDir(async (dir) => {
      await writeConfig(dir, raw);
      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toThrow(key);
    });
  });

  it("rejects invalid JSON", async () => {
    await withTempDir(async (dir) => {
      await writeConfig(dir);
      await writeFile(path.join(dir, "config.json"), "{ not json", { mode: 0o600 });

      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toBeInstanceOf(ConfigError);
      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toThrow(/valid JSON/);
    });
  });

  it("rejects schema violations including unknown and misspelled keys", async () => {
    await withTempDir(async (dir) => {
      await writeConfig(dir, { ...testConfig(), extra: true });
      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toThrow(/extra/);

      await writeConfig(dir, { server: { host: "127.0.0.1", port: 3210, prot: 3210 } });
      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toThrow(/server\.prot|prot/);
    });
  });

  it("rejects invalid ports, types, hosts and unknown versions", async () => {
    await withTempDir(async (dir) => {
      await writeConfig(dir, testConfig({ server: { port: 70000 } }));
      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toThrow(/server\.port/);

      await writeConfig(dir, { server: { host: "127.0.0.1", port: "3210" } });
      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toThrow(/server\.port/);

      await writeConfig(dir, { server: { host: "", port: 3210 } });
      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toThrow(/server\.host/);

      await writeConfig(dir, { version: 2, server: { host: "127.0.0.1", port: 3210 } });
      await expect(loadConfig({ dataDir: dir, env: {} })).rejects.toThrow(/version/);
    });
  });

  it("serializes complete runtime config without removed keys", () => {
    const text = serializeConfig(testConfig());
    const parsed = JSON.parse(text) as Record<string, unknown>;
    expect(parsed.version).toBe(1);
    expect(parsed.server).toEqual({ host: "127.0.0.1", port: 3210 });
    expect(parsed).not.toHaveProperty("auth");
    expect(parsed).not.toHaveProperty("webauthn");
    expect(text.endsWith("\n")).toBe(true);
  });
});
