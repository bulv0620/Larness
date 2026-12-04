import { describe, expect, it } from "vitest";
import { dropDestination, dropPath } from "./dragTargets";

const note = { path: "folder/note.txt", directory: false };
const folder = { path: "folder", directory: true };
const readme = { path: "readme.md", directory: false };

describe("dropDestination", () => {
  it("drops a file into the folder under the pointer", () => {
    expect(dropDestination(note, { path: "target", directory: true })).toBe("target");
  });

  it("treats a file row as its parent folder", () => {
    expect(dropDestination(note, { path: "target/readme.md", directory: false })).toBe("target");
  });

  it("drops into the workspace root on blank space", () => {
    expect(dropDestination(note, null)).toBe(".");
  });

  it("ignores a drop on the current parent folder", () => {
    expect(dropDestination(note, folder)).toBeNull();
    expect(dropDestination({ path: "note.txt", directory: false }, readme)).toBeNull();
    expect(dropDestination({ path: "note.txt", directory: false }, null)).toBeNull();
  });

  it("rejects dropping a folder into itself or a descendant", () => {
    expect(dropDestination(folder, folder)).toBeNull();
    expect(dropDestination(folder, { path: "folder/sub", directory: true })).toBeNull();
    expect(dropDestination(folder, { path: "folder/sub/note.txt", directory: false })).toBeNull();
  });

  it("still allows moving a folder sideways", () => {
    expect(dropDestination(folder, { path: "target", directory: true })).toBe("target");
    expect(dropDestination({ path: "folder/sub", directory: true }, null)).toBe(".");
  });
});

describe("dropPath", () => {
  it("joins the dropped name to the destination directory", () => {
    expect(dropPath(note, "target")).toBe("target/note.txt");
    expect(dropPath({ path: "note.txt", directory: false }, ".")).toBe("note.txt");
    expect(dropPath(folder, "target")).toBe("target/folder");
  });
});
