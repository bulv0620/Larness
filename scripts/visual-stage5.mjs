#!/usr/bin/env node
/**
 * Stage 5 (158) automation & ops visual acceptance harness.
 *
 * Builds the production web bundle, runs it against the isolated real-server
 * e2e fixture (temporary data dir, deterministic visual fixture, virtual
 * authenticator), captures the viewport × theme × state matrix twice for
 * SHA-256 stability, validates DOM geometry, contrast and secrets, composes
 * frozen-prototype side-by-side comparisons and keeps partial runs isolated.
 *
 * Outputs (local, not committed):
 *   .artifacts/visual/158/screens/<id>.png
 *   .artifacts/visual/158/manifest.json
 *   .artifacts/visual/158/geometry-contrast-report.json
 *   .artifacts/visual/158/secret-scan.json
 *   .artifacts/visual/158/prototype-comparison.json
 *   .artifacts/visual/158/prototype-side-by-side/*.png
 *   .artifacts/visual/158-partial/...  (when --only is used)
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { chromium } from "@playwright/test";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EVIDENCE_DIR = path.join(ROOT, ".artifacts/visual/158");
const PARTIAL_DIR = path.join(ROOT, ".artifacts/visual/158-partial");
const SCRATCH_DIR = path.join(ROOT, "test-results/visual-stage5");
const PROTOTYPE_DIR = path.join(ROOT, "docs/prototypes/ui-redesign/v3.2.1/screenshots");
const DESIGN_TOKENS_FILE = path.join(ROOT, "apps/web/src/styles/design-tokens.css");
const SCRIPT_VERSION = "1.0.0-stage5";
const VISUAL_NOW = Math.floor(Date.now() / 1_000) * 1_000;
const PORT = Number(process.env.LARNESS_STAGE5_PORT ?? 3750);
const PREVIEW_PORT = Number(process.env.LARNESS_STAGE5_PREVIEW_PORT ?? 3751);
const SERVER_URL = `http://localhost:${PORT}`;
const CONCURRENCY = Number(process.env.LARNESS_STAGE5_CONCURRENCY ?? 4);
const LONG_TIMEOUT = 35_000;

const FORMAL_VIEWPORTS = [
  "320x568",
  "375x812",
  "390x844",
  "430x932",
  "768x1024",
  "1024x768",
  "1280x800",
  "1440x900",
  "1920x1080",
];
const EXTRA_VIEWPORT_SIZES = {
  "899x900": { width: 899, height: 900 },
  "900x900": { width: 900, height: 900 },
  "1131x900": { width: 1131, height: 900 },
  "1132x900": { width: 1132, height: 900 },
  "844x390": { width: 844, height: 390 },
  "390x420": { width: 390, height: 420 },
  "320x320": { width: 320, height: 320 },
  // 1440×900 at 200% browser zoom has an effective CSS viewport of 720×450.
  "720x450": { width: 720, height: 450 },
};
const VIEWPORTS = {
  "320x568": { width: 320, height: 568 },
  "375x812": { width: 375, height: 812 },
  "390x844": { width: 390, height: 844 },
  "430x932": { width: 430, height: 932 },
  "768x1024": { width: 768, height: 1024 },
  "1024x768": { width: 1024, height: 768 },
  "1280x800": { width: 1280, height: 800 },
  "1440x900": { width: 1440, height: 900 },
  "1920x1080": { width: 1920, height: 1080 },
  ...EXTRA_VIEWPORT_SIZES,
};

const PROTOTYPE_COMPARISONS = [
  {
    id: "d-auto-detail",
    proto: "v321-d-automation-1440x900.png",
    state: "auto-detail-1440x900-light",
  },
  {
    id: "d-ops-detail",
    proto: "v321-d-ops-1440x900.png",
    state: "ops-detail-1440x900-light",
  },
  {
    id: "d-ops-list-1024",
    proto: "v321-d-ops-1024x768.png",
    state: "ops-list-1024x768-light",
  },
  {
    id: "m-auto-list",
    proto: "v321-m-automation-390x844.png",
    state: "auto-list-390x844-light",
  },
  {
    id: "m-auto-detail",
    proto: "v321-m-auto-detail-390x844.png",
    state: "auto-detail-390x844-light",
  },
  {
    id: "m-auto-edit",
    proto: "v321-m-automation-edit-390x844.png",
    state: "state-auto-edit-390x844-light",
  },
  {
    id: "m-auto-create",
    proto: "v321-m-automation-create-390x844.png",
    state: "state-auto-create-390x844-light",
  },
  {
    id: "m-auto-invalid",
    proto: "v321-m-automation-invalid-schedule-390x844.png",
    state: "state-auto-invalid-390x844-light",
  },
  {
    id: "m-ops-list",
    proto: "v321-m-ops-390x844.png",
    state: "ops-list-390x844-light",
  },
  {
    id: "m-ops-detail",
    proto: "v321-m-ops-detail-390x844.png",
    state: "ops-detail-390x844-light",
  },
  {
    id: "d-auto-edit",
    proto: "v321-d-automation-edit-1440x900.png",
    state: "state-auto-edit-1440x900-light",
  },
  {
    id: "d-auto-invalid-dark",
    proto: "v321-d-automation-invalid-schedule-1440x900-dark.png",
    state: "state-auto-invalid-1440x900-dark",
  },
];

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readPngSize(buffer) {
  if (buffer.length < 24 || buffer.toString("latin1", 1, 4) !== "PNG") {
    throw new Error("not a PNG file");
  }
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/** Extracts textual metadata chunks (tEXt/zTXt/iTXt/eXIf) from a PNG buffer. */
function pngMetadataText(buffer) {
  const parts = [];
  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) break;
    const data = buffer.subarray(dataStart, dataEnd);
    try {
      if (type === "tEXt") {
        parts.push(data.toString("utf8"));
      } else if (type === "iTXt") {
        const first = data.indexOf(0);
        const rest = first >= 0 ? data.subarray(first + 1) : data;
        if (rest.length >= 2) {
          const compressed = rest[0] === 1;
          const afterHeader = rest.subarray(2);
          const langEnd = afterHeader.indexOf(0);
          const rest2 = langEnd >= 0 ? afterHeader.subarray(langEnd + 1) : afterHeader;
          const translatedEnd = rest2.indexOf(0);
          const payload =
            translatedEnd >= 0 ? rest2.subarray(translatedEnd + 1) : rest2;
          parts.push(
            compressed
              ? inflateSync(payload).toString("utf8")
              : payload.toString("utf8"),
          );
        }
      } else if (type === "zTXt") {
        const keywordEnd = data.indexOf(0);
        if (keywordEnd >= 0) {
          const rest = data.subarray(keywordEnd + 2);
          parts.push(inflateSync(rest).toString("utf8"));
        }
      } else if (type === "eXIf") {
        parts.push(data.toString("latin1"));
      }
    } catch {
      parts.push(data.toString("latin1"));
    }
    offset = dataEnd + 4; // skip CRC
  }
  return parts.join("\n");
}

function runCommand(command, args, { cwd = ROOT, env = {} } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new Error(
      `command failed (${result.status}): ${command} ${args.join(" ")}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`,
    );
  }
  return `${result.stdout ?? ""}${result.stderr ?? ""}`;
}

function formatEvidenceJson(file) {
  if (!existsSync(file)) return;
  spawnSync("pnpm", ["exec", "biome", "format", "--write", file], {
    cwd: ROOT,
    encoding: "utf8",
  });
}

function gitOutput(args) {
  const result = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
  return result.stdout.trim();
}

function parseArgs(argv) {
  const options = {
    skipBuild: false,
    only: null,
    list: false,
    skipComposite: false,
    scanOnly: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--skip-build") options.skipBuild = true;
    else if (arg === "--only") options.only = argv[++index] ?? null;
    else if (arg === "--list") options.list = true;
    else if (arg === "--skip-composite") options.skipComposite = true;
    else if (arg === "--scan-only") options.scanOnly = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/visual-stage5.mjs [--skip-build] [--only <id-substring>] [--list] [--skip-composite] [--scan-only]",
      );
      options.help = true;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return options;
}

function resolveTheme(theme) {
  if (theme === "system-light") return { setting: "system", colorScheme: "light", resolved: "light" };
  if (theme === "system-dark") return { setting: "system", colorScheme: "dark", resolved: "dark" };
  return { setting: theme, colorScheme: theme, resolved: theme };
}

function makeState({
  id,
  label,
  page,
  url,
  viewportName,
  theme,
  matrix,
  selector = null,
  readyTexts = [],
  readySelector = null,
  interaction = null,
  routes = [],
  longText = false,
  safeArea = false,
  expectDialog = null,
  expectTexts = [],
  keepScroll = false,
  focusCheck = null,
  forbiddenTexts = ["sk-e2e", "raw lock details", "raw service error", "Invalid cron expression"],
}) {
  const resolved = resolveTheme(theme);
  return {
    id,
    label,
    page,
    url,
    viewportName,
    viewport: VIEWPORTS[viewportName],
    theme,
    resolvedTheme: resolved.resolved,
    matrix,
    selector,
    readyTexts,
    readySelector,
    interaction,
    routes,
    longText,
    safeArea,
    expectDialog,
    expectTexts,
    keepScroll,
    focusCheck,
    forbiddenTexts,
  };
}

