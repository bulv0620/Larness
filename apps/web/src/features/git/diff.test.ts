import { describe, expect, it } from "vitest";
import { parseUnifiedDiff } from "./diff";

describe("parseUnifiedDiff", () => {
  it("skips file headers and gives hunk/add/del/context rows real line numbers", () => {
    const parsed = parseUnifiedDiff(
      [
        "diff --git a/src/a.ts b/src/a.ts",
        "index 1111111..2222222 100644",
        "--- a/src/a.ts",
        "+++ b/src/a.ts",
        "@@ -3,4 +3,5 @@ export function a() {",
        " const one = 1;",
        "-const two = 2;",
        "+const two = 22;",
        "+const three = 3;",
        " return one;",
        "\\ No newline at end of file",
      ].join("\n"),
    );

    expect(parsed.additions).toBe(2);
    expect(parsed.deletions).toBe(1);
    expect(parsed.rows.map((row) => [row.kind, row.oldNumber, row.newNumber, row.text])).toEqual([
      ["hunk", null, null, "@@ -3,4 +3,5 @@ export function a() {"],
      ["context", 3, 3, "const one = 1;"],
      ["del", 4, null, "const two = 2;"],
      ["add", null, 4, "const two = 22;"],
      ["add", null, 5, "const three = 3;"],
      ["context", 5, 6, "return one;"],
      ["meta", null, null, "\\ No newline at end of file"],
    ]);
    expect(parsed.hasHunks).toBe(true);
  });

  it("keeps metadata rows when a diff has no hunks", () => {
    const parsed = parseUnifiedDiff(
      ["diff --git a/a.ts b/a.ts", "old mode 100644", "new mode 100755"].join("\n"),
    );
    expect(parsed.hasHunks).toBe(false);
    expect(parsed.additions).toBe(0);
    expect(parsed.deletions).toBe(0);
    expect(parsed.rows.map((row) => row.text)).toEqual([
      "diff --git a/a.ts b/a.ts",
      "old mode 100644",
      "new mode 100755",
    ]);
  });

  it("handles an empty diff", () => {
    expect(parseUnifiedDiff("")).toEqual({
      rows: [],
      additions: 0,
      deletions: 0,
      hasHunks: false,
    });
  });
});
