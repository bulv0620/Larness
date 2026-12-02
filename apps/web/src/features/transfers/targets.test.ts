import { describe, expect, it } from "vitest";
import { directoryFromRow, uploadDirectory, uploadPath } from "./targets";

describe("upload targets", () => {
  it("maps a selection to a directory", () => {
    expect(uploadDirectory(null, false)).toBe(".");
    expect(uploadDirectory(".", true)).toBe(".");
    expect(uploadDirectory("docs", true)).toBe("docs");
    expect(uploadDirectory("docs/guide.md", false)).toBe("docs");
    expect(uploadDirectory("guide.md", false)).toBe(".");
  });

  it("joins names and rejects unsafe ones", () => {
    expect(uploadPath("docs", "a.txt")).toBe("docs/a.txt");
    expect(uploadPath(".", "a.txt")).toBe("a.txt");
    for (const name of ["", ".", "..", "a/b", "a\\b", "a:b", "a\0b", "a\nb"]) {
      expect(uploadPath("docs", name), name).toBeNull();
    }
  });

  it("resolves the drop target from the row under the pointer", () => {
    const directory = document.createElement("button");
    directory.dataset.filePath = "docs";
    directory.setAttribute("aria-expanded", "false");
    const icon = document.createElement("span");
    directory.append(icon);
    expect(directoryFromRow(icon)).toEqual({ directory: "docs", row: "docs" });

    const file = document.createElement("button");
    file.dataset.filePath = "docs/readme.md";
    const label = document.createElement("span");
    file.append(label);
    expect(directoryFromRow(label)).toEqual({ directory: "docs", row: null });

    const blank = document.createElement("div");
    expect(directoryFromRow(blank)).toEqual({ directory: ".", row: null });
    expect(directoryFromRow(null)).toEqual({ directory: ".", row: null });
  });
});