function buildStates() {
  const states = [];
  const ids = new Set();
  const add = (state) => {
    if (ids.has(state.id)) throw new Error(`duplicate visual state id: ${state.id}`);
    ids.add(state.id);
    states.push(state);
  };

  // 9 formal viewports × light/dark × list/detail pages.
  for (const viewportName of FORMAL_VIEWPORTS) {
    for (const theme of ["light", "dark"]) {
      add(
        makeState({
          id: `auto-list-${viewportName}-${theme}`,
          label: "自动化 · 任务列表",
          page: "automation-list",
          url: "/?view=automation",
          viewportName,
          theme,
          matrix: "viewport-theme",
          selector: '[data-testid="automation-workspace"]',
          readyTexts: ["自动化", "每日依赖健康检查", "夜间回归测试", "文档链接巡检"],
        }),
      );
      add(
        makeState({
          id: `ops-list-${viewportName}-${theme}`,
          label: "运维 · 正式服务列表",
          page: "ops-list",
          url: "/?view=ops",
          viewportName,
          theme,
          matrix: "viewport-theme",
          selector: '[data-testid="ops-workspace"]',
          readyTexts: ["运维", "api", "web", "external-shared"],
        }),
      );
      add(
        makeState({
          id: `auto-detail-${viewportName}-${theme}`,
          label: "自动化 · 失败任务详情",
          page: "automation-detail",
          url: "/?view=automation",
          viewportName,
          theme,
          matrix: "viewport-theme",
          selector: '[data-testid="automation-detail"]',
          readyTexts: ["夜间回归测试", "最近运行"],
          interaction: "auto-detail-nightly",
        }),
      );
      add(
        makeState({
          id: `ops-detail-${viewportName}-${theme}`,
          label: "运维 · 服务详情",
          page: "ops-detail",
          url: "/?view=ops",
          viewportName,
          theme,
          matrix: "viewport-theme",
          selector: '[data-testid="ops-detail"]',
          readyTexts: ["应用信息", "api ready"],
          interaction: "ops-detail-api",
        }),
      );
    }
  }

  for (const theme of ["system-light", "system-dark"]) {
    add(
      makeState({
        id: `auto-detail-1440x900-${theme}`,
        label: "自动化详情 · 系统主题",
        page: "automation-detail",
        url: "/?view=automation",
        viewportName: "1440x900",
        theme,
        matrix: "system-theme",
        selector: '[data-testid="automation-detail"]',
        readyTexts: ["夜间回归测试", "最近运行"],
        interaction: "auto-detail-nightly",
      }),
    );
    add(
      makeState({
        id: `ops-detail-390x844-${theme}`,
        label: "运维详情 · 系统主题",
        page: "ops-detail",
        url: "/?view=ops",
        viewportName: "390x844",
        theme,
        matrix: "system-theme",
        selector: '[data-testid="ops-detail"]',
        readyTexts: ["应用信息", "api ready"],
        interaction: "ops-detail-api",
      }),
    );
  }

  for (const viewportName of ["899x900", "900x900", "1131x900", "1132x900"]) {
    add(
      makeState({
        id: `auto-detail-${viewportName}-light`,
        label: "自动化详情 · 断点",
        page: "automation-detail",
        url: "/?view=automation",
        viewportName,
        theme: "light",
        matrix: "breakpoints",
        selector: '[data-testid="automation-detail"]',
        readyTexts: ["夜间回归测试"],
        interaction: "auto-detail-nightly",
      }),
    );
    add(
      makeState({
        id: `ops-detail-${viewportName}-light`,
        label: "运维详情 · 断点",
        page: "ops-detail",
        url: "/?view=ops",
        viewportName,
        theme: "light",
        matrix: "breakpoints",
        selector: '[data-testid="ops-detail"]',
        readyTexts: ["应用信息", "api ready"],
        interaction: "ops-detail-api",
      }),
    );
  }
  for (const viewportName of ["899x900", "900x900"]) {
    add(
      makeState({
        id: `auto-list-${viewportName}-light`,
        label: "自动化列表 · 视口断点",
        page: "automation-list",
        url: "/?view=automation",
        viewportName,
        theme: "light",
        matrix: "breakpoints",
        selector: '[data-testid="automation-workspace"]',
        readyTexts: ["自动化", "每日依赖健康检查"],
      }),
    );
    add(
      makeState({
        id: `ops-list-${viewportName}-light`,
        label: "运维列表 · 视口断点",
        page: "ops-list",
        url: "/?view=ops",
        viewportName,
        theme: "light",
        matrix: "breakpoints",
        selector: '[data-testid="ops-workspace"]',
        readyTexts: ["运维", "api"],
      }),
    );
  }

  for (const theme of ["light", "dark"]) {
    add(
      makeState({
        id: `state-auto-detail-390x844-${theme}`,
        label: "自动化详情 · 安全区",
        page: "automation-detail",
        url: "/?view=automation",
        viewportName: "390x844",
        theme,
        matrix: "safe-area",
        selector: '[data-testid="automation-detail"]',
        readyTexts: ["夜间回归测试"],
        interaction: "auto-detail-nightly",
        safeArea: true,
      }),
    );
  }
  add(
    makeState({
      id: "state-ops-detail-390x844-light-safe",
      label: "运维详情 · 安全区",
      page: "ops-detail",
      url: "/?view=ops",
      viewportName: "390x844",
      theme: "light",
      matrix: "safe-area",
      selector: '[data-testid="ops-detail"]',
      readyTexts: ["应用信息", "api ready"],
      interaction: "ops-detail-api",
      safeArea: true,
    }),
  );

  const formCombos = [
    ["create", "1440x900", "light"],
    ["create", "1440x900", "dark"],
    ["create", "390x844", "light"],
    ["create", "320x568", "light"],
    ["create", "768x1024", "light"],
    ["edit", "1440x900", "light"],
    ["edit", "1440x900", "dark"],
    ["edit", "390x844", "light"],
    ["edit", "320x568", "light"],
    ["edit", "1024x768", "light"],
  ];
  for (const [kind, viewportName, theme] of formCombos) {
    add(
      makeState({
        id: `state-auto-${kind}-${viewportName}-${theme}`,
        label: kind === "create" ? "自动化 · 新建任务" : "自动化 · 编辑任务",
        page: "automation-form",
        url:
          kind === "create"
            ? "/?view=automation&mode=create"
            : "/?view=automation&task=job_visual_daily&mode=edit",
        viewportName,
        theme,
        matrix: "states",
        selector: '[data-testid="automation-form"]',
        readyTexts: [kind === "create" ? "新建任务" : "编辑任务", "任务名称"],
        readySelector: "#auto-name",
        interaction: kind === "edit" ? "auto-edit-ready" : null,
      }),
    );
  }

  for (const [viewportName, theme] of [
    ["390x844", "light"],
    ["1440x900", "dark"],
    ["320x568", "light"],
  ]) {
    add(
      makeState({
        id: `state-auto-invalid-${viewportName}-${theme}`,
        label: "自动化 · 定时计划字段错误",
        page: "automation-form",
        url: "/?view=automation&mode=create",
        viewportName,
        theme,
        matrix: "states",
        selector: '[data-testid="automation-form"]',
        readyTexts: ["Cron 必须是 5 字段表达式"],
        expectTexts: ["任务名称"],
        interaction: "auto-invalid-cron",
      }),
    );
  }

  for (const [viewportName, suffix, label] of [
    ["390x844", "create", "自动化 · 下半部字段错误聚焦（脚本源码）"],
    ["320x568", "create", "自动化 · 下半部字段错误聚焦（窄屏）"],
    ["320x320", "short", "自动化 · 下半部字段错误聚焦（短视口）"],
    ["390x844", "edit", "自动化 · 编辑下半部字段错误聚焦（脚本源码）"],
  ]) {
    add(
      makeState({
        id: `state-auto-invalid-source-${suffix}-${viewportName}-light`,
        label,
        page: "automation-form",
        url:
          suffix === "edit"
            ? "/?view=automation&task=job_visual_daily&mode=edit"
            : "/?view=automation&mode=create",
        viewportName,
        theme: "light",
        matrix: "states",
        selector: '[data-testid="automation-form"]',
        readyTexts: ["请填写脚本源码"],
        interaction: suffix === "edit" ? "auto-invalid-source-edit" : "auto-invalid-source",
        focusCheck: { errorText: "请填写脚本源码", fieldId: "auto-source", fieldType: null },
        keepScroll: true,
      }),
    );
  }
  add(
    makeState({
      id: "state-auto-invalid-prompt-390x844-light",
      label: "自动化 · Agent 提示词错误聚焦",
      page: "automation-form",
      url: "/?view=automation&mode=create",
      viewportName: "390x844",
      theme: "light",
      matrix: "states",
      selector: '[data-testid="automation-form"]',
      readyTexts: ["请填写 Agent 提示词"],
      interaction: "auto-invalid-prompt",
      focusCheck: { errorText: "请填写 Agent 提示词", fieldId: "auto-prompt", fieldType: null },
      keepScroll: true,
    }),
  );
  add(
    makeState({
      id: "state-auto-invalid-approval-390x844-light",
      label: "自动化 · 完全自主确认错误聚焦",
      page: "automation-form",
      url: "/?view=automation&mode=create",
      viewportName: "390x844",
      theme: "light",
      matrix: "states",
      selector: '[data-testid="automation-form"]',
      readyTexts: ["请先确认完全自主风险"],
      interaction: "auto-invalid-approval",
      focusCheck: {
        errorText: "请先确认完全自主风险",
        fieldId: null,
        fieldType: "checkbox",
      },
      keepScroll: true,
    }),
  );

  for (const [id, label, page, url, viewportName, selector, readyTexts] of [
    [
      "state-auto-create-844x390-light",
      "自动化 · 新建任务（横屏 844×390）",
      "automation-form",
      "/?view=automation&mode=create",
      "844x390",
      '[data-testid="automation-form"]',
      ["新建任务", "任务名称"],
    ],
    [
      "ops-list-844x390-light",
      "运维 · 列表（横屏 844×390）",
      "ops-list",
      "/?view=ops",
      "844x390",
      '[data-testid="ops-workspace"]',
      ["运维", "api", "web"],
    ],
    [
      "state-auto-create-390x420-light",
      "自动化 · 新建任务（短视口 390×420）",
      "automation-form",
      "/?view=automation&mode=create",
      "390x420",
      '[data-testid="automation-form"]',
      ["新建任务", "任务名称"],
    ],
    [
      "ops-list-390x420-light",
      "运维 · 列表（短视口 390×420）",
      "ops-list",
      "/?view=ops",
      "390x420",
      '[data-testid="ops-workspace"]',
      ["运维", "api"],
    ],
    [
      "state-auto-create-720x450-light",
      "自动化 · 新建任务（200% 缩放等效 720×450）",
      "automation-form",
      "/?view=automation&mode=create",
      "720x450",
      '[data-testid="automation-form"]',
      ["新建任务", "任务名称"],
    ],
    [
      "ops-list-720x450-light",
      "运维 · 列表（200% 缩放等效 720×450）",
      "ops-list",
      "/?view=ops",
      "720x450",
      '[data-testid="ops-workspace"]',
      ["运维", "api"],
    ],
  ]) {
    add(
      makeState({
        id,
        label,
        page,
        url,
        viewportName,
        theme: "light",
        matrix: "responsive",
        selector,
        readyTexts,
      }),
    );
  }

  add(
    makeState({
      id: "state-auto-missing-1440x900-light",
      label: "自动化 · 任务不存在",
      page: "automation-error",
      url: "/?view=automation&task=job_missing",
      viewportName: "1440x900",
      theme: "light",
      matrix: "states",
      readyTexts: ["找不到该自动化任务", "返回任务列表"],
    }),
  );
  add(
    makeState({
      id: "state-auto-missing-320x568-light",
      label: "自动化 · 任务不存在（窄屏）",
      page: "automation-error",
      url: "/?view=automation&task=job_missing",
      viewportName: "320x568",
      theme: "light",
      matrix: "states",
      readyTexts: ["找不到该自动化任务", "返回任务列表"],
    }),
  );
  add(
    makeState({
      id: "state-auto-edit-missing-390x844-light",
      label: "自动化 · 编辑缺少任务 ID",
      page: "automation-error",
      url: "/?view=automation&mode=edit",
      viewportName: "390x844",
      theme: "light",
      matrix: "states",
      readyTexts: ["找不到该自动化任务", "缺少有效的任务 ID"],
    }),
  );

  for (const viewportName of ["1440x900", "390x844"]) {
    for (const [suffix, routes, readyTexts, label] of [
      ["empty", ["empty-jobs"], ["还没有自动化任务"], "自动化 · 空列表"],
      ["error", ["error-jobs"], ["任务列表读取失败，请刷新重试。"], "自动化 · 列表错误"],
      ["loading", ["pending-jobs"], ["正在读取任务…"], "自动化 · 列表加载"],
    ]) {
      add(
        makeState({
          id: `state-auto-${suffix}-${viewportName}-light`,
          label,
          page: "automation-list",
          url: "/?view=automation",
          viewportName,
          theme: "light",
          matrix: "states",
          selector: '[data-testid="automation-workspace"]',
          readyTexts,
          routes,
        }),
      );
    }
  }

  for (const [viewportName, theme] of [
    ["1440x900", "light"],
    ["390x844", "light"],
    ["1440x900", "dark"],
  ]) {
    add(
      makeState({
        id: `state-auto-delete-confirm-${viewportName}-${theme}`,
        label: "自动化 · 删除确认",
        page: "automation-dialog",
        url: "/?view=automation",
        viewportName,
        theme,
        matrix: "dialogs",
        selector: '[role="alertdialog"]',
        readyTexts: ["删除任务？", "删除后不再触发，运行历史保留。"],
        interaction: "auto-delete-confirm",
        expectDialog: { role: "alertdialog", title: "删除任务？" },
      }),
    );
  }

  for (const [viewportName, theme] of [
    ["1440x900", "light"],
    ["390x844", "light"],
  ]) {
    add(
      makeState({
        id: `state-auto-run-failed-${viewportName}-${theme}`,
        label: "自动化 · 失败运行详情",
        page: "automation-run",
        url: "/?view=automation",
        viewportName,
        theme,
        matrix: "states",
        selector: '[data-run-id="run_visual_nightly_2"]',
        readyTexts: ["运行详情", "脚本以退出码 1 结束"],
        interaction: "auto-run-failed",
        keepScroll: true,
      }),
    );
  }

  add(
    makeState({
      id: "state-auto-long-320x568-light",
      label: "自动化详情 · 长文本",
      page: "automation-detail",
      url: "/?view=automation",
      viewportName: "320x568",
      theme: "light",
      matrix: "states",
      selector: '[data-testid="automation-detail"]',
      readyTexts: ["超长任务名称自动化", "任务信息"],
      interaction: "auto-detail-nightly",
      longText: true,
    }),
  );

  for (const [viewportName, theme] of [
    ["1440x900", "light"],
    ["390x844", "light"],
  ]) {
    add(
      makeState({
        id: `state-ops-web-${viewportName}-${theme}`,
        label: "运维 · 部署服务与历史",
        page: "ops-detail",
        url: "/?view=ops",
        viewportName,
        theme,
        matrix: "states",
        selector: '[data-testid="ops-detail"]',
        readyTexts: ["部署历史", "deployment healthy"],
        interaction: "ops-detail-web",
      }),
    );
    add(
      makeState({
        id: `state-ops-legacy-${viewportName}-${theme}`,
        label: "运维 · 命名空间不一致",
        page: "ops-detail",
        url: "/?view=ops",
        viewportName,
        theme,
        matrix: "states",
        selector: '[data-testid="ops-detail"]',
        readyTexts: ["命名空间不一致：default", "api ready"],
        interaction: "ops-detail-legacy",
      }),
    );
  }
  add(
    makeState({
      id: "state-ops-broken-1440x900-light",
      label: "运维 · 异常服务",
      page: "ops-detail",
      url: "/?view=ops",
      viewportName: "1440x900",
      theme: "light",
      matrix: "states",
      selector: '[data-testid="ops-detail"]',
      readyTexts: ["broken", "服务状态异常", "fragile service log"],
      interaction: "ops-detail-broken",
    }),
  );

  for (const [viewportName, theme] of [
    ["1440x900", "light"],
    ["390x844", "light"],
    ["390x844", "dark"],
  ]) {
    add(
      makeState({
        id: `state-ops-stop-confirm-${viewportName}-${theme}`,
        label: "运维 · 停止确认",
        page: "ops-dialog",
        url: "/?view=ops",
        viewportName,
        theme,
        matrix: "dialogs",
        selector: '[role="alertdialog"]',
        readyTexts: ["停止服务？", "停止后服务将无法访问"],
        interaction: "ops-stop-confirm",
        expectDialog: { role: "alertdialog", title: "停止服务？" },
      }),
    );
  }
  add(
    makeState({
      id: "state-ops-restart-confirm-1440x900-light",
      label: "运维 · 重启确认",
      page: "ops-dialog",
      url: "/?view=ops",
      viewportName: "1440x900",
      theme: "light",
      matrix: "dialogs",
      selector: '[role="alertdialog"]',
      readyTexts: ["重启服务？", "重启期间服务会短暂中断。"],
      interaction: "ops-restart-confirm",
      expectDialog: { role: "alertdialog", title: "重启服务？" },
    }),
  );

  for (const [viewportName, theme] of [
    ["1440x900", "light"],
    ["390x844", "light"],
    ["1440x900", "dark"],
  ]) {
    add(
      makeState({
        id: `state-ops-logs-${viewportName}-${theme}`,
        label: "运维 · 应用日志",
        page: "ops-logs",
        url: "/?view=ops",
        viewportName,
        theme,
        matrix: "states",
        selector: '[data-testid="ops-logs-page"]',
        readyTexts: ["自动跟随最新日志", "api ready"],
        interaction: "ops-logs",
      }),
    );
  }
  for (const [viewportName, theme] of [
    ["390x844", "light"],
    ["1440x900", "dark"],
  ]) {
    add(
      makeState({
        id: `state-ops-logs-paused-${viewportName}-${theme}`,
        label: "运维 · 日志已暂停跟随",
        page: "ops-logs",
        url: "/?view=ops",
        viewportName,
        theme,
        matrix: "states",
        selector: '[data-testid="ops-logs-page"]',
        readyTexts: ["已暂停自动跟随", "回到最新"],
        interaction: "ops-logs-paused",
      }),
    );
  }
  for (const [viewportName, theme, suffix, routes, readyTexts] of [
    ["390x844", "light", "error", ["logs-error"], ["日志读取失败，请刷新重试。"]],
    ["1440x900", "dark", "error", ["logs-error"], ["日志读取失败，请刷新重试。"]],
    ["390x844", "light", "empty", ["logs-empty"], ["暂无日志"]],
    [
      "1440x900",
      "light",
      "truncated",
      ["logs-truncated"],
      ["仅显示最近日志。"],
    ],
    ["390x844", "light", "truncated", ["logs-truncated"], ["仅显示最近日志。"]],
  ]) {
    add(
      makeState({
        id: `state-ops-logs-${suffix}-${viewportName}-${theme}`,
        label: `运维 · 日志${
          suffix === "error" ? "错误" : suffix === "empty" ? "空态" : "截断提示"
        }`,
        page: "ops-logs",
        url: "/?view=ops",
        viewportName,
        theme,
        matrix: "states",
        selector: '[data-testid="ops-logs-page"]',
        readyTexts,
        interaction: `ops-logs-${suffix}`,
        routes,
      }),
    );
  }

  for (const [viewportName, theme] of [
    ["1440x900", "light"],
    ["320x568", "light"],
  ]) {
    add(
      makeState({
        id: `state-ops-missing-${viewportName}-${theme}`,
        label: "运维 · 服务不存在",
        page: "ops-error",
        url: "/?view=ops&app=tgt_missing",
        viewportName,
        theme,
        matrix: "states",
        readyTexts: ["找不到该服务", "返回服务列表"],
      }),
    );
  }
  add(
    makeState({
      id: "state-ops-missing-logs-390x844-light",
      label: "运维 · 日志目标不存在",
      page: "ops-error",
      url: "/?view=ops&app=tgt_missing&mode=logs",
      viewportName: "390x844",
      theme: "light",
      matrix: "states",
      readyTexts: ["找不到该服务", "日志"],
    }),
  );
  for (const viewportName of ["1440x900", "390x844"]) {
    for (const [suffix, routes, readyTexts, label] of [
      ["empty", ["empty-services"], ["暂无正式服务"], "运维 · 空列表"],
      ["error", ["error-services"], ["服务加载失败，请重试。"], "运维 · 列表错误"],
      ["loading", ["pending-services"], ["正在读取服务…"], "运维 · 列表加载"],
    ]) {
      add(
        makeState({
          id: `state-ops-${suffix}-${viewportName}-light`,
          label,
          page: "ops-list",
          url: "/?view=ops",
          viewportName,
          theme: "light",
          matrix: "states",
          selector: '[data-testid="ops-workspace"]',
          readyTexts,
          routes,
        }),
      );
    }
  }
  add(
    makeState({
      id: "state-ops-deploy-error-1440x900-light",
      label: "运维 · 部署历史错误",
      page: "ops-detail",
      url: "/?view=ops",
      viewportName: "1440x900",
      theme: "light",
      matrix: "states",
      selector: '[data-testid="ops-detail"]',
      readyTexts: ["部署历史读取失败，请重试。", "deployment healthy"],
      interaction: "ops-detail-web",
      routes: ["deploy-error"],
    }),
  );
  add(
    makeState({
      id: "state-ops-deploy-empty-1440x900-light",
      label: "运维 · 暂无部署记录",
      page: "ops-detail",
      url: "/?view=ops",
      viewportName: "1440x900",
      theme: "light",
      matrix: "states",
      selector: '[data-testid="ops-detail"]',
      readyTexts: ["暂无部署记录", "deployment healthy"],
      interaction: "ops-detail-web",
      routes: ["deploy-empty"],
    }),
  );
  add(
    makeState({
      id: "state-ops-long-320x568-light",
      label: "运维详情 · 长文本",
      page: "ops-detail",
      url: "/?view=ops",
      viewportName: "320x568",
      theme: "light",
      matrix: "states",
      selector: '[data-testid="ops-detail"]',
      readyTexts: ["应用信息", "api ready"],
      interaction: "ops-detail-first",
      longText: true,
    }),
  );

  // Representative earlier-stage regression screens.
  add(
    makeState({
      id: "reg-settings-1440x900-light",
      label: "回归 · 设置首页",
      page: "regression",
      url: "/?view=settings",
      viewportName: "1440x900",
      theme: "light",
      matrix: "regression",
      selector: '[data-testid="settings-root"]',
      readyTexts: ["设置", "外观", "模型与凭据"],
    }),
  );
  add(
    makeState({
      id: "reg-settings-390x844-light",
      label: "回归 · 移动设置",
      page: "regression",
      url: "/?view=settings",
      viewportName: "390x844",
      theme: "light",
      matrix: "regression",
      selector: '[data-testid="settings-root"]',
      readyTexts: ["设置", "管理", "自动化", "运维"],
    }),
  );
  add(
    makeState({
      id: "reg-appearance-390x844-light",
      label: "回归 · 移动外观面板",
      page: "regression",
      url: "/?view=settings&section=appearance",
      viewportName: "390x844",
      theme: "light",
      matrix: "regression",
      selector: '[role="dialog"]',
      readyTexts: ["外观", "浅色", "深色", "跟随系统"],
    }),
  );
  add(
    makeState({
      id: "reg-workspace-390x844-light",
      label: "回归 · 移动工作区",
      page: "regression",
      url: "/",
      viewportName: "390x844",
      theme: "light",
      matrix: "regression",
      selector: '[data-testid="workspace-home"]',
      readyTexts: ["今天想做什么？"],
    }),
  );

  return states;
}

