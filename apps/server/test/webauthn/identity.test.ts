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

function bytes(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

describe("passkey user identity", () => {
  it("keeps the stable user id and includes domain, machine and instance suffix in both fields", () => {
    const instanceId = "inst_4f0c3b3e-8c3d-4f53-9d2a-7c0f1f2a9b11";
    const first = passkeyUserIdentity({
      instanceId,
      hostname: "MacBook-Pro",
      domain: "localhost",
    });
    const second = passkeyUserIdentity({
      instanceId,
      hostname: "MacBook-Pro",
      domain: "localhost",
    });
    expect(first).toEqual(second);
    expect(first.suffix).toMatch(/^[0-9a-f]{4}$/);
    expect(first.userName).toBe(`localhost · macbook-pro · ${first.suffix}`);
    expect(first.userDisplayName).toBe(`Larness · localhost · MacBook-Pro · ${first.suffix}`);
    expect(Buffer.from(first.userId).toString("hex")).toBe(sha256Hex(instanceId));

    const remote = passkeyUserIdentity({
      instanceId,
      hostname: "MacBook-Pro",
      domain: "agent.example.test",
    });
    expect(remote.userName).toBe(`agent.example.test · macbook-pro · ${first.suffix}`);
    expect(remote.userDisplayName).toBe(
      `Larness · agent.example.test · MacBook-Pro · ${first.suffix}`,
    );
    expect(Buffer.from(remote.userId).toString("hex")).toBe(sha256Hex(instanceId));
  });

  it("normalizes domain case and internationalized domains to lowercase ASCII", () => {
    const upper = passkeyUserIdentity({
      instanceId: "inst_case",
      hostname: "Mac",
      domain: "Agent.Example.Test",
    });
    expect(upper.userName).toBe(`agent.example.test · mac · ${upper.suffix}`);

    const idn = passkeyUserIdentity({
      instanceId: "inst_idn",
      hostname: "Mac",
      domain: "例子.test",
    });
    expect(idn.userName).toBe(`xn--fsqu00a.test · mac · ${idn.suffix}`);
    expect(idn.userDisplayName).toBe(`Larness · xn--fsqu00a.test · Mac · ${idn.suffix}`);
  });

  it("keeps instances apart even when domain and hostname match", () => {
    const a = passkeyUserIdentity({
      instanceId: "inst_aaa",
      hostname: "MacBook-Pro",
      domain: "agent.example.test",
    });
    const b = passkeyUserIdentity({
      instanceId: "inst_bbb",
      hostname: "MacBook-Pro",
      domain: "agent.example.test",
    });
    expect(a.suffix).not.toBe(b.suffix);
    expect(a.userName).not.toBe(b.userName);
    expect(a.userDisplayName).not.toBe(b.userDisplayName);
    expect(a.userId).not.toEqual(b.userId);
  });

  it("folds hostname punctuation into an ascii slug for user.name while display keeps the label", () => {
    expect(hostnameSlug("Alice's MacBook Pro (2)")).toBe("alice-s-macbook-pro-2");
    expect(hostnameSlug("mac.local")).toBe("mac-local");
    const identity = passkeyUserIdentity({
      instanceId: "inst_x",
      hostname: "Alice's MacBook Pro",
      domain: "localhost",
    });
    expect(identity.userName).toBe(`localhost · alice-s-macbook-pro · ${identity.suffix}`);
    expect(identity.userDisplayName).toBe(
      `Larness · localhost · Alice's MacBook Pro · ${identity.suffix}`,
    );
  });

  it("falls back to a stable slug for non-ascii machine names and preserves them in display", () => {
    expect(hostnameSlug("电脑")).toBe("larness");
    const identity = passkeyUserIdentity({
      instanceId: "inst_x",
      hostname: "电脑",
      domain: "localhost",
    });
    expect(identity.userName).toBe(`localhost · larness · ${identity.suffix}`);
    expect(identity.userDisplayName).toBe(`Larness · localhost · 电脑 · ${identity.suffix}`);
    expect(bytes(identity.userName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
    expect(bytes(identity.userDisplayName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
  });

  it("shortens long machine names before the domain while preserving every suffix", () => {
    const hostname = "A".repeat(120);
    const identity = passkeyUserIdentity({
      instanceId: "inst_long_machine",
      hostname,
      domain: "agent.example.test",
    });
    expect(identity.userName).toContain("agent.example.test · ");
    expect(identity.userName.endsWith(` · ${identity.suffix}`)).toBe(true);
    expect(identity.userDisplayName).toContain("Larness · agent.example.test · ");
    expect(identity.userDisplayName.endsWith(` · ${identity.suffix}`)).toBe(true);
    expect(bytes(identity.userName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
    expect(bytes(identity.userDisplayName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
    expect(bytes(identity.userDisplayName)).toBeGreaterThan(40);
    // Full unicode code points only: truncating the machine keeps the field valid and deterministic.
    const emoji = passkeyUserIdentity({
      instanceId: "inst_emoji",
      hostname: "电脑".repeat(40),
      domain: "localhost",
    });
    expect(bytes(emoji.userDisplayName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
    expect(emoji.userDisplayName.endsWith(` · ${emoji.suffix}`)).toBe(true);
    expect(emoji.userDisplayName).not.toContain("\uFFFD");
  });

  it("shortens overlong domains with a stable digest marker and distinguishes same-prefix domains", () => {
    const prefix = "averyveryverylongsharedsubdomainprefix";
    const domainOne = `${prefix}-one.example.test`;
    const domainTwo = `${prefix}-two.example.test`;
    expect(bytes(domainOne)).toBeGreaterThan(40);
    const one = passkeyUserIdentity({
      instanceId: "inst_domain",
      hostname: "Mac",
      domain: domainOne,
    });
    const two = passkeyUserIdentity({
      instanceId: "inst_domain",
      hostname: "Mac",
      domain: domainTwo,
    });
    for (const identity of [one, two]) {
      expect(bytes(identity.userName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
      expect(bytes(identity.userDisplayName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
      expect(identity.userName).toContain("…");
      expect(identity.userName.endsWith(` · ${identity.suffix}`)).toBe(true);
      expect(identity.userName).toContain(identity.suffix);
    }
    expect(one.userName).not.toBe(two.userName);
    expect(one.userDisplayName).not.toBe(two.userDisplayName);
    const repeatOne = passkeyUserIdentity({
      instanceId: "inst_domain",
      hostname: "Mac",
      domain: domainOne,
    });
    expect(repeatOne.userName).toBe(one.userName);

    // The digest marker is derived from the full domain, so same length prefixes stay distinguishable.
    const digestOne = sha256Hex(domainOne).slice(0, 4);
    const digestTwo = sha256Hex(domainTwo).slice(0, 4);
    expect(one.userName).toContain(digestOne);
    expect(two.userName).toContain(digestTwo);
    expect(one.userName).not.toContain(digestTwo);
  });

  it("caps every entity field at the UTF-8 byte limit for unusual hostnames", () => {
    const identity = passkeyUserIdentity({
      instanceId: "",
      hostname: "a".repeat(64),
      domain: "b".repeat(64),
    });
    expect(PASSKEY_USER_ENTITY_MAX).toBe(64);
    expect(bytes(identity.userName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
    expect(bytes(identity.userDisplayName)).toBeLessThanOrEqual(PASSKEY_USER_ENTITY_MAX);
    expect(identity.suffix).toBe(instanceSuffix(""));
    expect(instanceSuffix("inst_1")).toHaveLength(4);
  });
});
