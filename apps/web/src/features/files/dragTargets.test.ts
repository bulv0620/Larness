import { describe, expect, it } from "vitest";
import { checkDrop, dropPath } from "./dragTargets";

const note = { path: "folder/note.txt", directory: false };
const folder = { path: "folder", directory: true };
const readme = { path: "readme.md", directory: false };

describe("checkDrop", () => {
  it("drops a file into the folder under the pointer", () => {
    expect(checkDrop(note, { path: "target", directory: true })).toEqual({
      kind: "move",
      destination: "target",
      folder: "target",
    });
  });

  it("treats a file row as its parent folder", () => {
    expect(checkDrop(note, { path: "target/readme.md", directory: false })).toEqual({
      kind: "move",
      destination: "target",
      folder: "target",
    });
  });

  it("drops into the workspace root on blank space", () => {
    expect(checkDrop(note, null)).toEqual({
      kind: "move",
      destination: ".",
      folder: null,
    });
  });

  it("reports the current parent as a no-op, not as a refusal", () => {
    expect(checkDrop(note, folder)).toEqual({
      kind: "same",
      destination: "folder",
      folder: "folder",
    });
    expect(checkDrop({ path: "note.txt", directory: false }, readme)).toEqual({
      kind: "same",
      destination: ".",
      folder: null,
    });
    expect(checkDrop({ path: "note.txt", directory: false }, null)).toEqual({
      kind: "same",
      destination: ".",
      folder: null,
    });
  });

  it("refuses dropping a folder into itself or a descendant", () => {
    expect(checkDrop(folder, folder)).toEqual({
      kind: "invalid",
      destination: "folder",
      folder: "folder",
    });
    expect(checkDrop(folder, { path: "folder/sub", directory: true })).toEqual({
      kind: "invalid",
      destination: "folder/sub",
      folder: "folder/sub",
    });
    expect(checkDrop(folder, { path: "folder/sub/note.txt", directory: false })).toEqual({
      kind: "invalid",
      destination: "folder/sub",
      folder: "folder/sub",
    });
  });

  it("still allows moving a folder sideways", () => {
    expect(checkDrop(folder, { path: "target", directory: true })).toEqual({
      kind: "move",
      destination: "target",
      folder: "target",
    });
    expect(checkDrop({ path: "folder/sub", directory: true }, null)).toEqual({
      kind: "move",
      destination: ".",
      folder: null,
    });
  });

  it("does not treat a sibling whose name shares the prefix as a descendant", () => {
    expect(
      checkDrop({ path: "folder", directory: true }, { path: "folder-2", directory: true }),
    ).toEqual({ kind: "move", destination: "folder-2", folder: "folder-2" });
  });
});

describe("dropPath", () => {
  it("joins the dropped name to the destination directory", () => {
    expect(dropPath(note, "target")).toBe("target/note.txt");
    expect(dropPath({ path: "note.txt", directory: false }, ".")).toBe("note.txt");
    expect(dropPath(folder, "target")).toBe("target/folder");
  });
});