async function startE2eServer() {
  ensureDir(SCRATCH_DIR);
  const logPath = path.join(SCRATCH_DIR, "server.log");
  const logFd = openSync(logPath, "w");
  const env = {
    ...process.env,
    LARNESS_E2E_PORT: String(PORT),
    LARNESS_E2E_PREVIEW_PORT: String(PREVIEW_PORT),
    LARNESS_LOG_LEVEL: "warn",
    LARNESS_E2E_VISUAL_FIXTURE: "1",
    LARNESS_VISUAL_NOW: String(VISUAL_NOW),
  };
  delete env.LARNESS_E2E_DEV_WEB;
  const child = spawn(
    "pnpm",
    ["--filter", "@larness/server", "exec", "tsx", "../../scripts/e2e-server.ts"],
    { cwd: ROOT, env, stdio: ["ignore", logFd, logFd] },
  );
  let exited = false;
  child.once("exit", () => {
    exited = true;
  });
  const deadline = Date.now() + 60_000;
  try {
    while (Date.now() < deadline) {
      if (exited) {
        throw new Error(
          `e2e server exited early:\n${readFileSync(logPath, "utf8").slice(-4000)}`,
        );
      }
      const log = readFileSync(logPath, "utf8");
      if (log.includes("[e2e] server ready")) {
        const health = await fetch(`${SERVER_URL}/api/health`).catch(() => null);
        if (health?.ok) {
          return {
            child,
            async close() {
              if (!exited) {
                child.kill("SIGTERM");
                const closeDeadline = Date.now() + 15_000;
                while (!exited && Date.now() < closeDeadline) await sleep(100);
              }
              closeSync(logFd);
            },
          };
        }
      }
      await sleep(100);
    }
    throw new Error(`e2e server did not become ready:\n${readFileSync(logPath, "utf8").slice(-4000)}`);
  } catch (error) {
    if (!exited) child.kill("SIGTERM");
    closeSync(logFd);
    throw error;
  }
}

