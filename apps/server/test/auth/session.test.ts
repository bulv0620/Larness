import { randomBytes } from "node:crypto";
import { stat } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  csrfKeyPath,
  csrfTokenFor,
  loadOrCreateCsrfKey,
  verifyCsrfToken,
} from "../../src/auth/csrf.js";
import { issueSession, resolveActiveSession } from "../../src/auth/sessions.js";
import { hashToken } from "../../src/auth/tokens.js";
import { openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import { createTrustedDevice } from "../../src/db/repositories/trusted-devices.js";
import { withTempDir } from "../helpers.js";

async function setup(dir: string) {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);
  return opened;
}

describe("session and CSRF primitives", () => {
  it("creates a 0600 CSRF key and reuses it", async () => {
    await withTempDir(async (dir) => {
      const key = await loadOrCreateCsrfKey(dir);
      expect(key).toHaveLength(32);

      if (process.platform !== "win32") {
        expect((await stat(csrfKeyPath(dir))).mode & 0o777).toBe(0o600);
      }

      const again = await loadOrCreateCsrfKey(dir);
      expect(again.equals(key)).toBe(true);
    });
  });

  it("derives and verifies session-bound CSRF tokens", () => {
    const key = randomBytes(32);
    const token = csrfTokenFor("bs_1", key);

    expect(verifyCsrfToken(token, "bs_1", key)).toBe(true);
    expect(verifyCsrfToken(token, "bs_2", key)).toBe(false);
    expect(verifyCsrfToken(token, "bs_1", randomBytes(32))).toBe(false);
  });

  it("binds passkey sessions to their source origin and rejects legacy once rows", async () => {
    await withTempDir(async (dir) => {
      const opened = await setup(dir);
      try {
        const device = createTrustedDevice(opened.db, { label: "test", createdAt: 1 });
        const issued = issueSession(opened.db, {
          deviceId: device.id,
          origin: "https://a.example.test",
          now: 1_000,
          ttlMinutes: 60,
        });
        expect(issued.session.kind).toBe("passkey");
        expect(issued.session.origin).toBe("https://a.example.test");
        expect(
          resolveActiveSession(opened.db, issued.token, {
            now: 2_000,
            origin: "https://a.example.test",
          }),
        ).not.toBeNull();
        expect(
          resolveActiveSession(opened.db, issued.token, {
            now: 2_000,
            origin: "https://b.example.test",
          }),
        ).toBeNull();
        expect(
          resolveActiveSession(opened.db, issued.token, {
            now: 2_000,
            origin: "http://localhost:3210",
          }),
        ).toBeNull();
        expect(resolveActiveSession(opened.db, issued.token, { now: 2_000 })).not.toBeNull();

        const onceToken = "legacy-once-token";
        opened.sqlite
          .prepare(
            "INSERT INTO browser_sessions (id, device_id, token_hash, kind, origin, created_at, last_seen_at, expires_at) VALUES (?, NULL, ?, 'once', ?, ?, ?, ?)",
          )
          .run("bs_once", hashToken(onceToken), "https://a.example.test", 1_000, 1_000, 61_000);
        expect(
          resolveActiveSession(opened.db, onceToken, {
            now: 2_000,
            origin: "https://a.example.test",
          }),
        ).toBeNull();

        const legacy = issueSession(opened.db, {
          deviceId: device.id,
          now: 1_000,
          ttlMinutes: 60,
        });
        expect(legacy.session.origin).toBeNull();
        expect(
          resolveActiveSession(opened.db, legacy.token, {
            now: 2_000,
            origin: "https://a.example.test",
          }),
        ).toBeNull();
      } finally {
        opened.close();
      }
    });
  });

  it("enforces absolute and idle session expiry", async () => {
    await withTempDir(async (dir) => {
      const opened = await setup(dir);

      try {
        const issued = issueSession(opened.db, {
          now: 1_000,
          ttlMinutes: 60,
        });

        expect(resolveActiveSession(opened.db, issued.token, { now: 2_000 })).not.toBeNull();
        expect(
          resolveActiveSession(opened.db, issued.token, { now: 1_000 + 60 * 60_000 + 1 }),
        ).toBeNull();
        expect(
          resolveActiveSession(opened.db, issued.token, {
            now: 1_000 + 31 * 60_000,
            idleTtlMinutes: 30,
          }),
        ).toBeNull();

        opened.sqlite
          .prepare("UPDATE browser_sessions SET revoked_at = ? WHERE id = ?")
          .run(5_000, issued.session.id);
        expect(resolveActiveSession(opened.db, issued.token, { now: 6_000 })).toBeNull();
      } finally {
        opened.close();
      }
    });
  });
});
