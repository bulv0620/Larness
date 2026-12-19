import { cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../../src/db/client.js";
import {
  appliedMigrationCount,
  migrationsDirectory,
  quickCheck,
  runMigrations,
} from "../../src/db/migrate.js";
import { withTempDir } from "../helpers.js";

async function previousMigrations(dir: string): Promise<string> {
  const target = path.join(dir, "old-drizzle");
  await cp(migrationsDirectory(), target, { recursive: true });
  const journalPath = path.join(target, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
    entries: { tag: string }[];
  };
  const keep = journal.entries.findIndex((entry) => entry.tag === "0039_user_input_requests");
  if (keep === -1) throw new Error("missing 0039 journal entry");
  const removed = journal.entries.slice(keep + 1);
  journal.entries = journal.entries.slice(0, keep + 1);
  await writeFile(journalPath, JSON.stringify(journal));
  for (const entry of removed) {
    await rm(path.join(target, `${entry.tag}.sql`), { force: true });
  }
  return target;
}

function columnNames(sqlite: ReturnType<typeof openDatabase>["sqlite"], table: string): string[] {
  return (sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
    (column) => column.name,
  );
}

describe("management access migration", () => {
  it("migrates a minimal legacy database, backfills RP ownership and keeps projects and credentials", async () => {
    await withTempDir(async (dir) => {
      const oldMigrations = await previousMigrations(dir);
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db, oldMigrations);
        expect(appliedMigrationCount(opened.sqlite)).toBe(39);

        opened.sqlite.exec(`
          INSERT INTO projects (id, name, root_path, real_path, created_at, updated_at)
            VALUES ('prj_old', 'Legacy', '/tmp/legacy', '/tmp/legacy', 1, 1);
          INSERT INTO sessions
            (id, project_id, workspace_path, title, created_at, updated_at, last_activity_at)
            VALUES ('ses_old', 'prj_old', '/tmp/legacy', 'Keep me', 1, 1, 1);

          INSERT INTO device_requests
            (id, short_code, status, decision, client_origin, poll_token_hash, created_at, expires_at)
            VALUES
              ('pair_remote', '100001', 'redeemed', 'trust', 'https://agent.example.test', 'p1', 1, 1000),
              ('pair_local', '100002', 'redeemed', 'trust', 'http://localhost:3210', 'p2', 1, 1000),
              ('pair_pending', '100003', 'pending', NULL, 'http://localhost:3210', 'p3', 1, 1000),
              ('pair_approved', '100004', 'approved', 'trust', 'https://agent.example.test', 'p4', 1, 1000),
              ('pair_enrolling', '100005', 'enrollment_pending', 'trust', 'https://agent.example.test', 'p5', 1, 1000),
              ('pair_bad', '100006', 'redeemed', 'trust', 'not-an-origin', 'p6', 1, 1000);

          UPDATE device_requests
            SET code_hash = 'code', code_expires_at = 500,
                enrollment_token_hash = 'enroll', enrollment_expires_at = 500
            WHERE id IN ('pair_approved', 'pair_enrolling');

          INSERT INTO trusted_devices
            (id, label, created_by_request_id, created_at)
            VALUES
              ('dev_remote', 'Remote', 'pair_remote', 1),
              ('dev_local', 'Local', 'pair_local', 1),
              ('dev_bad', 'Bad', 'pair_bad', 1),
              ('dev_unknown', 'Unknown', NULL, 1);

          INSERT INTO webauthn_credentials
            (id, device_id, credential_id, public_key, created_at)
            VALUES
              ('cred_remote', 'dev_remote', 'credential-remote', 'key', 1),
              ('cred_local', 'dev_local', 'credential-local', 'key', 1),
              ('cred_bad', 'dev_bad', 'credential-bad', 'key', 1),
              ('cred_unknown', 'dev_unknown', 'credential-unknown', 'key', 1);

          INSERT INTO webauthn_challenges
            (id, type, challenge, request_id, created_at, expires_at)
            VALUES
              ('chl_active', 'authentication', 'challenge-active', NULL, 1, 1000),
              ('chl_consumed', 'authentication', 'challenge-used', NULL, 1, 1000);

          UPDATE webauthn_challenges SET consumed_at = 50 WHERE id = 'chl_consumed';

          INSERT INTO browser_sessions
            (id, device_id, token_hash, kind, created_at, last_seen_at, expires_at, revoked_at)
            VALUES
              ('bs_once', NULL, 'hash-once', 'once', 1, 1, 1000, NULL),
              ('bs_passkey', 'dev_remote', 'hash-passkey', 'passkey', 1, 1, 1000, NULL),
              ('bs_revoked', NULL, 'hash-revoked', 'once', 1, 1, 1000, 55);
        `);

        runMigrations(opened.db);

        expect(appliedMigrationCount(opened.sqlite)).toBe(41);
        expect(quickCheck(opened.sqlite)).toBe(true);
        expect(columnNames(opened.sqlite, "device_requests")).toEqual(
          expect.arrayContaining(["access_kind", "binding_revision"]),
        );
        expect(columnNames(opened.sqlite, "browser_sessions")).toContain("origin");
        expect(columnNames(opened.sqlite, "webauthn_challenges")).toContain("origin");
        expect(columnNames(opened.sqlite, "webauthn_credentials")).toContain("rp_id");

        const credential = (id: string) =>
          opened.sqlite.prepare("SELECT rp_id FROM webauthn_credentials WHERE id = ?").get(id) as {
            rp_id: string | null;
          };
        expect(credential("cred_remote").rp_id).toBe("agent.example.test");
        expect(credential("cred_local").rp_id).toBe("localhost");
        expect(credential("cred_bad").rp_id).toBeNull();
        expect(credential("cred_unknown").rp_id).toBeNull();

        const request = (id: string) =>
          opened.sqlite.prepare("SELECT * FROM device_requests WHERE id = ?").get(id) as {
            status: string;
            access_kind: string | null;
            code_hash: string | null;
            enrollment_token_hash: string | null;
          };
        expect(request("pair_remote")).toMatchObject({
          status: "redeemed",
          access_kind: "https",
        });
        expect(request("pair_local")).toMatchObject({
          status: "redeemed",
          access_kind: "localhost",
        });
        for (const id of ["pair_pending", "pair_approved", "pair_enrolling"]) {
          expect(request(id)).toMatchObject({
            status: "expired",
            code_hash: null,
            enrollment_token_hash: null,
          });
        }

        const sessions = opened.sqlite
          .prepare("SELECT id, origin, revoked_at FROM browser_sessions ORDER BY id")
          .all() as { id: string; origin: string | null; revoked_at: number | null }[];
        expect(sessions).toEqual([
          { id: "bs_once", origin: null, revoked_at: expect.any(Number) },
          { id: "bs_passkey", origin: null, revoked_at: expect.any(Number) },
          { id: "bs_revoked", origin: null, revoked_at: 55 },
        ]);

        const challenges = opened.sqlite
          .prepare("SELECT id, origin, consumed_at FROM webauthn_challenges ORDER BY id")
          .all() as { id: string; origin: string | null; consumed_at: number | null }[];
        expect(challenges).toEqual([
          { id: "chl_active", origin: null, consumed_at: expect.any(Number) },
          { id: "chl_consumed", origin: null, consumed_at: 50 },
        ]);

        expect(opened.sqlite.prepare("SELECT id FROM projects").all()).toEqual([{ id: "prj_old" }]);
        expect(opened.sqlite.prepare("SELECT id FROM sessions").all()).toEqual([{ id: "ses_old" }]);
        expect(opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get()).toEqual({
          n: 4,
        });
        expect(
          opened.sqlite.prepare("SELECT count(*) AS n FROM webauthn_credentials").get(),
        ).toEqual({ n: 4 });
        expect(
          opened.sqlite
            .prepare("SELECT origin, enabled, revision FROM access_origins ORDER BY origin")
            .all(),
        ).toEqual([{ origin: "https://agent.example.test", enabled: 0, revision: 1 }]);
      } finally {
        opened.close();
      }
    });
  });

  it("migrates an empty database to the new schema with all new columns", async () => {
    await withTempDir(async (dir) => {
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db);
        expect(appliedMigrationCount(opened.sqlite)).toBe(41);
        expect(columnNames(opened.sqlite, "device_requests")).toEqual(
          expect.arrayContaining(["access_kind", "binding_revision"]),
        );
        expect(columnNames(opened.sqlite, "browser_sessions")).toContain("origin");
        expect(columnNames(opened.sqlite, "webauthn_challenges")).toContain("origin");
        expect(columnNames(opened.sqlite, "webauthn_credentials")).toContain("rp_id");
        expect(
          opened.sqlite.prepare("SELECT count(*) AS n FROM webauthn_credentials").get(),
        ).toEqual({ n: 0 });
        expect(opened.sqlite.prepare("SELECT count(*) AS n FROM access_origins").get()).toEqual({
          n: 0,
        });
      } finally {
        opened.close();
      }
    });
  });

  it("rejects corrupt database files instead of fabricating access state", async () => {
    await withTempDir(async (dir) => {
      const file = path.join(dir, "larness.db");
      await writeFile(file, "corrupt", { mode: 0o600 });
      expect(() => openDatabase(file)).toThrow();
    });
  });
});
