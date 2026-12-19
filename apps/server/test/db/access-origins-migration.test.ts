import { readFileSync } from "node:fs";
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startServer } from "../../src/bootstrap/start.js";
import { openDatabase } from "../../src/db/client.js";
import {
  AccessMigrationError,
  appliedMigrationCount,
  migrationsDirectory,
  quickCheck,
  runMigrations,
} from "../../src/db/migrate.js";
import { createLogSink, getFreePort, withTempDir } from "../helpers.js";

async function migrationsThrough40(dir: string): Promise<string> {
  const target = path.join(dir, "old-drizzle");
  await cp(migrationsDirectory(), target, { recursive: true });
  const journalPath = path.join(target, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
    entries: { tag: string }[];
  };
  const latest = journal.entries.at(-1);
  if (latest?.tag !== "0041_access_origins") throw new Error("unexpected latest migration");
  journal.entries = journal.entries.slice(0, -1);
  await writeFile(journalPath, JSON.stringify(journal));
  await rm(path.join(target, `${latest.tag}.sql`), { force: true });
  return target;
}

function latestMigrationWhen(): number {
  const journal = JSON.parse(
    readFileSync(path.join(migrationsDirectory(), "meta", "_journal.json"), "utf8"),
  ) as { entries: { tag: string; when: number }[] };
  const entry = journal.entries.find((item) => item.tag === "0041_access_origins");
  if (entry === undefined) throw new Error("missing 0041 journal entry");
  return entry.when;
}

const BASE_LEGACY_SQL = `
  INSERT INTO projects (id, name, root_path, real_path, created_at, updated_at)
    VALUES ('prj_keep', 'Keep', '/tmp/keep', '/tmp/keep', 1, 1);
  INSERT INTO sessions
    (id, project_id, workspace_path, title, created_at, updated_at, last_activity_at)
    VALUES ('ses_keep', 'prj_keep', '/tmp/keep', 'Keep me', 1, 1, 1);
  INSERT INTO device_requests
    (id, short_code, status, client_origin, poll_token_hash, created_at, expires_at)
    VALUES
      ('pair_good', '100001', 'redeemed', 'https://agent.example.test', 'p1', 1, 1000),
      ('pair_port', '100002', 'redeemed', 'https://other.example.test:8443', 'p2', 1, 1000),
      ('pair_mismatch', '100003', 'redeemed', 'https://mismatch.example.test', 'p3', 1, 1000),
      ('pair_ip', '100004', 'redeemed', 'https://203.0.113.10', 'p4', 1, 1000),
      ('pair_unknown', '100005', 'redeemed', 'https://unknown.example.test', 'p5', 1, 1000),
      ('pair_local', '100006', 'redeemed', 'http://localhost:3210', 'p6', 1, 1000),
      ('pair_pending', '100007', 'pending', 'http://localhost:3210', 'p7', 1, 1000),
      ('pair_approved', '100008', 'approved', 'https://agent.example.test', 'p8', 1, 1000),
      ('pair_enrolling', '100009', 'enrollment_pending', 'https://agent.example.test', 'p9', 1, 1000);
  UPDATE device_requests
    SET code_hash = 'code', code_expires_at = 500,
        enrollment_token_hash = 'enroll', enrollment_expires_at = 500
    WHERE id IN ('pair_approved', 'pair_enrolling');
  INSERT INTO trusted_devices (id, label, created_by_request_id, created_at)
    VALUES
      ('dev_good', 'Good', 'pair_good', 1),
      ('dev_port', 'Port', 'pair_port', 1),
      ('dev_mismatch', 'Mismatch', 'pair_mismatch', 1),
      ('dev_ip', 'IP', 'pair_ip', 1),
      ('dev_unknown', 'Unknown', 'pair_unknown', 1),
      ('dev_local', 'Local', 'pair_local', 1);
  INSERT INTO webauthn_credentials
    (id, device_id, credential_id, public_key, rp_id, created_at)
    VALUES
      ('cred_good', 'dev_good', 'credential-good', 'key', 'agent.example.test', 1),
      ('cred_port', 'dev_port', 'credential-port', 'key', 'other.example.test', 1),
      ('cred_mismatch', 'dev_mismatch', 'credential-mismatch', 'key', 'different.example.test', 1),
      ('cred_ip', 'dev_ip', 'credential-ip', 'key', '203.0.113.10', 1),
      ('cred_unknown', 'dev_unknown', 'credential-unknown', 'key', NULL, 1),
      ('cred_local', 'dev_local', 'credential-local', 'key', 'localhost', 1);
  INSERT INTO webauthn_challenges (id, type, challenge, created_at, expires_at)
    VALUES
      ('chl_active', 'authentication', 'challenge-active', 1, 1000),
      ('chl_used', 'authentication', 'challenge-used', 1, 1000);
  UPDATE webauthn_challenges SET consumed_at = 50 WHERE id = 'chl_used';
  INSERT INTO browser_sessions
    (id, device_id, token_hash, kind, origin, created_at, last_seen_at, expires_at, revoked_at)
    VALUES
      ('bs_passkey', 'dev_good', 'hash-passkey', 'passkey', 'https://agent.example.test', 1, 1, 1000, NULL),
      ('bs_revoked', 'dev_good', 'hash-revoked', 'passkey', 'https://agent.example.test', 1, 1, 1000, 55),
      ('bs_once', NULL, 'hash-once', 'once', 'http://localhost:3210', 1, 1, 1000, NULL);
`;

