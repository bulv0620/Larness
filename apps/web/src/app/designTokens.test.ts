import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, parseColor } from "../test/contrast";

const readStyle = (name: string) =>
  readFileSync(path.resolve(process.cwd(), "src/styles", name), "utf8");
const oldTokensCss = readStyle("tokens.css");
const designTokensCss = readStyle("design-tokens.css");
const globalCss = readStyle("global.css");
const resourceCss = readStyle("resource-v321.css");
const workspaceCss = readStyle("workspace-v321.css");

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function extractBlock(css: string, selector: string): Record<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(stripComments(css));
  if (!match) throw new Error(`selector not found: ${selector}`);
  const declarations: Record<string, string> = {};
  for (const line of (match[1] ?? "").split(";")) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const name = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (name.startsWith("--")) declarations[name] = value;
  }
  return declarations;
}

const light = extractBlock(designTokensCss, ":root");
const dark = extractBlock(designTokensCss, ':root[data-theme="dark"]');

describe("V3.2.1 design tokens", () => {
  it("only declares variables in :root, dark and mobile root blocks", () => {
    const stripped = stripComments(designTokensCss).trim();
    const selectors = [...stripped.matchAll(/([^{}]+)\{/g)].map((match) =>
      (match[1] ?? "").trim().replace(/\s+/g, " "),
    );
    expect(selectors).toEqual([
      ":root",
      ':root[data-theme="dark"]',
      "@media (max-width: 899px)",
      ":root",
    ]);
    expect(Object.keys(light).every((key) => key.startsWith("--ds-"))).toBe(true);
    expect(Object.keys(dark).every((key) => key.startsWith("--ds-"))).toBe(true);
    expect(designTokensCss).toContain("--ds-type-list-size: 16px;");
    expect(designTokensCss).toContain("--ds-type-body-size: 15px;");
    expect(designTokensCss).toContain("--ds-type-input-size: 16px;");
    expect(designTokensCss).toContain("--ds-type-caption-size: 13px;");
  });

  it("matches the frozen V3.2.1 palette and confirmed Q14 accessibility values", () => {
    const expectedLight: Record<string, string> = {
      "--ds-bg-page": "#f5f6f8",
      "--ds-bg-content": "#ffffff",
      "--ds-bg-secondary": "#f0f2f5",
      "--ds-bg-hover": "#f3f4f7",
      "--ds-bg-selected": "#e5ecfc",
      "--ds-text-primary": "#1d1d1f",
      "--ds-text-secondary": "#646972",
      "--ds-text-tertiary": "#656a74",
      "--ds-text-disabled": "#a0a5ae",
      "--ds-divider": "#e9ebef",
      "--ds-border-control": "#dde0e6",
      "--ds-border-interactive": "#838b98",
      "--ds-border-interactive-selected": "#4769b2",
      "--ds-border-strong": "rgba(29, 31, 35, 0.16)",
      "--ds-focus-ring": "#4769b2",
      "--ds-focus-halo": "rgba(71, 105, 178, 0.09)",
      "--ds-action-primary": "#202124",
      "--ds-action-primary-hover": "#2c2f35",
      "--ds-action-primary-ink": "#ffffff",
      "--ds-accent": "#4769b2",
      "--ds-accent-hover": "#3c5da4",
      "--ds-accent-ink": "#ffffff",
      "--ds-accent-soft": "#e5ecfc",
      "--ds-brand-text": "#35508f",
      "--ds-success": "#1e7a4b",
      "--ds-success-soft": "#e4f2ea",
      "--ds-warning": "#8a5a12",
      "--ds-warning-soft": "#fbf0df",
      "--ds-danger": "#b42328",
      "--ds-danger-ink": "#ffffff",
      "--ds-danger-soft": "#fbeaeb",
      "--ds-danger-surface": "#fcf1f2",
      "--ds-danger-border": "rgba(180, 35, 40, 0.22)",
      "--ds-scrim": "rgba(17, 19, 23, 0.34)",
    };
    for (const [name, value] of Object.entries(expectedLight)) {
      expect(light[name], name).toBe(value);
    }
    const expectedDark: Record<string, string> = {
      "--ds-bg-page": "#101114",
      "--ds-bg-content": "#191b1f",
      "--ds-bg-secondary": "#24272d",
      "--ds-bg-hover": "#22252b",
      "--ds-bg-selected": "#22304c",
      "--ds-text-primary": "#f5f5f7",
      "--ds-text-secondary": "#a3a8b2",
      "--ds-text-tertiary": "#949aa5",
      "--ds-text-disabled": "#626873",
      "--ds-divider": "rgba(255, 255, 255, 0.075)",
      "--ds-border-control": "rgba(255, 255, 255, 0.12)",
      "--ds-border-interactive": "rgba(255, 255, 255, 0.34)",
      "--ds-border-interactive-selected": "#a8c4ff",
      "--ds-border-strong": "rgba(255, 255, 255, 0.17)",
      "--ds-focus-ring": "#a8c4ff",
      "--ds-focus-halo": "rgba(168, 196, 255, 0.11)",
      "--ds-action-primary": "#eef0f3",
      "--ds-action-primary-hover": "#ffffff",
      "--ds-action-primary-ink": "#17191c",
      "--ds-accent": "#a8c4ff",
      "--ds-accent-hover": "#b9cfff",
      "--ds-accent-ink": "#101b33",
      "--ds-accent-soft": "#22304c",
      "--ds-brand-text": "#b6cbfb",
      "--ds-success": "#6ed3a1",
      "--ds-success-soft": "#173326",
      "--ds-warning": "#f0ba70",
      "--ds-warning-soft": "#382b17",
      "--ds-danger": "#ff9292",
      "--ds-danger-ink": "#2b0b0d",
      "--ds-danger-soft": "#3c2225",
      "--ds-danger-surface": "#2b1d1f",
      "--ds-danger-border": "rgba(255, 146, 146, 0.25)",
      "--ds-scrim": "rgba(0, 0, 0, 0.58)",
    };
    for (const [name, value] of Object.entries(expectedDark)) {
      expect(dark[name], name).toBe(value);
    }
  });

  it("defines typography, spacing, radius, shadow, motion, layer and safe-area tokens", () => {
    expect(light["--ds-font-sans"]).toContain('"SF Pro Text"');
    expect(light["--ds-font-sans"]).toContain('"PingFang SC"');
    expect(light["--ds-font-mono"]).toContain('"SF Mono"');
    expect(light["--ds-type-auth-title-size"]).toBe("28px");
    expect(light["--ds-type-auth-title-leading"]).toBe("36px");
    expect(light["--ds-type-auth-domain-size"]).toBe("15px");
    expect(light["--ds-type-auth-action-size"]).toBe("16px");
    expect(light["--ds-type-auth-secondary-size"]).toBe("15.5px");
    expect(light["--ds-type-help-size"]).toBe("14px");
    expect(light["--ds-type-help-body-size"]).toBe("13.5px");
    expect(light["--ds-type-page-title-mobile-size"]).toBe("32px");
    expect(light["--ds-type-page-title-desktop-size"]).toBe("22px");
    expect(light["--ds-type-page-title-desktop-leading"]).toBe("28px");
    expect(light["--ds-type-detail-desktop-size"]).toBe("18px");
    expect(light["--ds-type-detail-desktop-leading"]).toBe("24px");
    expect(light["--ds-type-list-size"]).toBe("14px");
    expect(light["--ds-type-list-leading"]).toBe("20px");
    expect(light["--ds-type-body-size"]).toBe("14px");
    expect(light["--ds-type-body-leading"]).toBe("20px");
    expect(light["--ds-type-input-size"]).toBe("14px");
    expect(light["--ds-type-input-leading"]).toBe("20px");
    expect(light["--ds-type-caption-size"]).toBe("12px");
    expect(light["--ds-type-caption-leading"]).toBe("18px");
    expect(light["--ds-type-group-label-size"]).toBe("12px");
    expect(light["--ds-type-group-label-leading"]).toBe("18px");
    expect(light["--ds-type-toolbar-size"]).toBe("12px");
    expect(light["--ds-type-toolbar-leading"]).toBe("18px");
    expect(light["--ds-type-card-size"]).toBe("13px");
    expect(light["--ds-type-card-leading"]).toBe("20px");
    expect(light["--ds-type-panel-title-size"]).toBe("15px");
    expect(light["--ds-type-panel-title-leading"]).toBe("22px");
    expect(light["--ds-type-control-size"]).toBe("13px");
    expect(light["--ds-type-control-leading"]).toBe("18px");
    expect(light["--ds-type-chat-size"]).toBe("15px");
    expect(light["--ds-type-chat-commentary-size"]).toBe("14px");
    expect(light["--ds-type-chat-heading-1-size"]).toBe("20px");
    expect(light["--ds-type-chat-heading-2-size"]).toBe("17px");
    expect(light["--ds-type-chat-heading-3-size"]).toBe("16px");
    expect(light["--ds-type-chat-code-size"]).toBe("13.5px");
    expect(light["--ds-type-chat-code-narrow-size"]).toBe("13px");
    expect(light["--ds-weight-list"]).toBe("450");

    for (const [step, value] of [
      [1, "4px"],
      [2, "8px"],
      [3, "12px"],
      [4, "16px"],
      [5, "20px"],
      [6, "24px"],
      [8, "32px"],
      [10, "40px"],
      [12, "48px"],
    ] as const) {
      expect(light[`--ds-space-${step}`]).toBe(value);
    }

    expect(light["--ds-radius-icon"]).toBe("8px");
    expect(light["--ds-radius-control"]).toBe("10px");
    expect(light["--ds-radius-button"]).toBe("12px");
    expect(light["--ds-radius-group"]).toBe("18px");
    expect(light["--ds-radius-dialog"]).toBe("22px");
    expect(light["--ds-radius-sheet-mobile"]).toBe("26px");
    expect(light["--ds-radius-auth-logo"]).toBe("19px");
    expect(light["--ds-radius-auth-primary"]).toBe("15px");
    expect(light["--ds-radius-auth-secondary"]).toBe("13px");
    expect(light["--ds-radius-auth-panel"]).toBe("16px");

    expect(light["--ds-shadow-soft"]).toBe(
      "0 1px 2px rgba(16, 24, 40, 0.03), 0 4px 12px rgba(16, 24, 40, 0.04)",
    );
    expect(dark["--ds-shadow-soft"]).toBe(
      "0 1px 2px rgba(0, 0, 0, 0.3), 0 6px 18px rgba(0, 0, 0, 0.3)",
    );
    expect(light["--ds-shadow-float"]).toBe(
      "0 4px 12px rgba(16, 24, 40, 0.08), 0 16px 42px rgba(16, 24, 40, 0.13)",
    );
    expect(dark["--ds-shadow-float"]).toBe(light["--ds-shadow-float"]);
    expect(light["--ds-shadow-card"]).toContain("10px 32px");
    expect(light["--ds-ease-standard"]).toBe("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(light["--ds-duration-press"]).toBe("110ms");
    expect(light["--ds-duration-hover"]).toBe("120ms");
    expect(light["--ds-duration-toggle"]).toBe("180ms");
    expect(light["--ds-duration-overlay"]).toBe("200ms");
    expect(light["--ds-duration-expander"]).toBe("240ms");
    expect(light["--ds-duration-sheet"]).toBe("280ms");

    expect(light["--ds-z-window"]).toBe("40");
    expect(light["--ds-z-topbar"]).toBe("50");
    expect(light["--ds-z-drawer"]).toBe("150");
    expect(light["--ds-z-popover"]).toBe("200");
    expect(light["--ds-z-dialog-overlay"]).toBe("300");
    expect(light["--ds-z-dialog"]).toBe("301");
    expect(light["--ds-z-dialog-nested"]).toBe("311");
    expect(light["--ds-z-tooltip"]).toBe("320");
    expect(light["--ds-z-preview"]).toBe("340");
    expect(light["--ds-z-toast"]).toBe("360");

    expect(light["--ds-safe-top"]).toBe("env(safe-area-inset-top, 0px)");
    expect(light["--ds-safe-bottom"]).toBe("env(safe-area-inset-bottom, 0px)");
    expect(light["--ds-safe-left"]).toBe("env(safe-area-inset-left, 0px)");
    expect(light["--ds-safe-right"]).toBe("env(safe-area-inset-right, 0px)");
    expect(light["--ds-auth-pad-inline"]).toBe("24px");
    expect(light["--ds-auth-pad-top"]).toBe("28px");
    expect(light["--ds-auth-pad-bottom"]).toBe("16px");
  });

  it("keeps legacy tokens and base styles untouched", () => {
    const legacy = extractBlock(oldTokensCss, ":root");
    expect(legacy["--canvas"]).toBe("#f4f4f6");
    expect(legacy["--surface-2"]).toBe("#f7f7f9");
    expect(legacy["--accent"]).toBe("#0a84ff");
    expect(legacy["--danger"]).toBe("#ff453a");
    const legacyDark = extractBlock(oldTokensCss, '[data-theme="dark"]');
    expect(legacyDark["--canvas"]).toBe("#161618");
    expect(legacyDark["--accent"]).toBe("#3d9bff");

    expect(globalCss).toContain("--color-canvas: var(--canvas);");
    expect(globalCss).toContain("--color-surface-2: var(--surface-2);");
    expect(globalCss).toContain("--color-accent: var(--accent);");
    expect(globalCss).toContain("font-size: 14px;");
    expect(globalCss).toContain("font-size: 13.5px;");
    expect(globalCss).toMatch(
      /@media \(max-width: 899px\)\s*\{[\s\S]*?\.ds-type-list\s*\{\s*font-size: 16px;[\s\S]*?\.ds-type-body\s*\{\s*font-size: 15px;/,
    );
    expect(globalCss).toContain(":focus-visible {\n    outline: none;\n  }");
    expect(globalCss).toContain(".ds-focus-ring:focus-visible");
    const themeAdditions = globalCss.slice(
      globalCss.indexOf("/* V3.2.1 design system additions."),
      globalCss.indexOf("@layer base {"),
    );
    expect(themeAdditions).not.toContain("!important");
    const utilityAdditions = globalCss.slice(globalCss.indexOf("/* V3.2.1 utilities"));
    expect(utilityAdditions).not.toContain("!important");
    expect(utilityAdditions).not.toContain(":root");
  });

  it("removes unreferenced legacy styles and tokens while keeping active utilities", () => {
    for (const removed of [
      "--glass:",
      "--shadow-window:",
      "--shadow-card:",
      "--topbar-h:",
      "--left-w:",
      "--right-w:",
      "--r-sm:",
      "--r-md:",
      "--r-xl:",
    ]) {
      expect(oldTokensCss, removed).not.toContain(removed);
    }
    expect(oldTokensCss).toContain("--r-lg: 14px;");
    expect(oldTokensCss).toContain("--shadow-pop:");
    expect(oldTokensCss).toContain("--accent: #0a84ff;");
    expect(globalCss).not.toContain("--shadow-card: var(--shadow-card);");
    for (const removed of [
      ".glass {",
      ".pop-shadow {",
      ".streaming-cursor::after",
      ".activity-dot {",
      ".conversation-surface button",
      "@keyframes blink",
      "@keyframes activity-bounce",
      ".ds-type-detail-desktop {",
      ".ds-type-detail {",
      ".ds-type-nav-title-mobile {",
      ".ds-type-toolbar {",
      ".ds-type-code {",
      ".ds-type-code-emphasis {",
    ]) {
      expect(globalCss, removed).not.toContain(removed);
    }
    // Still referenced by WindowTabs, FileTreePanel, ConversationWorkspace.
    expect(globalCss).toContain(".window-tabs-scroll {");
    expect(globalCss).toContain(".file-tree-toolbar::before {");
    expect(globalCss).not.toContain(".process-sparkle {");
    expect(globalCss).not.toContain(".process-status-shimmer {");
    expect(globalCss).toContain(".toast-slide-in {");
    expect(globalCss).toContain(".conversation-scroll-edge-top {");

    expect(resourceCss).not.toContain(".res321-git-history-file-status {");
    expect(resourceCss).not.toContain(".res321-git-history-loading {");
    expect(workspaceCss).not.toContain(".ws321-newchat-resources {");
    // Dynamic `is-${status}` plan classes must stay documented in CSS.
    expect(workspaceCss).toContain(".ws321-plan-step.is-pending .ws321-plan-title");
    expect(workspaceCss).toContain(".ws321-plan-step.is-interrupted .ws321-plan-title");
    expect(workspaceCss).toContain(".ws321-plan-step.is-unmarked .ws321-plan-title");
    expect(workspaceCss).toContain(".ws321-plan-step.is-running .ws321-plan-title");
    expect(workspaceCss).toContain(".ws321-plan-step.is-failed .ws321-plan-title");
  });

  it("passes Q14 contrast thresholds by usage class without rounding", () => {
    const surfaces = {
      light: {
        content: light["--ds-bg-content"] ?? "",
        page: light["--ds-bg-page"] ?? "",
        secondary: light["--ds-bg-secondary"] ?? "",
        selected: light["--ds-bg-selected"] ?? "",
      },
      dark: {
        content: dark["--ds-bg-content"] ?? "",
        page: dark["--ds-bg-page"] ?? "",
        secondary: dark["--ds-bg-secondary"] ?? "",
        selected: dark["--ds-bg-selected"] ?? "",
      },
    };
    for (const theme of ["light", "dark"] as const) {
      const tokens = theme === "light" ? light : dark;
      const backgrounds = surfaces[theme];
      for (const [name, background] of Object.entries(backgrounds)) {
        for (const role of ["--ds-text-primary", "--ds-text-secondary", "--ds-text-tertiary"]) {
          const ratio = contrastRatio(tokens[role] ?? "", background);
          expect(ratio, `${theme} ${role} on ${name}: ${ratio.toFixed(3)}`).toBeGreaterThanOrEqual(
            4.5,
          );
        }
        const brand = contrastRatio(tokens["--ds-brand-text"] ?? "", background);
        expect(brand, `${theme} brand on ${name}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const surface of ["content", "page", "secondary"] as const) {
        const background = backgrounds[surface];
        for (const role of ["--ds-border-interactive", "--ds-focus-ring"]) {
          const ratio = contrastRatio(tokens[role] ?? "", background);
          expect(
            ratio,
            `${theme} ${role} on ${surface}: ${ratio.toFixed(3)}`,
          ).toBeGreaterThanOrEqual(3);
        }
      }
      const selectedRatio = contrastRatio(
        tokens["--ds-border-interactive-selected"] ?? "",
        backgrounds.selected,
      );
      expect(selectedRatio).toBeGreaterThanOrEqual(3);

      expect(
        contrastRatio(tokens["--ds-action-primary-ink"] ?? "", tokens["--ds-action-primary"] ?? ""),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(tokens["--ds-accent-ink"] ?? "", tokens["--ds-accent"] ?? ""),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(tokens["--ds-danger"] ?? "", tokens["--ds-danger-surface"] ?? ""),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(tokens["--ds-warning"] ?? "", tokens["--ds-warning-soft"] ?? ""),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(tokens["--ds-success"] ?? "", backgrounds.content),
      ).toBeGreaterThanOrEqual(3);
    }

    // The prototype tertiary and border-control values document why Q14 corrections exist.
    expect(contrastRatio("#727782", "#ffffff")).toBeLessThan(4.5);
    expect(contrastRatio("#dde0e6", "#ffffff")).toBeLessThan(3);
    expect(contrastRatio("rgba(255, 255, 255, 0.34)", dark["--ds-bg-selected"] ?? "")).toBeLessThan(
      3,
    );
    expect(parseColor("rgba(255, 255, 255, 0.34)").a).toBeCloseTo(0.34);
  });
});