function approvePairing(requestId) {
  const output = runCommand("pnpm", [
    "--silent",
    "--filter",
    "@larness/server",
    "exec",
    "tsx",
    "../../scripts/e2e-ipc.ts",
    "approve",
    requestId,
  ]);
  const line = output
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .at(-1);
  if (line === undefined) throw new Error("pairing approve returned no output");
  return JSON.parse(line);
}

async function bootstrapAuthenticatedContext(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto(`${SERVER_URL}/`, { waitUntil: "domcontentloaded" });
  const register = page.getByRole("button", { name: "注册 Passkey", exact: true });
  await register.waitFor({ state: "visible", timeout: 30_000 });
  await register.click();
  const panel = page.locator("[data-request-id][data-stage='waiting']");
  await panel.waitFor({ state: "visible", timeout: 30_000 });
  const requestId = await panel.getAttribute("data-request-id");
  if (requestId === null) throw new Error("registration request id missing");
  const approved = approvePairing(requestId);
  await page.getByLabel("配对码").fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  await page.getByRole("button", { name: "创建 Passkey", exact: true }).click();
  await page.getByTestId("workspace-home").waitFor({ state: "visible", timeout: 30_000 });
  const cookies = await context.cookies();
  await context.close();
  return cookies;
}

const LONG_JOB_NAME =
  "超长任务名称自动化用于验证窄屏换行与布局不会产生横向溢出并保持操作可达";
const LONG_SCRIPT = `const veryLongIdentifierForOverflowCheck = "${"a".repeat(180)}";
console.log("long text fixture");`;
const LONG_OUTPUT = `23:30:01 运行 pnpm test -- --run\n23:30:48 FAIL ${"terminal-reconnect-very-long-file-name-".repeat(6)}test.ts\n23:30:49 2 failed · 118 passed`;
const LONG_PROJECT = "超长交付服务所属项目名称用于验证列表与详情换行";
const LONG_PM2 = `larness:prj_long:${"service-with-a-very-long-name-".repeat(4)}end`;
const LONG_LOG_LINE = `${"23:30:48 GET /api/service-ops/services/".repeat(5)} 200`;

async function pendingRoute(route) {
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 6_000);
    timer.unref?.();
  });
  await route.fulfill({ status: 200, contentType: "application/json", body: "{}" }).catch(() => {});
}

async function installRoutes(context, state) {
  const overrides = new Set(state.routes);
  await context.route("**/api/**", async (route) => {
    try {
      const request = route.request();
      const url = new URL(request.url());
      const pathname = url.pathname;
      const method = request.method();
      const isGet = method === "GET";
      const errorBody = { error: { code: "INTERNAL", message: "fixture error" } };
      const fulfill = (body, status = 200) =>
        route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

      if (isGet && pathname === "/api/jobs") {
        if (overrides.has("pending-jobs")) return pendingRoute(route);
        if (overrides.has("error-jobs")) return fulfill(errorBody, 500);
        if (overrides.has("empty-jobs")) return fulfill({ items: [] });
      }
      if (isGet && pathname === "/api/service-ops/services") {
        if (overrides.has("pending-services")) return pendingRoute(route);
        if (overrides.has("error-services")) return fulfill(errorBody, 500);
        if (overrides.has("empty-services")) {
          return fulfill({
            items: [],
            unassociated: [{ pm2Name: "external-shared", reason: "NAMESPACE_UNMANAGED" }],
            pm2Home: "/runtime/larness/pm2",
          });
        }
      }
      if (isGet && /^\/api\/service-ops\/services\/[^/]+\/deployments$/.test(pathname)) {
        if (overrides.has("deploy-error")) return fulfill(errorBody, 500);
        if (overrides.has("deploy-empty")) return fulfill({ items: [] });
      }
      if (isGet && /^\/api\/service-ops\/services\/[^/]+\/logs$/.test(pathname)) {
        if (overrides.has("logs-error")) return fulfill(errorBody, 500);
        if (overrides.has("logs-empty")) {
          return fulfill({ text: "", cursor: 0, truncated: false });
        }
        if (overrides.has("logs-truncated")) {
          return fulfill({
            text: `${"20:10:02 GET /api/health 200 4ms\n".repeat(10)}${LONG_LOG_LINE}`,
            cursor: 4096,
            truncated: true,
          });
        }
      }
      if (isGet && pathname === "/api/service-ops/services") {
        const response = await route.fetch();
        const body = await response.json();
        body.items = [...(body.items ?? [])]
          .sort((left, right) => String(left.name).localeCompare(String(right.name)))
          .map((item) => ({
            ...item,
            updatedAt: VISUAL_NOW - 1_000,
            lastHealthAt: item.lastHealthAt === null ? null : VISUAL_NOW - 30_000,
          }));
        if (state.longText) {
          body.items = body.items.map((item, index) =>
            index === 0
              ? {
                  ...item,
                  name: "service-with-very-long-name-for-narrow-layout-verification",
                  projectName: LONG_PROJECT,
                  pm2Name: LONG_PM2,
                }
              : item,
          );
        }
        return route.fulfill({ response, json: body });
      }

      if (state.longText) {
        if (isGet && pathname === "/api/jobs") {
          const response = await route.fetch();
          const body = await response.json();
          body.items = (body.items ?? []).map((item) =>
            item.id === "job_visual_nightly" ? { ...item, name: LONG_JOB_NAME } : item,
          );
          return route.fulfill({ response, json: body });
        }
        if (isGet && pathname === "/api/jobs/job_visual_nightly") {
          const response = await route.fetch();
          const body = await response.json();
          body.name = LONG_JOB_NAME;
          body.script = { source: LONG_SCRIPT };
          return route.fulfill({ response, json: body });
        }
        if (isGet && pathname === "/api/jobs/job_visual_nightly/runs") {
          const response = await route.fetch();
          const body = await response.json();
          body.items = (body.items ?? []).map((item, index) =>
            index === 0 ? { ...item, output: LONG_OUTPUT } : item,
          );
          return route.fulfill({ response, json: body });
        }
        if (isGet && /^\/api\/service-ops\/services\/[^/]+\/logs$/.test(pathname)) {
          const response = await route.fetch();
          const body = await response.json();
          body.text = `${body.text ?? ""}${LONG_LOG_LINE}\n`;
          return route.fulfill({ response, json: body });
        }
      }
      await route.continue();
    } catch {
      await route.abort("failed").catch(() => {});
    }
  });
}

async function addDeterminism(context, state) {
  const { setting } = resolveTheme(state.theme);
  await context.addInitScript(
    ({ fixedTime, setting, safeArea }) => {
      const disableMotion = () => {
        const style = document.createElement("style");
        style.dataset.stage5DeterministicMotion = "true";
        style.textContent =
          "*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;text-rendering:geometricPrecision!important;-webkit-font-smoothing:antialiased!important}";
        document.documentElement.append(style);
      };
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", disableMotion, { once: true });
      } else {
        disableMotion();
      }
      const RealDate = window.Date;
      const fixed = fixedTime;
      class FixedDate extends RealDate {
        constructor(...args) {
          if (args.length === 0) super(fixed);
          else super(...args);
        }
        static now() {
          return fixed;
        }
      }
      FixedDate.parse = RealDate.parse;
      FixedDate.UTC = RealDate.UTC;
      window.Date = FixedDate;
      try {
        localStorage.setItem("larness.theme", setting);
      } catch {}
      if (safeArea) {
        const apply = () => {
          const root = document.documentElement;
          if (!root) return;
          root.style.setProperty("--ds-safe-top", "47px");
          root.style.setProperty("--ds-safe-bottom", "34px");
          root.style.setProperty("--ds-safe-left", "24px");
          root.style.setProperty("--ds-safe-right", "24px");
        };
        apply();
        document.addEventListener("DOMContentLoaded", apply, { once: true });
      }
    },
    { fixedTime: VISUAL_NOW, setting, safeArea: state.safeArea },
  );
}

async function runInteraction(page, state) {
  const name = state.interaction;
  if (name === null) return;
  if (name === "auto-detail-nightly") {
    await page.getByRole("button", { name: /夜间回归测试|超长任务名称自动化/ }).first().click();
    await page.locator('[data-testid="automation-detail"]').waitFor({ state: "visible" });
    await page.getByRole("button", { name: /· 失败/ }).first().waitFor({ state: "visible" });
    await page.getByText("交付服务项目", { exact: true }).filter({ visible: true }).first().waitFor({ state: "visible" });
    return;
  }
  if (name === "auto-edit-ready") {
    const nameInput = page.locator("#auto-name");
    await nameInput.waitFor({ state: "visible" });
    await page.waitForFunction(
      () => document.querySelector("#auto-name")?.value === "每日依赖健康检查",
    );
    await page.getByText("交付服务项目", { exact: true }).filter({ visible: true }).first().waitFor({ state: "visible" });
    return;
  }
  if (name === "auto-invalid-cron") {
    await page.locator("#auto-name").fill("每日依赖健康检查");
    await page.locator("#auto-cron").fill("0 9 *");
    await page.getByRole("button", { name: "创建任务", exact: true }).click();
    await page.getByText("Cron 必须是 5 字段表达式").waitFor({ state: "visible" });
    return;
  }
  if (name === "auto-invalid-source") {
    await page.locator("#auto-name").fill("焦点验证");
    await page.locator("#auto-source").fill("");
    await page.getByRole("button", { name: "创建任务", exact: true }).click();
    await page.getByText("请填写脚本源码", { exact: true }).waitFor({ state: "visible" });
    return;
  }
  if (name === "auto-invalid-source-edit") {
    await page.locator("#auto-name").waitFor({ state: "visible" });
    await page.waitForFunction(
      () => document.querySelector("#auto-name")?.value === "每日依赖健康检查",
    );
    await page.locator("#auto-source").fill("");
    await page.getByRole("button", { name: "保存更改", exact: true }).click();
    await page.getByText("请填写脚本源码", { exact: true }).waitFor({ state: "visible" });
    return;
  }
  if (name === "auto-invalid-prompt") {
    await page.locator("#auto-name").fill("Agent 焦点验证");
    await page.getByRole("button", { name: "类型", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "Agent", exact: true }).click();
    await page.getByRole("button", { name: "创建任务", exact: true }).click();
    await page.getByText("请填写 Agent 提示词", { exact: true }).waitFor({ state: "visible" });
    return;
  }
  if (name === "auto-invalid-approval") {
    await page.locator("#auto-name").fill("完全自主焦点验证");
    await page.getByRole("button", { name: "类型", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "Agent", exact: true }).click();
    await page.locator("#auto-prompt").fill("检查项目状态");
    await page.getByRole("button", { name: "审批策略", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "完全自主", exact: true }).click();
    await page.getByRole("button", { name: "创建任务", exact: true }).click();
    await page.getByText("请先确认完全自主风险", { exact: true }).waitFor({ state: "visible" });
    return;
  }
  if (name === "auto-delete-confirm") {
    await page.getByRole("button", { name: /每日依赖健康检查/ }).first().click();
    await page.locator('[data-testid="automation-detail"]').waitFor({ state: "visible" });
    await page.getByText("交付服务项目", { exact: true }).filter({ visible: true }).first().waitFor({ state: "visible" });
    await page.getByRole("button", { name: "删除任务", exact: true }).click();
    await page.getByRole("alertdialog", { name: "删除任务？" }).waitFor({ state: "visible" });
    return;
  }
  if (name === "auto-run-failed") {
    await page.getByRole("button", { name: /夜间回归测试/ }).first().click();
    await page.locator('[data-testid="automation-detail"]').waitFor({ state: "visible" });
    await page.getByText("交付服务项目", { exact: true }).filter({ visible: true }).first().waitFor({ state: "visible" });
    await page.getByRole("button", { name: /· 失败/ }).first().click();
    const runDetail = page.locator('[data-run-id="run_visual_nightly_2"]');
    await runDetail.waitFor({ state: "visible" });
    await runDetail.scrollIntoViewIfNeeded();
    return;
  }
  if (name === "ops-detail-api") {
    await page.getByRole("button", { name: /^api/ }).first().click();
    await page.locator('[data-testid="ops-detail"]').waitFor({ state: "visible" });
    await page.getByText("api ready").first().waitFor({ state: "visible", timeout: 15_000 });
    return;
  }
  if (name === "ops-detail-web") {
    await page.getByRole("button", { name: /^web/ }).first().click();
    await page.locator('[data-testid="ops-detail"]').waitFor({ state: "visible" });
    return;
  }
  if (name === "ops-detail-legacy") {
    await page.getByRole("button", { name: /^legacy/ }).first().click();
    await page.locator('[data-testid="ops-detail"]').waitFor({ state: "visible" });
    return;
  }
  if (name === "ops-detail-broken") {
    await page.getByRole("button", { name: /^broken/ }).first().click();
    await page.locator('[data-testid="ops-detail"]').waitFor({ state: "visible" });
    return;
  }
  if (name === "ops-detail-first") {
    await page.locator('[data-service-row] button').first().click();
    await page.locator('[data-testid="ops-detail"]').waitFor({ state: "visible" });
    return;
  }
  if (name === "ops-stop-confirm" || name === "ops-restart-confirm") {
    await page.getByRole("button", { name: /^api/ }).first().click();
    await page.locator('[data-testid="ops-detail"]').waitFor({ state: "visible" });
    await page.getByText("api ready").first().waitFor({ state: "visible", timeout: 15_000 });
    await page
      .getByRole("button", {
        name: name === "ops-stop-confirm" ? "停止应用" : "重启应用",
        exact: true,
      })
      .click();
    await page
      .getByRole("alertdialog", {
        name: name === "ops-stop-confirm" ? "停止服务？" : "重启服务？",
      })
      .waitFor({ state: "visible" });
    return;
  }
  if (
    name === "ops-logs" ||
    name === "ops-logs-paused" ||
    name === "ops-logs-error" ||
    name === "ops-logs-empty" ||
    name === "ops-logs-truncated"
  ) {
    await page.getByRole("button", { name: /^api/ }).first().click();
    await page.locator('[data-testid="ops-detail"]').waitFor({ state: "visible" });
    if (!["ops-logs-error", "ops-logs-empty", "ops-logs-truncated"].includes(name)) {
      await page.getByText("api ready").first().waitFor({ state: "visible", timeout: 15_000 });
    }
    await page.getByRole("button", { name: "查看全部", exact: true }).click();
    await page.locator('[data-testid="ops-logs-page"]').waitFor({ state: "visible" });
    if (name === "ops-logs-paused") {
      await page.getByRole("switch", { name: "跟随最新日志" }).click();
      await page.getByText("已暂停自动跟随", { exact: true }).waitFor({ state: "visible" });
    }
    return;
  }
  throw new Error(`unknown interaction: ${name}`);
}

