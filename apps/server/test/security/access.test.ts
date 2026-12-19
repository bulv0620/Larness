import { describe, expect, it } from "vitest";
import {
  type AccessInput,
  classifyAccess,
  rateLimitAddress,
  requestAccessInput,
} from "../../src/security/access.js";
import { entryRejectionCode } from "../../src/security/access-audit.js";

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

const CROSS_HOST = {
  listenHost: "0.0.0.0",
  listenPort: 3210,
  remoteAddress: "192.168.10.30",
  localAddress: "192.168.10.20",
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
  registerPasskey: false,
  usePasskey: false,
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
        registerPasskey: true,
        usePasskey: true,
        workspace: true,
      },
    });
  });

  it("accepts 127.0.0.1 and [::1] as notice-only loopback-ip entries", () => {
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
    expect(v4.capabilities).toEqual(NO_CAPABILITIES);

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
    expect(v6.capabilities).toEqual(NO_CAPABILITIES);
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
    expect(
      classifyAccess({
        ...LOCAL,
        originHeader: "http://localhost:3210",
      }),
    ).toMatchObject({ allowed: true, originMatches: true });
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
  it("accepts direct private IPv4 as notice-only LAN HTTP without authorization", () => {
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
    expect(decision.capabilities).toEqual(NO_CAPABILITIES);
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
      registerPasskey: true,
      usePasskey: false,
      workspace: false,
    });
  });

  it("classifies the confirmed external origin with passkey and workspace access", () => {
    const decision = classifyAccess({
      ...PROXY,
      confirmedExternalOrigins: ["https://agent.example.test"],
    });
    expect(decision).toMatchObject({
      allowed: true,
      kind: "https",
      origin: "https://agent.example.test",
    });
    expect(decision.capabilities).toEqual({
      pair: true,
      authenticate: true,
      registerPasskey: true,
      usePasskey: true,
      workspace: true,
    });
  });

  it("keeps external port different from the listening port and normalizes 443", () => {
    const withPort = classifyAccess({
      ...PROXY,
      hostHeader: "agent.example.test:8443",
      originHeader: "https://agent.example.test:8443",
      confirmedExternalOrigins: ["https://agent.example.test:8443"],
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
      confirmedExternalOrigins: ["https://agent.example.test"],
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

  it.each([
    [
      "same-host loopback proxy",
      { remoteAddress: "127.0.0.1", localAddress: "127.0.0.1", listenHost: "127.0.0.1" },
      "127.0.0.1",
    ],
    [
      "cross-host RFC1918 proxy",
      { remoteAddress: "192.168.10.30", localAddress: "192.168.10.20", listenHost: "0.0.0.0" },
      "192.168.10.30",
    ],
    [
      "cross-host public proxy",
      { remoteAddress: "198.51.100.7", localAddress: "192.168.10.20", listenHost: "0.0.0.0" },
      "198.51.100.7",
    ],
    [
      "container bridge",
      { remoteAddress: "172.17.0.3", localAddress: "172.18.0.2", listenHost: "0.0.0.0" },
      "172.17.0.3",
    ],
    [
      "IPv6 proxy",
      { remoteAddress: "2001:db8::10", localAddress: "fd00::20", listenHost: "::" },
      "2001:db8::10",
    ],
    [
      "IPv4-mapped IPv6 proxy",
      {
        remoteAddress: "::ffff:198.51.100.7",
        localAddress: "::ffff:192.168.10.20",
        listenHost: "0.0.0.0",
      },
      "198.51.100.7",
    ],
  ])("accepts a valid forwarded entry from %s", (_label, override, peerAddress) => {
    const decision = classifyAccess({ ...CROSS_HOST, ...override });
    expect(decision).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      origin: "https://agent.example.test",
      hostname: "agent.example.test",
      reason: null,
      originMatches: true,
      proxyTrusted: true,
      peerAddress,
      clientAddress: "203.0.113.50",
    });
    expect(decision.capabilities).toEqual({
      pair: true,
      authenticate: false,
      registerPasskey: true,
      usePasskey: false,
      workspace: false,
    });
  });

  it("classifies a confirmed cross-host origin with passkey and workspace access", () => {
    const decision = classifyAccess({
      ...CROSS_HOST,
      confirmedExternalOrigins: ["https://agent.example.test"],
    });
    expect(decision).toMatchObject({
      allowed: true,
      kind: "https",
      origin: "https://agent.example.test",
      peerAddress: "192.168.10.30",
      proxyTrusted: true,
    });
    expect(decision.capabilities).toEqual({
      pair: true,
      authenticate: true,
      registerPasskey: true,
      usePasskey: true,
      workspace: true,
    });
  });

  it("fails closed on invalid or missing raw socket data for forwarded entries", () => {
    for (const override of [
      { remoteAddress: undefined },
      { remoteAddress: "not-an-ip" },
      { localAddress: undefined },
      { localAddress: "not-an-ip" },
    ]) {
      expect(classifyAccess({ ...CROSS_HOST, ...override })).toMatchObject({
        allowed: false,
        kind: null,
        reason: "missing_source",
        capabilities: NO_CAPABILITIES,
      });
    }
  });

  it("requires a forwarded HTTPS declaration and an external domain host", () => {
    expect(
      classifyAccess({
        ...CROSS_HOST,
        hostHeader: "localhost:3210",
        originHeader: "https://localhost:3210",
      }),
    ).toMatchObject({ allowed: false, kind: null, reason: "host_not_allowed" });
    for (const host of ["203.0.113.50", "[2001:db8::1]"]) {
      expect(
        classifyAccess({
          ...CROSS_HOST,
          hostHeader: host,
          originHeader: `https://${host}`,
          headers: { "x-forwarded-proto": "https" },
        }),
      ).toMatchObject({ allowed: false, kind: null, reason: "host_not_allowed" });
    }

    const noForwarding = classifyAccess({
      ...CROSS_HOST,
      headers: {},
      hostHeader: "agent.example.test",
      originHeader: "https://agent.example.test",
    });
    expect(noForwarding).toMatchObject({ allowed: false, kind: null });
    const publicNoForwarding = classifyAccess({
      ...CROSS_HOST,
      remoteAddress: "198.51.100.7",
      headers: {},
    });
    expect(publicNoForwarding).toMatchObject({
      allowed: false,
      kind: null,
      reason: "https_required",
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
    [
      { "x-forwarded-proto": "https", "x-forwarded-host": "agent.example.test:8443" },
      "forwarded_headers_invalid",
    ],
    [{ "x-forwarded-proto": "https", "x-forwarded-port": "8443" }, "forwarded_headers_invalid"],
    [{ "x-forwarded-proto": "https", "x-forwarded-port": "0443" }, "forwarded_headers_invalid"],
    [{ "x-forwarded-proto": "https", "x-forwarded-port": "65536" }, "forwarded_headers_invalid"],
    [
      { "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.1, 10.0.0.1" },
      "forwarded_headers_invalid",
    ],
    [{ "x-forwarded-proto": "https", "x-forwarded-for": "not-an-ip" }, "forwarded_headers_invalid"],
    [
      {
        "x-forwarded-proto": "https",
        "x-forwarded-for": "203.0.113.50",
        "x-real-ip": "203.0.113.51",
      },
      "forwarded_headers_invalid",
    ],
    [
      {
        "x-forwarded-proto": "https",
        "x-forwarded-for": "203.0.113.50",
        forwarded: "for=203.0.113.51;proto=https",
      },
      "forwarded_headers_invalid",
    ],
    [{ "x-forwarded-proto": "https", forwarded: "proto=http" }, "forwarded_headers_invalid"],
    [
      { "x-forwarded-proto": "https", forwarded: "proto=https;host=other.example.test" },
      "forwarded_headers_invalid",
    ],
    [
      {
        "x-forwarded-proto": "https",
        forwarded: "proto=https;proto=https;host=agent.example.test",
      },
      "forwarded_headers_invalid",
    ],
    [
      {
        "x-forwarded-proto": "https",
        forwarded: "for=unknown;host=agent.example.test;proto=https",
      },
      "forwarded_headers_invalid",
    ],
  ])("rejects contradictory or ambiguous proxy headers %j", (headers, reason) => {
    expect(classifyAccess({ ...CROSS_HOST, headers })).toMatchObject({
      allowed: false,
      kind: null,
      reason,
      capabilities: NO_CAPABILITIES,
    });
  });

  it("rejects duplicate or array-valued forwarding headers", () => {
    expect(
      classifyAccess({
        ...CROSS_HOST,
        headers: { "x-forwarded-proto": ["https", "https"] },
      }),
    ).toMatchObject({ allowed: false, reason: "forwarded_headers_invalid" });
    expect(
      classifyAccess({
        ...CROSS_HOST,
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": ["agent.example.test", "agent.example.test"],
        },
      }),
    ).toMatchObject({ allowed: false, reason: "forwarded_headers_invalid" });
  });

  it("accepts optional client address headers missing and consistent Forwarded values", () => {
    const withoutClient = classifyAccess({
      ...CROSS_HOST,
      headers: { "x-forwarded-proto": "https" },
    });
    expect(withoutClient).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      clientAddress: null,
    });

    const withForwarded = classifyAccess({
      ...CROSS_HOST,
      remoteAddress: "2001:db8::10",
      localAddress: "fd00::20",
      headers: {
        "x-forwarded-proto": "https",
        forwarded: 'for="[2001:db8::50]:4711";host="agent.example.test";proto=https',
        "x-forwarded-for": "2001:db8::50",
      },
    });
    expect(withForwarded).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      clientAddress: "2001:db8::50",
    });
  });

  it("does not grant loopback identity from client-declared forwarding addresses", () => {
    const decision = classifyAccess({
      ...CROSS_HOST,
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-for": "127.0.0.1",
      },
    });
    expect(decision).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      peerAddress: "192.168.10.30",
      clientAddress: "127.0.0.1",
    });
    expect(decision.capabilities.workspace).toBe(false);
    expect(decision.capabilities.pair).toBe(true);
  });

  it("keeps non-default external ports separate and never embeds the listening port", () => {
    const withPort = classifyAccess({
      ...CROSS_HOST,
      hostHeader: "agent.example.test:8443",
      originHeader: "https://agent.example.test:8443",
      confirmedExternalOrigins: ["https://agent.example.test:8443"],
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
      ...CROSS_HOST,
      hostHeader: "agent.example.test:443",
      originHeader: "https://agent.example.test",
      confirmedExternalOrigins: ["https://agent.example.test"],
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

    const otherPort = classifyAccess({
      ...CROSS_HOST,
      hostHeader: "agent.example.test:8443",
      originHeader: "https://agent.example.test:8443",
      headers: { "x-forwarded-proto": "https" },
      confirmedExternalOrigins: ["https://agent.example.test"],
    });
    expect(otherPort).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      origin: "https://agent.example.test:8443",
    });

    expect(
      classifyAccess({
        ...CROSS_HOST,
        hostHeader: "agent.example.test:8443",
        originHeader: "https://agent.example.test",
        headers: { "x-forwarded-proto": "https" },
      }),
    ).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
      kind: "https-candidate",
      origin: "https://agent.example.test:8443",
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

  it("requires exact Origin when present and allows GET/HEAD navigation without Origin", () => {
    for (const method of ["GET", "HEAD"]) {
      for (const entry of [CROSS_HOST, PROXY]) {
        expect(
          classifyAccess({
            ...entry,
            method,
            originHeader: undefined,
            headers: { "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.50" },
          }),
        ).toMatchObject({ allowed: true, reason: null, originMatches: null });
        expect(
          classifyAccess({
            ...entry,
            method,
            originHeader: "https://agent.example.test",
            headers: { "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.50" },
          }),
        ).toMatchObject({ allowed: true, reason: null, originMatches: true });
        expect(
          classifyAccess({
            ...entry,
            method,
            originHeader: "https://other.example.test",
            headers: { "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.50" },
          }),
        ).toMatchObject({
          allowed: false,
          reason: "origin_invalid",
          originMatches: false,
          requestOrigin: "https://other.example.test",
        });
        expect(
          classifyAccess({
            ...entry,
            method,
            originHeader: "https://other.example.test",
            confirmedExternalOrigins: ["https://agent.example.test"],
            headers: { "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.50" },
          }),
        ).toMatchObject({
          allowed: false,
          kind: "https",
          reason: "origin_invalid",
          originMatches: false,
        });
      }
    }

    expect(
      classifyAccess({
        ...CROSS_HOST,
        method: "GET",
        originHeader: undefined,
        requireOrigin: true,
      }),
    ).toMatchObject({ allowed: false, reason: "origin_invalid" });

    expect(
      classifyAccess({ ...CROSS_HOST, method: "POST", originHeader: undefined }),
    ).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(
      classifyAccess({ ...CROSS_HOST, originHeader: "http://agent.example.test" }),
    ).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(
      classifyAccess({ ...CROSS_HOST, originHeader: "https://other.example.test" }),
    ).toMatchObject({
      allowed: false,
      reason: "origin_invalid",
    });
    expect(
      classifyAccess({
        ...CROSS_HOST,
        hostHeader: "agent.example.test:8443",
        originHeader: "https://agent.example.test",
      }),
    ).toMatchObject({ allowed: false, reason: "origin_invalid" });
  });

  it("rejects missing proxy source or invalid Host and Origin forms", () => {
    expect(classifyAccess({ ...CROSS_HOST, remoteAddress: undefined })).toMatchObject({
      allowed: false,
      reason: "missing_source",
    });
    expect(classifyAccess({ ...CROSS_HOST, hostHeader: "agent.example.test/path" })).toMatchObject({
      allowed: false,
      reason: "host_invalid",
    });
    expect(classifyAccess({ ...CROSS_HOST, hostHeader: "user@agent.example.test" })).toMatchObject({
      allowed: false,
      reason: "host_invalid",
    });
    expect(
      classifyAccess({
        ...CROSS_HOST,
        hostHeader: "[::1]:3210",
        originHeader: "https://[::1]:3210",
      }),
    ).toMatchObject({ allowed: false, reason: "host_not_allowed" });
  });
});

