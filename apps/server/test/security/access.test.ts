import { describe, expect, it } from "vitest";
import { type AccessInput, classifyAccess, requestAccessInput } from "../../src/security/access.js";

const LOCAL = {
  listenHost: "127.0.0.1",
  listenPort: 3210,
  remoteAddress: "127.0.0.1",
  localAddress: "127.0.0.1",
  hostHeader: "localhost:3210",
  protocol: "http",
  method: "GET",
  headers: {},
} satisfies AccessInput;

const LAN = {
  listenHost: "0.0.0.0",
  listenPort: 3210,
  remoteAddress: "192.168.1.50",
  localAddress: "192.168.1.10",
  hostHeader: "192.168.1.10:3210",
  originHeader: "http://192.168.1.10:3210",
  protocol: "http",
  method: "POST",
  headers: {},
} satisfies AccessInput;

const PROXY = {
  listenHost: "127.0.0.1",
  listenPort: 3210,
  remoteAddress: "127.0.0.1",
  localAddress: "127.0.0.1",
  hostHeader: "agent.example.test",
  originHeader: "https://agent.example.test",
  protocol: "http",
  method: "POST",
  headers: {
    "x-forwarded-proto": "https",
    "x-forwarded-for": "203.0.113.50",
  },
} satisfies AccessInput;

const NO_CAPABILITIES = {
  pair: false,
  authenticate: false,
  usePasskey: false,
  trust: false,
  workspace: false,
};

describe("loopback HTTP entries", () => {
  it("accepts localhost with passkey capability and exact origin", () => {
    const decision = classifyAccess({ ...LOCAL, originHeader: "http://localhost:3210" });
    expect(decision).toMatchObject({
      allowed: true,
      kind: "localhost",
      origin: "http://localhost:3210",
      hostname: "localhost",
      reason: null,
      originMatches: true,
      proxyTrusted: false,
      capabilities: {
        pair: true,
        authenticate: true,
        usePasskey: true,
        trust: true,
        workspace: true,
      },
    });
  });

  it("accepts 127.0.0.1 and [::1] as loopback-ip without passkey or trust", () => {
    const v4 = classifyAccess({
      ...LOCAL,
      hostHeader: "127.0.0.1:3210",
      originHeader: "http://127.0.0.1:3210",
    });
    expect(v4).toMatchObject({
      allowed: true,
      kind: "loopback-ip",
      origin: "http://127.0.0.1:3210",
      hostname: "127.0.0.1",
    });
    expect(v4.capabilities).toMatchObject({
      pair: true,
      authenticate: true,
      usePasskey: false,
      trust: false,
      workspace: true,
    });

    const v6 = classifyAccess({
      ...LOCAL,
      remoteAddress: "::1",
      localAddress: "::1",
      hostHeader: "[::1]:3210",
      originHeader: "http://[::1]:3210",
    });
    expect(v6).toMatchObject({
      allowed: true,
      kind: "loopback-ip",
      origin: "http://[::1]:3210",
      hostname: "::1",
    });
    expect(v6.capabilities.usePasskey).toBe(false);
  });

  it("normalizes IPv4-mapped loopback socket addresses and default ports", () => {
    const mapped = classifyAccess({
      ...LOCAL,
      remoteAddress: "::ffff:127.0.0.1",
      localAddress: "::ffff:127.0.0.1",
      originHeader: "http://localhost:3210",
    });
    expect(mapped).toMatchObject({ allowed: true, kind: "localhost" });

    const port80 = classifyAccess({
      ...LOCAL,
      listenPort: 80,
      hostHeader: "localhost:80",
    });
    expect(port80).toMatchObject({
      allowed: true,
      kind: "localhost",
      origin: "http://localhost",
      originMatches: null,
    });
  });

  it("allows a local browser when listening on 0.0.0.0", () => {
    const decision = classifyAccess({
      ...LOCAL,
      listenHost: "0.0.0.0",
      originHeader: "http://localhost:3210",
    });
    expect(decision).toMatchObject({ allowed: true, kind: "localhost" });
  });

  it("requires port match, valid host and origin rules", () => {
    expect(classifyAccess({ ...LOCAL, hostHeader: "localhost:3211" })).toMatchObject({
      allowed: false,
      reason: "port_mismatch",
      capabilities: NO_CAPABILITIES,
    });
    expect(classifyAccess({ ...LOCAL, hostHeader: "localhost" })).toMatchObject({
      allowed: false,
      reason: "port_mismatch",
    });
    expect(classifyAccess({ ...LOCAL, hostHeader: "evil.example.test:3210" })).toMatchObject({
      allowed: false,
      reason: "host_not_allowed",
    });
    expect(classifyAccess({ ...LOCAL, hostHeader: "localhost:3210/path" })).toMatchObject({
      allowed: false,
      reason: "host_invalid",
    });

    const getNoOrigin = classifyAccess(LOCAL);
    expect(getNoOrigin).toMatchObject({ allowed: true, originMatches: null });

    expect(classifyAccess({ ...LOCAL, method: "POST" })).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(
      classifyAccess({ ...LOCAL, method: "POST", originHeader: "http://localhost:3211" }),
    ).toMatchObject({ allowed: false, reason: "origin_invalid" });
    expect(classifyAccess({ ...LOCAL, originHeader: "http://127.0.0.1:3210" })).toMatchObject({
      allowed: true,
      originMatches: false,
    });
    expect(
      classifyAccess({
        ...LOCAL,
        method: "POST",
        originHeader: "http://127.0.0.1:3210",
      }),
    ).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(classifyAccess({ ...LOCAL, originHeader: "null" })).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(
      classifyAccess({ ...LOCAL, method: "POST", originHeader: "http://localhost:3210" }),
    ).toMatchObject({ allowed: true, originMatches: true });
  });

  it("fails closed on missing socket or host source data", () => {
    expect(classifyAccess({ ...LOCAL, remoteAddress: undefined })).toMatchObject({
      allowed: false,
      reason: "missing_source",
    });
    expect(classifyAccess({ ...LOCAL, remoteAddress: "not-an-ip" })).toMatchObject({
      allowed: false,
      reason: "missing_source",
    });
    expect(classifyAccess({ ...LOCAL, hostHeader: undefined })).toMatchObject({
      allowed: false,
      reason: "host_invalid",
    });
    expect(
      classifyAccess({ ...LOCAL, localAddress: "192.168.1.10", listenHost: "0.0.0.0" }),
    ).toMatchObject({ allowed: false });
  });

  it("does not treat an HTTP Host header as a candidate or proxy", () => {
    const decision = classifyAccess({
      ...LOCAL,
      hostHeader: "agent.example.test",
      originHeader: "https://agent.example.test",
      headers: {},
    });
    expect(decision).toMatchObject({ allowed: false, kind: null, reason: "host_not_allowed" });
  });
});