async function waitForReady(page, state) {
  if (state.selector !== null) {
    await page.locator(state.selector).first().waitFor({ state: "visible", timeout: LONG_TIMEOUT });
  }
  for (const text of state.readyTexts) {
    await page
      .getByText(text, { exact: false })
      .filter({ visible: true })
      .first()
      .waitFor({
        state: "visible",
        timeout: LONG_TIMEOUT,
      });
  }
  if (state.readySelector !== null) {
    await page.locator(state.readySelector).first().waitFor({
      state: "visible",
      timeout: LONG_TIMEOUT,
    });
  }
  for (const text of state.expectTexts) {
    const count = await page.getByText(text, { exact: false }).filter({ visible: true }).count();
    if (count === 0) throw new Error(`expected text missing: ${text}`);
  }
  for (const text of state.forbiddenTexts) {
    const count = await page.getByText(text, { exact: false }).count();
    if (count > 0) throw new Error(`forbidden text visible: ${text}`);
  }
  if (state.expectDialog !== null) {
    const dialog = page.getByRole(state.expectDialog.role).filter({ hasText: state.expectDialog.title });
    await dialog.first().waitFor({ state: "visible", timeout: LONG_TIMEOUT });
  }
  const secrets = await page.evaluate(() => {
    const body = document.body.innerText;
    const url = window.location.href;
    let stored = "";
    try {
      stored = Object.values(localStorage).join("\n");
    } catch {}
    return {
      leaked: /sk-e2e|csrfToken|larness_session=/.test(`${body}\n${url}\n${stored}`),
    };
  });
  if (secrets.leaked) throw new Error("fixture secret leaked into DOM/URL/storage");
}

async function collectGeometry(page, state) {
  return page.evaluate((focusSpec) => {
    const rectOf = (element) => {
      if (!(element instanceof Element)) return null;
      const rect = element.getBoundingClientRect();
      return {
        x: Math.round(rect.x * 10) / 10,
        y: Math.round(rect.y * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
        right: Math.round(rect.right * 10) / 10,
        bottom: Math.round(rect.bottom * 10) / 10,
      };
    };
    const styleOf = (element) => {
      if (!(element instanceof Element)) return null;
      const style = getComputedStyle(element);
      return {
        display: style.display,
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        fontWeight: style.fontWeight,
        textAlign: style.textAlign,
        borderRadius: style.borderTopLeftRadius,
        backgroundColor: style.backgroundColor,
        color: style.color,
        overflowY: style.overflowY,
        paddingLeft: style.paddingLeft,
        paddingRight: style.paddingRight,
        paddingBottom: style.paddingBottom,
      };
    };
    const h1s = Array.from(document.querySelectorAll("h1")).map((element) => ({
      text: (element.textContent ?? "").trim().slice(0, 120),
      rect: rectOf(element),
      style: styleOf(element),
      inAutomationDetail: element.closest('[data-testid="automation-detail"]') !== null,
      inOpsDetail: element.closest('[data-testid="ops-detail"]') !== null,
      inForm: element.closest('[data-testid="automation-form"]') !== null,
    }));
    const queryAll = (selector) =>
      Array.from(document.querySelectorAll(selector)).map((element) => ({
        rect: rectOf(element),
        style: styleOf(element),
        text: (element.textContent ?? "").trim().slice(0, 80),
      }));
    const jobRows = Array.from(document.querySelectorAll("[data-job-row]")).map((element) => ({
      rect: rectOf(element),
      iconRects: Array.from(element.querySelectorAll('[class*="size-[30px]"]')).map(rectOf),
      switchRects: Array.from(element.querySelectorAll("[data-switch-track]")).map(rectOf),
    }));
    const serviceRows = Array.from(document.querySelectorAll("[data-service-row]")).map(
      (element) => ({
        rect: rectOf(element),
        iconRects: Array.from(element.querySelectorAll('[class*="size-[30px]"]')).map(rectOf),
      }),
    );
    const dialog = document.querySelector('[role="alertdialog"]');
    const logSurface =
      document.querySelector('section[aria-label="运行日志"]') ??
      document.querySelector('section[aria-label="最近日志"]') ??
      document.querySelector('section[aria-label="应用日志"]');
    const workspace = document.querySelector('[data-testid="workspace-home"]');
    const sidebar = document.querySelector('[data-testid="manage-side"]');
    const main = document.querySelector('[data-testid="manage-main"]');
    const addButton = document.querySelector('button[aria-label="新建任务"]');
    const form = document.querySelector('[data-testid="automation-form"]');
    const formCard = form?.querySelector("form") ?? null;
    const nameInput = document.querySelector("#auto-name");
    const submitButton = form?.querySelector('button[type="submit"]') ?? null;
    const formActions = form?.querySelector('[data-testid="automation-form-actions"]') ?? null;
    const pm2Command = document.querySelector('[data-testid="pm2-command"]');
    const opsListColumn = document.querySelector('[data-testid="ops-list-column"]');
    const compactBack =
      Array.from(
        document.querySelectorAll(
          'button[aria-label="自动化"], button[aria-label="运维"], button[aria-label="详情"], button[aria-label="任务详情"]',
        ),
      ).find((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && element.offsetParent !== null;
      }) ?? null;
    const logFollowSwitch = document.querySelector(
      'button[aria-label="跟随最新日志"] [data-switch-track]',
    );
    const automationWorkspace = document.querySelector('[data-testid="automation-workspace"]');
    const opsWorkspace = document.querySelector('[data-testid="ops-workspace"]');
    const scroller = document.querySelector('[data-testid="manage-scroll"]');
    let focusCheckResult = null;
    if (focusSpec !== null) {
      const active = document.activeElement;
      const activeElement = active instanceof HTMLElement ? active : null;
      const barRect = formActions?.getBoundingClientRect() ?? null;
      const alerts = Array.from(document.querySelectorAll('[role="alert"], p')).filter(
        (element) => element instanceof HTMLElement,
      );
      const errorElement =
        alerts.find((element) => {
          const text = (element.textContent ?? "").trim();
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && text === focusSpec.errorText;
        }) ??
        alerts.find((element) => {
          const text = (element.textContent ?? "").trim();
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && text.includes(focusSpec.errorText);
        }) ??
        null;
      focusCheckResult = {
        errorText: focusSpec.errorText,
        active:
          activeElement === null
            ? null
            : {
                tag: activeElement.tagName.toLowerCase(),
                type:
                  activeElement instanceof HTMLInputElement ? activeElement.type : null,
                id: activeElement.id,
                ariaInvalid: activeElement.getAttribute("aria-invalid"),
                rect: rectOf(activeElement),
              },
        barTop:
          barRect === null ? null : Math.round(barRect.top * 10) / 10,
        errorRect: rectOf(errorElement),
        viewportHeight: window.innerHeight,
        scrollTop: scroller instanceof HTMLElement ? scroller.scrollTop : null,
      };
    }
    let formBottomClearance = null;
    if (
      form !== null &&
      formActions !== null &&
      scroller instanceof HTMLElement &&
      window.innerWidth < 900
    ) {
      const previousScrollTop = scroller.scrollTop;
      scroller.scrollTop = scroller.scrollHeight;
      const barTop = formActions.getBoundingClientRect().top;
      const controls = Array.from(
        form.querySelectorAll('input, textarea, select, button, [role="switch"]'),
      ).filter((element) => {
        if (formActions.contains(element)) return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
      const lowestControlBottom = Math.max(
        ...controls.map((element) => element.getBoundingClientRect().bottom),
      );
      formBottomClearance = Math.round((barTop - lowestControlBottom) * 10) / 10;
      scroller.scrollTop = previousScrollTop;
    }
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      bodyOverflow: document.body.scrollWidth - document.body.clientWidth,
      workspace:
        workspace === null
          ? null
          : {
              hidden: workspace.hasAttribute("hidden"),
              inert: workspace.hasAttribute("inert"),
              ariaHidden: workspace.getAttribute("aria-hidden"),
            },
      sidebar:
        sidebar === null
          ? null
          : { rect: rectOf(sidebar), style: styleOf(sidebar) },
      main: main === null ? null : { rect: rectOf(main) },
      h1s,
      jobRows,
      serviceRows,
      dialog:
        dialog === null
          ? null
          : {
              rect: rectOf(dialog),
              style: styleOf(dialog),
              scrollHeight: dialog.scrollHeight,
              clientHeight: dialog.clientHeight,
            },
      logSurface:
        logSurface === null
          ? null
          : { rect: rectOf(logSurface), style: styleOf(logSurface), textLength: (logSurface.textContent ?? "").length },
      addButton: addButton === null ? null : { rect: rectOf(addButton), style: styleOf(addButton) },
      form:
        form === null
          ? null
          : {
              card: formCard === null ? null : { rect: rectOf(formCard), style: styleOf(formCard) },
              nameInput: nameInput === null ? null : { rect: rectOf(nameInput), style: styleOf(nameInput) },
              submit: submitButton === null ? null : { rect: rectOf(submitButton) },
              overflow: form.scrollWidth - form.clientWidth,
            },
      formActions:
        formActions === null
          ? null
          : {
              rect: rectOf(formActions),
              position: getComputedStyle(formActions).position,
              paddingBottom: getComputedStyle(formActions).paddingBottom,
              buttons: Array.from(formActions.querySelectorAll("button")).map(rectOf),
              clearanceAtBottom: formBottomClearance,
            },
      focusCheck: focusCheckResult,
      pm2Command: pm2Command === null ? null : { rect: rectOf(pm2Command) },
      opsListColumn: opsListColumn === null ? null : { rect: rectOf(opsListColumn) },
      compactBack: compactBack === null ? null : { rect: rectOf(compactBack) },
      logFollowSwitch: logFollowSwitch === null ? null : { rect: rectOf(logFollowSwitch) },
      layout:
        automationWorkspace?.getAttribute("data-layout") ??
        opsWorkspace?.getAttribute("data-layout") ??
        null,
      theme: {
        dataTheme: document.documentElement.dataset.theme ?? null,
        background: getComputedStyle(document.body).backgroundColor,
      },
    };
  }, state.focusCheck);
}

function near(value, expected, tolerance, label, issues) {
  if (typeof value !== "number" || Math.abs(value - expected) > tolerance) {
    issues.push(`${label}: expected ${expected}±${tolerance}, got ${value}`);
  }
}

function parseRgb(input) {
  const match = /rgba?\(([^)]+)\)/i.exec(String(input));
  if (match === null) return null;
  const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0, a: parts[3] ?? 1 };
}

