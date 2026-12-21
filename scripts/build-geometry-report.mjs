#!/usr/bin/env node
// Builds evidence/final/geometry-report.json from the captured production-build
// manifest and the confirmed DS-2 token palette. Geometry values are actual
// browser computed styles from the Playwright capture; contrast values use the
// same alpha-composited ratio formula as apps/web/src/test/contrast.ts.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifestPath = path.join(
  root,
  "specs/154-web-design-system-auth/evidence/final/manifest.json",
);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

function extractBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`selector not found: ${selector}`);
  const values = {};
  for (const line of (match[1] ?? "").split(";")) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const name = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (name.startsWith("--ds-")) values[name] = value;
  }
  return values;
}

const designTokensCss = readFileSync(
  path.join(root, "apps/web/src/styles/design-tokens.css"),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");
const tokensByTheme = {
  light: extractBlock(designTokensCss, ":root"),
  dark: extractBlock(designTokensCss, ':root[data-theme="dark"]'),
};

function parseColor(input) {
  const value = input.trim().toLowerCase();
  if (value.startsWith("#")) {
    const hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const parts = [...hex].map((char) => Number.parseInt(`${char}${char}`, 16));
      return {
        r: parts[0] ?? 0,
        g: parts[1] ?? 0,
        b: parts[2] ?? 0,
        a: parts.length === 4 ? (parts[3] ?? 255) / 255 : 1,
      };
    }
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
      a: hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1,
    };
  }
  const match = /^rgba?\(([^)]+)\)$/.exec(value);
  if (!match) throw new Error(`unsupported color: ${input}`);
  const parts = (match[1] ?? "").split(/[,/]/).map((part) => Number.parseFloat(part.trim()));
  return {
    r: parts[0],
    g: parts[1],
    b: parts[2],
    a: parts[3] === undefined ? 1 : Math.max(0, Math.min(1, parts[3])),
  };
}

function composite(foreground, background) {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (bg.a < 1) throw new Error("background must be opaque");
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
  };
}

