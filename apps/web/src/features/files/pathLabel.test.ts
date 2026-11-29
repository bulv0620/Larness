import { describe, expect, it } from "vitest";
import { shortenPath } from "./pathLabel";

describe("shortenPath", () => {
  it("keeps short paths untouched", () => {
    expect(shortenPath("note.txt")).toBe("note.txt");
    expect(shortenPath("src/App.tsx")).toBe("src/App.tsx");
    expect(shortenPath("")).toBe("");
  });

  it("keeps the deepest segments that fit under the limit", () => {
    expect(shortenPath("apps/web/src/components/sections/FileTreePanel.tsx")).toBe(
      "…/sections/FileTreePanel.tsx",
    );
  });

  it("adds a directory while it still fits", () => {
    expect(shortenPath("apps/web/src/components/sections/FileTreePanel.tsx", 40)).toBe(
      "…/components/sections/FileTreePanel.tsx",
    );
  });

  it("falls back to the bare tail when even one parent does not fit", () => {
    expect(shortenPath("a/very-long-directory-name/file.ts", 12)).toBe("…/file.ts");
  });

  it("returns the whole path when only the prefix marker would push it over", () => {
    // Exactly at the limit: nothing to shorten.
    expect(shortenPath("ab/cd.ts", 8)).toBe("ab/cd.ts");
  });

  it("keeps an over-long bare name rather than an empty label", () => {
    expect(shortenPath("a-single-very-long-file-name.ts", 6)).toBe(
      "a-single-very-long-file-name.ts",
    );
  });
});