function luminance(rgb) {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function contrastRatio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function validateGeometry(state, geometry) {
  const issues = [];
  const width = geometry.viewport.width;
  if (geometry.documentOverflow > 1) {
    issues.push(`document horizontal overflow: ${geometry.documentOverflow}px`);
  }
  if (geometry.bodyOverflow > 1) {
    issues.push(`body horizontal overflow: ${geometry.bodyOverflow}px`);
  }
  if (state.page !== "regression") {
    if (geometry.workspace === null) {
      issues.push("workspace wrapper missing on management page");
    } else {
      if (!geometry.workspace.hidden) issues.push("workspace must stay hidden");
      if (!geometry.workspace.inert) issues.push("workspace must stay inert");
      if (geometry.workspace.ariaHidden !== "true") issues.push("workspace aria-hidden missing");
    }
    if (geometry.sidebar === null) {
      issues.push("management sidebar missing");
    } else if (width >= 900) {
      if (geometry.sidebar.style?.display === "none") {
        issues.push("desktop management sidebar hidden");
      }
      near(geometry.sidebar.rect?.width, 232, 1.5, "management sidebar width", issues);
      near(
        geometry.main?.rect?.width,
        width - 232,
        2.5,
        "management main width",
        issues,
      );
    } else if (geometry.sidebar.style?.display !== "none") {
      issues.push("mobile management sidebar must be hidden");
    }
  }
  const sidebarMainWidth = width >= 900 ? width - 232 : width;
  const expectSplit = sidebarMainWidth >= 900;
  if (geometry.layout !== null) {
    const got = expectSplit ? "split" : "stacked";
    if (geometry.layout !== got) issues.push(`layout expected ${got}, got ${geometry.layout}`);
  }
  for (const h1 of geometry.h1s) {
    if (["自动化", "运维"].includes(h1.text)) {
      near(
        Number.parseFloat(h1.style?.fontSize ?? ""),
        width >= 900 ? 26 : 32,
        0.6,
        `primary title size (${h1.text})`,
        issues,
      );
    }
    if ((h1.inAutomationDetail || h1.inOpsDetail) && h1.style?.textAlign !== "center") {
      near(
        Number.parseFloat(h1.style?.fontSize ?? ""),
        width >= 900 ? 22 : 20,
        0.6,
        "detail title size",
        issues,
      );
    }
    if (h1.inForm) {
      near(
        Number.parseFloat(h1.style?.fontSize ?? ""),
        width >= 900 ? 22 : 17,
        0.6,
        "form page title size",
        issues,
      );
    }
  }
  for (const row of geometry.jobRows) {
    if ((row.rect?.height ?? 0) < 67) issues.push(`job row too short: ${row.rect?.height}`);
    for (const icon of row.iconRects) {
      if ((icon?.width ?? 0) === 0) continue;
      near(icon?.width, 30, 0.5, "job icon width", issues);
      near(icon?.height, 30, 0.5, "job icon height", issues);
    }
    for (const track of row.switchRects) {
      near(track?.width, 46, 0.8, "job switch width", issues);
      near(track?.height, 28, 0.8, "job switch height", issues);
    }
  }
  for (const row of geometry.serviceRows) {
    if ((row.rect?.height ?? 0) < 67) issues.push(`service row too short: ${row.rect?.height}`);
    for (const icon of row.iconRects) {
      if ((icon?.width ?? 0) === 0) continue;
      near(icon?.width, 30, 0.5, "service icon width", issues);
      near(icon?.height, 30, 0.5, "service icon height", issues);
    }
  }
  if (geometry.logFollowSwitch !== null) {
    near(geometry.logFollowSwitch.rect.width, 38, 0.8, "log follow switch width", issues);
    near(geometry.logFollowSwitch.rect.height, 23, 0.8, "log follow switch height", issues);
  }
  if (geometry.addButton !== null) {
    if (width < 900) {
      near(geometry.addButton.rect.width, 44, 0.8, "mobile add button width", issues);
      near(geometry.addButton.rect.height, 44, 0.8, "mobile add button height", issues);
    } else {
      near(geometry.addButton.rect.height, 36, 1, "desktop add button height", issues);
    }
  }
  if (geometry.form !== null) {
    if (geometry.form.overflow > 1) {
      issues.push(`form horizontal overflow: ${geometry.form.overflow}px`);
    }
    if (geometry.form.card !== null) {
      if (geometry.form.card.rect.width > 761) {
        issues.push(`form card too wide: ${geometry.form.card.rect.width}`);
      }
      near(
        Number.parseFloat(geometry.form.card.style?.borderRadius ?? ""),
        18,
        0.6,
        "form card radius",
        issues,
      );
    }
    if (geometry.form.nameInput !== null) {
      if (geometry.form.nameInput.rect.height < 45) {
        issues.push(`form input too short: ${geometry.form.nameInput.rect.height}`);
      }
    }
    if (width < 900 && geometry.form.submit !== null && geometry.form.submit.rect.height < 43) {
      issues.push(`mobile form submit too short: ${geometry.form.submit.rect.height}`);
    }
  }
  if (geometry.formActions !== null) {
    const actions = geometry.formActions;
    const expectedPosition = width < 900 ? "fixed" : "static";
    if (actions.position !== expectedPosition) {
      issues.push(
        `form actions position expected ${expectedPosition}, got ${actions.position}`,
      );
    }
    if (actions.rect === null || actions.rect.x < -1 || actions.rect.right > width + 1) {
      issues.push("form actions outside viewport");
    } else if (width >= 900 && actions.rect.width > 761) {
      issues.push(`form actions too wide: ${actions.rect.width}`);
    }
    if (
      width < 900 &&
      actions.rect !== null &&
      Math.abs(actions.rect.bottom - geometry.viewport.height) > 1.5
    ) {
      issues.push(
        `mobile form actions not anchored to viewport bottom: ${actions.rect.bottom} vs ${geometry.viewport.height}`,
      );
    }
    for (const button of actions.buttons) {
      if ((button?.height ?? 0) < 43) {
        issues.push(`form action button too short: ${button?.height}`);
      }
    }
    if (width < 900 && Number.parseFloat(actions.paddingBottom) < 11) {
      issues.push(`form actions missing bottom safe-area padding: ${actions.paddingBottom}`);
    }
    if (
      width < 900 &&
      typeof actions.clearanceAtBottom === "number" &&
      actions.clearanceAtBottom < 0
    ) {
      issues.push(
        `mobile form actions cover the last field at max scroll: ${actions.clearanceAtBottom}px`,
      );
    }
    if (
      width < 900 &&
      geometry.form?.card !== null &&
      geometry.form?.card !== undefined &&
      Number.parseFloat(geometry.form.card.style?.paddingBottom ?? "0") < 31
    ) {
      issues.push(
        `mobile form lacks reserved bottom space for action bar: ${geometry.form.card.style?.paddingBottom}`,
      );
    }
  }
  if (state.focusCheck !== null) {
    const check = geometry.focusCheck;
    if (check === null || check === undefined) {
      issues.push("focus visibility check missing");
    } else {
      const active = check.active;
      if (active === null || active.tag === "body" || active.tag === "html") {
        issues.push("focus visibility: no active field");
      } else {
        if (state.focusCheck.fieldId !== null && active.id !== state.focusCheck.fieldId) {
          issues.push(
            `focus visibility: expected active #${state.focusCheck.fieldId}, got #${active.id}`,
          );
        }
        if (state.focusCheck.fieldType !== null && active.type !== state.focusCheck.fieldType) {
          issues.push(
            `focus visibility: expected active type ${state.focusCheck.fieldType}, got ${active.type}`,
          );
        }
        if (active.ariaInvalid !== "true") {
          issues.push("focus visibility: active field lacks aria-invalid");
        }
        if (check.barTop === null) {
          issues.push("focus visibility: action bar missing");
        }
        if (active.rect === null || active.rect.height <= 0) {
          issues.push("focus visibility: active field has no layout box");
        } else {
          if (active.rect.y < -0.5) {
            issues.push(`focus visibility: active field above viewport (${active.rect.y})`);
          }
          if (check.barTop !== null && active.rect.bottom > check.barTop + 0.5) {
            issues.push(
              `focus visibility: active field obscured by action bar (${active.rect.bottom} > ${check.barTop})`,
            );
          }
        }
      }
      if (check.errorRect === null || check.errorRect.height <= 0) {
        issues.push(`focus visibility: error text missing: ${state.focusCheck.errorText}`);
      } else {
        if (check.errorRect.y < -0.5) {
          issues.push(`focus visibility: error text above viewport (${check.errorRect.y})`);
        }
        if (check.errorRect.bottom > check.viewportHeight + 0.5) {
          issues.push(
            `focus visibility: error text below viewport (${check.errorRect.bottom} > ${check.viewportHeight})`,
          );
        }
        if (check.barTop !== null && check.errorRect.bottom > check.barTop + 0.5) {
          issues.push(
            `focus visibility: error text obscured by action bar (${check.errorRect.bottom} > ${check.barTop})`,
          );
        }
      }
    }
  }
  if (state.page === "ops-logs" && geometry.pm2Command !== null) {
    issues.push("PM2 command must stay hidden on the logs page");
  }
  if (geometry.pm2Command !== null) {
    const command = geometry.pm2Command.rect;
    const column = geometry.opsListColumn?.rect ?? null;
    if (column !== null && command !== null) {
      if (command.x < column.x - 1 || command.right > column.right + 1) {
        issues.push("PM2 command escapes the ops list column");
      }
    }
    if (geometry.layout === "split") {
      if (column === null) {
        issues.push("ops list column missing in split layout");
      } else if (command !== null && command.width > column.width + 1) {
        issues.push(`PM2 command wider than list column: ${command.width} > ${column.width}`);
      }
      if (command !== null && command.width > 351) {
        issues.push(`PM2 command wider than 350px list column: ${command.width}`);
      }
    }
  }
  if (geometry.compactBack !== null && width < 900) {
    if ((geometry.compactBack.rect?.height ?? 0) < 43) {
      issues.push("compact back control below 44px touch target");
    }
  }
  if (geometry.dialog !== null) {
    near(
      Number.parseFloat(geometry.dialog.style?.borderRadius ?? ""),
      width < 900 ? 24 : 22,
      0.6,
      "dialog radius",
      issues,
    );
    if (geometry.dialog.rect.width > 381) {
      issues.push(`dialog wider than 380px: ${geometry.dialog.rect.width}`);
    }
    if (
      geometry.dialog.rect.x < -1 ||
      geometry.dialog.rect.right > width + 1 ||
      geometry.dialog.rect.y < -1 ||
      geometry.dialog.rect.bottom > geometry.viewport.height + 1
    ) {
      issues.push("dialog outside viewport");
    }
    if (
      geometry.dialog.scrollHeight > geometry.dialog.clientHeight + 1 &&
      !["auto", "scroll"].includes(geometry.dialog.style?.overflowY ?? "")
    ) {
      issues.push("dialog content overflow without scrollable container");
    }
  }
  if (geometry.logSurface !== null) {
    const style = geometry.logSurface.style;
    const bg = parseRgb(style?.backgroundColor);
    const fg = parseRgb(style?.color);
    if (bg === null || fg === null) {
      issues.push("log surface color unavailable");
    } else {
      if (Math.abs(bg.r - 15) > 2 || Math.abs(bg.g - 17) > 2 || Math.abs(bg.b - 21) > 2) {
        issues.push(`unexpected log surface background: ${style?.backgroundColor}`);
      }
      const ratio = contrastRatio(fg, bg);
      if (ratio < 4.5) issues.push(`log text contrast too low: ${ratio.toFixed(2)}`);
    }
  }
  if (state.viewportName.startsWith("1131") && geometry.layout !== null && geometry.layout !== "stacked") {
    issues.push("1131 container boundary should be stacked");
  }
  if (state.viewportName.startsWith("1132") && geometry.layout !== null && geometry.layout !== "split") {
    issues.push("1132 container boundary should be split");
  }
  return issues;
}

function extractCssBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (match === null) throw new Error(`selector not found in tokens: ${selector}`);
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

function parseColor(input) {
  const value = String(input).trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex !== null) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((char) => char + char).join("") : hex[1];
    return {
      r: Number.parseInt(digits.slice(0, 2), 16),
      g: Number.parseInt(digits.slice(2, 4), 16),
      b: Number.parseInt(digits.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (rgb !== null) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0, a: parts[3] ?? 1 };
  }
  throw new Error(`unsupported color: ${value}`);
}

