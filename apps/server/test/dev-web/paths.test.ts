import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ realpathSync: [] as string[] }));
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    realpathSync: ((value: Parameters<typeof actual.realpathSync>[0]) => {
      calls.realpathSync.push(String(value));
      return actual.realpathSync(value);
    }) as typeof actual.realpathSync,
  };
});

const { permittedPath } = await import("../../src/dev-web/paths.js");
const { withTempDir } = await import("../helpers.js");

beforeEach(() => {
  calls.realpathSync.length = 0;
});

it("resolves each root once per roots array and only realpaths the target per request", async () => {
  await withTempDir(async (root) => {
    await mkdir(path.join(root, "src"));
    await writeFile(path.join(root, "src/a.ts"), "export {}");
    const roots = [root, path.join(root, "src")];

    expect(permittedPath("/src/a.ts?import", root, roots)).toBe(true);
    expect(calls.realpathSync.filter((value) => roots.includes(value))).toHaveLength(2);
    expect(
      calls.realpathSync.filter((value) => value === path.join(root, "src/a.ts")),
    ).toHaveLength(1);

    calls.realpathSync.length = 0;
    expect(permittedPath("/src/a.ts?import&t=2", root, roots)).toBe(true);
    expect(calls.realpathSync).toHaveLength(1);
    expect(calls.realpathSync[0]).toBe(path.join(root, "src/a.ts"));
  });
});

it("re-resolves roots when the roots array changes", async () => {
  await withTempDir(async (root) => {
    await mkdir(path.join(root, "src"));
    await writeFile(path.join(root, "src/a.ts"), "export {}");
    const extra = path.join(root, "nested");
    await mkdir(extra);
    const roots = [root];

    expect(permittedPath("/src/a.ts", root, roots)).toBe(true);
    calls.realpathSync.length = 0;
    roots.push(extra);
    expect(permittedPath("/src/a.ts", root, roots)).toBe(true);
    expect(calls.realpathSync.filter((value) => roots.includes(value))).toEqual(
      expect.arrayContaining([root, extra]),
    );
  });
});