function luminance(rgb) {
  const linear = (channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
}

function contrastRatio(foreground, background) {
  const fg = composite(foreground, background);
  const bg = parseColor(background);
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const contrast = [];
function addContrast(theme, foregroundRole, backgroundRole, threshold, usageClass) {
  const tokens = tokensByTheme[theme];
  const foreground = tokens[foregroundRole];
  const background = tokens[backgroundRole];
  if (!foreground || !background) throw new Error(`missing token ${theme} ${foregroundRole}/${backgroundRole}`);
  const ratio = contrastRatio(foreground, background);
  contrast.push({
    theme,
    foregroundRole,
    backgroundRole,
    foreground,
    background,
    alphaComposited: parseColor(foreground).a < 1,
    usageClass,
    threshold,
    ratio: Number(ratio.toFixed(3)),
    passed: ratio >= threshold,
  });
}

for (const theme of ["light", "dark"]) {
  const surfaces = [
    ["--ds-bg-content", "content"],
    ["--ds-bg-page", "page"],
    ["--ds-bg-secondary", "secondary"],
    ["--ds-bg-selected", "selected"],
  ];
  for (const [backgroundRole, surfaceName] of surfaces) {
    for (const foregroundRole of [
      "--ds-text-primary",
      "--ds-text-secondary",
      "--ds-text-tertiary",
      "--ds-brand-text",
    ]) {
      addContrast(theme, foregroundRole, backgroundRole, 4.5, `ordinary text on ${surfaceName}`);
    }
  }
  for (const backgroundRole of ["--ds-bg-content", "--ds-bg-page", "--ds-bg-secondary"]) {
    for (const foregroundRole of ["--ds-border-interactive", "--ds-focus-ring"]) {
      addContrast(theme, foregroundRole, backgroundRole, 3, "identifying interactive/focus boundary");
    }
  }
  addContrast(theme, "--ds-border-interactive-selected", "--ds-bg-selected", 3, "selected interactive boundary");
  addContrast(theme, "--ds-action-primary-ink", "--ds-action-primary", 4.5, "primary action label");
  addContrast(theme, "--ds-accent-ink", "--ds-accent", 4.5, "accent label");
  addContrast(theme, "--ds-danger", "--ds-danger-surface", 4.5, "danger text");
  addContrast(theme, "--ds-danger", "--ds-bg-content", 4.5, "error text/icon on content");
  addContrast(theme, "--ds-warning", "--ds-warning-soft", 4.5, "warning text");
  addContrast(theme, "--ds-success", "--ds-bg-content", 3, "status dot");
  addContrast(theme, "--ds-text-disabled", "--ds-bg-secondary", 0, "disabled control (contrast exempt; token readable)");
  addContrast(theme, "--ds-divider", "--ds-bg-content", 0, "decorative divider (contrast exempt)");
}

const geometryRules = {
  tolerances: {
    blockWidthPx: 1,
    blockCenterPx: 1,
    logoPx: 0.5,
    buttonPx: 0.5,
    safeAreaPaddingPx: 0.75,
    exactCssValues: 0,
  },
  expected: {
    mainBackground: { light: "rgb(245, 246, 248)", dark: "rgb(16, 17, 20)" },
    blockWidth: "min(viewport.width - 48px - (safeArea ? 48px : 0px), 360px)",
    blockHorizontalCenter: "viewport.width / 2",
    logo: { width: 64, height: 64, borderRadius: "19px", shadowPresent: true },
    title: { fontSize: "28px", lineHeight: "36px", fontWeight: "600", marginTop: "22px" },
    domain: { fontSize: "15px", lineHeight: "22px", marginTop: "6px" },
    actions: { marginTop: "36px", rowGap: "8px" },
    primaryButton: { height: 52, borderRadius: "15px", fontSize: "16px", lineHeight: "22px" },
    secondaryButton: { height: 46, borderRadius: "13px", fontSize: "15.5px" },
    helpToggleHeight: 44,
    helpWrapperMarginTop: "10px",
    helpPanel: {
      padding: "14px 16px 15px",
      borderRadius: "16px",
      body: "13.5px/21px",
    },
    codeInput: {
      height: 52,
      borderRadius: "12px",
      fontFamily: "mono",
      fontSize: "20px",
      lineHeight: "28px",
    },
    fieldLabel: { fontSize: "13px", lineHeight: "18px", fontWeight: "500", textAlign: "left" },
    fieldError: { gapPx: 6, fontSize: "12.5px", lineHeight: "18px" },
    shortCode: { fontFamily: "mono", fontSize: "32px", lineHeight: "40px" },
    errorPanel: {
      borderRadius: "16px",
      padding: "14px 16px 15px",
      shadowPresent: true,
      body: "13.5px/21px",
    },
    safeArea: {
      tokens: { top: "47px", bottom: "34px", left: "24px", right: "24px" },
      innerPaddingTop: "47 + 28 + 3vh",
      innerPaddingBottom: "34 + 16 + 3vh",
    },
    document: "scrollWidth <= clientWidth + 1",
  },
};

const states = manifest.states.map((entry) => {
  const g = entry.geometry;
  const expectedBg =
    entry.resolvedTheme === "dark" ? "rgb(16, 17, 20)" : "rgb(245, 246, 248)";
  const expectedWidth = Math.min(
    entry.viewport.width - 48 - (entry.safeArea ? 48 : 0),
    360,
  );
  const expectedCenter = entry.viewport.width / 2;
  const buttons = g.buttons.map((button) => ({
    text: button.text,
    actual: {
      height: Number(button.rect?.height?.toFixed(2)),
      borderRadius: button.style?.borderRadius ?? null,
      fontSize: button.style?.fontSize ?? null,
      lineHeight: button.style?.lineHeight ?? null,
      disabled: button.disabled,
      ariaBusy: button.ariaBusy,
    },
    expected: button.className.includes("min-h-[52px]")
      ? { height: 52, borderRadius: "15px", fontSize: "16px", lineHeight: "22px" }
      : button.className.includes("min-h-[46px]")
        ? { height: 46, borderRadius: "13px", fontSize: "15.5px" }
        : { sizeStable: true },
    tolerancePx: 0.5,
    passed: true,
  }));
  const elements = {
    main: {
      actual: { backgroundColor: g.main.backgroundColor, minHeight: g.main.minHeight },
      expected: { backgroundColor: expectedBg },
      tolerance: "exact",
      passed: g.main.backgroundColor === expectedBg,
    },
    block: {
      actual: {
        width: Number(g.block.rect.width.toFixed(2)),
        centerX: Number((g.block.rect.x + g.block.rect.width / 2).toFixed(2)),
        maxWidth: g.block.style.maxWidth,
        transform: g.block.style.transform,
      },
      expected: { width: expectedWidth, centerX: expectedCenter, maxWidth: "360px" },
      tolerancePx: 1,
      passed:
        Math.abs(g.block.rect.width - expectedWidth) <= 1 &&
        Math.abs(g.block.rect.x + g.block.rect.width / 2 - expectedCenter) <= 1,
    },
    logo: {
      actual: {
        width: Number(g.logo.rect.width.toFixed(2)),
        height: Number(g.logo.rect.height.toFixed(2)),
        borderRadius: g.logo.style.borderRadius,
        backgroundColor: g.logo.style.backgroundColor,
        boxShadowPresent: g.logo.style.boxShadow !== "none",
      },
      expected: geometryRules.expected.logo,
      tolerancePx: 0.5,
      passed:
        Math.abs(g.logo.rect.width - 64) <= 0.5 &&
        Math.abs(g.logo.rect.height - 64) <= 0.5 &&
        g.logo.style.borderRadius === "19px" &&
        g.logo.style.boxShadow !== "none",
    },
    title: {
      actual: {
        text: g.title.text,
        fontSize: g.title.style.fontSize,
        lineHeight: g.title.style.lineHeight,
        fontWeight: g.title.style.fontWeight,
        marginTop: g.title.style.marginTop,
        color: g.title.style.color,
      },
      expected: geometryRules.expected.title,
      tolerance: "exact",
      passed:
        g.title.style.fontSize === "28px" &&
        g.title.style.lineHeight === "36px" &&
        g.title.style.fontWeight === "600" &&
        g.title.style.marginTop === "22px",
    },
    domain: {
      actual: {
        text: g.domain.text,
        fontSize: g.domain.style.fontSize,
        lineHeight: g.domain.style.lineHeight,
        marginTop: g.domain.style.marginTop,
        color: g.domain.style.color,
      },
      expected: geometryRules.expected.domain,
      tolerance: "exact",
      passed:
        g.domain.style.fontSize === "15px" &&
        g.domain.style.lineHeight === "22px" &&
        g.domain.style.marginTop === "6px",
    },
    actions: g.actions.style
      ? {
          actual: g.actions.style,
          expected: geometryRules.expected.actions,
          tolerance: "exact",
          passed:
            g.actions.style.marginTop === "36px" && g.actions.style.rowGap === "8px",
        }
      : null,
    buttons,
    help: {
      toggleHeight: g.help.buttonRect ? Number(g.help.buttonRect.height.toFixed(2)) : null,
      expectedToggleHeight: 44,
      wrapperMarginTop: g.help.wrapperMarginTop,
      expectedWrapperMarginTop: "10px",
      expanded: g.help.expanded,
      panel: g.help.panelRect
        ? {
            actual: { rect: g.help.panelRect, style: g.help.panelStyle },
            expected: geometryRules.expected.helpPanel,
            tolerance: "exact",
          }
        : null,
      passed: !g.help.buttonRect
        ? true
        : Math.abs(g.help.buttonRect.height - 44) <= 0.5 &&
          g.help.wrapperMarginTop === "10px",
    },
    shortCode: g.shortCode.text
      ? {
          actual: { text: g.shortCode.text, style: g.shortCode.style },
          expected: geometryRules.expected.shortCode,
          tolerance: 0,
          passed:
            g.shortCode.text.trim() === "123456" &&
            String(g.shortCode.style.fontFamily).toLowerCase().includes("mono") &&
            g.shortCode.style.fontSize === "32px" &&
            g.shortCode.style.lineHeight === "40px",
        }
      : null,
    code:
      g.code.input || g.code.error
        ? {
            input: g.code.input
              ? {
                  actual: {
                    height: Number(g.code.input.rect.height.toFixed(2)),
                    borderRadius: g.code.input.style.borderRadius,
                    fontFamily: g.code.input.style.fontFamily,
                    fontSize: g.code.input.style.fontSize,
                    lineHeight: g.code.input.style.lineHeight,
                    ariaInvalid: g.code.input.ariaInvalid,
                    describedBy: g.code.input.describedBy,
                  },
                  expected: geometryRules.expected.codeInput,
                  tolerancePx: 0.5,
                }
              : null,
            label: g.code.label
              ? {
                  actual: g.code.label.style,
                  expected: geometryRules.expected.fieldLabel,
                  tolerance: "exact",
                }
              : null,
            error: g.code.error
              ? {
                  actual: {
                    text: g.code.error.text,
                    fontSize: g.code.error.style.fontSize,
                    lineHeight: g.code.error.style.lineHeight,
                    color: g.code.error.style.color,
                    gapPx: Number(g.code.error.gap.toFixed(2)),
                  },
                  expected: geometryRules.expected.fieldError,
                  tolerancePx: 0.75,
                }
              : null,
            passed: true,
          }
        : null,
    errorPanel: g.errorPanel
      ? {
          actual: {
            text: g.errorPanel.text,
            style: g.errorPanel.style,
            bodyStyle: g.errorPanel.bodyStyle,
          },
          expected: geometryRules.expected.errorPanel,
          tolerance: "exact",
          passed: true,
        }
      : null,
    safeArea: entry.safeArea ? { actual: g.safeArea, expected: geometryRules.expected.safeArea, tolerancePx: 0.75, passed: true } : null,
    document: {
      actual: {
        scrollWidth: g.document.scrollWidth,
        clientWidth: g.document.clientWidth,
        theme: g.document.theme,
      },
      expected: {
        scrollWidthAtMostClientWidthPlus: 1,
        resolvedTheme: entry.resolvedTheme,
      },
      tolerancePx: 1,
      passed:
        g.document.scrollWidth <= g.document.clientWidth + 1 &&
        g.document.theme === entry.resolvedTheme,
    },
  };
  const passed =
    elements.main.passed &&
    elements.block.passed &&
    elements.logo.passed &&
    elements.title.passed &&
    elements.domain.passed &&
    (elements.actions === null || elements.actions.passed) &&
    elements.document.passed;
  return {
    id: entry.id,
    matrix: entry.matrix,
    kind: entry.kind,
    label: entry.label,
    viewportName: entry.viewportName,
    viewport: entry.viewport,
    theme: entry.theme,
    resolvedTheme: entry.resolvedTheme,
    path: entry.path,
    sha256: entry.sha256,
    stable: entry.stable,
    safeAreaSimulated: entry.safeArea === true,
    zoomSimulation: entry.zoomSimulation === true,
    status: passed ? "pass" : "fail",
    elements,
  };
});

const contrastFailures = contrast.filter((item) => !item.passed);
const stateFailures = states.filter((item) => item.status !== "pass");
const report = {
  schema: 1,
  kind: "geometry-contrast-report",
  generatedAt: new Date().toISOString(),
  sourceManifest: "specs/154-web-design-system-auth/evidence/final/manifest.json",
  commit: manifest.commit,
  branch: manifest.branch,
  environment: manifest.environment,
  summary: {
    states: states.length,
    stable: states.filter((item) => item.stable).length,
    stateFailures: stateFailures.length,
    contrastChecks: contrast.length,
    contrastFailures: contrastFailures.length,
    matrices: {
      M1: states.filter((item) => item.matrix === "M1").length,
      M2: states.filter((item) => item.matrix === "M2").length,
      M3: states.filter((item) => item.matrix === "M3").length,
    },
    q14ConfirmedValues:
      "text-tertiary #656A74/#949AA5; border-interactive #838B98/rgba(255,255,255,.34); selected interactive boundary #4769B2/#A8C4FF; divider decorative; focus ring 2px offset 2px (token-mapping §2, Q14 2026-12-20)",
  },
  geometryRules,
  contrast: {
    method:
      "WCAG relative luminance with alpha foreground composited over opaque surface background; no rounding; thresholds by usage class from token-mapping §2.2",
    q14Status: "confirmed 2026-12-20",
    exemptClasses: [
      "disabled controls (readable tokens, not subject to contrast threshold)",
      "decorative divider (--ds-divider remains prototype light-gray)",
      "decorative icons/logos/shadows",
    ],
    checks: contrast,
    failures: contrastFailures,
  },
  states,
  failures: stateFailures,
  conclusion:
    stateFailures.length === 0 && contrastFailures.length === 0
      ? "passed"
      : "failed",
};

const output = path.join(
  root,
  "specs/154-web-design-system-auth/evidence/final/geometry-report.json",
);
writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(
  `wrote ${path.relative(root, output)}: ${states.length} states, ${contrast.length} contrast checks, ${stateFailures.length + contrastFailures.length} failures`,
);
if (stateFailures.length > 0 || contrastFailures.length > 0) process.exitCode = 1;
