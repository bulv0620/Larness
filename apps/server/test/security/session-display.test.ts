import { describe, expect, it } from "vitest";
import { summarizeUserAgent } from "../../src/security/session-display.js";

describe("session browser and system summaries", () => {
  it("summarizes common browsers and systems without exposing control characters", () => {
    expect(
      summarizeUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
      ),
    ).toEqual({ browser: "Chrome 141", system: "macOS" });

    expect(
      summarizeUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
      ),
    ).toEqual({ browser: "Edge 141", system: "Windows 10/11" });

    expect(
      summarizeUserAgent("Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0"),
    ).toEqual({ browser: "Firefox 142", system: "Linux" });

    expect(
      summarizeUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      ),
    ).toEqual({ browser: "Safari 18", system: "macOS" });

    expect(
      summarizeUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.0.0 Mobile/15E148 Safari/604.1",
      ),
    ).toEqual({ browser: "Chrome 141", system: "iOS" });

    expect(
      summarizeUserAgent(
        "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36",
      ),
    ).toEqual({ browser: "Chrome 141", system: "Android 15" });
  });

  it("filters control characters and reports unknown when missing or unrecognized", () => {
    expect(summarizeUserAgent(null)).toEqual({ browser: null, system: null });
    expect(summarizeUserAgent("   ")).toEqual({ browser: null, system: null });
    expect(summarizeUserAgent("curl/8.0")).toEqual({ browser: null, system: null });
    const summary = summarizeUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)\u0000\u001b[31m Chrome/141.0.0.0 Safari/537.36\u0007",
    );
    expect(summary).toEqual({ browser: "Chrome 141", system: "macOS" });
    for (const value of Object.values(summary)) {
      for (const char of value ?? "") {
        const code = char.codePointAt(0) ?? 0;
        expect(code >= 32 && !(code >= 127 && code <= 159)).toBe(true);
      }
    }
  });
});