function composite(foreground, background) {
  const alpha = foreground.a ?? 1;
  return {
    r: foreground.r * alpha + background.r * (1 - alpha),
    g: foreground.g * alpha + background.g * (1 - alpha),
    b: foreground.b * alpha + background.b * (1 - alpha),
    a: 1,
  };
}

function tokenContrast(foreground, background) {
  const base = parseColor(background);
  const fg = composite(parseColor(foreground), base);
  const l1 = luminance(fg);
  const l2 = luminance(base);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function buildContrastReport() {
  const css = readFileSync(DESIGN_TOKENS_FILE, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const tokensByTheme = {
    light: extractCssBlock(css, ":root"),
    dark: extractCssBlock(css, ':root[data-theme="dark"]'),
  };
  const checks = [];
  const add = (theme, foregroundRole, backgroundRole, threshold, usageClass) => {
    const tokens = tokensByTheme[theme];
    const foreground = tokens[foregroundRole];
    const background = tokens[backgroundRole];
    if (foreground === undefined || background === undefined) {
      throw new Error(`missing token ${theme} ${foregroundRole}/${backgroundRole}`);
    }
    const ratio = tokenContrast(foreground, background);
    checks.push({
      theme,
      foregroundRole,
      backgroundRole,
      foreground,
      background,
      usageClass,
      threshold,
      ratio: Number(ratio.toFixed(3)),
      passed: ratio >= threshold,
    });
  };
  for (const theme of ["light", "dark"]) {
    for (const [backgroundRole, surfaceName] of [
      ["--ds-bg-content", "content"],
      ["--ds-bg-page", "page"],
      ["--ds-bg-secondary", "secondary"],
      ["--ds-bg-selected", "selected"],
    ]) {
      for (const foregroundRole of [
        "--ds-text-primary",
        "--ds-text-secondary",
        "--ds-text-tertiary",
        "--ds-brand-text",
      ]) {
        add(theme, foregroundRole, backgroundRole, 4.5, `ordinary text on ${surfaceName}`);
      }
    }
    for (const backgroundRole of ["--ds-bg-content", "--ds-bg-page", "--ds-bg-secondary"]) {
      for (const foregroundRole of ["--ds-border-interactive", "--ds-focus-ring"]) {
        add(theme, foregroundRole, backgroundRole, 3, "interactive/focus boundary");
      }
    }
    add(theme, "--ds-border-interactive-selected", "--ds-bg-selected", 3, "selected boundary");
    add(theme, "--ds-action-primary-ink", "--ds-action-primary", 4.5, "primary action label");
    add(theme, "--ds-accent-ink", "--ds-accent", 4.5, "accent label");
    add(theme, "--ds-danger-ink", "--ds-danger", 4.5, "danger action label");
    add(theme, "--ds-danger", "--ds-danger-surface", 4.5, "danger text");
    add(theme, "--ds-danger", "--ds-bg-content", 4.5, "error text/icon on content");
    add(theme, "--ds-danger", "--ds-danger-soft", 4.5, "danger text on soft tag");
    add(theme, "--ds-warning", "--ds-warning-soft", 4.5, "warning text");
    add(theme, "--ds-warning", "--ds-bg-content", 4.5, "warning text/icon on content");
    add(theme, "--ds-success", "--ds-success-soft", 4.5, "success text on soft tag");
    add(theme, "--ds-success", "--ds-bg-content", 3, "status dot");
    for (const tone of ["amber", "blue", "teal", "violet", "slate", "gray"]) {
      add(theme, `--ds-tone-${tone}-fg`, `--ds-tone-${tone}-bg`, 3, `icon glyph (${tone})`);
    }
  }
  const logRatio = tokenContrast("#c7ccd4", "#0f1115");
  checks.push({
    theme: "both",
    foregroundRole: "log-text",
    backgroundRole: "log-surface",
    foreground: "#c7ccd4",
    background: "#0f1115",
    usageClass: "automation/ops log text on terminal surface",
    threshold: 4.5,
    ratio: Number(logRatio.toFixed(3)),
    passed: logRatio >= 4.5,
  });
  return checks;
}

async function captureStateOnce(browser, state, cookies, runDir) {
  const { colorScheme } = resolveTheme(state.theme);
  const context = await browser.newContext({
    storageState: { cookies, origins: [] },
    viewport: state.viewport,
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme,
    reducedMotion: "reduce",
  });
  const pageErrors = [];
  try {
    await addDeterminism(context, state);
    await installRoutes(context, state);
    const page = await context.newPage();
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(`${SERVER_URL}${state.url}`, { waitUntil: "domcontentloaded" });
    await runInteraction(page, state);
    await waitForReady(page, state);
    if (!state.keepScroll) {
      await page.evaluate(() => {
        const scroller = document.querySelector('[data-testid="manage-scroll"]');
        if (scroller instanceof HTMLElement) scroller.scrollTop = 0;
        window.scrollTo(0, 0);
      });
    }
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)));
        }),
    );
    await sleep(80);
    const geometry = await collectGeometry(page, state);
    const issues = validateGeometry(state, geometry);
    const buffer = await page.screenshot({ animations: "disabled", caret: "hide" });
    if (pageErrors.length > 0) {
      throw new Error(`page errors: ${pageErrors.join("; ")}`);
    }
    return { buffer, geometry, issues, pagePath: state.url };
  } finally {
    await context.close();
  }
}

async function captureAll(browser, states, cookies, runDir) {
  const screenDir = path.join(runDir, "screens");
  rmSync(screenDir, { recursive: true, force: true });
  ensureDir(screenDir);
  const results = new Array(states.length);
  const failures = [];
  let cursor = 0;
  let done = 0;
  async function worker() {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= states.length) return;
      const state = states[index];
      try {
        const first = await captureStateOnce(browser, state, cookies, runDir);
        const second = await captureStateOnce(browser, state, cookies, runDir);
        const firstHash = sha256(first.buffer);
        const secondHash = sha256(second.buffer);
        const stable = firstHash === secondHash;
        const file = path.join(screenDir, `${state.id}.png`);
        writeFileSync(file, first.buffer);
        if (!stable) {
          ensureDir(SCRATCH_DIR);
          writeFileSync(path.join(SCRATCH_DIR, `${state.id}-first.png`), first.buffer);
          writeFileSync(path.join(SCRATCH_DIR, `${state.id}-second.png`), second.buffer);
        }
        const issues = [...first.issues, ...second.issues];
        if (!stable) issues.push(`non-deterministic screenshot: ${firstHash} != ${secondHash}`);
        results[index] = {
          id: state.id,
          label: state.label,
          page: state.page,
          matrix: state.matrix,
          viewportName: state.viewportName,
          viewport: state.viewport,
          theme: state.theme,
          resolvedTheme: state.resolvedTheme,
          screenshot: path.posix.join("screens", `${state.id}.png`),
          sha256: firstHash,
          secondSha256: secondHash,
          stable,
          geometry: first.geometry,
          issues,
        };
        if (issues.length > 0) {
          failures.push({ id: state.id, issues });
        }
        done += 1;
        if (done % 10 === 0 || done === states.length) {
          console.log(`[stage5] captured ${done}/${states.length} (${failures.length} with issues)`);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        results[index] = {
          id: state.id,
          label: state.label,
          page: state.page,
          matrix: state.matrix,
          viewportName: state.viewportName,
          viewport: state.viewport,
          theme: state.theme,
          resolvedTheme: state.resolvedTheme,
          screenshot: path.posix.join("screens", `${state.id}.png`),
          sha256: null,
          secondSha256: null,
          stable: false,
          geometry: null,
          issues: [`capture failed: ${message}`],
        };
        failures.push({ id: state.id, issues: [`capture failed: ${message}`] });
      }
    }
  }
  const workers = Array.from({ length: Math.max(1, CONCURRENCY) }, () => worker());
  await Promise.all(workers);
  return { results, failures };
}

function buildPrototypeComparisons(runDir, states) {
  const screenDir = path.join(runDir, "screens");
  const pairs = [];
  const missing = [];
  for (const pair of PROTOTYPE_COMPARISONS) {
    const state = states.find((item) => item.id === pair.state);
    const current = path.join(screenDir, `${pair.state}.png`);
    const proto = path.join(PROTOTYPE_DIR, pair.proto);
    if (state === undefined || !existsSync(current) || !existsSync(proto)) {
      missing.push(
        `${pair.id}:${state === undefined ? "state" : !existsSync(current) ? "current" : "prototype"}`,
      );
      continue;
    }
    pairs.push({ ...pair, currentFile: `${pair.state}.png` });
  }
  return { pairs, missing };
}