describe("rate limit identity", () => {
  it("keeps the trusted client address only for a same-host loopback proxy", () => {
    const sameHost = classifyAccess({
      ...PROXY,
      confirmedExternalOrigins: ["https://agent.example.test"],
    });
    expect(rateLimitAddress(sameHost)).toBe("203.0.113.50");

    const crossHost = classifyAccess({
      ...CROSS_HOST,
      confirmedExternalOrigins: ["https://agent.example.test"],
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-for": "198.51.100.88",
      },
    });
    expect(rateLimitAddress(crossHost)).toBe("192.168.10.30");

    const local = classifyAccess({ ...LOCAL, originHeader: "http://localhost:3210" });
    expect(rateLimitAddress(local)).toBe("127.0.0.1");
  });
});

describe("rejection code classification", () => {
  it("maps only genuine missing HTTPS to HTTPS_REQUIRED", () => {
    expect(
      entryRejectionCode(
        classifyAccess({ ...CROSS_HOST, remoteAddress: "198.51.100.7", headers: {} }),
      ),
    ).toBe("HTTPS_REQUIRED");
    expect(
      entryRejectionCode(
        classifyAccess({ ...CROSS_HOST, headers: { "x-forwarded-proto": "http" } }),
      ),
    ).toBe("HTTPS_REQUIRED");
    expect(entryRejectionCode(classifyAccess({ ...CROSS_HOST, hostHeader: "bad/path" }))).toBe(
      "ORIGIN_INVALID",
    );
    expect(
      entryRejectionCode(
        classifyAccess({
          ...CROSS_HOST,
          headers: {
            "x-forwarded-proto": "https",
            "x-forwarded-host": "other.example.test",
          },
        }),
      ),
    ).toBe("ORIGIN_INVALID");
    expect(
      entryRejectionCode(
        classifyAccess({
          ...CROSS_HOST,
          hostHeader: "localhost:3210",
          originHeader: "https://localhost:3210",
        }),
      ),
    ).toBe("ORIGIN_INVALID");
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
            remoteAddress: "198.51.100.7",
            localAddress: "192.168.10.20",
            encrypted: false,
          },
        },
      },
      { listenHost: "0.0.0.0", listenPort: 3210 },
    );
    expect(input.remoteAddress).toBe("198.51.100.7");
    expect(input.localAddress).toBe("192.168.10.20");
    expect(input.protocol).toBe("http");
    expect(classifyAccess(input)).toMatchObject({
      allowed: true,
      kind: "https-candidate",
      origin: "https://agent.example.test",
      peerAddress: "198.51.100.7",
    });
  });

  it("does not treat forged request.ip as loopback identity", () => {
    const input = requestAccessInput(
      {
        method: "GET",
        headers: { host: "localhost:3210", origin: "http://localhost:3210" },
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
    expect(classifyAccess(input)).toMatchObject({
      allowed: false,
      reason: "https_required",
    });
  });
});
