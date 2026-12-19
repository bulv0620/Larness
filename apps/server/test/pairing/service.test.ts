import { randomBytes } from "node:crypto";
import path from "node:path";
import { deriveWebAuthn, type WebAuthnRuntime } from "@larness/shared";
import { describe, expect, it } from "vitest";
import { resolveActiveSession } from "../../src/auth/sessions.js";
import { type OpenedDatabase, openDatabase } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";
import { listRecentAudit } from "../../src/db/repositories/audit.js";
import { createAuthSettings } from "../../src/db/repositories/auth-settings.js";
import { getDeviceRequestById } from "../../src/db/repositories/device-requests.js";
import { listTrustedDevices } from "../../src/db/repositories/trusted-devices.js";
import {
  approvePairingRequest,
  createPairingRequest,
  denyPairingRequest,
  getPairingStatus,
  PairingError,
  type PairingServiceOptions,
  redeemPairingCode,
} from "../../src/pairing/service.js";
import { testConfig, withTempDir } from "../helpers.js";

const ORIGIN = "http://localhost:3210";
const LAN = "http://192.168.1.10:3210";
const LOOPBACK = "http://127.0.0.1:3210";
const B = "https://b.example.test";

interface Harness {
  opened: OpenedDatabase;
  options: PairingServiceOptions;
}

async function setup(
  dir: string,
  overrides: { initialized?: boolean; webAuthn?: WebAuthnRuntime } = {},
): Promise<Harness> {
  const opened = openDatabase(path.join(dir, "larness.db"));
  runMigrations(opened.db);

  const config = testConfig({ server: { port: 3210 } });
  const webAuthn = overrides.webAuthn ?? deriveWebAuthn({ port: 3210 });
  const csrfKey = randomBytes(32);

  if (overrides.initialized !== false) {
    createAuthSettings(opened.db, { adminHash: "hash", initializedAt: 1, now: 1 });
  }

  return {
    opened,
    options: { db: opened.db, config, webAuthn, csrfKey },
  };
}

function createRequest(harness: Harness, now = 1_000, origin = ORIGIN) {
  return createPairingRequest(harness.options, {
    clientOrigin: origin,
    clientLabel: "Chrome",
    userAgent: "test-agent",
    ip: "127.0.0.1",
    now,
  });
}

function confirm(
  origin: string,
  accessKind: "localhost" | "https" | "https-candidate",
  revision = 0,
) {
  return { origin, accessKind, bindingRevision: revision };
}

function approve(harness: Harness, requestId: string, confirmation: unknown, now = 2_000) {
  return approvePairingRequest(harness.options, {
    requestId,
    accessConfirmation: confirmation as never,
    now,
  });
}