describe("RFC 1918 private HTTP entries", () => {
  it("accepts direct private IPv4 pairing/authenticated entry without passkey", () => {
    const decision = classifyAccess(LAN);
    expect(decision).toMatchObject({
      allowed: true,
      kind: "lan-http",
      origin: "http://192.168.1.10:3210",
      hostname: "192.168.1.10",
      reason: null,
      originMatches: true,
      proxyTrusted: false,
    });
    expect(decision.capabilities).toMatchObject({
      pair: true,
      authenticate: true,
      usePasskey: false,
      trust: false,
      workspace: true,
    });
  });

  it.each([
    ["10.0.0.1", true],
    ["10.255.255.254", true],
    ["172.16.0.1", true],
    ["172.31.255.254", true],
    ["172.15.0.1", false],
    ["172.32.0.1", false],
    ["192.168.0.1", true],
    ["192.168.255.254", true],
    ["192.169.0.1", false],
    ["100.64.0.1", false],
    ["169.254.1.1", false],
    ["203.0.113.10", false],
    ["127.0.0.1", false],
  ])("classifies %s as RFC1918=%s for both peer and local target", (address, expected) => {
    const host = address.startsWith("127.") || !expected ? "192.168.1.10" : address;
    const decision = classifyAccess({
      ...LAN,
      remoteAddress: address,
      localAddress: address,
      hostHeader: `${host}:3210`,
      originHeader: `http://${host}:3210`,
    });
    expect(decision.allowed).toBe(expected);
  });

  it("supports IPv4-mapped private socket addresses", () => {
    const decision = classifyAccess({
      ...LAN,
      remoteAddress: "::ffff:192.168.1.50",
      localAddress: "::ffff:192.168.1.10",
    });
    expect(decision).toMatchObject({ allowed: true, kind: "lan-http", hostname: "192.168.1.10" });
  });

  it("requires the Host to equal the local target IP and port to match", () => {
    expect(classifyAccess({ ...LAN, hostHeader: "192.168.1.11:3210" })).toMatchObject({
      allowed: false,
      reason: "host_not_allowed",
    });
    expect(classifyAccess({ ...LAN, hostHeader: "localhost:3210" })).toMatchObject({
      allowed: false,
      reason: "host_not_allowed",
    });
    expect(classifyAccess({ ...LAN, hostHeader: "192.168.1.10:3211" })).toMatchObject({
      allowed: false,
      reason: "port_mismatch",
    });
    expect(classifyAccess({ ...LAN, originHeader: "http://192.168.1.11:3210" })).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
  });

  it("rejects private access when the listener is loopback-only or local target is missing", () => {
    expect(classifyAccess({ ...LAN, listenHost: "127.0.0.1" })).toMatchObject({
      allowed: false,
      reason: "host_not_allowed",
    });
    expect(classifyAccess({ ...LAN, localAddress: undefined })).toMatchObject({
      allowed: false,
      reason: "missing_source",
    });
    expect(
      classifyAccess({ ...LAN, listenHost: "192.168.1.10", localAddress: "192.168.1.11" }),
    ).toMatchObject({ allowed: false, reason: "listener_invalid" });
  });

  it("rejects forwarding headers on direct LAN HTTP", () => {
    const decision = classifyAccess({
      ...LAN,
      headers: { "x-forwarded-for": "192.168.1.50", "x-forwarded-proto": "http" },
    });
    expect(decision).toMatchObject({
      allowed: false,
      kind: null,
      reason: "forwarded_headers_unexpected",
      capabilities: NO_CAPABILITIES,
    });
  });

  it("rejects public plaintext HTTP before authorization", () => {
    const decision = classifyAccess({
      ...LAN,
      remoteAddress: "203.0.113.20",
      localAddress: "192.168.1.10",
    });
    expect(decision).toMatchObject({
      allowed: false,
      kind: null,
      reason: "https_required",
      capabilities: NO_CAPABILITIES,
    });
  });
});

