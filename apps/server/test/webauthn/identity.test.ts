import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  hostnameSlug,
  instanceSuffix,
  PASSKEY_USER_ENTITY_MAX,
  passkeyUserIdentity,
} from "../../src/webauthn/identity.js";

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

describe("passkey user identity", () => {
  it("derives a stable user entity with an instance suffix", () => {
    const first = passkeyUserIdentity({
      instanceId: "inst_4f0c3b3e-8c3d-4f53-9d2a-7c0f1f2a9b11",
      hostname: "MacBook-Pro",
    });
    const second = passkeyUserIdentity({
      instanceId: "inst_4f0c3b3e-8c3d-4f53-9d2a-7c0f1f2a9b11",
      hostname: "MacBook-Pro",
    });

    expect(first).toEqual(second);
    expect(first.suffix).toMatch(/^[0-9a-f]{4}$/);
    expect(first.userName).toBe(`operator@macbook-pro-${first.suffix}`);
    expect(first.userDisplayName).toBe(`Larness · MacBook-Pro · ${first.suffix}`);
    expect(Buffer.from(first.userId).toString("hex")).toBe(
      sha256Hex("inst_4f0c3b3e-8c3d-4f53-9d2a-7c0f1f2a9b11"),
    );
  });

  it("keeps instances apart even when the hostnames are identical", () => {
    const a = passkeyUserIdentity({ instanceId: "inst_aaa", hostname: "MacBook-Pro" });
    const b = passkeyUserIdentity({ instanceId: "inst_bbb", hostname: "MacBook-Pro" });

    expect(a.suffix).not.toBe(b.suffix);
    expect(a.userName).not.toBe(b.userName);
    expect(a.userDisplayName).not.toBe(b.userDisplayName);
    expect(a.userId).not.toEqual(b.userId);
  });

  it("folds hostname punctuation into an ascii slug", () => {
    expect(hostnameSlug("Alice's MacBook Pro (2)")).toBe("alice-s-macbook-pro-2");
    expect(hostnameSlug("mac.local")).toBe("mac-local");

    const identity = passkeyUserIdentity({ instanceId: "inst_x", hostname: "Alice's MacBook Pro" });

    expect(identity.userName).toMatch(/^operator@alice-s-macbook-pro-[0-9a-f]{4}$/);
    expect(identity.userDisplayName).toBe(`Larness · Alice's MacBook Pro · ${identity.suffix}`);
  });

  it("falls back to a stable slug when the hostname has no ascii words", () => {
    const slug = hostnameSlug("电脑");
    const identity = passkeyUserIdentity({ instanceId: "inst_x", hostname: "电脑" });

    expect(slug).toBe("larness");
    expect(identity.userName).toBe(`operator@larness-${identity.suffix}`);
    expect(identity.userDisplayName).toBe(`Larness · 电脑 · ${identity.suffix}`);
  });

  it("caps every user entity at the WebAuthn length limit", () => {
    const hostname = "a".repeat(64);
    const identity = passkeyUserIdentity({ instanceId: "inst_long", hostname });

    expect(identity.label.length).toBe(40);
    expect(identity.userName.length).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
    expect(identity.userDisplayName.length).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
  });

  it("uses a fixed-width suffix", () => {
    expect(instanceSuffix("inst_1")).toHaveLength(4);
    expect(instanceSuffix("")).toHaveLength(4);
  });
});
