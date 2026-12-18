import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText, randomUuid } from "./browser";

const originalCrypto = globalThis.crypto;

afterEach(() => {
  vi.stubGlobal("crypto", originalCrypto);
  vi.restoreAllMocks();
});

describe("browser compatibility helpers", () => {
  it("generates an RFC 4122 v4 UUID with getRandomValues when randomUUID is unavailable", () => {
    vi.stubGlobal("crypto", {
      getRandomValues(bytes: Uint8Array) {
        for (let index = 0; index < bytes.length; index += 1) bytes[index] = index * 17;
        return bytes;
      },
    });
    const value = randomUuid();
    expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("uses the Clipboard API when available and falls back without it", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await copyText("hello");
    expect(writeText).toHaveBeenCalledWith("hello");

    vi.stubGlobal("navigator", {});
    document.execCommand = vi.fn(() => true);
    await copyText("fallback");
    expect(document.execCommand).toHaveBeenCalledWith("copy");
  });
});