describe("HTTPS reverse proxy entries", () => {
  it("classifies an unconfirmed external HTTPS origin as candidate with pairing only", () => {
    const decision = classifyAccess(PROXY);
    expect(decision).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      origin: "https://agent.example.test",
      hostname: "agent.example.test",
      reason: null,
      originMatches: true,
      proxyTrusted: true,
      clientAddress: "203.0.113.50",
    });
    expect(decision.capabilities).toEqual({
      pair: true,
      authenticate: false,
      usePasskey: false,
      trust: false,
      workspace: false,
    });
  });

  it("classifies the confirmed external origin with passkey and workspace access", () => {
    const decision = classifyAccess({
      ...PROXY,
      confirmedExternalOrigin: "https://agent.example.test",
    });
    expect(decision).toMatchObject({
      allowed: true,
      kind: "https",
      origin: "https://agent.example.test",
    });
    expect(decision.capabilities).toEqual({
      pair: true,
      authenticate: true,
      usePasskey: true,
      trust: true,
      workspace: true,
    });
  });

  it("keeps external port different from the listening port and normalizes 443", () => {
    const withPort = classifyAccess({
      ...PROXY,
      hostHeader: "agent.example.test:8443",
      originHeader: "https://agent.example.test:8443",
      confirmedExternalOrigin: "https://agent.example.test:8443",
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "agent.example.test:8443",
        "x-forwarded-port": "8443",
        "x-forwarded-for": "203.0.113.50",
      },
    });
    expect(withPort).toMatchObject({
      allowed: true,
      kind: "https",
      origin: "https://agent.example.test:8443",
    });

    const defaultPort = classifyAccess({
      ...PROXY,
      hostHeader: "agent.example.test:443",
      originHeader: "https://agent.example.test",
      confirmedExternalOrigin: "https://agent.example.test",
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "agent.example.test:443",
        "x-forwarded-port": "443",
      },
    });
    expect(defaultPort).toMatchObject({
      allowed: true,
      kind: "https",
      origin: "https://agent.example.test",
    });
  });

  it("requires a loopback peer and loopback local target for proxy trust", () => {
    expect(classifyAccess({ ...PROXY, remoteAddress: "203.0.113.10" })).toMatchObject({
      allowed: false,
      kind: null,
      reason: "proxy_untrusted",
    });
    expect(
      classifyAccess({
        ...PROXY,
        remoteAddress: "192.168.1.50",
        listenHost: "0.0.0.0",
        localAddress: "192.168.1.10",
      }),
    ).toMatchObject({ allowed: false, kind: null, reason: "proxy_untrusted" });
    expect(classifyAccess({ ...PROXY, localAddress: "192.168.1.10" })).toMatchObject({
      allowed: false,
      kind: null,
      reason: "proxy_untrusted",
    });
    expect(classifyAccess({ ...PROXY, localAddress: undefined })).toMatchObject({
      allowed: false,
      kind: null,
      reason: "proxy_untrusted",
    });
  });

  it.each([
    [{ "x-forwarded-for": "203.0.113.50" }, "forwarded_headers_invalid"],
    [{ "x-forwarded-proto": "http" }, "https_required"],
    [{ "x-forwarded-proto": "https, http" }, "forwarded_headers_invalid"],
    [
      { "x-forwarded-proto": "https", "x-forwarded-host": "other.example.test" },
      "forwarded_headers_invalid",
    ],
    [{ "x-forwarded-proto": "https", "x-forwarded-port": "8443" }, "forwarded_headers_invalid"],
    [
      { "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.1, 10.0.0.1" },
      "forwarded_headers_invalid",
    ],
    [{ "x-forwarded-proto": "https", "x-forwarded-for": "not-an-ip" }, "forwarded_headers_invalid"],
    [{ "x-forwarded-proto": "https", forwarded: "proto=http" }, "forwarded_headers_invalid"],
    [
      { "x-forwarded-proto": "https", forwarded: "proto=https;host=other.example.test" },
      "forwarded_headers_invalid",
    ],
  ])("rejects contradictory or ambiguous proxy headers %j", (headers, reason) => {
    expect(classifyAccess({ ...PROXY, headers })).toMatchObject({
      allowed: false,
      kind: null,
      reason,
      capabilities: NO_CAPABILITIES,
    });
  });

  it("accepts a consistent Forwarded header alongside X-Forwarded-Proto", () => {
    const decision = classifyAccess({
      ...PROXY,
      headers: {
        "x-forwarded-proto": "https",
        forwarded: "for=203.0.113.50;host=agent.example.test;proto=https",
        "x-forwarded-for": "203.0.113.50",
      },
    });
    expect(decision).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      clientAddress: "203.0.113.50",
    });
  });

  it("rejects loopback Hosts through the proxy path", () => {
    expect(
      classifyAccess({
        ...PROXY,
        hostHeader: "localhost:3210",
        originHeader: "https://localhost:3210",
      }),
    ).toMatchObject({ allowed: false, kind: null, reason: "host_not_allowed" });
  });

  it("requires exact Origin on writes and allows GET navigation without Origin", () => {
    const getNoOrigin = classifyAccess({
      ...PROXY,
      method: "GET",
      originHeader: undefined,
    });
    expect(getNoOrigin).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      originMatches: null,
    });

    expect(classifyAccess({ ...PROXY, method: "POST", originHeader: undefined })).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(classifyAccess({ ...PROXY, originHeader: "http://agent.example.test" })).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(classifyAccess({ ...PROXY, originHeader: "https://other.example.test" })).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(
      classifyAccess({
        ...PROXY,
        hostHeader: "agent.example.test:8443",
        originHeader: "https://agent.example.test",
      }),
    ).toMatchObject({ allowed: false, reason: "origin_invalid" });
  });

  it("does not permit passkeys for IP external origins", () => {
    const candidate = classifyAccess({
      ...PROXY,
      hostHeader: "203.0.113.50",
      originHeader: "https://203.0.113.50",
      headers: { "x-forwarded-proto": "https" },
    });
    expect(candidate).toMatchObject({ allowed: true, kind: "https-candidate" });
    expect(candidate.capabilities.usePasskey).toBe(false);

    const confirmed = classifyAccess({
      ...PROXY,
      hostHeader: "203.0.113.50",
      originHeader: "https://203.0.113.50",
      headers: { "x-forwarded-proto": "https" },
      confirmedExternalOrigin: "https://203.0.113.50",
    });
    expect(confirmed).toMatchObject({ allowed: true, kind: "https" });
    expect(confirmed.capabilities).toMatchObject({
      usePasskey: false,
      trust: false,
      workspace: true,
    });
  });

  it("rejects missing proxy source or invalid Host and Origin forms", () => {
    expect(classifyAccess({ ...PROXY, remoteAddress: undefined })).toMatchObject({
      allowed: false,
      reason: "missing_source",
    });
    expect(classifyAccess({ ...PROXY, hostHeader: "agent.example.test/path" })).toMatchObject({
      allowed: false,
      reason: "host_invalid",
    });
    expect(classifyAccess({ ...PROXY, hostHeader: "user@agent.example.test" })).toMatchObject({
      allowed: false,
      reason: "host_invalid",
    });
    expect(
      classifyAccess({ ...PROXY, hostHeader: "[::1]:3210", originHeader: "https://[::1]:3210" }),
    ).toMatchObject({ allowed: false, reason: "host_not_allowed" });
  });
});

describe("fastify request socket extraction", () => {
  it("uses raw socket peer/local addresses and ignores forwarded request.ip", () => {
    const input = requestAccessInput(
      {
        method: "GET",
        headers: { host: "agent.example.test", "x-forwarded-proto": "https" },
        ip: "127.0.0.1",
        raw: {
          socket: {
            remoteAddress: "203.0.113.10",
            localAddress: "127.0.0.1",
            encrypted: false,
          },
        },
      },
      { listenHost: "127.0.0.1", listenPort: 3210 },
    );
    expect(input.remoteAddress).toBe("203.0.113.10");
    expect(input.protocol).toBe("http");
    expect(classifyAccess(input)).toMatchObject({
      allowed: false,
      reason: "proxy_untrusted",
    });
  });
});
