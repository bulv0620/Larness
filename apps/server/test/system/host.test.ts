import { describe, expect, it } from "vitest";
import { normalizeHostname, serverHostInfo } from "../../src/modules/system/host.js";

describe("normalizeHostname", () => {
  it("strips control characters and collapses whitespace", () => {
    expect(normalizeHostname("  Johns\nMacBook\tPro  ")).toBe("Johns MacBook Pro");
    expect(normalizeHostname("host\u0000name\u007f")).toBe("hostname");
  });

  it("falls back to a neutral label for empty input", () => {
    expect(normalizeHostname("")).toBe("Larness");
    expect(normalizeHostname(" \n\t ")).toBe("Larness");
  });

  it("caps the hostname at 64 characters", () => {
    const long = "a".repeat(100);

    const normalized = normalizeHostname(long);

    expect(normalized).toHaveLength(64);
    expect(normalized).toBe("a".repeat(64));
  });
});

describe("serverHostInfo", () => {
  it("maps the platform and keeps the architecture", () => {
    expect(
      serverHostInfo({
        hostname: () => "bulvs-MacBook-Pro.local",
        platform: "darwin",
        arch: () => "arm64",
      }),
    ).toEqual({ hostname: "bulvs-MacBook-Pro.local", platform: "macos", arch: "arm64" });
    expect(
      serverHostInfo({ hostname: () => "box", platform: "win32", arch: () => "x64" }).platform,
    ).toBe("windows");
    expect(
      serverHostInfo({ hostname: () => "box", platform: "linux", arch: () => "x64" }).platform,
    ).toBe("linux");
    expect(
      serverHostInfo({ hostname: () => "box", platform: "freebsd", arch: () => "x64" }).platform,
    ).toBe("other");
  });

  it("falls back to a neutral label when the hostname cannot be read", () => {
    const info = serverHostInfo({
      hostname: () => {
        throw new Error("hostname unavailable");
      },
      platform: "darwin",
      arch: () => "arm64",
    });

    expect(info.hostname).toBe("Larness");
    expect(info.arch).toBe("arm64");
  });

  it("falls back to unknown when the architecture is blank", () => {
    expect(
      serverHostInfo({ hostname: () => "box", platform: "linux", arch: () => "  " }).arch,
    ).toBe("unknown");
  });
});