async function composePrototypeSideBySide(browser, runDir, states) {
  const sideDir = path.join(runDir, "prototype-side-by-side");
  const { pairs, missing } = buildPrototypeComparisons(runDir, states);
  const reportPath = path.join(runDir, "prototype-comparison.json");
  if (missing.length > 0) {
    const manifest = {
      schema: 1,
      kind: "stage5-prototype-side-by-side",
      expectedPairs: PROTOTYPE_COMPARISONS.length,
      composed: 0,
      complete: false,
      missing,
      pairs: [],
      conclusion: "failed",
    };
    writeFileSync(reportPath, `${JSON.stringify(manifest, null, 2)}\n`);
    formatEvidenceJson(reportPath);
    return manifest;
  }
  rmSync(sideDir, { recursive: true, force: true });
  ensureDir(sideDir);
  const context = await browser.newContext({
    viewport: { width: 800, height: 600 },
    deviceScaleFactor: 1,
  });
  try {
    const page = await context.newPage();
    for (const pair of pairs) {
      const protoBuffer = readFileSync(path.join(PROTOTYPE_DIR, pair.proto));
      const currentBuffer = readFileSync(path.join(runDir, "screens", pair.currentFile));
      const protoSize = readPngSize(protoBuffer);
      const currentSize = readPngSize(currentBuffer);
      const width = protoSize.width + currentSize.width + 24;
      const height = Math.max(protoSize.height, currentSize.height) + 28;
      await page.setViewportSize({ width, height });
      await page.setContent(
        `<!doctype html><html><body style="margin:0;background:#f1f3f6;width:${width}px;height:${height}px;font-family:Arial,sans-serif;font-size:12px;color:#323740">
          <div style="position:absolute;left:8px;top:7px">frozen prototype v3.2.1</div>
          <div style="position:absolute;left:${protoSize.width + 32}px;top:7px">current production build</div>
          <img src="data:image/png;base64,${protoBuffer.toString("base64")}" style="position:absolute;left:0;top:28px;width:${protoSize.width}px;height:${protoSize.height}px" />
          <img src="data:image/png;base64,${currentBuffer.toString("base64")}" style="position:absolute;left:${protoSize.width + 24}px;top:28px;width:${currentSize.width}px;height:${currentSize.height}px" />
        </body></html>`,
        { waitUntil: "load" },
      );
      await page.screenshot({
        path: path.join(sideDir, `${pair.id}.png`),
        clip: { x: 0, y: 0, width, height },
      });
    }
  } finally {
    await context.close();
  }
  const manifest = {
    schema: 1,
    kind: "stage5-prototype-side-by-side",
    note: "Left: frozen docs/prototypes/ui-redesign/v3.2.1 screenshots. Right: current production build.",
    pairs: pairs.map((pair) => ({
      id: pair.id,
      prototype: pair.proto,
      state: pair.state,
      output: `prototype-side-by-side/${pair.id}.png`,
    })),
    expectedPairs: PROTOTYPE_COMPARISONS.length,
    composed: pairs.length,
    complete: pairs.length === PROTOTYPE_COMPARISONS.length,
    missing: [],
    conclusion: pairs.length === PROTOTYPE_COMPARISONS.length ? "passed" : "failed",
  };
  writeFileSync(reportPath, `${JSON.stringify(manifest, null, 2)}\n`);
  formatEvidenceJson(reportPath);
  return manifest;
}

function scanEvidenceSecrets(runDir, partial) {
  const reportPath = path.join(runDir, "secret-scan.json");
  const patterns = [
    { name: "api-key-like", regex: /sk-[A-Za-z0-9_-]{8,}/g },
    { name: "fixture-key", regex: /sk-e2e/g },
    { name: "bearer-token", regex: /Bearer\s+[A-Za-z0-9._-]{8,}/gi },
    { name: "csrf-token-key", regex: /csrfToken/gi },
    { name: "poll-token", regex: /pollToken/gi },
    { name: "client-session-id", regex: /clientSessionId/g },
    { name: "secret-ref", regex: /secretRef/g },
    { name: "cookie-value", regex: /(?:Set-Cookie|larness_session=)[^\s"]+/gi },
    { name: "local-user-path", regex: /\/Users\/[A-Za-z0-9._-]+/g },
    { name: "private-temp-path", regex: /\/private\/var\/folders\/[^\s"`]+/g },
  ];
  const hits = [];
  let scannedText = 0;
  let scannedPng = 0;
  const textExtensions = new Set([".json", ".md", ".txt"]);
  const scanText = (content, file) => {
    for (const pattern of patterns) {
      pattern.regex.lastIndex = 0;
      let match = pattern.regex.exec(content);
      while (match !== null) {
        hits.push({ file, pattern: pattern.name, matchedLength: match[0].length });
        match = pattern.regex.exec(content);
      }
    }
  };
  if (existsSync(runDir)) {
    for (const entry of readdirSync(runDir, { withFileTypes: true })) {
      if (!entry.isFile() || !textExtensions.has(path.extname(entry.name))) continue;
      const full = path.join(runDir, entry.name);
      if (full === reportPath) continue;
      scannedText += 1;
      scanText(readFileSync(full, "utf8"), entry.name);
    }
    const screensDir = path.join(runDir, "screens");
    if (existsSync(screensDir)) {
      for (const file of readdirSync(screensDir).sort()) {
        if (!file.toLowerCase().endsWith(".png")) continue;
        scannedPng += 1;
        const metadata = pngMetadataText(readFileSync(path.join(screensDir, file)));
        scanText(metadata, `screens/${file} metadata`);
      }
    }
  }
  const report = {
    schema: 1,
    kind: "stage5-secret-scan",
    partial,
    method:
      "text scan (.json/.md/.txt) + PNG metadata chunk scan (tEXt/zTXt/iTXt/eXIf, no pixel OCR); known fixture key, CSRF/cookie/token keys and local user paths are rejected",
    scannedTextFiles: scannedText,
    scannedPngs: scannedPng,
    patterns: patterns.map((pattern) => pattern.name),
    hits,
    conclusion: hits.length === 0 ? "passed" : "failed",
  };
  ensureDir(runDir);
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  formatEvidenceJson(reportPath);
  return report;
}

function assertOutputsIgnored() {
  for (const probe of [
    ".artifacts/visual/158/screens/probe.png",
    ".artifacts/visual/158/manifest.json",
    ".artifacts/visual/158-partial/manifest.json",
    "test-results/visual-stage5/probe",
  ]) {
    const result = spawnSync("git", ["check-ignore", "-q", probe], {
      cwd: ROOT,
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(
        `visual gate output path is not ignored by Git: ${probe}. Update .gitignore or the output path; do not commit batch evidence.`,
      );
    }
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return;
  ensureDir(SCRATCH_DIR);
  const allStates = buildStates();
  if (options.list) {
    for (const state of allStates) console.log(`${state.id}\t${state.label}`);
    return;
  }
  const partial = options.only !== null;
  const runDir = partial ? PARTIAL_DIR : EVIDENCE_DIR;
  if (options.scanOnly) {
    const report = scanEvidenceSecrets(runDir, partial);
    console.log(
      `[stage5] scan-only: text=${report.scannedTextFiles} png=${report.scannedPngs} hits=${report.hits.length} conclusion=${report.conclusion}`,
    );
    if (report.conclusion !== "passed") process.exitCode = 1;
    return;
  }
  assertOutputsIgnored();
  const selected = partial
    ? allStates.filter((state) => state.id.includes(options.only))
    : allStates;
  if (partial && selected.length === 0) {
    throw new Error(`no states matched --only ${options.only}`);
  }
  if (partial) {
    // Local-only runs must never modify the full acceptance evidence directory.
    rmSync(runDir, { recursive: true, force: true });
  }
  ensureDir(runDir);

  if (!options.skipBuild) {
    console.log("[stage5] building production web bundle…");
    runCommand("pnpm", ["--filter", "@larness/web", "build"]);
  } else if (!existsSync(path.join(ROOT, "apps/web/dist/index.html"))) {
    throw new Error("apps/web/dist is missing; run pnpm build or omit --skip-build");
  }

  let server = null;
  let browser = null;
  try {
    server = await startE2eServer();
    browser = await chromium.launch({
      args: [
        "--disable-lcd-text",
        "--disable-font-subpixel-positioning",
        "--font-render-hinting=none",
        "--force-color-profile=srgb",
        "--disable-gpu",
        "--deterministic-mode",
        "--disable-partial-raster",
        "--disable-skia-runtime-opts",
        "--disable-threaded-animation",
        "--disable-threaded-scrolling",
        "--disable-checker-imaging",
        "--disable-new-content-rendering-timeout",
        "--disable-image-animation-resync",
        "--run-all-compositor-stages-before-draw",
      ],
    });
    const cookies = await bootstrapAuthenticatedContext(browser);
    console.log(
      `[stage5] captured matrix: ${selected.length} states (${partial ? "partial" : "full"}) on ${SERVER_URL}`,
    );
    const { results, failures } = await captureAll(browser, selected, cookies, runDir);
    const contrastChecks = buildContrastReport();
    const contrastFailures = contrastChecks.filter((check) => !check.passed);
    const geometryReport = {
      schema: 1,
      kind: "stage5-geometry-contrast-report",
      partial,
      scriptVersion: SCRIPT_VERSION,
      stateCount: results.length,
      geometryFailures: failures,
      states: results.map((result) => ({
        id: result.id,
        label: result.label,
        viewportName: result.viewportName,
        theme: result.theme,
        issues: result.issues,
        geometry: result.geometry,
      })),
      contrast: {
        checks: contrastChecks,
        failed: contrastFailures,
      },
      conclusion:
        failures.length === 0 && contrastFailures.length === 0 ? "passed" : "failed",
    };
    const geometryPath = path.join(runDir, "geometry-contrast-report.json");
    writeFileSync(geometryPath, `${JSON.stringify(geometryReport, null, 2)}\n`);
    formatEvidenceJson(geometryPath);

    let prototypeManifest = null;
    if (!partial && !options.skipComposite) {
      prototypeManifest = await composePrototypeSideBySide(browser, runDir, selected);
    }

    const manifest = {
      schema: 1,
      kind: "stage5-visual-manifest",
      scriptVersion: SCRIPT_VERSION,
      partial,
      generatedAt: new Date().toISOString(),
      branch: gitOutput(["branch", "--show-current"]),
      commit: gitOutput(["rev-parse", "HEAD"]),
      environment: {
        platform: process.platform,
        arch: process.arch,
        node: process.version,
        serverUrl: SERVER_URL,
        visualNow: new Date(VISUAL_NOW).toISOString(),
        viewports: FORMAL_VIEWPORTS,
        extraViewports: Object.keys(EXTRA_VIEWPORT_SIZES),
        themes: ["light", "dark", "system-light", "system-dark"],
        locale: "zh-CN",
        timezone: "Asia/Shanghai",
        dpr: 1,
        reducedMotion: "reduce",
        concurrency: CONCURRENCY,
      },
      expectations:
        "Production web build against isolated real-server e2e fixture. Each selected automation/ops state is captured twice; SHA-256 must match. Geometry and contrast validated; evidence stays local.",
      states: results.map((result) => ({
        id: result.id,
        label: result.label,
        page: result.page,
        matrix: result.matrix,
        viewportName: result.viewportName,
        theme: result.theme,
        resolvedTheme: result.resolvedTheme,
        screenshot: result.screenshot,
        sha256: result.sha256,
        secondSha256: result.secondSha256,
        stable: result.stable,
        issues: result.issues,
      })),
      failures,
      prototypeComparison: prototypeManifest,
      conclusion:
        failures.length === 0 && contrastFailures.length === 0
          ? partial
            ? "partial-pass"
            : "passed"
          : partial
            ? "partial-failed"
            : "failed",
    };
    const manifestPath = path.join(runDir, "manifest.json");
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    formatEvidenceJson(manifestPath);

    const scan = scanEvidenceSecrets(runDir, partial);
    const prototypeFailed =
      prototypeManifest !== null && prototypeManifest.conclusion !== "passed";
    const passed =
      failures.length === 0 &&
      contrastFailures.length === 0 &&
      scan.conclusion === "passed" &&
      !prototypeFailed;
    console.log(
      `[stage5] ${manifest.conclusion}: states=${results.length} geometryFailures=${failures.length} contrast=${contrastChecks.length - contrastFailures.length}/${contrastChecks.length} secrets=${scan.hits.length}${prototypeManifest ? ` prototypes=${prototypeManifest.composed}/${PROTOTYPE_COMPARISONS.length}` : ""}`,
    );
    if (!passed) {
      for (const failure of failures.slice(0, 20)) {
        console.error(`  - ${failure.id}: ${failure.issues.join("; ")}`);
      }
      process.exitCode = 1;
    }
  } finally {
    await browser?.close().catch(() => {});
    await server?.close().catch(() => {});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
