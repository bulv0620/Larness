import { describe, expect, it } from "vitest";
import { shortMarkers } from "../../src/security/record-markers.js";

describe("TUI internal record markers", () => {
  it("uses short prefixes and expands colliding records until unique", () => {
    const markers = shortMarkers([
      "cred_aaaa1111-1111-1111-1111-111111111111",
      "cred_aaaa2222-2222-2222-2222-222222222222",
      "bs_bbbb1111-1111-1111-1111-111111111111",
    ]);
    expect(markers.get("cred_aaaa1111-1111-1111-1111-111111111111")).toBe("cred_aaaa1");
    expect(markers.get("cred_aaaa2222-2222-2222-2222-222222222222")).toBe("cred_aaaa2");
    expect(markers.get("bs_bbbb1111-1111-1111-1111-111111111111")).toBe("bs_bbbb1");
    expect(new Set(markers.values()).size).toBe(3);
  });

  it("keeps short ids intact and handles empty input", () => {
    expect(shortMarkers([]).size).toBe(0);
    expect(shortMarkers(["cred_1"]).get("cred_1")).toBe("cred_1");
  });
});