describe("pairing service", () => {
  it("creates registration requests with a short code, hashed poll token and audit", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness);

        expect(created.shortCode).toMatch(/^\d{6}$/);
        expect(created.pollToken.length).toBeGreaterThan(20);
        expect(created.request.status).toBe("pending");
        expect(created.request.pollTokenHash).not.toContain(created.pollToken);

        const audit = listRecentAudit(harness.opened.db);
        expect(audit[0]?.action).toBe("pairing.requested");
        expect(audit[0]?.detailsJson).not.toContain(created.pollToken);

        expect(
          getPairingStatus(harness.options, {
            requestId: created.request.id,
            pollToken: created.pollToken,
            now: 1_100,
          }),
        ).toEqual({ status: "pending", expiresAt: created.expiresAt });
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects pairing before initialization", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir, { initialized: false });

      try {
        expect(() => createRequest(harness)).toThrow(
          expect.objectContaining({ code: "NOT_INITIALIZED" }),
        );
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects loopback IP, private LAN HTTP and IP external origins", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        for (const origin of [LOOPBACK, LAN]) {
          expect(() => createRequest(harness, 1_000, origin)).toThrow(
            expect.objectContaining({ code: "ORIGIN_INVALID" }),
          );
        }
        expect(() => createRequest(harness, 1_000, "https://203.0.113.10")).toThrow(
          expect.objectContaining({ code: "ORIGIN_INVALID" }),
        );
      } finally {
        harness.opened.close();
      }
    });
  });

  it("requires matching WebAuthn availability before accepting registration requests", async () => {
    await withTempDir(async (dir) => {
      const disabled = await setup(dir, {
        webAuthn: {
          enabled: false,
          origin: ORIGIN,
          rpId: "localhost",
          rpName: "Larness",
          reason: "remote_http",
        },
      });

      try {
        expect(() => createRequest(disabled)).toThrow(
          expect.objectContaining({ code: "WEBAUTHN_NOT_CONFIGURED" }),
        );
      } finally {
        disabled.opened.close();
      }
    });
  });

  it("requires the correct poll token and origin", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness);

        expect(() =>
          getPairingStatus(harness.options, {
            requestId: created.request.id,
            pollToken: "wrong",
            now: 1_100,
          }),
        ).toThrow(PairingError);
        expect(() =>
          getPairingStatus(harness.options, {
            requestId: created.request.id,
            pollToken: created.pollToken,
            origin: B,
            now: 1_100,
          }),
        ).toThrow(PairingError);
      } finally {
        harness.opened.close();
      }
    });
  });

  it("approves registration once after validating access confirmation revision", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness);

        expect(() => approve(harness, created.request.id, confirm(ORIGIN, "https", 0))).toThrow(
          expect.objectContaining({ code: "ORIGIN_INVALID" }),
        );
        expect(() => approve(harness, created.request.id, confirm(B, "localhost", 0))).toThrow(
          expect.objectContaining({ code: "ORIGIN_INVALID" }),
        );
        expect(() => approve(harness, created.request.id, confirm(ORIGIN, "localhost", 1))).toThrow(
          expect.objectContaining({ code: "CONFLICT" }),
        );

        const approved = approve(harness, created.request.id, confirm(ORIGIN, "localhost", 0));

        expect(approved.code).toHaveLength(10);
        expect(approved.expiresAt).toBe(2_000 + 5 * 60_000);

        const row = getDeviceRequestById(harness.opened.db, created.request.id);
        expect(row).toMatchObject({ status: "approved" });
        expect(row?.codeHash).toBeTruthy();

        expect(() =>
          approve(harness, created.request.id, confirm(ORIGIN, "localhost", 0), 2_100),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));
      } finally {
        harness.opened.close();
      }
    });
  });

  it("redeems into a five-minute enrollment with no session or device and requires the poll token", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness);
        const approved = approve(harness, created.request.id, confirm(ORIGIN, "localhost", 0));

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: created.request.id,
            code: approved.code,
            pollToken: "wrong",
            origin: ORIGIN,
            now: 3_000,
          }),
        ).toThrow(expect.objectContaining({ code: "NOT_FOUND" }));

        const redeemed = redeemPairingCode(harness.options, {
          requestId: created.request.id,
          code: approved.code.toLowerCase(),
          pollToken: created.pollToken,
          origin: ORIGIN,
          ip: "127.0.0.1",
          userAgent: "test-agent",
          now: 3_000,
        });

        expect(redeemed.kind).toBe("enrollment");
        expect(redeemed.expiresAt).toBe(3_000 + 5 * 60_000);

        const row = getDeviceRequestById(harness.opened.db, created.request.id);
        expect(row?.status).toBe("enrollment_pending");
        expect(row?.codeHash).toBeNull();
        expect(row?.enrollmentTokenHash).toBeTruthy();
        expect(row?.enrollmentExpiresAt).toBe(redeemed.expiresAt);

        expect(
          harness.opened.sqlite.prepare("SELECT count(*) AS n FROM browser_sessions").get(),
        ).toEqual({ n: 0 });
        expect(listTrustedDevices(harness.opened.db, true)).toHaveLength(0);

        expect(() =>
          resolveActiveSession(harness.opened.db, "anything", { now: 3_100 }),
        ).not.toThrow();

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: created.request.id,
            code: approved.code,
            pollToken: created.pollToken,
            origin: ORIGIN,
            now: 3_100,
          }),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));
      } finally {
        harness.opened.close();
      }
    });
  });

  it("invalidates the request after five wrong codes and rate limits the sixth", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness);
        const approved = approve(harness, created.request.id, confirm(ORIGIN, "localhost", 0));

        for (let attempt = 1; attempt <= 5; attempt += 1) {
          expect(() =>
            redeemPairingCode(harness.options, {
              requestId: created.request.id,
              code: "WRONG00000",
              pollToken: created.pollToken,
              origin: ORIGIN,
              now: 3_000 + attempt,
            }),
          ).toThrow(
            expect.objectContaining({
              code: "CODE_INVALID",
              details: { attemptsLeft: 5 - attempt },
            }),
          );
        }

        expect(getDeviceRequestById(harness.opened.db, created.request.id)?.status).toBe("denied");

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: created.request.id,
            code: approved.code,
            pollToken: created.pollToken,
            origin: ORIGIN,
            now: 4_000,
          }),
        ).toThrow(expect.objectContaining({ code: "RATE_LIMITED" }));

        const actions = listRecentAudit(harness.opened.db, 200).map((row) => row.action);
        expect(actions).toContain("security.rate_limited");
        expect(actions.filter((action) => action === "pairing.redeem_failed")).toHaveLength(5);

        const details = listRecentAudit(harness.opened.db, 200)
          .map((row) => row.detailsJson)
          .join(" ");
        expect(details).not.toContain(approved.code);
        expect(details).not.toContain("WRONG00000");
      } finally {
        harness.opened.close();
      }
    });
  });

  it("expires requests and codes", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness, 1_000);
        const approved = approve(
          harness,
          created.request.id,
          confirm(ORIGIN, "localhost", 0),
          1_100,
        );

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: created.request.id,
            code: approved.code,
            pollToken: created.pollToken,
            origin: ORIGIN,
            now: approved.expiresAt + 1,
          }),
        ).toThrow(expect.objectContaining({ code: "PAIRING_EXPIRED" }));
      } finally {
        harness.opened.close();
      }
    });

    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness, 1_000);
        expect(() =>
          approve(
            harness,
            created.request.id,
            confirm(ORIGIN, "localhost", 0),
            1_000 + 10 * 60_000 + 1,
          ),
        ).toThrow(expect.objectContaining({ code: "PAIRING_EXPIRED" }));
      } finally {
        harness.opened.close();
      }
    });
  });

  it("allows only one concurrent redemption", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness);
        const approved = approve(harness, created.request.id, confirm(ORIGIN, "localhost", 0));

        const attempt = async () =>
          redeemPairingCode(harness.options, {
            requestId: created.request.id,
            code: approved.code,
            pollToken: created.pollToken,
            origin: ORIGIN,
            now: 3_000,
          });

        const results = await Promise.allSettled([attempt(), attempt()]);

        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        const rejected = results.find((result) => result.status === "rejected");
        expect(rejected).toMatchObject({ reason: { code: "CONFLICT" } });

        const count = harness.opened.sqlite
          .prepare("SELECT count(*) AS count FROM browser_sessions")
          .get() as { count: number };
        expect(count.count).toBe(0);
      } finally {
        harness.opened.close();
      }
    });
  });

  it("rejects a redemption from a different origin", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness);
        const approved = approve(harness, created.request.id, confirm(ORIGIN, "localhost", 0));

        expect(() =>
          redeemPairingCode(harness.options, {
            requestId: created.request.id,
            code: approved.code,
            pollToken: created.pollToken,
            origin: LOOPBACK,
            now: 3_000,
          }),
        ).toThrow(expect.objectContaining({ code: "ORIGIN_INVALID" }));
      } finally {
        harness.opened.close();
      }
    });
  });

  it("denies pending requests and leaves them pending without TUI approval", async () => {
    await withTempDir(async (dir) => {
      const harness = await setup(dir);

      try {
        const created = createRequest(harness);

        expect(
          getPairingStatus(harness.options, {
            requestId: created.request.id,
            pollToken: created.pollToken,
            now: 5_000,
          }).status,
        ).toBe("pending");

        denyPairingRequest(harness.options, { requestId: created.request.id, now: 5_100 });

        expect(getDeviceRequestById(harness.opened.db, created.request.id)?.status).toBe("denied");
        expect(() =>
          approve(harness, created.request.id, confirm(ORIGIN, "localhost", 0), 5_200),
        ).toThrow(expect.objectContaining({ code: "CONFLICT" }));
      } finally {
        harness.opened.close();
      }
    });
  });
});