describe("0041 access origins migration", () => {
  it("migrates an empty database to per-origin storage", async () => {
    await withTempDir(async (dir) => {
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db);
        expect(appliedMigrationCount(opened.sqlite)).toBe(41);
        expect(quickCheck(opened.sqlite)).toBe(true);
        expect(opened.sqlite.prepare("SELECT count(*) AS n FROM access_origins").get()).toEqual({
          n: 0,
        });
      } finally {
        opened.close();
      }
    });
  });

  it("inherits a valid legacy binding as enabled and revokes old sessions, challenges and in-flight requests", async () => {
    await withTempDir(async (dir) => {
      const oldMigrations = await migrationsThrough40(dir);
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db, oldMigrations);
        expect(appliedMigrationCount(opened.sqlite)).toBe(40);
        opened.sqlite.exec(BASE_LEGACY_SQL);
        opened.sqlite.exec(`
          INSERT INTO app_meta (key, value, updated_at)
            VALUES ('access_external_origin', 'https://bound.example.test', 100),
                   ('access_binding_revision', '3', 100);
        `);

        runMigrations(opened.db);

        expect(appliedMigrationCount(opened.sqlite)).toBe(41);
        expect(quickCheck(opened.sqlite)).toBe(true);
        expect(
          opened.sqlite
            .prepare("SELECT origin, enabled, revision FROM access_origins ORDER BY origin")
            .all(),
        ).toEqual([
          { origin: "https://agent.example.test", enabled: 0, revision: 1 },
          { origin: "https://bound.example.test", enabled: 1, revision: 3 },
          { origin: "https://other.example.test:8443", enabled: 0, revision: 1 },
        ]);
        expect(
          opened.sqlite
            .prepare(
              "SELECT count(*) AS n FROM app_meta WHERE key IN ('access_external_origin','access_binding_revision')",
            )
            .get(),
        ).toEqual({ n: 0 });

        const requests = opened.sqlite
          .prepare(
            "SELECT id, status, code_hash, enrollment_token_hash FROM device_requests WHERE id IN ('pair_pending','pair_approved','pair_enrolling') ORDER BY id",
          )
          .all();
        expect(requests).toEqual([
          {
            id: "pair_approved",
            status: "expired",
            code_hash: null,
            enrollment_token_hash: null,
          },
          {
            id: "pair_enrolling",
            status: "expired",
            code_hash: null,
            enrollment_token_hash: null,
          },
          { id: "pair_pending", status: "expired", code_hash: null, enrollment_token_hash: null },
        ]);

        const sessions = opened.sqlite
          .prepare("SELECT id, revoked_at FROM browser_sessions ORDER BY id")
          .all() as { id: string; revoked_at: number | null }[];
        expect(sessions).toHaveLength(3);
        expect(sessions.find((row) => row.id === "bs_revoked")?.revoked_at).toBe(55);
        for (const id of ["bs_passkey", "bs_once"]) {
          expect(sessions.find((row) => row.id === id)?.revoked_at).toEqual(expect.any(Number));
        }
        const challenges = opened.sqlite
          .prepare("SELECT id, consumed_at FROM webauthn_challenges ORDER BY id")
          .all() as { id: string; consumed_at: number | null }[];
        expect(challenges.find((row) => row.id === "chl_used")?.consumed_at).toBe(50);
        expect(challenges.find((row) => row.id === "chl_active")?.consumed_at).toEqual(
          expect.any(Number),
        );

        expect(opened.sqlite.prepare("SELECT id FROM projects").all()).toEqual([
          { id: "prj_keep" },
        ]);
        expect(opened.sqlite.prepare("SELECT id FROM sessions").all()).toEqual([
          { id: "ses_keep" },
        ]);
        expect(opened.sqlite.prepare("SELECT count(*) AS n FROM trusted_devices").get()).toEqual({
          n: 6,
        });
        expect(
          opened.sqlite.prepare("SELECT count(*) AS n FROM webauthn_credentials").get(),
        ).toEqual({ n: 6 });
      } finally {
        opened.close();
      }
    });
  });

  it("derives only verifiable historical HTTPS origins as pending and keeps an inherited binding authoritative", async () => {
    await withTempDir(async (dir) => {
      const oldMigrations = await migrationsThrough40(dir);
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db, oldMigrations);
        opened.sqlite.exec(BASE_LEGACY_SQL);
        opened.sqlite.exec(`
          INSERT INTO app_meta (key, value, updated_at)
            VALUES ('access_external_origin', 'https://agent.example.test', 100),
                   ('access_binding_revision', '2', 100);
        `);

        runMigrations(opened.db);

        expect(
          opened.sqlite
            .prepare("SELECT origin, enabled, revision FROM access_origins ORDER BY origin")
            .all(),
        ).toEqual([
          { origin: "https://agent.example.test", enabled: 1, revision: 2 },
          { origin: "https://other.example.test:8443", enabled: 0, revision: 1 },
        ]);
      } finally {
        opened.close();
      }
    });
  });

  it.each([
    ["missing revision", "https://agent.example.test", null],
    ["zero revision", "https://agent.example.test", "0"],
    ["invalid revision text", "https://agent.example.test", "bad"],
    ["negative revision", "https://agent.example.test", "-1"],
    ["wrong protocol origin", "http://agent.example.test", "1"],
    ["origin with path", "https://agent.example.test/path", "1"],
    ["non-canonical origin", "https://Agent.Example.Test", "1"],
  ])(
    "rejects corrupt legacy metadata (%s) before modifying schema or data",
    async (_label, origin, revision) => {
      await withTempDir(async (dir) => {
        const oldMigrations = await migrationsThrough40(dir);
        const opened = openDatabase(path.join(dir, "larness.db"));
        try {
          runMigrations(opened.db, oldMigrations);
          opened.sqlite.exec(BASE_LEGACY_SQL);
          const meta = opened.sqlite.prepare(
            "INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, 1)",
          );
          meta.run("access_external_origin", origin);
          if (revision !== null) meta.run("access_binding_revision", revision);
          const beforeMeta = opened.sqlite
            .prepare("SELECT key, value FROM app_meta WHERE key LIKE 'access_%' ORDER BY key")
            .all();

          expect(() => runMigrations(opened.db)).toThrow(AccessMigrationError);

          expect(appliedMigrationCount(opened.sqlite)).toBe(40);
          expect(
            opened.sqlite
              .prepare(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'access_origins'",
              )
              .get(),
          ).toBeUndefined();
          expect(
            opened.sqlite
              .prepare("SELECT key, value FROM app_meta WHERE key LIKE 'access_%' ORDER BY key")
              .all(),
          ).toEqual(beforeMeta);
          expect(
            opened.sqlite
              .prepare("SELECT status FROM device_requests WHERE id = 'pair_pending'")
              .get(),
          ).toEqual({ status: "pending" });
          expect(
            opened.sqlite
              .prepare("SELECT revoked_at FROM browser_sessions WHERE id = 'bs_passkey'")
              .get(),
          ).toEqual({ revoked_at: null });
        } finally {
          opened.close();
        }
      });
    },
  );

  it("accepts legacy revision-only metadata without inventing an origin", async () => {
    await withTempDir(async (dir) => {
      const oldMigrations = await migrationsThrough40(dir);
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db, oldMigrations);
        opened.sqlite.exec(`
          INSERT INTO app_meta (key, value, updated_at)
            VALUES ('access_binding_revision', '4', 1);
        `);
        runMigrations(opened.db);
        expect(appliedMigrationCount(opened.sqlite)).toBe(41);
        expect(opened.sqlite.prepare("SELECT count(*) AS n FROM access_origins").get()).toEqual({
          n: 0,
        });
        expect(
          opened.sqlite
            .prepare("SELECT value FROM app_meta WHERE key = 'access_binding_revision'")
            .get(),
        ).toBeUndefined();
      } finally {
        opened.close();
      }
    });
  });

  it("rolls back an interrupted upgrade and succeeds after restart", async () => {
    await withTempDir(async (dir) => {
      const oldMigrations = await migrationsThrough40(dir);
      const opened = openDatabase(path.join(dir, "larness.db"));
      try {
        runMigrations(opened.db, oldMigrations);
        opened.sqlite.exec(BASE_LEGACY_SQL);
        opened.sqlite.exec(`
          INSERT INTO app_meta (key, value, updated_at)
            VALUES ('access_external_origin', 'https://bound.example.test', 100),
                   ('access_binding_revision', '2', 100);
        `);
        const when = latestMigrationWhen();
        opened.sqlite.exec(
          `CREATE TRIGGER interrupt_0041 BEFORE INSERT ON __drizzle_migrations WHEN NEW.created_at = ${when} BEGIN SELECT RAISE(ABORT, 'upgrade interrupted'); END;`,
        );

        expect(() => runMigrations(opened.db)).toThrow();
        expect(appliedMigrationCount(opened.sqlite)).toBe(40);
        expect(
          opened.sqlite
            .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'access_origins'")
            .get(),
        ).toBeUndefined();
        expect(
          opened.sqlite
            .prepare("SELECT value FROM app_meta WHERE key = 'access_external_origin'")
            .get(),
        ).toEqual({ value: "https://bound.example.test" });
        expect(
          opened.sqlite
            .prepare("SELECT revoked_at FROM browser_sessions WHERE id = 'bs_passkey'")
            .get(),
        ).toEqual({ revoked_at: null });

        opened.sqlite.exec("DROP TRIGGER interrupt_0041");
        runMigrations(opened.db);
        expect(appliedMigrationCount(opened.sqlite)).toBe(41);
        expect(
          opened.sqlite
            .prepare("SELECT origin, enabled, revision FROM access_origins ORDER BY origin")
            .all(),
        ).toEqual([
          { origin: "https://agent.example.test", enabled: 0, revision: 1 },
          { origin: "https://bound.example.test", enabled: 1, revision: 2 },
          { origin: "https://other.example.test:8443", enabled: 0, revision: 1 },
        ]);
      } finally {
        opened.close();
      }
    });
  });

  it("blocks upgrade when pre-upgrade backup fails and migrates on restart once storage is writable", async () => {
    await withTempDir(async (dir) => {
      const oldMigrations = await migrationsThrough40(dir);
      const dbPath = path.join(dir, "larness.db");
      const opened = openDatabase(dbPath);
      try {
        runMigrations(opened.db, oldMigrations);
        opened.sqlite.exec(BASE_LEGACY_SQL);
        opened.sqlite.exec(`
          INSERT INTO app_meta (key, value, updated_at)
            VALUES ('access_external_origin', 'https://bound.example.test', 100),
                   ('access_binding_revision', '2', 100);
        `);
      } finally {
        opened.close();
      }
      const backupsPath = path.join(dir, "backups");
      await writeFile(backupsPath, "not a directory");

      const port = await getFreePort();
      await expect(
        startServer({
          env: {
            LARNESS_DATA_DIR: dir,
            LARNESS_PORT: String(port),
            LARNESS_SCHEDULER_ENABLED: "0",
          },
          logDestination: createLogSink().stream,
        }),
      ).rejects.toThrow();

      const unchanged = openDatabase(dbPath);
      try {
        expect(appliedMigrationCount(unchanged.sqlite)).toBe(40);
        expect(
          unchanged.sqlite
            .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'access_origins'")
            .get(),
        ).toBeUndefined();
      } finally {
        unchanged.close();
      }

      await rm(backupsPath, { force: true });
      const running = await startServer({
        env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port), LARNESS_SCHEDULER_ENABLED: "0" },
        logDestination: createLogSink().stream,
      });
      try {
        expect(running.schemaVersion).toBe(41);
        const migrated = openDatabase(dbPath);
        try {
          expect(
            migrated.sqlite
              .prepare("SELECT origin, enabled, revision FROM access_origins ORDER BY origin")
              .all(),
          ).toEqual([
            { origin: "https://agent.example.test", enabled: 0, revision: 1 },
            { origin: "https://bound.example.test", enabled: 1, revision: 2 },
            { origin: "https://other.example.test:8443", enabled: 0, revision: 1 },
          ]);
        } finally {
          migrated.close();
        }
      } finally {
        await running.shutdown("test");
      }
    });
  });
});
