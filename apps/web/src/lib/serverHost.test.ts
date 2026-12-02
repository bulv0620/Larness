import { describe, expect, it } from "vitest";
import { formatServerHost, UNKNOWN_SERVER_HOST_LABEL } from "./serverHost";

describe("formatServerHost", () => {
  it("prettifies the macOS hostname and keeps the raw value for the title", () => {
    expect(
      formatServerHost({ hostname: "bulvs-MacBook-Pro.local", platform: "macos", arch: "arm64" }),
    ).toEqual({
      name: "bulvs MacBook Pro",
      rawHostname: "bulvs-MacBook-Pro.local",
      detail: "macOS · arm64",
      initial: "B",
    });
  });

  it("turns underscores into spaces and keeps the name when there is no .local suffix", () => {
    expect(
      formatServerHost({ hostname: "larness_box-2", platform: "linux", arch: "x64" }),
    ).toMatchObject({ name: "larness box 2", detail: "Linux · x64" });
  });

  it("drops the platform line for unknown platforms or blank architectures", () => {
    expect(
      formatServerHost({ hostname: "box", platform: "other", arch: "arm64" }).detail,
    ).toBeNull();
    expect(formatServerHost({ hostname: "box", platform: "windows", arch: "" }).detail).toBe(
      "Windows",
    );
  });

  it("uses a neutral placeholder when the host is unavailable", () => {
    expect(formatServerHost(null)).toEqual({
      name: UNKNOWN_SERVER_HOST_LABEL,
      rawHostname: null,
      detail: null,
      initial: "L",
    });
  });

  it("caps the display name but keeps the full raw hostname", () => {
    const raw = `${"a".repeat(60)}.local`;

    const view = formatServerHost({ hostname: raw, platform: "linux", arch: "x64" });

    expect(view.rawHostname).toBe(raw);
    expect(view.name).toHaveLength(32);
    expect(view.name.endsWith("…")).toBe(true);
  });

  it("uses the first letter of a non-ASCII hostname", () => {
    expect(
      formatServerHost({ hostname: "我的-Mac.local", platform: "macos", arch: "arm64" }),
    ).toMatchObject({ name: "我的 Mac", initial: "我" });
  });
});
