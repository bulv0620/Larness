import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (...parts: string[]) => readFileSync(path.resolve(process.cwd(), ...parts), "utf8");

const indexHtml = read("index.html");
const favicon = read("public", "favicon.svg");
const logo = read("src", "components", "common", "LarnessLogo.tsx");
const startupScript = read("src", "startup.ts");

const BRAND_PAGE_PATH =
  "M7.5 4.5h11L26.5 11.5V24a3.5 3.5 0 0 1-3.5 3.5H7.5A3.5 3.5 0 0 1 4 24V8a3.5 3.5 0 0 1 3.5-3.5Z";
const BRAND_FOLD_PATH = "M11.6 10.2v8.4a4.1 4.1 0 0 0 4.1 4.1h6.6";

describe("startup shell and browser icon", () => {
  it("uses the folded-page Larness mark consistently in the app logo, startup shell and favicon", () => {
    for (const [name, source] of [
      ["LarnessLogo", logo],
      ["startup shell", indexHtml],
      ["favicon", favicon],
    ] as const) {
      expect(source, `${name} page path`).toContain(BRAND_PAGE_PATH);
      expect(source, `${name} fold path`).toContain(BRAND_FOLD_PATH);
    }
    expect(favicon).not.toContain("M22 17h7v24h15v6H22z");
    expect(indexHtml).not.toContain("LARNESS");
  });

  it("busts the legacy favicon URL and keeps the favicon route revalidating", () => {
    expect(indexHtml).toMatch(/<link[^>]+rel="icon"[^>]+href="\/favicon\.svg\?v=2"/);
    expect(favicon).toMatch(/<svg[^>]+viewBox="0 0 32 32"/);
  });

  it("renders the startup overlay only while the app root is empty and honors reduced motion", () => {
    expect(indexHtml).toContain("#root:empty + .startup");
    expect(indexHtml).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.startup-mark[\s\S]*?animation:\s*none/,
    );
    expect(indexHtml).toContain('id="startup-error" hidden');
    expect(indexHtml).toContain('id="startup-status"');
  });

  it("waits 60 seconds for the main module before showing the startup error", () => {
    expect(startupScript).toContain("const LOAD_TIMEOUT_MS = 60_000;");
  });
});
