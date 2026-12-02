import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import { fileLinkError, parseFileHref } from "./fileLinks";

describe("parseFileHref", () => {
  it.each([
    ["apps/web/src/App.tsx", "apps/web/src/App.tsx"],
    ["./README.md", "README.md"],
    ["././src/a.ts", "src/a.ts"],
    ["src/./a.ts", "src/a.ts"],
    ["src/a.ts:12", "src/a.ts"],
    ["src/a.ts:12-18", "src/a.ts"],
    ["src/a.ts#L12", "src/a.ts"],
    ["src/a.ts?plain=1#L12", "src/a.ts"],
    ["docs/%E8%A7%84%E6%A0%BC.md", "docs/规格.md"],
    ["spaced/a%20b.ts", "spaced/a b.ts"],
    ["src\\win\\a.ts", "src/win/a.ts"],
  ])("turns %s into the workspace path %s", (href, path) => {
    expect(parseFileHref(href)).toBe(path);
  });

  it.each([
    "",
    ".",
    "./",
    "?",
    "#section",
    "/etc/passwd",
    "//example.com/a",
    "~/secret",
    "https://example.com/a.ts",
    "mailto:dev@example.com",
    "javascript:alert(1)",
    "data:text/html,hello",
    "file:///etc/passwd",
    "C:\\Users\\a.ts",
    "../secret",
    "src/../secret",
    "src/",
    "src//a.ts",
    "src/a.ts%2",
    "src/\u0000a.ts",
  ])("refuses to treat %s as a workspace file link", (href) => {
    expect(parseFileHref(href)).toBeNull();
  });
});

describe("fileLinkError", () => {
  it("tells the user when the linked file is gone", () => {
    expect(fileLinkError(new ApiError(404, "NOT_FOUND", "not found"))).toBe(
      "链接的文件不存在或已被移动。",
    );
  });

  it("explains authorization and file-shape failures without leaking the server text", () => {
    expect(fileLinkError(new ApiError(403, "FORBIDDEN", "secret detail"))).toBe(
      "该文件不在当前工作区可访问范围内。",
    );
    expect(fileLinkError(new ApiError(422, "FILE_NOT_EDITABLE", "binary"))).toBe(
      "该文件不是可直接打开的 UTF-8 文本。",
    );
  });

  it("falls back to a neutral message for unknown failures", () => {
    expect(fileLinkError(new Error("boom"))).toBe("无法打开链接的文件，请稍后重试。");
  });
});
