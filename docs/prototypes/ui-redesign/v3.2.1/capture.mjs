// Larness UI V3.2.1 — screenshot generator, visual-comparison builder and verification runner.
// Usage: node docs/prototypes/ui-redesign/v3.2.1/capture.mjs
//        node docs/prototypes/ui-redesign/v3.2.1/capture.mjs --skip-shots
import { chromium } from "@playwright/test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const v32Base = pathToFileURL(resolve(here, "prototype.html")).href;
const v32PrevBase = pathToFileURL(resolve(here, "../v3.2/prototype.html")).href;
const shotsDir = resolve(here, "screenshots");
const valDir = resolve(shotsDir, "validation");
const cmpDir = resolve(shotsDir, "compare");
for (const d of [shotsDir, valDir, cmpDir]) mkdirSync(d, { recursive: true });
const args = process.argv.slice(2);
const skipShots = args.includes("--skip-shots");

const report = {
  version: "3.2.1",
  generatedAt: new Date().toISOString(),
  method: "Chromium (Playwright) simulated viewports; screenshots use prefers-reduced-motion: reduce; not real-device verification.",
  matrix: {
    mobile: ["320×568", "375×812", "390×844", "430×932"],
    tablet: ["768×1024"],
    desktop: ["1024×768", "1280×800", "1440×900", "1920×1080"],
    themes: ["light", "dark"],
  },
  sizes: {},
  screenshots: [],
  checks: [],
  geometry: {},
  failures: [],
  unverified: [
    "真实 iPhone Safari / Android Chrome 的动态视口、系统软键盘、真实安全区、返回手势与系统字体回退",
    "中文输入法真实候选词窗口（仅在事件层模拟 isComposing）",
    "读屏软件（VoiceOver / TalkBack / NVDA）、200% 缩放与真实触摸手势返回",
    "真实后端、认证、模型、文件、Git、终端与 PM2 进程（原型全部本地模拟）",
  ],
};

function check(group, name, pass, detail = "") {
  const item = { group, name, pass: Boolean(pass), detail: typeof detail === "string" ? detail : JSON.stringify(detail) };
  report.checks.push(item);
  if (!pass) report.failures.push(`[${group}] ${name}${detail ? " — " + (typeof detail === "string" ? detail : JSON.stringify(detail)) : ""}`);
}

const browser = await chromium.launch();

async function newPage({ width = 390, height = 844, theme = "light", reduce = true } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduce ? "reduce" : "no-preference",
    colorScheme: theme === "dark" ? "dark" : "light",
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errs.push("console.error: " + m.text()); });
  page.on("requestfailed", (req) => { if (!req.url().startsWith("data:")) errs.push("requestfailed: " + req.url()); });
  return { ctx, page, errs };
}

async function openV32(page, screen, params = "", opts = {}) {
  const p = new URLSearchParams(params);
  if (opts.embed !== false) p.set("embed", "1");
  if (opts.theme === "dark" && !p.has("theme")) p.set("theme", "dark");
  await page.goto(`${v32Base}?screen=${screen}${p.toString() ? "&" + p.toString() : ""}`);
  await page.waitForTimeout(180);
}
async function openV32Prev(page, screen, params = "") {
  const p = new URLSearchParams(params);
  p.set("embed", "1");
  await page.goto(`${v32PrevBase}?screen=${screen}&${p.toString()}`);
  await page.waitForTimeout(200);
}

async function shot(page, relPath) {
  const full = resolve(shotsDir, relPath);
  mkdirSync(dirname(full), { recursive: true });
  await page.screenshot({ path: full });
  report.screenshots.push(relPath);
}

const MAIN = [
  ["v321-m-home-mobile-390x844", "home-mobile", 390, 844, ""],
  ["v321-m-settings-390x844", "settings", 390, 844, ""],
  ["v321-m-automation-390x844", "automation", 390, 844, ""],
  ["v321-m-ops-390x844", "ops", 390, 844, ""],
  ["v321-m-settings-models-390x844", "settings", 390, 844, "state=models"],
  ["v321-m-auto-detail-390x844", "automation", 390, 844, "state=detail"],
  ["v321-m-ops-detail-390x844", "ops", 390, 844, "state=detail"],
  ["v321-m-chat-question-390x844", "chat", 390, 844, "state=question"],
  ["v321-m-chat-stopped-question-390x844", "chat", 390, 844, "state=stopped-question"],
  ["v321-m-chat-completed-390x844", "chat", 390, 844, "state=completed"],
  ["v321-m-workspace-files-390x844", "workspace", 390, 844, "tab=files"],
  ["v321-m-services-390x844", "workspace", 390, 844, "tab=services"],
  ["v321-d-home-1440x900", "home-desktop", 1440, 900, ""],
  ["v321-d-collab-1024x768", "collab", 1024, 768, ""],
  ["v321-d-settings-models-1440x900", "settings", 1440, 900, "state=models"],
  ["v321-d-settings-appearance-1440x900", "settings", 1440, 900, "state=appearance"],
  ["v321-d-automation-1440x900", "automation", 1440, 900, ""],
  ["v321-d-ops-1440x900", "ops", 1440, 900, ""],
  ["v321-d-ops-1024x768", "ops", 1024, 768, ""],
  ["v321-d-settings-connection-1024x768", "settings", 1024, 768, "state=connection"],
  ["v321-m-settings-sheet-390x844", "settings", 390, 844, "state=appearance"],
];

const MOBILE_SCREENS = [
  ["home-mobile", ""], ["settings", ""], ["automation", ""], ["ops", ""],
  ["chat", "state=question"], ["chat", "state=stopped-question"], ["workspace", "tab=files"], ["workspace", "tab=services"],
];
const TABLET_SCREENS = [["settings", "state=models"], ["automation", ""], ["ops", ""], ["home-desktop", ""]];
const DESKTOP_SCREENS = [["home-desktop", ""], ["collab", ""], ["settings", "state=models"], ["automation", ""], ["ops", ""]];

if (!skipShots) {
  /* ---------------- Main V3.2 shots ---------------- */
  for (const [name, screen, w, h, params] of MAIN) {
    const { ctx, page, errs } = await newPage({ width: w, height: h });
    await openV32(page, screen, params);
    await shot(page, `${name}.png`);
    check("shots", name, errs.length === 0, errs.join(" | "));
    await ctx.close();
  }

  /* ---------------- V3.2.1 schedule validation error-state shots ---------------- */
  for (const [name, w, h, theme, params] of [
    ["v321-m-automation-create-390x844", 390, 844, "light", "state=create"],
    ["v321-m-automation-edit-390x844", 390, 844, "light", "state=edit&task=dep-health"],
    ["v321-d-automation-edit-1440x900", 1440, 900, "light", "state=edit&task=dep-health"],
    ["v321-m-automation-invalid-schedule-390x844", 390, 844, "light", "state=edit&task=dep-health"],
    ["v321-d-automation-invalid-schedule-1440x900-dark", 1440, 900, "dark", "state=edit&task=dep-health"],
  ]) {
    const { ctx, page, errs } = await newPage({ width: w, height: h, theme });
    await openV32(page, "automation", params, { theme });
    if (name.includes("invalid-schedule")) {
      await page.fill("#auto-schedule", "每天 09:75");
      await page.click("#auto-form [data-action='auto-save']");
      await page.waitForTimeout(120);
    }
    await shot(page, `${name}.png`);
    check("shots", name, errs.length === 0, errs.join(" | "));
    await ctx.close();
  }

  /* ---------------- Required size/theme matrix ---------------- */
  const matrix = [];
  for (const [w, h] of [[320, 568], [375, 812], [390, 844], [430, 932]]) {
    for (const theme of ["light", "dark"]) for (const [screen, params] of MOBILE_SCREENS) matrix.push({ w, h, theme, screen, params });
  }
  for (const theme of ["light", "dark"]) for (const [screen, params] of TABLET_SCREENS) matrix.push({ w: 768, h: 1024, theme, screen, params });
  for (const [w, h] of [[1024, 768], [1280, 800], [1440, 900], [1920, 1080]]) {
    for (const theme of ["light", "dark"]) for (const [screen, params] of DESKTOP_SCREENS) matrix.push({ w, h, theme, screen, params });
  }
  for (const item of matrix) {
    const { ctx, page, errs } = await newPage({ width: item.w, height: item.h, theme: item.theme });
    const p = new URLSearchParams(item.params);
    if (item.theme === "dark") p.set("theme", "dark");
    await openV32(page, item.screen, p.toString());
    const overflow = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      hit: (() => {
        const bad = [];
        const cw = document.documentElement.clientWidth;
        for (const el of document.querySelectorAll("button, a, [role=switch]")) {
          if (!(el instanceof HTMLElement)) continue;
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          let p = el.parentElement, scroller = false;
          while (p && p !== document.body) {
            const pcs = getComputedStyle(p);
            if ((pcs.overflowX === "auto" || pcs.overflowX === "scroll") && p.scrollWidth > p.clientWidth + 1) { scroller = true; break; }
            p = p.parentElement;
          }
          if (!scroller && (r.left < -1 || r.right > cw + 1)) bad.push(`${el.tagName}.${String(el.className).split(" ")[0]}:${Math.round(r.left)}-${Math.round(r.right)}`);
        }
        return bad.slice(0, 5);
      })(),
    }));
    const name = `validation/${item.screen}${item.params ? "-" + item.params.replace(/[=&]/g, "-") : ""}-${item.w}x${item.h}-${item.theme}.png`;
    await shot(page, name);
    const pass = overflow.sw <= overflow.cw + 1 && overflow.hit.length === 0 && errs.length === 0;
    if (!pass) report.failures.push(`matrix ${name}: ${JSON.stringify({ overflow, errs })}`);
    report.checks.push({ group: "matrix", name, pass, detail: JSON.stringify({ sw: overflow.sw, cw: overflow.cw, hit: overflow.hit, errs }) });
    await ctx.close();
  }
  report.sizes.matrixCaptured = matrix.length;

  /* ---------------- V3.2 / V3.2.1 comparison source shots ---------------- */
  const cmpSources = [];
  const pair = async (key, screen, w, h, params, version, prepare, clip) => {
    const { ctx, page } = await newPage({ width: w, height: h });
    if (version === "prev") await openV32Prev(page, screen, params);
    else await openV32(page, screen, params);
    if (prepare) await prepare(page);
    await page.waitForTimeout(160);
    const rel = `compare/src-${version}-${key}.png`;
    await page.screenshot({ path: resolve(shotsDir, rel), ...(clip ? { clip } : {}) });
    cmpSources.push(rel);
    await ctx.close();
    return rel;
  };
  const pairs = {};
  for (const [key, screen, params] of [["m-settings", "settings", ""], ["m-automation", "automation", ""], ["m-ops", "ops", ""]]) {
    pairs[key] = [await pair(key, screen, 390, 844, params, "prev"), await pair(key, screen, 390, 844, params, "cur")];
  }
  for (const [key, screen, params] of [["d-settings", "settings", "state=models"], ["d-automation", "automation", ""], ["d-ops", "ops", ""]]) {
    pairs[key] = [await pair(key, screen, 1280, 800, params, "prev"), await pair(key, screen, 1280, 800, params, "cur")];
  }
  for (const [key, screen, params] of [["d-sel-automation", "automation", ""], ["d-sel-ops", "ops", ""]]) {
    pairs[key] = [await pair(key, screen, 1280, 800, params, "prev"), await pair(key, screen, 1280, 800, params, "cur")];
  }
  pairs["m-detail-conn"] = [await pair("m-detail-conn", "settings", 390, 844, "state=connection", "cur")];
  pairs["m-detail-auto"] = [await pair("m-detail-auto", "automation", 390, 844, "state=detail", "cur")];
  pairs["m-detail-ops"] = [await pair("m-detail-ops", "ops", 390, 844, "state=detail", "cur")];
  pairs["m-switch"] = [
    await pair("m-switch", "automation", 390, 844, "", "prev", null, { x: 0, y: 0, width: 390, height: 382 }),
    await pair("m-switch", "automation", 390, 844, "", "cur", null, { x: 0, y: 0, width: 390, height: 382 }),
  ];
  pairs["theme-d-settings-light"] = [await pair("theme-d-settings-light", "settings", 1280, 800, "state=models", "cur")];
  pairs["theme-d-settings-dark"] = [await pair("theme-d-settings-dark", "settings", 1280, 800, "state=models&theme=dark", "cur")];
  pairs["theme-m-auto-light"] = [await pair("theme-m-auto-light", "automation", 390, 844, "", "cur")];
  pairs["theme-m-auto-dark"] = [await pair("theme-m-auto-dark", "automation", 390, 844, "theme=dark", "cur")];
  pairs["width-home-320"] = [await pair("width-home-320", "home-mobile", 320, 568, "", "cur")];
  pairs["width-home-1024"] = [await pair("width-home-1024", "home-desktop", 1024, 768, "", "cur")];
  for (const [key, screen, params] of [["width-settings", "settings", ""], ["width-automation", "automation", ""], ["width-ops", "ops", ""]]) {
    pairs[`${key}-320`] = [await pair(`${key}-320`, screen, 320, 568, params, "cur")];
    pairs[`${key}-1024`] = [await pair(`${key}-1024`, screen, 1024, 768, params, "cur")];
  }

  async function composeCustom(name, title, htmlBody, width = 1600) {
    const htmlPath = resolve(cmpDir, `_${name}.html`);
    const html = `<!doctype html><meta charset="utf-8"><style>
      *{box-sizing:border-box}body{margin:0;background:#e9ebef;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;color:#1d1d1f}
      .wrap{padding:28px 32px 36px;width:max-content;min-width:100%}
      h1{font-size:20px;margin:0 0 18px;font-weight:600}
      .grid{display:grid;gap:14px 16px;align-items:start}
      .colhead{font-size:13px;font-weight:600;color:#646972;padding:0 2px 2px}
      .rowlab{font-size:13px;font-weight:600;color:#35508f;padding-top:8px;line-height:18px}
      .cell{background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 1px 2px rgba(16,24,40,.08),0 8px 22px rgba(16,24,40,.08)}
      .cell img{display:block;height:auto}
    </style><div class="wrap"><h1>${title}</h1>${htmlBody}</div>`;
    writeFileSync(htmlPath, html);
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(htmlPath).href);
    await page.waitForTimeout(180);
    await page.locator(".wrap").screenshot({ path: resolve(cmpDir, `${name}.png`) });
    await ctx.close();
    rmSync(htmlPath);
    report.screenshots.push(`compare/${name}.png`);
  }

  await buildComparisons(pairs, composeCustom);
}

async function composeGrid(name, title, columns, rows, cellWidth, labelWidth = 128) {
  const htmlPath = resolve(cmpDir, `_${name}.html`);
  const rowLabel = (r) => `<div class="rowlab">${r.label}</div>`;
  const colHead = columns.map((c) => `<div class="colhead">${c}</div>`).join("");
  const body = rows.map((r) => `<div class="row">${rowLabel(r)}${r.cells.map((src) => `<div class="cell"><img src="../${src}" style="width:${cellWidth}px" /></div>`).join("")}</div>`).join("");
  const html = `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;background:#e9ebef;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;color:#1d1d1f}
    .wrap{padding:28px 32px 36px;width:max-content;min-width:100%}
    h1{font-size:20px;margin:0 0 18px;font-weight:600}.grid{display:grid;grid-template-columns:${labelWidth}px repeat(${columns.length},${cellWidth}px);gap:14px 16px;align-items:start}
    .colhead{font-size:13px;font-weight:600;color:#646972;padding:0 2px 2px}.row{display:contents}
    .rowlab{font-size:13px;font-weight:600;color:#35508f;padding-top:8px;line-height:18px}.cell{background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 1px 2px rgba(16,24,40,.08),0 8px 22px rgba(16,24,40,.08)}
    .cell img{display:block;height:auto}
  </style><div class="wrap"><h1>${title}</h1><div class="grid"><div></div>${colHead}${body}</div></div>`;
  writeFileSync(htmlPath, html);
  const ctx = await browser.newContext({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(htmlPath).href);
  await page.waitForTimeout(180);
  await page.locator(".wrap").screenshot({ path: resolve(cmpDir, `${name}.png`) });
  await ctx.close();
  rmSync(htmlPath);
  report.screenshots.push(`compare/${name}.png`);
}

async function buildComparisons(P, composeCustom) {
  await composeGrid("compare-desktop-manage", "桌面端管理页面 · 设置（模型与凭据）/ 自动化 / 运维（1280 × 800，1:1）", ["设置", "自动化", "运维"], [
    { label: "V3.2", cells: [P["d-settings"][0], P["d-automation"][0], P["d-ops"][0]] },
    { label: "V3.2.1", cells: [P["d-settings"][1], P["d-automation"][1], P["d-ops"][1]] },
  ], 1280);
  await composeGrid("compare-desktop-selected", "桌面端主从列表选中状态 · 自动化 / 运维（1280 × 800，1:1）", ["V3.2", "V3.2.1"], [
    { label: "自动化", cells: [P["d-sel-automation"][0], P["d-sel-automation"][1]] },
    { label: "运维", cells: [P["d-sel-ops"][0], P["d-sel-ops"][1]] },
  ], 1280);
  await composeGrid("compare-mobile-primary", "移动端一级页面 · 设置 / 自动化 / 运维（390 × 844，1:1）", ["设置", "自动化", "运维"], [
    { label: "V3.2", cells: [P["m-settings"][0], P["m-automation"][0], P["m-ops"][0]] },
    { label: "V3.2.1", cells: [P["m-settings"][1], P["m-automation"][1], P["m-ops"][1]] },
  ], 390);
  await composeGrid("compare-mobile-details", "移动端三个模块详情页 · 连接详情 / 任务详情 / 应用详情（390 × 844，1:1）", ["连接详情", "任务详情", "应用详情"], [
    { label: "V3.2.1", cells: [P["m-detail-conn"][0], P["m-detail-auto"][0], P["m-detail-ops"][0]] },
  ], 390);
  await composeGrid("compare-mobile-switch", "移动端自动化开关右侧留白 · 调整前 / 调整后（390px 局部，1:1）", ["调整前（V3.2）", "调整后（V3.2.1，右留白 14px）"], [
    { label: "自动化", cells: [P["m-switch"][0], P["m-switch"][1]] },
  ], 390);
  await composeCustom(
    "compare-themes",
    "浅色 / 深色主题代表页面（V3.2.1，1:1）",
    `<div class="grid" style="grid-template-columns:128px 1280px 1280px;margin-bottom:22px">
      <div></div><div class="colhead">浅色</div><div class="colhead">深色</div>
      <div class="rowlab">桌面 · 模型与凭据</div>
      <div class="cell"><img src="../${P["theme-d-settings-light"][0]}" style="width:1280px"></div>
      <div class="cell"><img src="../${P["theme-d-settings-dark"][0]}" style="width:1280px"></div>
    </div>
    <div class="grid" style="grid-template-columns:128px 390px 390px">
      <div></div><div class="colhead">浅色</div><div class="colhead">深色</div>
      <div class="rowlab">移动 · 自动化</div>
      <div class="cell"><img src="../${P["theme-m-auto-light"][0]}" style="width:390px"></div>
      <div class="cell"><img src="../${P["theme-m-auto-dark"][0]}" style="width:390px"></div>
    </div>`,
    2800,
  );
  await composeCustom(
    "compare-320-1024",
    "主要页面 · 320px 与 1024px（V3.2.1，1:1；移动 320 × 568，桌面 1024 × 768）",
    `<div class="grid" style="grid-template-columns:128px 320px 1024px">
      <div></div><div class="colhead">320 × 568</div><div class="colhead">1024 × 768</div>
      <div class="rowlab">新会话</div>
      <div class="cell"><img src="../${P["width-home-320"][0]}" style="width:320px"></div>
      <div class="cell"><img src="../${P["width-home-1024"][0]}" style="width:1024px"></div>
      <div class="rowlab">设置</div>
      <div class="cell"><img src="../${P["width-settings-320"][0]}" style="width:320px"></div>
      <div class="cell"><img src="../${P["width-settings-1024"][0]}" style="width:1024px"></div>
      <div class="rowlab">自动化</div>
      <div class="cell"><img src="../${P["width-automation-320"][0]}" style="width:320px"></div>
      <div class="cell"><img src="../${P["width-automation-1024"][0]}" style="width:1024px"></div>
      <div class="rowlab">运维</div>
      <div class="cell"><img src="../${P["width-ops-320"][0]}" style="width:320px"></div>
      <div class="cell"><img src="../${P["width-ops-1024"][0]}" style="width:1024px"></div>
    </div>`,
    1700,
  );
}

/* ======================================================================
   Behaviour, geometry, accessibility and contrast checks
   ====================================================================== */

async function evalOn(screen, w, h, params = "", fn, opts = {}) {
  const { ctx, page, errs } = await newPage({ width: w, height: h, theme: opts.theme || "light" });
  await openV32(page, screen, params, opts);
  const result = await page.evaluate(fn, opts.arg || null);
  await ctx.close();
  return { result, errs };
}

/* --- 1. Mobile primary pages share one header/list skeleton --- */
{
  const metrics = {};
  for (const screen of ["settings", "automation", "ops"]) {
    const { result, errs } = await evalOn(screen, 390, 844, "", () => {
      const h1 = document.querySelector(".mg-primary-title-row h1");
      const back = document.querySelector(".mg-primary-back-row .mg-back");
      const group = document.querySelector(".settings-list, .mg-list");
      const hr = h1.getBoundingClientRect();
      const br = back.getBoundingClientRect();
      const gr = group.getBoundingClientRect();
      const cs = getComputedStyle(h1);
      const row = group.querySelector(".set-row, .mg-list-main");
      const rr = row.getBoundingClientRect();
      const icon = row.querySelector(".set-icon, .mg-list-icon");
      const ir = icon.getBoundingClientRect();
      const title = row.querySelector(".set-title, .mg-list-text strong");
      const sub = row.querySelector(".set-summary, .mg-list-text small");
      const gcs = getComputedStyle(group);
      return {
        title: h1.textContent.trim(), fontSize: cs.fontSize, fontWeight: cs.fontWeight, h1Left: Math.round(hr.left), h1Top: Math.round(hr.top),
        backLeft: Math.round(br.left), backHeight: Math.round(br.height), backText: back.textContent.trim(),
        groupTop: Math.round(gr.top), groupRadius: gcs.borderRadius, groupShadow: gcs.boxShadow, groupBg: gcs.backgroundColor,
        rowH: Math.round(rr.height), iconW: Math.round(ir.width), iconH: Math.round(ir.height),
        titleFont: title ? getComputedStyle(title).fontSize : "", subFont: sub ? getComputedStyle(sub).fontSize : "",
      };
    });
    metrics[screen] = result;
    check("mobile-primary", `${screen} has no page errors`, errs.length === 0, errs.join(" | "));
  }
  report.geometry.mobilePrimary = metrics;
  const all = Object.values(metrics);
  check("mobile-primary", "three primary titles use 32px/600", all.every((m) => m.fontSize === "32px" && m.fontWeight === "600"), all.map((m) => `${m.title}:${m.fontSize}/${m.fontWeight}`).join(", "));
  check("mobile-primary", "three primary titles share same x/y", new Set(all.map((m) => `${m.h1Left},${m.h1Top}`)).size === 1, all.map((m) => `${m.h1Left},${m.h1Top}`).join(" | "));
  check("mobile-primary", "back navigation uses same target size/position", new Set(all.map((m) => `${m.backLeft},${m.backHeight}`)).size === 1 && all.every((m) => m.backHeight >= 44), all.map((m) => `${m.backLeft},${m.backHeight}`).join(" | "));
  check("mobile-primary", "grouped lists share 18px radius, white background and no shadow", all.every((m) => m.groupRadius === "18px" && m.groupBg === "rgb(255, 255, 255)" && m.groupShadow === "none"), all.map((m) => `${m.groupRadius}/${m.groupShadow}`).join(" | "));
  check("mobile-primary", "list icon container 30×30 and typography 16/13", all.every((m) => m.iconW === 30 && m.iconH === 30 && m.titleFont === "16px" && m.subFont === "13px"), JSON.stringify(all.map((m) => [m.iconW, m.iconH, m.titleFont, m.subFont])));
}

/* --- 2. Automation / ops content and interaction semantics --- */
{
  const { result, errs } = await evalOn("automation", 390, 844, "", () => {
    const bodyText = document.querySelector(".manage-content").innerText;
    const list = document.querySelector(".mg-list");
    const firstRow = list.querySelector(".mg-list-row");
    const main = firstRow.querySelector(".mg-list-main");
    const sw = firstRow.querySelector('[role="switch"]');
    const mr = main.getBoundingClientRect(), sr = sw.getBoundingClientRect();
    const overlap = !(mr.right <= sr.left + 1 || sr.right <= mr.left + 1);
    const row2 = list.querySelectorAll(".mg-list-row")[1];
    return {
      hasLead: /按计划运行项目任务，并保留最近执行记录/.test(bodyText),
      hasDupFailure: /最近运行失败 · 可重试/.test(bodyText),
      failedRowText: row2 ? row2.innerText.replace(/\s+/g, " ") : "",
      add: (() => { const b = document.querySelector(".mg-add-btn"); const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return { w: Math.round(r.width), h: Math.round(r.height), radius: cs.borderRadius, bg: cs.backgroundColor, label: b.getAttribute("aria-label") }; })(),
      overlap,
      rowH: Math.round(firstRow.getBoundingClientRect().height),
    };
  });
  report.geometry.automation = result;
  check("automation", "no persistent lead paragraph", !result.hasLead, result.hasLead);
  check("automation", "failure row shows one concise warning", !result.hasDupFailure && /上次运行失败/.test(result.failedRowText), result.failedRowText);
  check("automation", "mobile new-task action is a 44px circular light button", result.add.w === 44 && result.add.h === 44 && result.add.radius === "50%" && result.add.bg !== "rgb(32, 33, 36)" && result.add.label === "新建任务", result.add);
  check("automation", "row body and switch have independent hit areas", !result.overlap, result);

  // Click switch keeps list; click main enters detail.
  const { ctx, page, errs: errs2 } = await newPage({ width: 390, height: 844 });
  await openV32(page, "automation", "");
  await page.locator(".mg-list-row").first().locator('[role="switch"]').click();
  await page.waitForTimeout(120);
  const afterSwitch = await page.evaluate(() => ({ view: document.querySelector(".mg-workspace")?.dataset.view, checked: document.querySelector(".mg-list-row [role=switch]")?.getAttribute("aria-checked"), detailVisible: Boolean(document.querySelector(".mg-detail-content")?.offsetParent) }));
  check("automation", "clicking switch only toggles enabled state", afterSwitch.view === "list" && afterSwitch.checked === "false" && !afterSwitch.detailVisible, afterSwitch);
  await page.locator(".mg-list-row .mg-list-main").first().click();
  await page.waitForTimeout(140);
  const afterMain = await page.evaluate(() => ({ view: document.querySelector(".mg-workspace")?.dataset.view, navTitle: document.querySelector(".mg-compact-nav .detail-title")?.textContent, h1: document.querySelector(".mg-detail-head h1")?.textContent }));
  check("automation", "clicking row body opens detail with compact nav", afterMain.view === "detail" && afterMain.navTitle === "任务详情" && afterMain.h1, afterMain);
  const detailText = await page.locator(".mg-detail-content").innerText();
  check("automation", "detail groups cover info/plan/runs/management", ["任务信息", "执行计划", "最近运行", "任务管理"].every((t) => detailText.includes(t)), detailText.slice(0, 120));
  check("automation", "mobile detail remove duplicate edit action from heading", await page.locator(".mg-detail-head .mg-wide-only").evaluate((el) => getComputedStyle(el).display === "none"), "");
  await ctx.close();

  const ops = await evalOn("ops", 390, 844, "", () => {
    const text = document.querySelector(".manage-content").innerText;
    const row = [...document.querySelectorAll(".mg-list-row")].find((r) => r.innerText.includes("media-worker"));
    return { hasLead: /正式应用（PM2）的状态/.test(text), rowText: row ? row.innerText.replace(/\s+/g, " ") : "", rowH: row ? Math.round(row.getBoundingClientRect().height) : 0, chips: document.querySelectorAll(".mg-chip").length };
  });
  report.geometry.ops = ops.result;
  check("ops", "no technical lead paragraph at list top", !ops.result.hasLead, ops.result.hasLead);
  check("ops", "abnormal row shows reason once without duplicate status pill", /异常退出 · 连续重启 5 次/.test(ops.result.rowText) && (ops.result.rowText.match(/异常/g) || []).length === 1 && ops.result.chips === 0, ops.result);
  check("ops", "normal app status is low-interference text + dot", await (async () => {
    const v = await evalOn("ops", 390, 844, "", () => {
      const row = document.querySelector(".mg-list-row");
      const st = row.querySelector(".mg-status");
      return { text: st?.textContent.trim(), bg: st ? getComputedStyle(st).backgroundColor : "", dot: Boolean(st?.querySelector(".status-dot")) };
    });
    return v.result.text === "运行中" && v.result.bg === "rgba(0, 0, 0, 0)" && v.result.dot;
  })(), "");
}

/* --- 3. Desktop shell persistence and in-place switching --- */
{
  const { ctx, page, errs } = await newPage({ width: 1440, height: 900 });
  await openV32(page, "settings", "");
  await page.evaluate(() => { const a = document.querySelector("#manage-side"); a.dataset.persistProbe = "same"; window.__side = a; });
  const initial = await page.evaluate(() => {
    const s = document.querySelector(".manage-side").getBoundingClientRect();
    return { x: s.x, y: s.y, w: s.width, h: s.height };
  });
  await page.click('[data-manage-key="automation"]');
  await page.waitForTimeout(160);
  const afterAuto = await page.evaluate(() => {
    const a = document.querySelector("#manage-side"); const s = a.getBoundingClientRect();
    return { sameNode: a === window.__side, probe: a.dataset.persistProbe, x: s.x, y: s.y, w: s.width, h: s.height, active: document.querySelector(".manage-side-item.is-active")?.dataset.manageKey, title: document.querySelector(".manage-content h1")?.textContent.trim(), split: getComputedStyle(document.querySelector(".mg-workspace")).display, hasList: Boolean(document.querySelector(".mg-list-pane .mg-list")), hasDetail: Boolean(document.querySelector(".mg-detail-pane .mg-detail-content")) };
  });
  await page.click('[data-manage-key="ops"]');
  await page.waitForTimeout(160);
  const afterOps = await page.evaluate(() => {
    const a = document.querySelector("#manage-side"); const s = a.getBoundingClientRect();
    return { sameNode: a === window.__side, probe: a.dataset.persistProbe, x: s.x, y: s.y, w: s.width, h: s.height, active: document.querySelector(".manage-side-item.is-active")?.dataset.manageKey, title: document.querySelector(".mg-list-pane h1")?.textContent.trim(), hasSidebar: Boolean(document.querySelector(".manage-side")) };
  });
  report.geometry.desktopShell = { initial, afterAuto, afterOps };
  check("desktop-shell", "sidebar stays mounted and position-stable when switching modules", afterAuto.sameNode && afterOps.sameNode && afterAuto.probe === "same" && [afterAuto, afterOps].every((v) => v.x === initial.x && v.y === initial.y && v.w === initial.w && v.h === initial.h) && initial.w === 232, { initial, afterAuto, afterOps });
  check("desktop-shell", "active navigation and right content switch in place", afterAuto.active === "automation" && afterAuto.title === "自动化" && afterOps.active === "ops" && afterOps.title === "运维", { afterAuto, afterOps });
  check("desktop-shell", "wide content area splits list and detail by container", afterAuto.split === "grid" && afterAuto.hasList && afterAuto.hasDetail, afterAuto);
  check("desktop-shell", "no page errors while switching management modules", errs.length === 0, errs.join(" | "));
  await ctx.close();

  // Medium width: no cramped three-column layout; detail replaces list.
  const { ctx: c2, page: p2 } = await newPage({ width: 1024, height: 768 });
  await openV32(p2, "ops", "");
  const medium = await p2.evaluate(() => ({ display: getComputedStyle(document.querySelector(".mg-workspace")).display, listVisible: !!document.querySelector(".mg-list-pane .mg-list")?.offsetParent, detailVisible: !!document.querySelector(".mg-detail-pane .mg-detail-content")?.offsetParent }));
  await p2.locator(".mg-list-main").first().click();
  await p2.waitForTimeout(140);
  const mediumDetail = await p2.evaluate(() => ({ view: document.querySelector(".mg-workspace")?.dataset.view, listVisible: !!document.querySelector(".mg-list-pane .mg-list")?.offsetParent, detailVisible: !!document.querySelector(".mg-detail-pane .mg-detail-content")?.offsetParent, backVisible: !!document.querySelector(".mg-detail-pane .mg-compact-nav .mg-back")?.offsetParent }));
  check("desktop-shell", "1024px uses list → detail instead of three cramped columns", medium.display === "block" && medium.listVisible && !medium.detailVisible && mediumDetail.view === "detail" && !mediumDetail.listVisible && mediumDetail.detailVisible && mediumDetail.backVisible, { medium, mediumDetail });
  await c2.close();
}

/* --- 4. Back paths --- */
{
  const { ctx, page } = await newPage({ width: 390, height: 844 });
  await openV32(page, "automation", "from=settings");
  const backSettings = await page.evaluate(() => { const b = document.querySelector(".mg-primary-back-row .mg-back"); return { text: b.textContent.trim(), href: b.getAttribute("href") }; });
  check("navigation", "from settings returns to settings", backSettings.text === "设置" && backSettings.href.includes("screen=settings"), backSettings);
  await openV32(page, "ops", "");
  const backWorkspace = await page.evaluate(() => { const b = document.querySelector(".mg-primary-back-row .mg-back"); return { text: b.textContent.trim(), href: b.getAttribute("href") }; });
  check("navigation", "from workspace uses workspace return label", backWorkspace.text === "工作空间" && backWorkspace.href.includes("screen=workspace"), backWorkspace);
  await openV32(page, "settings", "");
  const settingsNav = await page.evaluate(() => {
    const links = [...document.querySelectorAll(".settings-manage-group a")].map((a) => ({ t: a.textContent.replace(/\s+/g, " ").trim(), href: a.getAttribute("href") }));
    return links;
  });
  check("navigation", "mobile settings exposes automation/ops entries and preserves from=settings", settingsNav.length === 2 && settingsNav.every((x) => /from=settings/.test(x.href)), settingsNav);
  await ctx.close();
}

/* --- 5. Plan truthfulness and stop semantics --- */
{
  for (const state of ["question", "deferred", "approval"]) {
    const { result } = await evalOn("chat", 390, 844, `state=${state}`, () => {
      const pending = [...document.querySelectorAll(".tl-step.is-pending")];
      return { pendingCount: pending.length, leaked: pending.map((p) => p.innerText.trim()).filter((t) => !/^[\u4e00-\u9fa5A-Za-z0-9·、，。：（）()\s-]+$/.test(t) || /读取|修改|失败|通过|构建成功|\d+\s*(个|项|次)/.test(t)), metas: pending.map((p) => p.querySelector(".tl-step-meta")?.textContent || ""), bodies: pending.filter((p) => p.querySelector(".tl-step-detail")).length };
    });
    check("timeline", `${state}: pending steps show only plan names`, result.pendingCount > 0 && result.leaked.length === 0 && result.metas.every((m) => !m) && result.bodies === 0, result);
  }
  for (const state of ["stopped-question", "stopped-approval", "stopped-failed"]) {
    const { result } = await evalOn("chat", 390, 844, `state=${state}`, () => {
      const text = document.querySelector("#chat-thread").innerText;
      const status = document.querySelector(".topbar-status")?.textContent || "";
      return { hasWaiting: /等待你回答|等待你批准|正在执行/.test(text), status, hasStopped: /已停止当前执行/.test(text), waitingStatuses: document.querySelectorAll(".tl-step.is-waiting, .tl-step.is-running").length };
    });
    check("timeline", `${state}: no residual waiting/active state after stop`, !result.hasWaiting && result.waitingStatuses === 0 && /已停止/.test(result.status) && result.hasStopped, result);
  }
  const { result: kept } = await evalOn("chat", 390, 844, "state=stopped-running", () => {
    const thread = document.querySelector("#chat-thread");
    const text = thread.innerText;
    const domText = thread.textContent;
    return { hasNote: /构建与最终检查已取消/.test(text), hasStoppedStep: Boolean(document.querySelector(".tl-step.is-stopped")), waiting: document.querySelectorAll(".tl-step.is-waiting, .tl-step.is-running").length, hasFutureBuild: /pnpm build/.test(document.querySelector(".tl-step.is-stopped .tl-step-detail")?.textContent || ""), hasDoneResults: /42 项通过/.test(domText) && document.querySelectorAll(".tl-step.is-done").length >= 4 };
  });
  check("timeline", "stopped running keeps finished results but hides unexecuted build", kept.hasNote && kept.hasStoppedStep && kept.waiting === 0 && !kept.hasFutureBuild && kept.hasDoneResults, kept);

  // Live stop from question
  const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
  await openV32(page, "chat", "state=question");
  await page.click(".comp-stop");
  await page.waitForTimeout(980);
  const stopped = await page.evaluate(() => {
    const text = document.querySelector("#chat-thread").innerText;
    return { text, status: document.querySelector(".topbar-status")?.textContent || "", waiting: document.querySelectorAll(".tl-step.is-waiting, .tl-step.is-running").length, stopped: document.querySelectorAll(".tl-step.is-stopped").length, actionMode: document.querySelector(".composer")?.dataset.mode };
  });
  check("timeline", "live stop during waiting question clears waiting UI", !/等待你回答|等待你批准/.test(stopped.text) && stopped.waiting === 0 && stopped.stopped >= 1 && /已停止/.test(stopped.status) && stopped.actionMode === "send" && errs.length === 0, stopped);
  await ctx.close();
}

/* --- 6. Composer geometry and behaviour --- */
{
  const measureComposer = async (screen, w, h, params = "") => {
    const { result } = await evalOn(screen, w, h, params, () => {
      const comp = document.querySelector(".composer");
      const r = comp.getBoundingClientRect();
      const cs = getComputedStyle(comp);
      const ta = comp.querySelector(".composer-input");
      const tcs = getComputedStyle(ta);
      const tools = comp.querySelector(".composer-tools");
      const tr = tools.getBoundingClientRect();
      const send = comp.querySelector(".comp-send, .comp-stop");
      const sr = send.getBoundingClientRect();
      const before = getComputedStyle(send, "::before");
      const ic = send.querySelector(".ic");
      const ir = ic.getBoundingClientRect();
      return {
        h: Math.round(r.height), w: Math.round(r.width), radius: cs.borderRadius, padTop: cs.paddingTop, padRight: cs.paddingRight, padBottom: cs.paddingBottom, padLeft: cs.paddingLeft, gap: cs.rowGap,
        taFont: tcs.fontSize, taLine: tcs.lineHeight, taMinH: tcs.minHeight, toolsH: Math.round(tr.height),
        sendW: Math.round(sr.width), sendH: Math.round(sr.height), circleW: before.width, circleH: before.height, arrowW: Math.round(ir.width), arrowH: Math.round(ir.height),
        webDot: (() => { const d = comp.querySelector(".web-ind-dot"); return d ? getComputedStyle(d).display : "absent"; })(),
        webLabel: comp.querySelector(".comp-model")?.getAttribute("aria-label") || "",
        toolsCount: tools.children.length,
      };
    });
    return result;
  };
  const dHome1440 = await measureComposer("home-desktop", 1440, 900);
  const dHome1024 = await measureComposer("home-desktop", 1024, 768);
  const dCollab1024 = await measureComposer("collab", 1024, 768);
  const mHome = await measureComposer("home-mobile", 390, 844);
  const mChat = await measureComposer("chat", 390, 844, "state=running");
  report.geometry.composer = { dHome1440, dHome1024, dCollab1024, mHome, mChat };
  check("composer", "desktop home has natural 100–106px height (no bottom dead space)", dHome1440.h >= 100 && dHome1440.h <= 106 && dHome1024.h >= 100 && dHome1024.h <= 106, { h1440: dHome1440.h, h1024: dHome1024.h });
  check("composer", "desktop geometry 24px radius, 16/12/12/16 padding, 16/26 input, 12 gap, 36 toolbar", dHome1440.radius === "24px" && dHome1440.padTop === "16px" && dHome1440.padRight === "12px" && dHome1440.padBottom === "12px" && dHome1440.padLeft === "16px" && dHome1440.taFont === "16px" && dHome1440.taLine === "26px" && dHome1440.gap === "12px" && dHome1440.toolsH === 36, dHome1440);
  check("composer", "desktop send/stop: 34px circle, 18px arrow, ≥36px hit area", dHome1440.circleW === "34px" && dHome1440.circleH === "34px" && dHome1440.arrowW === 18 && dHome1440.sendW >= 36 && dHome1440.sendH >= 36, dHome1440);
  check("composer", "collab 1024 composer keeps same natural geometry", dCollab1024.radius === "24px" && dCollab1024.toolsH === 36 && dCollab1024.sendW === 36, dCollab1024);
  check("composer", "mobile geometry 22px radius, 14/8 padding, 8 gap, 44 toolbar", mHome.radius === "22px" && mHome.padTop === "14px" && mHome.padBottom === "8px" && mHome.gap === "8px" && mHome.toolsH === 44 && mHome.taFont === "16px" && mHome.taLine === "26px", mHome);
  check("composer", "mobile send/stop: 36px circle, 18px arrow, 44px hit area", mHome.circleW === "36px" && mHome.circleH === "36px" && mHome.arrowW === 18 && mHome.sendW === 44 && mHome.sendH === 44, mHome);
  check("composer", "web search has no duplicated blue dot but keeps accessible label", (mHome.webDot === "none" || mHome.webDot === "absent") && /联网搜索已开启/.test(mHome.webLabel), { dot: mHome.webDot, label: mHome.webLabel });
  check("composer", "new-chat mobile hides bottom blank and chat running keeps draft mode", mHome.h <= 112 && mChat.h <= 120, { mHome: mHome.h, mChat: mChat.h });

  // Auto-grow check (desktop & mobile), no fixed height.
  const { ctx, page, errs } = await newPage({ width: 1440, height: 900 });
  await openV32(page, "home-desktop", "");
  const h1 = await page.locator(".composer").evaluate((el) => Math.round(el.getBoundingClientRect().height));
  await page.locator(".composer-input").fill("第一行\n第二行\n第三行");
  await page.waitForTimeout(80);
  const h2 = await page.locator(".composer").evaluate((el) => Math.round(el.getBoundingClientRect().height));
  check("composer", "desktop textarea grows naturally with multiline content", h2 > h1 + 20 && await page.locator(".composer").evaluate((el) => getComputedStyle(el).height !== "126px"), { h1, h2 });
  await page.locator(".composer-input").fill("hello");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  check("composer", "desktop Enter sends while Shift+Enter stays in input", await page.evaluate(() => document.querySelector(".composer-input").value === ""), "");
  await ctx.close();

  // Attachment tray keeps natural height and send/stop sizes stable
  const { ctx: c2, page: p2 } = await newPage({ width: 390, height: 844 });
  await openV32(p2, "home-mobile", "");
  const base = await p2.locator(".composer").evaluate((el) => Math.round(el.getBoundingClientRect().height));
  await p2.click('[data-action="attach"]');
  await p2.waitForTimeout(150);
  await p2.locator('[data-action="pick-attachment"]').first().click();
  await p2.waitForTimeout(150);
  const withAtt = await p2.locator(".composer").evaluate((el) => Math.round(el.getBoundingClientRect().height));
  const sendStill = await p2.locator(".comp-send").evaluate((el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
  check("composer", "attachment tray expands naturally without distorting send button", withAtt > base && sendStill.w === 44 && sendStill.h === 44, { base, withAtt, sendStill });
  await c2.close();
}

/* --- 7. Mobile workspace bottom clearance and file status deduplication --- */
{
  for (const [w, h] of [[320, 568], [390, 844]]) {
    for (const tab of ["files", "services"]) {
      const { ctx, page } = await newPage({ width: w, height: h });
      await openV32(page, "workspace", `tab=${tab}`);
      await page.evaluate(() => { const b = document.querySelector(".mws-body"); if (b) b.scrollTop = b.scrollHeight; });
      await page.waitForTimeout(100);
      const info = await page.evaluate(() => {
        const body = document.querySelector(".mws-body");
        const bar = document.querySelector(".mws-tabbar").getBoundingClientRect();
        const rows = [...body.querySelectorAll(".mws-file-row, .mws-service-row, .mws-link-row")].filter((e) => e.getBoundingClientRect().height > 0);
        const last = rows[rows.length - 1];
        const lr = last ? last.getBoundingClientRect() : null;
        return { barTop: Math.round(bar.top), lastBottom: lr ? Math.round(lr.bottom) : 0, clearance: lr ? Math.round(bar.top - lr.bottom) : null, atBottom: Math.abs(body.scrollHeight - body.clientHeight - body.scrollTop) < 2 };
      });
      check("workspace", `${w}px ${tab}: floating tab bar does not cover last row`, info.clearance !== null && info.clearance >= 0, info);
      await ctx.close();
    }
  }
  const dup = await evalOn("workspace", 390, 844, "tab=files", () => {
    const rows = [...document.querySelectorAll(".mws-file-row")].filter((r) => r.querySelector(".mws-file-status"));
    return rows.map((r) => ({ name: r.querySelector(".mws-file-name")?.textContent.trim(), meta: r.querySelector(".mws-file-meta")?.textContent.trim() || "", badge: r.querySelector(".mws-file-status")?.textContent.trim() }));
  });
  check("workspace", "file rows express added/modified status once (no duplicate text + letter)", dup.result.length > 0 && dup.result.every((r) => r.meta === "" && ["A", "M"].includes(r.badge)), dup.result);
}

/* --- 8. 1024 collaboration toolbar --- */
{
  const { result, errs } = await evalOn("collab", 1024, 768, "", () => {
    const head = document.querySelector(".ws-head");
    const hr = head.getBoundingClientRect();
    const active = document.querySelector(".file-tab.is-active .file-tab-name");
    const ar = active.getBoundingClientRect();
    const labels = [...document.querySelectorAll(".ws-tab-label")].filter((e) => e.getBoundingClientRect().width > 0).length;
    const tabs = [...document.querySelectorAll(".file-tab")].filter((e) => e.getBoundingClientRect().width > 0).length;
    return { headOverflow: head.scrollWidth > head.clientWidth + 1, headW: Math.round(hr.width), activeName: active.textContent, activeClipped: active.scrollWidth > active.clientWidth + 1, arrowClipped: ar.right > hr.right + 1, visibleTabLabels: labels, visibleFileTabs: tabs, activeW: Math.round(ar.width) };
  });
  report.geometry.collab1024 = result;
  check("collab-1024", "toolbar fits without overflow and current filename is fully visible", !result.headOverflow && !result.activeClipped && !result.arrowClipped && result.activeName === "LoginPage.tsx" && result.activeW >= 80 && errs.length === 0, result);
  check("collab-1024", "compact 1024 toolbar uses icon tabs and only active file tab", result.visibleTabLabels === 0 && result.visibleFileTabs === 1, result);
}

/* --- 9. Dialogs / sheets / alerts --- */
{
  const mSheet = await evalOn("settings", 390, 844, "state=appearance", () => {
    const s = document.querySelector(".bottom-sheet"); const r = s.getBoundingClientRect(); const cs = getComputedStyle(s);
    return { w: Math.round(r.width), bottom: Math.round(window.innerHeight - r.bottom), x: Math.round(r.left), borderRadius: cs.borderRadius, grabber: getComputedStyle(document.querySelector(".sheet-grabber")).display };
  });
  await new Promise((r) => setTimeout(r, 220));
  const dSheet = await evalOn("settings", 1024, 768, "state=edit-connection", () => {
    const s = document.querySelector(".bottom-sheet"); const r = s.getBoundingClientRect(); const cs = getComputedStyle(s);
    return { w: Math.round(r.width), centeredX: Math.abs((r.left + r.right) / 2 - window.innerWidth / 2) < 2, centeredY: Math.abs((r.top + r.bottom) / 2 - window.innerHeight / 2) < 2, borderRadius: cs.borderRadius, grabber: getComputedStyle(document.querySelector(".sheet-grabber")).display, maxW: cs.maxWidth };
  });
  const dAlert = await evalOn("ops", 1024, 768, "state=detail", () => {
    // open alert synchronously in page by clicking after render
    document.querySelector('[data-action="ops-stop"]').click();
    const s = document.querySelector(".alert-card"); if (!s) return null; const r = s.getBoundingClientRect(); const cs = getComputedStyle(s);
    return { w: Math.round(r.width), centeredX: Math.abs((r.left + r.right) / 2 - window.innerWidth / 2) < 2, centeredY: Math.abs((r.top + r.bottom) / 2 - window.innerHeight / 2) < 2, borderRadius: cs.borderRadius };
  });
  report.geometry.dialogs = { mSheet: mSheet.result, dSheet: dSheet.result, dAlert: dAlert.result };
  check("dialogs", "mobile sheet stays bottom-anchored with top radius and grabber", mSheet.result.w === 390 && mSheet.result.bottom === 0 && /26px 26px 0px 0px/.test(mSheet.result.borderRadius) && mSheet.result.grabber !== "none", mSheet.result);
  check("dialogs", "desktop sheet is compact, centered, 22px radius without grabber", dSheet.result.w === 440 && dSheet.result.centeredX && dSheet.result.centeredY && dSheet.result.borderRadius === "22px" && dSheet.result.grabber === "none", dSheet.result);
  check("dialogs", "desktop danger alert is compact and centered", dAlert.result && dAlert.result.w <= 380 && dAlert.result.centeredX && dAlert.result.centeredY && dAlert.result.borderRadius === "22px", dAlert.result);
}

/* --- 10. Touch targets & contrast --- */
{
  const touch = async (screen, params = "") => evalOn(screen, 390, 844, params, () => {
    const bad = [];
    for (const el of document.querySelectorAll(".manage-screen button, .manage-screen a, .composer button, .mws-tabbar button")) {
      if (!(el instanceof HTMLElement)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.width < 43.5 || r.height < 43.5) bad.push(`${el.tagName}.${String(el.className).split(" ")[0]} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return bad.slice(0, 10);
  });
  for (const [screen, params] of [["settings", ""], ["settings", "state=models"], ["automation", ""], ["automation", "state=detail"], ["ops", ""], ["ops", "state=detail"], ["home-mobile", ""], ["chat", "state=running"], ["workspace", "tab=files"]]) {
    const { result } = await touch(screen, params);
    check("touch", `${screen}${params ? " " + params : ""}: visible controls ≥ 44×44`, result.length === 0, result.join(", "));
  }

  // Contrast on representative management pages, light & dark.
  const contrastFn = () => {
    const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(",").map((x) => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    const bgOf = (el) => { let e = el; while (e) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.9) return c; e = e.parentElement; } return parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 }; };
    const sels = ".mg-primary-title-row h1, .set-title, .set-summary, .mg-list-text strong, .mg-list-text small, .mg-inline-warn, .mg-status, .mg-detail-head h1, .mg-detail-meta, .mg-group-label, .detail-info-row dt, .detail-info-row dd, .conn-status-text, .conn-warning";
    const out = [];
    for (const el of document.querySelectorAll(sels)) {
      const cs = getComputedStyle(el); if (cs.display === "none" || el.getBoundingClientRect().width === 0) continue;
      const fg = parse(cs.color); const bg = bgOf(el); if (!fg) continue;
      const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const need = large ? 3 : 4.5;
      if (ratio + 0.02 < need) out.push({ text: el.textContent.trim().slice(0, 24), ratio: +ratio.toFixed(2), need, color: cs.color });
    }
    return out;
  };
  for (const theme of ["light", "dark"]) {
    for (const [screen, params] of [["settings", ""], ["settings", "state=models"], ["automation", ""], ["automation", "state=detail"], ["ops", ""], ["ops", "state=detail"]]) {
      const { result } = await evalOn(screen, 390, 844, params, contrastFn, { theme });
      check("contrast", `${screen}${params ? " " + params : ""} (${theme}) text contrast`, result.length === 0, result);
    }
  }
}

/* --- 11. Management and overlay regression flows --- */
{
  // Settings: validation, add, replace secret, rename, delete; no plaintext secret retained.
  const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
  await openV32(page, "settings", "state=models");
  const beforeCount = await page.locator(".conn-row").count();
  await page.click('[data-action="open-add-model"]');
  await page.fill("#conn-alias", "a");
  await page.fill("#conn-secret", "sk-test-1234");
  await page.click('[data-action="save-new-connection"]');
  await page.waitForTimeout(80);
  const validation = await page.evaluate(() => ({ err: document.querySelector("#conn-alias-error")?.hidden === false, title: document.querySelector(".detail-title")?.textContent }));
  check("flows", "add-connection validates alias in place", validation.err && validation.title === "添加模型连接", validation);
  await page.fill("#conn-alias", "测试");
  await page.click('[data-action="save-new-connection"]');
  await page.waitForTimeout(180);
  const added = await page.evaluate(() => ({ title: document.querySelector(".detail-title")?.textContent, conn: document.querySelector(".conn-detail-title h2")?.textContent, sub: document.querySelector(".conn-detail-sub")?.textContent, leaked: document.body.innerText.includes("sk-test-1234") }));
  check("flows", "add-connection saves and shows only masked credential", added.conn === "DeepSeek · 测试" && /••••1234/.test(added.sub) && !added.leaked, added);
  await page.click('[data-action="open-replace-key"]');
  await page.waitForTimeout(140);
  await page.click('[data-action="save-replace-key"]');
  await page.waitForTimeout(80);
  const replaceErr = await page.evaluate(() => document.querySelector("#replace-secret-error")?.hidden === false);
  await page.fill("#replace-secret", "sk-new-9999");
  await page.click('[data-action="save-replace-key"]');
  await page.waitForTimeout(180);
  const replaced = await page.evaluate(() => ({ sub: document.querySelector(".conn-detail-sub")?.textContent, leaked: document.body.innerText.includes("sk-new-9999") }));
  check("flows", "replace credential validates, saves mask and clears plaintext", replaceErr && /••••9999/.test(replaced.sub) && !replaced.leaked, { replaceErr, ...replaced });
  await page.click('[data-action="open-edit-connection"]');
  await page.waitForTimeout(140);
  await page.fill("#edit-alias", "工作");
  await page.click('[data-action="save-edit-connection"]');
  await page.waitForTimeout(160);
  const renamed = await page.evaluate(() => document.querySelector(".conn-detail-title h2")?.textContent);
  check("flows", "rename connection updates detail heading", renamed === "DeepSeek · 工作", renamed);
  await page.click('[data-action="open-delete-connection"]');
  await page.waitForTimeout(140);
  await page.click('[data-action="confirm-delete-connection"]');
  await page.waitForTimeout(200);
  const afterDelete = await page.evaluate(() => ({ title: document.querySelector(".detail-title")?.textContent, count: document.querySelectorAll(".conn-row").length }));
  check("flows", "delete connection confirms and returns to list", afterDelete.title === "模型与凭据" && afterDelete.count === beforeCount + 1 - 1 + 1 - 1, { beforeCount, afterDelete });
  check("flows", "settings flows complete without page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();

  // Appearance: desktop primary page (sidebar) + mobile bottom sheet theme switch / Esc / focus restoration.
  const { ctx: c2, page: p2, errs: e2 } = await newPage({ width: 1440, height: 900 });
  await openV32(p2, "settings", "");
  await p2.click('[data-manage-key="appearance"]');
  await p2.waitForTimeout(180);
  const appearancePage = await p2.evaluate(() => {
    const h = document.querySelector(".manage-content .mg-page-title");
    const r = h?.getBoundingClientRect();
    return { sheet: Boolean(document.querySelector(".bottom-sheet")), title: h?.textContent.trim(), size: h ? getComputedStyle(h).fontSize : "", weight: h ? getComputedStyle(h).fontWeight : "", align: h ? getComputedStyle(h).textAlign : "", left: r ? Math.round(r.left) : 0, top: r ? Math.round(r.top) : 0, active: document.querySelector(".manage-side-item.is-active")?.dataset.manageKey };
  });
  await p2.click('[data-action="select-theme"][data-theme-pref="dark"]');
  await p2.waitForTimeout(120);
  const dark = await p2.evaluate(() => ({ dark: document.documentElement.dataset.theme === "dark", checked: document.querySelector('[data-theme-pref="dark"]')?.getAttribute("aria-checked") }));
  check("flows", "desktop appearance is a primary page that switches theme", !appearancePage.sheet && appearancePage.title === "外观" && appearancePage.size === "26px" && appearancePage.weight === "600" && appearancePage.align === "left" && appearancePage.active === "appearance" && dark.dark && dark.checked === "true" && e2.length === 0, { appearancePage, dark, e2 });
  await c2.close();

  const { ctx: c2m, page: p2m, errs: e2m } = await newPage({ width: 390, height: 844 });
  await openV32(p2m, "settings", "");
  await p2m.locator('[data-action="settings-row"][data-target="appearance"]').click();
  await p2m.waitForTimeout(180);
  const sheetOpen = await p2m.evaluate(() => ({ open: Boolean(document.querySelector(".bottom-sheet")), title: document.querySelector(".bottom-sheet h2")?.textContent }));
  await p2m.click('[data-action="select-theme"][data-theme-pref="dark"]');
  await p2m.waitForTimeout(120);
  const mDark = await p2m.evaluate(() => document.documentElement.dataset.theme === "dark");
  await p2m.locator('[data-action="settings-row"][data-target="appearance"]').click();
  await p2m.waitForTimeout(140);
  await p2m.keyboard.press("Escape");
  await p2m.waitForTimeout(100);
  const escFocus = await p2m.evaluate(() => ({ closed: !document.querySelector(".bottom-sheet"), focusKey: document.activeElement?.dataset?.focusKey || "" }));
  check("flows", "mobile appearance keeps bottom sheet, switches theme, Esc closes and restores focus", sheetOpen.open && sheetOpen.title === "外观" && mDark && escFocus.closed && escFocus.focusKey === "row-appearance" && e2m.length === 0, { sheetOpen, mDark, escFocus, e2m });
  await c2m.close();

  // Automation: create validation/save, run now, retry, edit.
  const { ctx: c3, page: p3, errs: e3 } = await newPage({ width: 390, height: 844 });
  await openV32(p3, "automation", "");
  await p3.click(".mg-add-btn");
  await p3.waitForTimeout(120);
  await p3.click('[data-action="auto-save"]');
  const formErr = await p3.evaluate(() => document.querySelector("#auto-form-error")?.hidden === false);
  await p3.fill("#auto-name", "发布前检查");
  await p3.fill("#auto-schedule", "每周五 18:00");
  await p3.fill("#auto-cmd", "pnpm check");
  await p3.click('[data-action="auto-save"]');
  await p3.waitForTimeout(180);
  const created = await p3.evaluate(() => ({ title: document.querySelector(".detail-title")?.textContent, h1: document.querySelector(".mg-detail-head h1")?.textContent }));
  await p3.click('[data-action="auto-run-now"]');
  await p3.waitForTimeout(820);
  const ran = await p3.evaluate(() => ({ text: document.querySelector(".mg-run-list")?.innerText || "", runDetail: document.querySelector("#auto-run-detail")?.innerText || "" }));
  check("flows", "automation create validates, saves and runs now", formErr && created.title === "任务详情" && created.h1 === "发布前检查" && /刚刚 · 成功/.test(ran.text) && /重新运行成功/.test(ran.runDetail), { formErr, created, ran: ran.text.slice(0, 80) });
  await p3.click('.mg-detail-content [data-action="auto-edit"]');
  await p3.waitForTimeout(120);
  await p3.fill("#auto-name", "发布前检查（已更新）");
  await p3.click('[data-action="auto-save"]');
  await p3.waitForTimeout(160);
  const editedName = await p3.locator(".mg-detail-head h1").innerText();
  await openV32(p3, "automation", "state=failed");
  await p3.click('[data-action="auto-run-now"]');
  await p3.waitForTimeout(820);
  const retried = await p3.locator(".mg-run-list").innerText();
  check("flows", "automation edit saves; failed run retries as new record", editedName === "发布前检查（已更新）" && /刚刚 · 成功/.test(retried), { editedName, retryTop: retried.slice(0, 80) });
  check("flows", "automation flows complete without page errors", e3.length === 0, e3.join(" | "));
  await c3.close();

  // Ops: stop/start/logs/restart confirmations.
  const { ctx: c4, page: p4, errs: e4 } = await newPage({ width: 390, height: 844 });
  await openV32(p4, "ops", "state=detail");
  await p4.click('[data-action="ops-stop"]');
  await p4.waitForTimeout(140);
  const stopDialog = await p4.locator(".alert-card").innerText();
  await p4.click('[data-action="confirm-ops-action"]');
  await p4.waitForTimeout(800);
  const stopped = await p4.evaluate(() => ({ meta: document.querySelector(".mg-detail-meta")?.innerText || "", start: Boolean(document.querySelector('[data-action="ops-start"]')) }));
  await p4.click('[data-action="ops-start"]');
  await p4.waitForTimeout(800);
  const started = await p4.evaluate(() => ({ meta: document.querySelector(".mg-detail-meta")?.innerText || "", restart: Boolean(document.querySelector('[data-action="ops-restart"]')) }));
  await p4.click('[data-action="ops-logs"]');
  await p4.waitForTimeout(120);
  const logs = await p4.evaluate(() => ({ title: document.querySelector(".detail-title")?.textContent, full: Boolean(document.querySelector("#ops-log-full")) }));
  await p4.click('[data-action="ops-follow"]');
  const follow = await p4.locator(".mg-follow-btn").innerText();
  await p4.click('[data-action="ops-detail"]');
  await p4.waitForTimeout(140);
  await p4.click('[data-action="ops-restart"]');
  await p4.waitForTimeout(140);
  const restartDialog = await p4.locator(".alert-card").innerText();
  await p4.click('[data-action="confirm-ops-action"]');
  await p4.waitForTimeout(800);
  const restarted = await p4.locator(".mg-detail-meta").innerText();
  check("flows", "ops stop/start/logs/follow/restart all work with confirmations", /停止正式应用/.test(stopDialog) && /已停止/.test(stopped.meta) && stopped.start && /运行中/.test(started.meta) && started.restart && logs.title === "日志" && logs.full && /已暂停/.test(follow) && /重启正式应用/.test(restartDialog) && /运行中/.test(restarted), { stopDialog: stopDialog.slice(0, 30), stopped, started, logs, follow, restarted });
  check("flows", "ops flows complete without page errors", e4.length === 0, e4.join(" | "));
  await c4.close();

  // Workspace secondary tabs smoke + terminal fullscreen.
  for (const [params, label] of [["tab=git", "git"], ["tab=terminal", "terminal"], ["tab=preview", "preview"], ["state=terminal-fullscreen", "terminal fullscreen"], ["state=diff", "diff"], ["state=preview-page", "preview page"]]) {
    const { ctx: cw, page: pw, errs: ew } = await newPage({ width: 390, height: 844 });
    await openV32(pw, "workspace", params);
    const ok = await pw.evaluate(() => Boolean(document.querySelector("#mws-body")) && !document.querySelector(".screen")?.classList.contains("is-missing"));
    check("flows", `workspace ${label} still renders`, ok && ew.length === 0, ew.join(" | "));
    await cw.close();
  }
}

/* ======================================================================
   V3.2.1 refinement checks (issues 1–15)
   ====================================================================== */

/* --- R1. Desktop management primary page titles --- */
{
  const desktopPages = [
    ["settings", "state=appearance", "外观"],
    ["settings", "state=models", "模型与凭据"],
    ["settings", "state=web", "联网搜索"],
    ["settings", "state=memory", "记忆与偏好"],
    ["automation", "", "自动化"],
    ["ops", "", "运维"],
    ["settings", "state=session", "当前登录"],
    ["settings", "state=about", "关于 Larness"],
  ];
  const metrics = [];
  for (const [screen, params, label] of desktopPages) {
    const { ctx, page, errs } = await newPage({ width: 1440, height: 900 });
    await openV32(page, screen, params);
    const m = await page.evaluate(() => {
      const head = document.querySelector(".mg-primary-title-row h1, .mg-page-head .mg-page-title");
      const back = [...document.querySelectorAll(".manage-content .mg-back")].find((el) => el.offsetParent);
      const content = document.querySelector(".mg-primary-body, .settings-groups, .mg-list-pane .mg-section");
      const list = document.querySelector(".manage-content .mg-list, .manage-content .settings-list, .manage-content .detail-list");
      const r = head?.getBoundingClientRect();
      const c = content?.getBoundingClientRect();
      const l = list?.getBoundingClientRect();
      const cs = head ? getComputedStyle(head) : null;
      return {
        title: head?.textContent.trim(), size: cs?.fontSize, weight: cs?.fontWeight, align: cs?.textAlign,
        left: r ? Math.round(r.left) : 0, top: r ? Math.round(r.top) : 0,
        contentTop: c ? Math.round(c.top) : 0, contentLeft: l ? Math.round(l.left) : 0,
        backVisible: Boolean(back), errs: [],
      };
    });
    await ctx.close();
    metrics.push({ label, ...m, errs });
  }
  report.geometry.desktopTitles = metrics;
  check("v321-title", "desktop primary pages (8) use unified left-aligned 26px/600 title", metrics.every((m) => m.size === "26px" && m.weight === "600" && m.align === "left"), metrics.map((m) => `${m.label}:${m.size}/${m.weight}/${m.align}`).join(", "));
  check("v321-title", "desktop primary titles share x/y, content start and no redundant back button", new Set(metrics.map((m) => `${m.left},${m.top},${m.contentTop}`)).size === 1 && new Set(metrics.map((m) => m.contentLeft)).size === 1 && metrics.every((m) => !m.backVisible), metrics.map((m) => `${m.label}:${m.left},${m.top},${m.contentTop},${m.contentLeft},back=${m.backVisible}`).join(" | "));
  check("v321-title", "desktop primary titles render without errors", metrics.every((m) => m.errs.length === 0), metrics.map((m) => m.errs.join("|")).join(" | "));

  // True next-level detail keeps back button on desktop.
  const detail = await evalOn("settings", 1440, 900, "state=connection", () => {
    const back = [...document.querySelectorAll(".mg-detail-page-head .mg-back")].find((el) => el.offsetParent);
    const h = document.querySelector(".mg-detail-page-head .mg-page-title");
    return { back: back?.textContent.trim(), title: h?.textContent.trim(), size: h ? getComputedStyle(h).fontSize : "" };
  });
  check("v321-title", "desktop true detail (connection) keeps back button", detail.result.back === "模型与凭据" && detail.result.title === "连接详情", detail.result);

  // Mobile keeps independent 32px primary titles and centered secondary navigation; tablet stays non-sidebar layout.
  const mobileCheck = await evalOn("settings", 390, 844, "state=models", () => {
    const h = document.querySelector(".mg-page-title");
    const back = [...document.querySelectorAll(".mg-back")].find((el) => el.offsetParent);
    return { size: getComputedStyle(h).fontSize, align: getComputedStyle(h).textAlign, backVisible: Boolean(back), backText: back?.textContent.trim() };
  });
  check("v321-title", "mobile settings subpage keeps compact centered nav and back to settings", mobileCheck.result.size === "17px" && mobileCheck.result.align === "center" && mobileCheck.result.backVisible && mobileCheck.result.backText === "设置", mobileCheck.result);
  const tablet = await evalOn("settings", 768, 1024, "state=models", () => {
    const h = document.querySelector(".mg-page-title");
    const back = [...document.querySelectorAll(".mg-back")].find((el) => el.offsetParent);
    return { size: getComputedStyle(h).fontSize, backVisible: Boolean(back), sidebar: Boolean(document.querySelector(".manage-side")?.offsetParent) };
  });
  check("v321-title", "768px tablet keeps mobile navigation (no sidebar, back visible)", tablet.result.size === "17px" && tablet.result.backVisible && !tablet.result.sidebar, tablet.result);
}

/* --- R2/R3. Desktop master-detail selected state --- */
{
  const readSel = () => {
    const row = document.querySelector(".mg-workspace .mg-list-pane .mg-list-row.is-selected");
    const detail = document.querySelector(".mg-detail-pane .mg-detail-head h1");
    const list = document.querySelector(".mg-list-pane .mg-list");
    if (!row) return null;
    const cs = getComputedStyle(row);
    const rr = row.getBoundingClientRect(), lr = list.getBoundingClientRect();
    const main = row.querySelector(".mg-list-main");
    const strong = row.querySelector(".mg-list-text strong");
    return {
      text: strong?.textContent.trim(), detail: detail?.textContent.trim(), bg: cs.backgroundColor, borderLeft: cs.borderLeftWidth, shadow: cs.boxShadow,
      radius: getComputedStyle(list).borderRadius, rightGap: Math.round(lr.right - rr.right), aria: main?.getAttribute("aria-current"),
      strongColor: strong ? getComputedStyle(strong).color : "", count: document.querySelectorAll(".mg-workspace .mg-list-pane .mg-list-row.is-selected").length,
    };
  };
  for (const [screen, secondLabel, clickIndex] of [["automation", "每日依赖健康检查", 0], ["ops", "site-docs", 1]]) {
    const { ctx, page, errs } = await newPage({ width: 1440, height: 900 });
    await openV32(page, screen, "");
    const initial = await page.evaluate(readSel);
    await page.locator(".mg-workspace .mg-list-pane .mg-list-main").nth(clickIndex).click();
    await page.waitForTimeout(120);
    const afterClick = await page.evaluate(readSel);
    // Hover selected row keeps selected background; non-selected hover uses hover token.
    await page.locator(".mg-workspace .mg-list-pane .mg-list-row.is-selected").hover();
    await page.waitForTimeout(80);
    const hoverSelectedBg = await page.evaluate(() => {
      const row = document.querySelector(".mg-workspace .mg-list-pane .mg-list-row.is-selected");
      return row ? getComputedStyle(row).backgroundColor : "";
    });
    const firstRow = page.locator(".mg-workspace .mg-list-pane .mg-list-row:not(.is-selected)").first();
    await firstRow.hover();
    await page.waitForTimeout(60);
    const hoverOtherBg = await firstRow.evaluate((el) => getComputedStyle(el).backgroundColor);
    const dark = await page.evaluate(readSel);
    report.geometry[`selected-${screen}`] = { initial, afterClick, hoverSelectedBg, hoverOtherBg };
    const isAutomation = screen === "automation";
    check("v321-master-detail", `${screen}: default selected row matches right detail with sidebar selected token`, initial && initial.count === 1 && initial.text === initial.detail && initial.aria === "true" && (initial.bg === "rgb(229, 236, 252)" || initial.bg === "rgb(34, 48, 76)") && initial.borderLeft === "0px" && initial.shadow === "none" && initial.radius === "18px" && initial.rightGap === 0, initial);
    check("v321-master-detail", `${screen}: clicking list item updates selection and right detail`, afterClick && afterClick.count === 1 && afterClick.text === afterClick.detail && (isAutomation ? afterClick.text === secondLabel : afterClick.text === secondLabel) && afterClick.aria === "true" && afterClick.strongColor === initial.strongColor, afterClick);
    check("v321-master-detail", `${screen}: hover and selected states stay independent`, hoverSelectedBg === initial.bg && hoverOtherBg !== initial.bg && errs.length === 0, { hoverSelectedBg, hoverOtherBg, errs });
    if (isAutomation) {
      // Run record selection stays in sync (at 1440 split width the run list is inside detail).
      await page.locator(".mg-run-list .mg-list-main").first().click();
      await page.waitForTimeout(140);
      const runSel = await page.evaluate(() => {
        const row = document.querySelector(".mg-run-list .mg-list-row.is-selected");
        const detail = document.querySelector("#auto-run-detail");
        return { rowRun: row?.querySelector(".mg-list-main")?.dataset.run, detailRun: detail?.dataset.runId, aria: row?.querySelector(".mg-list-main")?.getAttribute("aria-current"), bg: row ? getComputedStyle(row).backgroundColor : "" };
      });
      await page.locator(".mg-run-list .mg-list-main").nth(1).click();
      await page.waitForTimeout(140);
      const runSel2 = await page.evaluate(() => {
        const row = document.querySelector(".mg-run-list .mg-list-row.is-selected");
        const detail = document.querySelector("#auto-run-detail");
        return { rowRun: row?.querySelector(".mg-list-main")?.dataset.run, detailRun: detail?.dataset.runId, count: document.querySelectorAll(".mg-run-list .mg-list-row.is-selected").length };
      });
      check("v321-master-detail", "automation: selecting run records syncs highlight and detail", runSel.rowRun && runSel.rowRun === runSel.detailRun && runSel.aria === "true" && runSel.bg === "rgb(229, 236, 252)" && runSel2.rowRun === runSel2.detailRun && runSel2.count === 1, { runSel, runSel2 });
      // Toggling active task keeps current selection and detail.
      await page.locator(".mg-workspace .mg-list-pane .mg-list-row.is-selected [role=switch]").click();
      await page.waitForTimeout(140);
      const afterRefresh = await page.evaluate(readSel);
      check("v321-master-detail", "automation: refreshing task data keeps current selection", afterRefresh && afterRefresh.count === 1 && afterRefresh.text === afterRefresh.detail, afterRefresh);
    }
    if (!isAutomation) {
      await page.locator(".mg-detail-pane [data-action=ops-stop]").click().catch(() => {});
      if (await page.locator(".alert-card").count()) {
        await page.locator(".alert-card [data-action=close-overlay]").click();
        await page.waitForTimeout(80);
      }
      const afterRefresh = await page.evaluate(readSel);
      check("v321-master-detail", "ops: refreshing detail keeps current selection", afterRefresh && afterRefresh.count === 1 && afterRefresh.text === afterRefresh.detail, afterRefresh);
    }
    await ctx.close();
  }
  // Dark theme selected token
  const darkSel = await evalOn("automation", 1440, 900, "theme=dark", () => {
    const row = document.querySelector(".mg-list-row.is-selected");
    return { bg: row ? getComputedStyle(row).backgroundColor : "", text: row?.querySelector(".mg-list-text strong")?.textContent.trim(), detail: document.querySelector(".mg-detail-head h1")?.textContent.trim() };
  }, { theme: "dark" });
  check("v321-master-detail", "dark theme reuses dark selected token and keeps text readable", darkSel.result.bg === "rgb(34, 48, 76)" && darkSel.result.text === darkSel.result.detail, darkSel.result);
}

/* --- R4. Mobile switch right clearance and other settings switches --- */
{
  for (const w of [320, 375, 390, 430]) {
    const { ctx, page, errs } = await newPage({ width: w, height: w === 320 ? 568 : 844 });
    await openV32(page, "automation", "");
    const info = await page.evaluate(() => {
      const group = document.querySelector(".mg-list-pane .mg-list").getBoundingClientRect();
      const rows = [...document.querySelectorAll(".mg-list-pane .mg-list-row")];
      return rows.map((row) => {
        const sw = row.querySelector(".switch").getBoundingClientRect();
        const btn = row.querySelector(".mg-switch-btn").getBoundingClientRect();
        const main = row.querySelector(".mg-list-main").getBoundingClientRect();
        const arrow = row.querySelector(".chev-static").getBoundingClientRect();
        const text = row.querySelector(".mg-list-text").getBoundingClientRect();
        return { right: group.right - sw.right, axis: Math.round(sw.left), hitH: Math.round(btn.height), hitW: Math.round(btn.width), arrowGap: sw.left - arrow.right, overlap: main.right > btn.left + 1, textW: Math.round(text.width), overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
      });
    });
    report.geometry[`switch-${w}`] = info;
    const rights = info.map((r) => r.right);
    check("v321-switch", `${w}px: switch visible right clearance 12–16px and one vertical axis`, info.length === 3 && rights.every((v) => v >= 12 && v <= 16) && new Set(info.map((r) => r.axis)).size === 1, info);
    check("v321-switch", `${w}px: 44px touch height, independent hit areas, arrow gap and no overflow`, info.every((r) => r.hitH >= 44 && r.hitW >= 44 && !r.overlap && r.arrowGap >= 8 && r.textW >= 120 && !r.overflow) && errs.length === 0, { info, errs });
    if (w === 320) {
      // Long name / warning wraps naturally without horizontal overflow.
      const wrap = await page.evaluate(() => {
        const row = document.querySelector(".mg-list-pane .mg-list-row");
        const strong = row.querySelector(".mg-list-text strong");
        strong.textContent = "每日依赖健康检查与安全更新巡检以及文档链接验证的超长自动化任务名称";
        const small = row.querySelector(".mg-list-text small");
        small.textContent = "每天 09:00 · 上次运行失败：依赖审计发现多个高危漏洞与不可用更新";
        const r = row.getBoundingClientRect();
        const text = row.querySelector(".mg-list-text");
        return { rowH: Math.round(r.height), textOverflow: text.scrollWidth > text.clientWidth + 1, docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, strongH: Math.round(strong.getBoundingClientRect().height), smallH: Math.round(small.getBoundingClientRect().height) };
      });
      check("v321-switch", "320px: long task name and failure note wrap naturally", wrap.rowH > 80 && !wrap.textOverflow && !wrap.docOverflow && wrap.strongH > 22 && wrap.smallH > 18, wrap);
    }
    await ctx.close();
  }
  // Other settings switches share the same right clearance (12–16px from grouped container / field edge).
  const otherSwitches = {};
  {
    const { ctx, page } = await newPage({ width: 390, height: 844 });
    await openV32(page, "settings", "state=connection&connection=deepseek-team");
    otherSwitches.connModel = await page.evaluate(() => {
      const list = document.querySelector(".conn-model-list").getBoundingClientRect();
      const sw = document.querySelector(".conn-model .switch").getBoundingClientRect();
      return Math.round(list.right - sw.right);
    });
    await openV32(page, "settings", "state=web");
    otherSwitches.web = await page.evaluate(() => {
      const list = document.querySelector(".detail-list").getBoundingClientRect();
      const sw = document.querySelector(".detail-switch-row .switch").getBoundingClientRect();
      return Math.round(list.right - sw.right);
    });
    await openV32(page, "automation", "state=create");
    otherSwitches.form = await page.evaluate(() => {
      const field = document.querySelector(".mg-switch-field").getBoundingClientRect();
      const sw = document.querySelector(".mg-switch-field .switch").getBoundingClientRect();
      return Math.round(field.right - sw.right);
    });
    await ctx.close();
  }
  report.geometry.otherSwitches = otherSwitches;
  check("v321-switch", "other settings switches keep 12–16px right clearance", Object.values(otherSwitches).every((v) => v >= 12 && v <= 16), otherSwitches);
}

/* --- R5. Automation detail single edit entry & simplified task management --- */
{
  for (const [w, h] of [[390, 844], [1440, 900], [1024, 768]]) {
    const { ctx, page, errs } = await newPage({ width: w, height: h });
    await openV32(page, "automation", "state=detail&task=dep-health");
    const info = await page.evaluate(() => {
      const visibleEdits = [...document.querySelectorAll(".mg-detail-content [data-action='auto-edit']")].filter((el) => el.offsetParent);
      const mgmt = [...document.querySelectorAll(".mg-detail-content .mg-section")].find((s) => s.querySelector(".mg-group-label")?.textContent.trim() === "任务管理");
      const rows = mgmt ? [...mgmt.querySelectorAll(".mg-action-row")].map((r) => r.textContent.replace(/\s+/g, " ").trim()) : [];
      return { edits: visibleEdits.length, editTexts: visibleEdits.map((e) => e.textContent.trim()), mgmtRows: rows, groups: [...document.querySelectorAll(".mg-detail-content .mg-group-label")].map((x) => x.textContent.trim()) };
    });
    check("v321-automation-detail", `${w}px: only one visible edit entry and task management keeps pause/enable`, info.edits === 1 && info.mgmtRows.length === 1 && /暂停任务/.test(info.mgmtRows[0]) && !/编辑任务/.test(info.mgmtRows.join(" ")) && ["任务信息", "执行计划", "最近运行", "任务管理"].every((g) => info.groups.includes(g)) && errs.length === 0, info);
    await ctx.close();
  }
}

/* --- R6. Ops detail dedupe status & effective stopped/error info --- */
{
  const { ctx, page, errs } = await newPage({ width: 1440, height: 900 });
  await openV32(page, "ops", "state=detail&app=larness-web");
  const initial = await page.evaluate(() => {
    const text = document.querySelector(".mg-detail-content").innerText;
    const rows = [...document.querySelectorAll(".mg-detail-content .detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " "));
    const groupLabels = [...document.querySelectorAll(".mg-detail-content .mg-group-label")].map((e) => e.textContent.trim());
    return { hasDup: /运行状态/.test(text), groupLabels, rows, hasMetaStatus: Boolean(document.querySelector(".mg-detail-meta .mg-status")), logs: Boolean(document.querySelector("#ops-log-preview")), actions: Boolean(document.querySelector('[data-action="ops-stop"]')) };
  });
  check("v321-ops-detail", "ops detail removes duplicate status row and renames group to 应用信息", !initial.hasDup && initial.groupLabels.includes("应用信息") && initial.hasMetaStatus && initial.logs && initial.actions && initial.rows.some((r) => r.startsWith("PID")) && initial.rows.some((r) => r.startsWith("端口")) && initial.rows.some((r) => r.startsWith("已运行")) && initial.rows.some((r) => r.startsWith("重启次数")) && initial.rows.some((r) => r.startsWith("启动命令")), initial);
  await page.click('[data-action="ops-stop"]');
  await page.waitForTimeout(100);
  await page.click('[data-action="confirm-ops-action"]');
  await page.waitForTimeout(800);
  const stopped = await page.evaluate(() => ({ meta: document.querySelector(".mg-detail-meta")?.innerText.replace(/\s+/g, " "), rows: [...document.querySelectorAll(".mg-detail-content .detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " ")), text: document.querySelector(".mg-detail-content").innerText }));
  check("v321-ops-detail", "stopped app hides misleading runtime data", /已停止/.test(stopped.meta) && stopped.rows.includes("PID —") && stopped.rows.includes("已运行 —") && stopped.rows.includes("内存 —") && stopped.rows.includes("CPU —") && !/148 MB|1\.2%/.test(stopped.text), stopped);
  await page.click('[data-action="ops-start"]');
  await page.waitForTimeout(800);
  const started = await page.evaluate(() => ({ rows: [...document.querySelectorAll(".mg-detail-content .detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " ")), rowsErr: document.querySelectorAll(".mg-error-banner").length }));
  check("v321-ops-detail", "restarted app shows effective runtime data again", started.rows.some((r) => /^PID \d+/.test(r)) && started.rows.some((r) => /^内存 \d+ MB/.test(r)) && started.rows.some((r) => /^CPU [\d.]+%/.test(r)) && started.rowsErr === 0, started);
  await openV32(page, "ops", "state=detail&app=media-worker");
  const errored = await page.evaluate(() => ({ rows: [...document.querySelectorAll(".mg-detail-content .detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " ")), banner: document.querySelector(".mg-error-banner")?.innerText.replace(/\s+/g, " "), text: document.querySelector(".mg-detail-content").innerText, errs: [] }));
  check("v321-ops-detail", "errored app shows effective info and one clear reason", errored.rows.includes("PID —") && errored.rows.includes("已运行 —") && errored.rows.includes("CPU —") && /异常退出/.test(errored.banner || "") && !/运行中/.test(errored.text) && errs.length === 0, { errored, errs });
  await ctx.close();
}

/* --- R7. Model connection abnormal status dedupe --- */
{
  const { result, errs } = await evalOn("settings", 390, 844, "state=models", () => {
    const rows = [...document.querySelectorAll(".conn-row")].map((row) => {
      const warn = row.querySelector(".conn-warning");
      const ic = warn?.querySelector(".ic");
      return { name: row.querySelector(".conn-name")?.textContent.trim(), warn: warn?.textContent.trim() || "", warnColor: warn ? getComputedStyle(warn).color : "", iconColor: ic ? getComputedStyle(ic).color : "", dangerClass: warn?.classList.contains("is-danger") || false, rightStatusDots: row.querySelectorAll(".conn-status-text .status-dot, .conn-main ~ .status-dot").length, anyDot: row.querySelectorAll(".status-dot").length, statusText: row.querySelector(".conn-status-text")?.textContent.trim() || "", chevron: Boolean(row.querySelector(".set-chev")) };
    });
    const detail = (() => { return null; })();
    return { rows, chevAll: rows.every((r) => r.chevron) };
  });
  report.geometry.connections = result;
  const normal = result.rows.find((r) => r.name.includes("个人"));
  const quota = result.rows.find((r) => r.name.includes("团队"));
  const error = result.rows.find((r) => r.name.includes("备用"));
  check("v321-connections", "normal connection uses low-interference status text/dot", normal && normal.statusText.includes("连接正常") && normal.anyDot === 1 && !normal.warn, normal);
  check("v321-connections", "quota connection uses orange warning icon + reason without duplicate right dot", quota && /额度/.test(quota.warn) && !quota.dangerClass && quota.warnColor === "rgb(138, 90, 18)" && quota.iconColor === "rgb(138, 90, 18)" && quota.anyDot === 0 && quota.chevron, quota);
  check("v321-connections", "failed connection uses red error icon + reason without duplicate right dot", error && /连接失败|凭据/.test(error.warn) && error.dangerClass && error.warnColor === "rgb(180, 35, 40)" && error.iconColor === "rgb(180, 35, 40)" && error.anyDot === 0 && error.chevron, error);
  check("v321-connections", "model list renders without errors and all rows keep chevron", result.chevAll && errs.length === 0, errs);
  const detail = await evalOn("settings", 390, 844, "state=connection&connection=openai-backup", () => {
    const head = document.querySelector(".conn-detail-head");
    return { dots: head.querySelectorAll(".status-dot").length, status: head.querySelector(".conn-status-text")?.textContent.trim(), banner: document.querySelector(".mg-error-banner")?.innerText.replace(/\s+/g, " ") };
  });
  check("v321-connections", "connection detail abnormal header does not duplicate colored status dot", detail.result.dots === 0 && detail.result.status === "连接失败" && /凭据|连接失败/.test(detail.result.banner), detail.result);
}

/* --- R8/R9/R10. Automation execution plan & pause/resume state sync --- */
{
  const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
  await openV32(page, "automation", "state=detail&task=dep-health");
  await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
  await page.waitForTimeout(100);
  await page.fill("#auto-schedule", "每天 18:00");
  await page.click('[data-action="auto-save"]');
  await page.waitForTimeout(160);
  const edited = await page.evaluate(() => {
    const task = window.__LARNESS_V31__.state.automation;
    const rows = [...document.querySelectorAll(".detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " "));
    return { rows, meta: document.querySelector(".mg-detail-meta")?.innerText.replace(/\s+/g, " "), schedule: rows.find((r) => r.startsWith("计划")), next: rows.find((r) => r.startsWith("下次运行")), stateNext: window.__LARNESS_V31__.data.management.automations.find((t) => t.id === "dep-health")?.nextRun };
  });
  check("v321-schedule", "editing execution time recalculates next run from schedule (not task ID)", edited.schedule === "计划 每天 18:00" && /18:00/.test(edited.next) && !/09:00/.test(edited.next) && /18:00/.test(edited.meta) && /18:00/.test(edited.stateNext || ""), edited);
  // list and detail share the updated task
  await page.locator(".mg-compact-nav .mg-back").click();
  await page.waitForTimeout(160);
  const listMeta = await page.locator(".mg-list-pane .mg-list-row").first().innerText();
  check("v321-schedule", "list shares updated schedule/state data", /每天 18:00/.test(listMeta) && !/09:00/.test(listMeta), listMeta);
  // complex schedule -> recalculating, never stale
  await page.locator(".mg-list-pane .mg-list-main").first().click();
  await page.waitForTimeout(120);
  await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
  await page.waitForTimeout(100);
  await page.fill("#auto-schedule", "每月 1 日 09:00");
  await page.click('[data-action="auto-save"]');
  await page.waitForTimeout(160);
  const complex = await page.evaluate(() => ({ rows: [...document.querySelectorAll(".detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " ")), meta: document.querySelector(".mg-detail-meta")?.innerText.replace(/\s+/g, " ") }));
  check("v321-schedule", "complex schedule shows 待重新计算 instead of stale time", complex.rows.includes("下次运行 待重新计算") && !/18:00/.test(complex.rows.find((r) => r.startsWith("下次运行")) || ""), complex);
  // Pause -> no invalid next run; plan/history preserved
  await page.locator(".mg-detail-content [data-action='auto-toggle']").click();
  await page.waitForTimeout(140);
  const paused = await page.evaluate(() => ({ meta: document.querySelector(".mg-detail-meta")?.innerText.replace(/\s+/g, " "), rows: [...document.querySelectorAll(".detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " ")), text: document.querySelector(".manage-content").innerText, runs: document.querySelectorAll(".mg-run-list .mg-list-row").length, next: window.__LARNESS_V31__.data.management.automations.find((t) => t.id === "dep-health")?.nextRun }));
  check("v321-schedule", "paused task shows 已暂停, preserves plan/history and hides wrong next run", /已暂停/.test(paused.meta) && paused.rows.includes("计划 每月 1 日 09:00") && paused.rows.includes("状态 已暂停") && (paused.rows.includes("下次运行 暂停期间不执行") || !paused.rows.some((r) => r.startsWith("下次运行"))) && !/下次运行 已暂停/.test(paused.text) && !/下次运行 已暂停/.test(paused.meta) && paused.runs >= 2 && paused.next == null, paused);
  // Resume -> regenerate valid next run from preserved schedule
  await page.locator(".mg-detail-content [data-action='auto-toggle']").click();
  await page.waitForTimeout(140);
  const resumed = await page.evaluate(() => ({ meta: document.querySelector(".mg-detail-meta")?.innerText.replace(/\s+/g, " "), rows: [...document.querySelectorAll(".detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " ")), next: window.__LARNESS_V31__.data.management.automations.find((t) => t.id === "dep-health")?.nextRun }));
  check("v321-schedule", "resuming regenerates a valid next run from the preserved plan", /已启用/.test(resumed.meta) && resumed.rows.includes("计划 每月 1 日 09:00") && resumed.rows.includes("状态 已启用") && resumed.rows.some((r) => /下次运行 (今天|明天|周.|待重新计算)/.test(r)) && resumed.next && resumed.next !== "已暂停", resumed);
  // Simple plan pause/resume too, and list toggle keeps data consistent.
  await openV32(page, "automation", "state=list");
  const rowBefore = await page.locator(".mg-list-pane .mg-list-row").nth(1).innerText();
  await page.locator(".mg-list-pane .mg-list-row").nth(1).locator('[role=switch]').click();
  await page.waitForTimeout(120);
  const listPaused = await page.evaluate(() => ({ row: document.querySelectorAll(".mg-list-pane .mg-list-row")[1]?.innerText.replace(/\s+/g, " "), checked: document.querySelectorAll(".mg-list-pane .mg-list-row")[1]?.querySelector('[role=switch]')?.getAttribute("aria-checked"), task: window.__LARNESS_V31__.data.management.automations.find((t) => t.id === "nightly-test") }));
  await page.locator(".mg-list-pane .mg-list-row").nth(1).locator('[role=switch]').click();
  await page.waitForTimeout(120);
  const listResumed = await page.evaluate(() => ({ row: document.querySelectorAll(".mg-list-pane .mg-list-row")[1]?.innerText.replace(/\s+/g, " "), checked: document.querySelectorAll(".mg-list-pane .mg-list-row")[1]?.querySelector('[role=switch]')?.getAttribute("aria-checked"), next: window.__LARNESS_V31__.data.management.automations.find((t) => t.id === "nightly-test")?.nextRun }));
  check("v321-schedule", "list toggle pause/resume keeps shared data and regenerated next run", /工作日 23:30 · 已暂停/.test(rowBefore) === false && /已暂停/.test(listPaused.row) && listPaused.checked === "false" && listPaused.task?.enabled === false && listPaused.task?.nextRun == null && listResumed.checked === "true" && /23:30/.test(listResumed.row) && !/已暂停/.test(listResumed.row) && listResumed.next && listResumed.next !== "已暂停", { rowBefore, listPaused: { row: listPaused.row, checked: listPaused.checked, enabled: listPaused.task?.enabled, nextRun: listPaused.task?.nextRun }, listResumed });
  check("v321-schedule", "automation schedule flows complete without page errors", errs.length === 0, errs);
  await ctx.close();
}

/* --- R11/R12/R13/R14/R15. Navigation sources, multi-level history, chat phase, context restore, secrets --- */
{
  // 11a. New conversation -> settings -> returns original new conversation with draft.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "home-mobile", "");
    await page.fill(".composer-input", "新会话里尚未发送的草稿");
    await page.click('[data-action="open-drawer"]');
    await page.waitForTimeout(80);
    await page.click('[data-action="drawer-settings"]');
    await page.waitForTimeout(120);
    const inSettings = await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, back: document.querySelector(".mg-primary-back-row .mg-back")?.textContent.trim(), href: document.querySelector(".mg-primary-back-row .mg-back")?.getAttribute("href") }));
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    const backHome = await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, draft: document.querySelector(".composer-input")?.value, dom: document.querySelector("#screen-home-mobile") !== null }));
    check("v321-nav", "new conversation -> settings returns to original new conversation with draft", inSettings.screen === "settings" && inSettings.back === "工作空间" && /screen=home-mobile/.test(inSettings.href) && backHome.screen === "home-mobile" && backHome.dom && backHome.draft === "新会话里尚未发送的草稿" && errs.length === 0, { inSettings, backHome, errs });
    await ctx.close();
  }
  // 11b. Chat -> settings / automation / ops returns to original conversation; settings -> automation/ops returns settings.
  for (const target of ["settings", "automation", "ops"]) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "chat", "state=question");
    await page.fill(".composer-input", `去 ${target} 前的草稿`);
    await page.click('[data-action="open-drawer"]');
    await page.waitForTimeout(80);
    if (target === "settings") await page.click('[data-action="drawer-settings"]');
    else await page.click(`[data-action="drawer-${target}"]`);
    await page.waitForTimeout(140);
    const entered = await page.evaluate((t) => ({ screen: window.__LARNESS_V31__.state.screen, back: document.querySelector(".mg-primary-back-row .mg-back")?.textContent.trim(), href: document.querySelector(".mg-primary-back-row .mg-back")?.getAttribute("href"), t }), target);
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    const returned = await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, phase: window.__LARNESS_V31__.state.chat.phase, status: document.querySelector(".topbar-status")?.textContent || "", draft: document.querySelector(".composer-input")?.value || "", question: Boolean(document.querySelector("#question-block")) }));
    check("v321-nav", `chat -> ${target} returns to original chat with phase/draft`, entered.screen === target && entered.back === "对话" && /screen=chat/.test(entered.href) && returned.screen === "chat" && returned.phase === "question" && /等待回答/.test(returned.status) && returned.question && returned.draft === `去 ${target} 前的草稿` && errs.length === 0, { entered, returned, errs });
    await ctx.close();
  }
  // 11c. Settings -> automation / ops returns settings; workspace services -> ops returns original service page.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "settings", "");
    await page.click('[data-action="open-manage-link"][data-screen="automation"]');
    await page.waitForTimeout(120);
    const autoBack = await page.evaluate(() => ({ back: document.querySelector(".mg-primary-back-row .mg-back")?.textContent.trim(), href: document.querySelector(".mg-primary-back-row .mg-back")?.getAttribute("href") }));
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(140);
    const backSettings = await page.evaluate(() => ({ title: document.querySelector(".mg-primary-title-row h1")?.textContent.trim(), screen: window.__LARNESS_V31__.state.screen }));
    await page.click('[data-action="open-manage-link"][data-screen="ops"]');
    await page.waitForTimeout(120);
    const opsBack = await page.evaluate(() => ({ back: document.querySelector(".mg-primary-back-row .mg-back")?.textContent.trim(), href: document.querySelector(".mg-primary-back-row .mg-back")?.getAttribute("href") }));
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(140);
    const backSettings2 = await page.evaluate(() => ({ title: document.querySelector(".mg-primary-title-row h1")?.textContent.trim(), screen: window.__LARNESS_V31__.state.screen }));
    check("v321-nav", "settings -> automation / ops returns to settings", autoBack.back === "设置" && /screen=settings/.test(autoBack.href) && backSettings.title === "设置" && opsBack.back === "设置" && /screen=settings/.test(opsBack.href) && backSettings2.title === "设置" && errs.length === 0, { autoBack, backSettings, opsBack, backSettings2, errs });
    await ctx.close();
  }
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "workspace", "tab=services");
    const before = await page.evaluate(() => ({ tab: window.__LARNESS_V31__.state.workspace.tab, sub: window.__LARNESS_V31__.state.workspace.sub, service: window.__LARNESS_V31__.state.workspace.serviceId }));
    await page.locator('[data-action="open-ops-from-ws"]').first().click();
    await page.waitForTimeout(140);
    const inOps = await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, back: document.querySelector(".mg-primary-back-row .mg-back")?.textContent.trim(), href: document.querySelector(".mg-primary-back-row .mg-back")?.getAttribute("href") }));
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    const returned = await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, tab: window.__LARNESS_V31__.state.workspace.tab, sub: window.__LARNESS_V31__.state.workspace.sub, service: window.__LARNESS_V31__.state.workspace.serviceId, hasServices: Boolean(document.querySelector(".mws-services")) }));
    check("v321-nav", "workspace services -> ops returns original service page", before.tab === "services" && inOps.screen === "ops" && inOps.back === "工作空间" && /screen=workspace/.test(inOps.href) && returned.screen === "workspace" && returned.tab === "services" && returned.service === before.service && returned.hasServices && errs.length === 0, { before, inOps, returned, errs });
    await ctx.close();
  }
  // 11d. Model list -> connection detail returns model list.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "settings", "state=models");
    await page.locator('.conn-row[data-id="deepseek-personal"]').click();
    await page.waitForTimeout(120);
    const title = await page.locator(".mg-page-title").innerText();
    const backText = await page.locator(".mg-detail-page-head .mg-back").innerText();
    await page.locator(".mg-detail-page-head .mg-back").click();
    await page.waitForTimeout(140);
    const backTitle = await page.locator(".mg-page-title").innerText();
    check("v321-nav", "model connection list -> detail returns model connection list", title === "连接详情" && backText.trim() === "模型与凭据" && backTitle === "模型与凭据" && errs.length === 0, { title, backText, backTitle, errs });
    await ctx.close();
  }
  // Scroll position restoration for management root list.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 520 });
    await openV32(page, "settings", "");
    await page.evaluate(() => { const sc = document.querySelector("#manage-scroll"); if (sc) sc.scrollTop = 150; });
    const before = await page.evaluate(() => document.querySelector("#manage-scroll")?.scrollTop || 0);
    await page.evaluate(() => document.querySelector('[data-action="settings-row"][data-target="models"]').click());
    await page.waitForTimeout(140);
    await page.locator(".mg-responsive-back").click();
    await page.waitForTimeout(160);
    const after = await page.evaluate(() => ({ scroll: document.querySelector("#manage-scroll")?.scrollTop || 0, title: document.querySelector(".mg-primary-title-row h1")?.textContent.trim() }));
    check("v321-restore", "management list scroll position restores after returning from detail", before > 0 && Math.abs(after.scroll - before) <= 2 && after.title === "设置" && errs.length === 0, { before, after, errs });
    await ctx.close();
  }
  // 12. Multi-level chain: chat -> settings -> automation -> task detail, back step by step.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "chat", "state=question");
    await page.fill(".composer-input", "多层导航草稿");
    await page.evaluate(() => { const sc = document.querySelector("#chat-scroll"); if (sc) sc.scrollTop = 140; });
    await page.click('[data-action="open-drawer"]');
    await page.waitForTimeout(80);
    await page.click('[data-action="drawer-settings"]');
    await page.waitForTimeout(120);
    await page.click('[data-action="open-manage-link"][data-screen="automation"]');
    await page.waitForTimeout(120);
    await page.locator(".mg-list-pane .mg-list-main").first().click();
    await page.waitForTimeout(120);
    const chain = [];
    const snap = () => page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, settings: window.__LARNESS_V31__.state.settings.view, automation: window.__LARNESS_V31__.state.automation.view, chatPhase: window.__LARNESS_V31__.state.chat.phase, title: document.querySelector(".manage-content .mg-primary-title-row h1, .detail-title")?.textContent.trim() || "", detailTitle: document.querySelector(".mg-compact-nav .detail-title")?.textContent.trim() || "", back: document.querySelector(".mg-compact-nav .mg-back, .mg-primary-back-row .mg-back")?.textContent.trim() || "" }));
    chain.push(await snap());
    await page.locator(".mg-detail-content .mg-compact-nav .mg-back").click();
    await page.waitForTimeout(150);
    chain.push(await snap());
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(150);
    chain.push(await snap());
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(180);
    chain.push(await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, chatPhase: window.__LARNESS_V31__.state.chat.phase, status: document.querySelector(".topbar-status")?.textContent || "", draft: document.querySelector(".composer-input")?.value || "", scroll: document.querySelector("#chat-scroll")?.scrollTop || 0 })));
    check("v321-nav", "multi-level chain returns detail -> automation -> settings -> original chat", chain[0].detailTitle === "任务详情" && chain[1].automation === "list" && chain[2].settings === "root" && chain[2].screen === "settings" && chain[3].screen === "chat" && chain[3].chatPhase === "question" && /等待回答/.test(chain[3].status) && chain[3].draft === "多层导航草稿" && chain[3].scroll === 140 && errs.length === 0, chain);
    await ctx.close();
  }
  // 13. Non-running chat states survive settings round-trip without reset to running.
  for (const state of ["question", "approval", "running", "stopped-question", "failed", "completed", "reconnecting"]) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "chat", `state=${state}`);
    const snapChat = () => { const text = document.querySelector("#chat-thread")?.innerText || ""; return { phase: window.__LARNESS_V31__.state.chat.phase, stoppedFrom: window.__LARNESS_V31__.state.chat.stoppedFrom, status: document.querySelector(".topbar-status")?.textContent || "", question: /需要你回答/.test(text), approval: /需要你批准/.test(text), reconnect: Boolean(document.querySelector(".reconnect-banner")), stopped: /已停止当前执行/.test(text) }; };
    const before = await page.evaluate(snapChat);
    await page.click('[data-action="open-drawer"]');
    await page.waitForTimeout(80);
    await page.click('[data-action="drawer-settings"]');
    await page.waitForTimeout(120);
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    const after = await page.evaluate(snapChat);
    const same = ["phase", "stoppedFrom", "status", "question", "approval", "reconnect", "stopped"].every((k) => before[k] === after[k]);
    check("v321-chat-state", `${state}: returning from settings keeps latest simulated phase`, same && (state === "running" || after.status !== "Larness · 运行中") && errs.length === 0, { before, after, errs });
    await ctx.close();
  }
  // 14. Drafts, scroll positions, workspace resources, open tabs and filters restore; secrets never enter URL/snapshot.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "workspace", "tab=files");
    // Open search filter, open another file, set scroll.
    await page.click('[data-action="mws-toggle-search"]');
    await page.waitForTimeout(80);
    await page.fill("#mws-search-input", "Login");
    await page.waitForTimeout(100);
    await page.locator(".mws-file-row:not(.is-folder)").first().click();
    await page.waitForTimeout(100);
    await page.evaluate(() => { const b = document.querySelector("#mws-body"); if (b) b.scrollTop = 90; });
    const before = await page.evaluate(() => { const w = window.__LARNESS_V31__.state.workspace; return { tab: w.tab, sub: w.sub, activeFile: w.activeFile, openFiles: w.openFiles.slice(), search: w.search, dirPath: w.dirPath, scroll: Object.values(w.scroll).filter((n) => n > 0) }; });
    // Go to services -> ops -> back, then verify workspace state intact.
    await page.locator('[data-action="mws-tab"][data-tab="services"]').click();
    await page.waitForTimeout(100);
    await page.locator('[data-action="open-ops-from-ws"]').first().click();
    await page.waitForTimeout(130);
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    const afterOps = await page.evaluate(() => { const w = window.__LARNESS_V31__.state.workspace; return { screen: window.__LARNESS_V31__.state.screen, tab: w.tab, activeFile: w.activeFile, openFiles: w.openFiles.slice(), search: w.search, dirPath: w.dirPath }; });
    await page.locator('[data-action="mws-tab"][data-tab="files"]').click();
    await page.waitForTimeout(120);
    const afterFiles = await page.evaluate(() => { const w = window.__LARNESS_V31__.state.workspace; return { sub: w.sub, activeFile: w.activeFile, openFiles: w.openFiles.slice(), search: w.search, searchInput: document.querySelector("#mws-search-input")?.value ?? null, dirPath: w.dirPath }; });
    check("v321-restore", "workspace resources, open files and search filter restore across management navigation", afterOps.screen === "workspace" && afterOps.tab === "services" && afterOps.activeFile === before.activeFile && JSON.stringify(afterOps.openFiles) === JSON.stringify(before.openFiles) && afterFiles.activeFile === before.activeFile && JSON.stringify(afterFiles.openFiles) === JSON.stringify(before.openFiles) && afterFiles.search === before.search && afterFiles.dirPath === before.dirPath && errs.length === 0, { before, afterOps, afterFiles, errs });
    await ctx.close();
  }
  // Secrets must not leak into URL/history/sessionStorage during credential flows.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    const secret = "sk-super-secret-1234";
    await openV32(page, "settings", "state=models");
    await page.click('[data-action="open-add-model"]');
    await page.waitForTimeout(120);
    await page.fill("#conn-alias", "测试");
    await page.fill("#conn-secret", secret);
    const preSave = await page.evaluate((s) => ({ url: location.href.includes(s), state: JSON.stringify(history.state || {}).includes(s), ss: (sessionStorage.getItem("larness-v31-nav") || "").includes(s) }), secret);
    await page.click('[data-action="save-new-connection"]');
    await page.waitForTimeout(200);
    const postSave = await page.evaluate((s) => ({ url: location.href.includes(s), state: JSON.stringify(history.state || {}).includes(s), ss: (sessionStorage.getItem("larness-v31-nav") || "").includes(s), body: document.body.innerText.includes(s), mask: /••••1234/.test(document.querySelector(".conn-detail-sub")?.textContent || "") }), secret);
    // reload resume still must not contain secret
    const savedSnapshot = await page.evaluate(() => sessionStorage.getItem("larness-v31-nav") || "");
    check("v321-restore", "credentials/secrets never enter URL, history state or navigation snapshot", !preSave.url && !preSave.state && !preSave.ss && !postSave.url && !postSave.state && !postSave.ss && !postSave.body && postSave.mask && errs.length === 0, { preSave, postSave, snapshotHasSecret: savedSnapshot.includes(secret), errs });
    await ctx.close();
  }
  // External/navigation context (session/project/composer options) preserved when switching management modules on desktop.
  {
    const { ctx, page, errs } = await newPage({ width: 1440, height: 900 });
    await openV32(page, "home-desktop", "");
    await page.fill(".composer-input", "桌面草稿保留");
    await page.click('[data-action="drawer-settings"]');
    await page.waitForTimeout(140);
    await page.click('[data-manage-key="automation"]');
    await page.waitForTimeout(140);
    await page.click('[data-manage-key="ops"]');
    await page.waitForTimeout(140);
    await page.click('[data-manage-key="models"]');
    await page.waitForTimeout(140);
    // Sidebar back to workspace returns existing home-desktop context (history traversal, no duplicate).
    await page.click('[data-action="manage-exit-workspace"]');
    await page.waitForTimeout(180);
    const returned = await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, draft: document.querySelector(".composer-input")?.value || "", project: window.__LARNESS_V31__.state.composer.project, session: window.__LARNESS_V31__.data.scenario.id }));
    check("v321-restore", "desktop management module switching and sidebar return keep draft/project/session", returned.screen === "home-desktop" && returned.draft === "桌面草稿保留" && returned.project === "larness" && returned.session === "refactor-login" && errs.length === 0, { returned, errs });
    await ctx.close();
  }
  // 15. Browser back/forward correctness, no duplicate stacking or loops.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "chat", "state=completed");
    await page.fill(".composer-input", "前进后退草稿");
    const hist0 = await page.evaluate(() => history.length);
    await page.click('[data-action="open-drawer"]');
    await page.waitForTimeout(80);
    await page.click('[data-action="drawer-settings"]');
    await page.waitForTimeout(120);
    await page.click('[data-action="open-manage-link"][data-screen="automation"]');
    await page.waitForTimeout(120);
    await page.locator(".mg-list-pane .mg-list-main").first().click();
    await page.waitForTimeout(120);
    const hist1 = await page.evaluate(() => history.length);
    const titles = [];
    const stateOf = () => page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, settings: window.__LARNESS_V31__.state.settings.view, auto: window.__LARNESS_V31__.state.automation.view, chat: window.__LARNESS_V31__.state.chat.phase, title: document.querySelector(".mg-primary-title-row h1, .mg-detail-head h1, .mg-compact-nav .detail-title")?.textContent.trim() || "", search: location.search }));
    titles.push(await stateOf());
    await page.goBack(); await page.waitForTimeout(160); titles.push(await stateOf());
    await page.goBack(); await page.waitForTimeout(160); titles.push(await stateOf());
    await page.goBack(); await page.waitForTimeout(160); titles.push(await stateOf());
    await page.goForward(); await page.waitForTimeout(160); titles.push(await stateOf());
    await page.goForward(); await page.waitForTimeout(160); titles.push(await stateOf());
    await page.goForward(); await page.waitForTimeout(160); titles.push(await stateOf());
    const fwdDetail = await page.evaluate(() => ({ auto: window.__LARNESS_V31__.state.automation.view, detail: document.querySelector(".mg-detail-head h1")?.textContent.trim() }));
    await page.goBack(); await page.waitForTimeout(160);
    await page.goBack(); await page.waitForTimeout(160);
    await page.goBack(); await page.waitForTimeout(160);
    const backToChat = await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, phase: window.__LARNESS_V31__.state.chat.phase, draft: document.querySelector(".composer-input")?.value || "" }));
    check("v321-history", "browser back/forward walks multi-level stack without loops or duplicates", hist1 === hist0 + 3 && titles[0].auto === "detail" && titles[1].auto === "list" && titles[2].settings === "root" && titles[3].screen === "chat" && titles[4].settings === "root" && titles[5].auto === "list" && titles[6].auto === "detail" && fwdDetail.auto === "detail" && backToChat.screen === "chat" && backToChat.phase === "completed" && backToChat.draft === "前进后退草稿" && errs.length === 0 && new Set(titles.map((t) => `${t.screen}:${t.settings || ""}:${t.auto || ""}:${t.search}`)).size >= 4, { hist0, hist1, titles: titles.map((t) => ({ s: t.screen, set: t.settings, auto: t.auto, title: t.title })), fwdDetail, backToChat, errs });
    // Toggling a switch must not create duplicate history entries.
    await openV32(page, "automation", "");
    const hA = await page.evaluate(() => history.length);
    await page.locator(".mg-list-pane .mg-list-row").first().locator("[role=switch]").click();
    await page.waitForTimeout(120);
    const hB = await page.evaluate(() => history.length);
    check("v321-history", "data refresh/toggle does not push duplicate history entries", hA === hB, { hA, hB });
    // Direct open without source falls back consistently (mobile workspace services / desktop sidebar).
    await openV32(page, "automation", "");
    const direct = await page.evaluate(() => ({ back: document.querySelector(".mg-primary-back-row .mg-back")?.textContent.trim(), href: document.querySelector(".mg-primary-back-row .mg-back")?.getAttribute("href") }));
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    const directAfter = await page.evaluate(() => ({ screen: window.__LARNESS_V31__.state.screen, tab: window.__LARNESS_V31__.state.workspace.tab }));
    check("v321-history", "direct page without source falls back to consistent workspace services", direct.back === "工作空间" && /screen=workspace/.test(direct.href) && directAfter.screen === "workspace" && directAfter.tab === "services", { direct, directAfter });
    await ctx.close();
  }
}


/* ======================================================================
   V3.2.1 final defect fixes: P0 edit context, P1 schedule validation,
   combined history/navigation regressions and error-state visual checks
   ====================================================================== */

const V3212_TASKS = ["dep-health", "nightly-test", "docs-links"];
const V3212_A = { name: "每日依赖健康检查", schedule: "每天 09:00", command: "pnpm audit --prod && pnpm outdated", enabled: true };
const V3212_B = { name: "夜间回归测试", schedule: "工作日 23:30", command: "pnpm test -- --run", enabled: true };

async function v3212Snap(page) {
  return page.evaluate(() => {
    const api = window.__LARNESS_V31__;
    const s = api.state;
    const a = s.automation;
    const form = document.querySelector("#auto-form");
    const tasks = {};
    for (const t of api.data.management.automations) {
      tasks[t.id] = { name: t.name, schedule: t.schedule, command: t.command, enabled: t.enabled, nextRun: t.nextRun };
    }
    const schedErr = document.querySelector("#auto-schedule-error");
    const formErr = document.querySelector("#auto-form-error");
    const errorEmpty = document.querySelector('[data-automation-error="true"]');
    const route = api.snapshotRoute();
    return {
      screen: s.screen,
      view: a.view,
      activeId: a.activeId,
      editError: a.editError ? { ...a.editError } : null,
      route,
      draft: a.draft ? { ...a.draft } : null,
      form: form
        ? {
            mode: form.dataset.mode,
            taskId: form.dataset.taskId,
            name: document.querySelector("#auto-name")?.value,
            schedule: document.querySelector("#auto-schedule")?.value,
            command: document.querySelector("#auto-cmd")?.value,
            enabled: document.querySelector("#auto-form [data-action='auto-toggle-draft']")?.getAttribute("aria-checked"),
          }
        : null,
      title: document.querySelector(".mg-page-head .mg-page-title, .mg-detail-head h1")?.textContent.trim() || "",
      navTitle: document.querySelector(".mg-compact-nav .detail-title")?.textContent.trim() || "",
      detailTaskId: document.querySelector(".mg-detail-content")?.dataset.taskId || "",
      scheduleErrorVisible: Boolean(schedErr && !schedErr.hidden),
      scheduleErrorText: schedErr ? schedErr.textContent : "",
      scheduleInvalid: document.querySelector("#auto-schedule")?.getAttribute("aria-invalid") || "",
      formErrorVisible: Boolean(formErr && !formErr.hidden),
      formErrorText: formErr ? formErr.textContent : "",
      errorState: Boolean(errorEmpty),
      errorText: errorEmpty ? errorEmpty.innerText.replace(/\s+/g, " ") : "",
      errorBackLabel: errorEmpty ? errorEmpty.querySelector('[data-action="auto-go-list"]')?.textContent.trim() || "" : "",
      tasks,
      taskCount: api.data.management.automations.length,
      historyLen: history.length,
    };
  });
}

function v3212TaskEquals(task, expected) {
  return Boolean(task) && task.name === expected.name && task.schedule === expected.schedule && task.command === expected.command && task.enabled === expected.enabled;
}
function v3212OthersUnchanged(tasks, baseline, ignore = []) {
  return V3212_TASKS.filter((id) => !ignore.includes(id)).every((id) => JSON.stringify(tasks[id]) === JSON.stringify(baseline.tasks[id]));
}
function v3212FormMatches(s, taskId, expected) {
  return Boolean(s.form) && s.form.taskId === taskId && s.form.name === expected.name && s.form.schedule === expected.schedule && s.form.command === expected.command && s.form.enabled === String(expected.enabled);
}

/* --- P0. Automation edit/create context & history matrix (10 scenarios) --- */
{
  // 1. Edit A -> save -> forward -> save again.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "");
    const baseline = await v3212Snap(page);
    await page.locator(".mg-list-pane .mg-list-main").first().click();
    await page.waitForTimeout(100);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(120);
    const entered = await v3212Snap(page);
    const updated = { name: "每日依赖健康检查（复核）", schedule: "每天 09:15", command: "pnpm audit --prod && pnpm outdated --json", enabled: true };
    await page.fill("#auto-name", updated.name);
    await page.fill("#auto-schedule", updated.schedule);
    await page.fill("#auto-cmd", updated.command);
    const dirty = await v3212Snap(page);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(180);
    const saved = await v3212Snap(page);
    await page.goForward();
    await page.waitForTimeout(180);
    const forward = await v3212Snap(page);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(180);
    const savedAgain = await v3212Snap(page);
    const okEntered =
      entered.screen === "automation" &&
      entered.view === "edit" &&
      entered.route.screen === "automation" &&
      entered.route.view === "edit" &&
      entered.route.task === "dep-health" &&
      entered.activeId === "dep-health" &&
      entered.draft?.mode === "edit" &&
      entered.draft?.taskId === "dep-health" &&
      v3212FormMatches(entered, "dep-health", V3212_A) &&
      v3212OthersUnchanged(entered.tasks, baseline);
    const okSaved =
      dirty.draft?.taskId === "dep-health" &&
      dirty.draft?.dirty === true &&
      saved.screen === "automation" &&
      saved.view === "detail" &&
      saved.activeId === "dep-health" &&
      saved.draft === null &&
      v3212TaskEquals(saved.tasks["dep-health"], updated) &&
      v3212OthersUnchanged(saved.tasks, baseline, ["dep-health"]);
    const okForward =
      forward.screen === "automation" &&
      forward.view === "edit" &&
      forward.route.screen === "automation" &&
      forward.route.view === "edit" &&
      forward.route.task === "dep-health" &&
      forward.activeId === "dep-health" &&
      forward.draft?.mode === "edit" &&
      forward.draft?.taskId === "dep-health" &&
      v3212FormMatches(forward, "dep-health", updated) &&
      v3212OthersUnchanged(forward.tasks, baseline, ["dep-health"]);
    const okSavedAgain =
      savedAgain.screen === "automation" &&
      savedAgain.view === "detail" &&
      savedAgain.activeId === "dep-health" &&
      savedAgain.draft === null &&
      v3212TaskEquals(savedAgain.tasks["dep-health"], updated) &&
      v3212OthersUnchanged(savedAgain.tasks, baseline, ["dep-health"]) &&
      errs.length === 0;
    check("v3212-edit-context", "1 edit A -> save -> forward -> edit form rebuilds from saved A -> save again keeps data", okEntered && okSaved && okForward && okSavedAgain && errs.length === 0, { okEntered, okSaved, okForward, okSavedAgain, forward: { route: forward.route, activeId: forward.activeId, draft: forward.draft, form: forward.form }, errs });
    await ctx.close();
  }

  // 2. Edit A -> cancel -> forward.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=detail&task=dep-health");
    const baseline = await v3212Snap(page);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(120);
    await page.fill("#auto-name", "取消前的未保存名称");
    await page.fill("#auto-schedule", "每天 20:45");
    await page.locator("#auto-form [data-action='auto-back']").click();
    await page.waitForTimeout(160);
    const cancelled = await v3212Snap(page);
    await page.goForward();
    await page.waitForTimeout(180);
    const forward = await v3212Snap(page);
    const ok =
      cancelled.screen === "automation" &&
      cancelled.view === "detail" &&
      cancelled.activeId === "dep-health" &&
      cancelled.draft === null &&
      v3212TaskEquals(cancelled.tasks["dep-health"], V3212_A) &&
      v3212OthersUnchanged(cancelled.tasks, baseline, ["dep-health"]) &&
      forward.screen === "automation" &&
      forward.view === "edit" &&
      forward.route.view === "edit" &&
      forward.route.task === "dep-health" &&
      forward.activeId === "dep-health" &&
      forward.draft?.mode === "edit" &&
      forward.draft?.taskId === "dep-health" &&
      forward.draft?.dirty === false &&
      v3212FormMatches(forward, "dep-health", V3212_A) &&
      v3212OthersUnchanged(forward.tasks, baseline, ["dep-health"]) &&
      errs.length === 0;
    check("v3212-edit-context", "2 edit A -> cancel -> forward rebuilds saved task data (cancelled draft not restored)", ok, { cancelled, forward, errs });
    await ctx.close();
  }

  // 3. Edit A -> browser back -> browser forward.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=detail&task=dep-health");
    const baseline = await v3212Snap(page);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(120);
    await page.fill("#auto-name", "后退前未保存名称");
    const beforeBack = await v3212Snap(page);
    await page.goBack();
    await page.waitForTimeout(160);
    const back = await v3212Snap(page);
    await page.goForward();
    await page.waitForTimeout(180);
    const forward = await v3212Snap(page);
    const ok =
      beforeBack.draft?.taskId === "dep-health" &&
      beforeBack.draft?.dirty === true &&
      back.view === "detail" &&
      back.activeId === "dep-health" &&
      back.draft === null &&
      v3212TaskEquals(back.tasks["dep-health"], V3212_A) &&
      v3212OthersUnchanged(back.tasks, baseline, ["dep-health"]) &&
      forward.view === "edit" &&
      forward.route.task === "dep-health" &&
      forward.activeId === "dep-health" &&
      forward.draft?.taskId === "dep-health" &&
      v3212FormMatches(forward, "dep-health", V3212_A) &&
      v3212OthersUnchanged(forward.tasks, baseline, ["dep-health"]) &&
      errs.length === 0;
    check("v3212-edit-context", "3 edit A -> browser back -> forward re-enters edit with A's persisted data", ok, { back, forward, errs });
    await ctx.close();
  }

  // 4. Edit A -> back -> edit B.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=detail&task=dep-health");
    const baseline = await v3212Snap(page);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(100);
    await page.locator("#auto-form [data-action='auto-back']").click();
    await page.waitForTimeout(140);
    await page.locator(".mg-detail-content .mg-compact-nav .mg-back").click();
    await page.waitForTimeout(140);
    const list = await v3212Snap(page);
    await page.locator(".mg-list-pane .mg-list-main").nth(1).click();
    await page.waitForTimeout(120);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(140);
    const editB = await v3212Snap(page);
    const ok =
      list.view === "list" &&
      list.draft === null &&
      editB.view === "edit" &&
      editB.route.task === "nightly-test" &&
      editB.activeId === "nightly-test" &&
      editB.draft?.mode === "edit" &&
      editB.draft?.taskId === "nightly-test" &&
      v3212FormMatches(editB, "nightly-test", V3212_B) &&
      v3212TaskEquals(editB.tasks["dep-health"], V3212_A) &&
      v3212OthersUnchanged(editB.tasks, baseline, ["nightly-test"]) &&
      errs.length === 0;
    check("v3212-edit-context", "4 edit A -> back -> edit B binds draft/form strictly to B", ok, { list, editB, errs });
    await ctx.close();
  }

  // 5. Edit A -> save -> edit A again.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=detail&task=dep-health");
    const baseline = await v3212Snap(page);
    const updated = { name: "每日依赖健康检查", schedule: "每天 19:05", command: "pnpm audit --prod && pnpm outdated", enabled: false };
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(100);
    await page.fill("#auto-schedule", updated.schedule);
    await page.locator("#auto-form [data-action='auto-toggle-draft']").click();
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(180);
    const saved = await v3212Snap(page);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(140);
    const editAgain = await v3212Snap(page);
    const ok =
      saved.view === "detail" &&
      v3212TaskEquals(saved.tasks["dep-health"], updated) &&
      saved.tasks["dep-health"].nextRun === null &&
      v3212OthersUnchanged(saved.tasks, baseline, ["dep-health"]) &&
      editAgain.view === "edit" &&
      editAgain.route.task === "dep-health" &&
      editAgain.activeId === "dep-health" &&
      editAgain.draft?.taskId === "dep-health" &&
      v3212FormMatches(editAgain, "dep-health", updated) &&
      v3212OthersUnchanged(editAgain.tasks, baseline, ["dep-health"]) &&
      errs.length === 0;
    check("v3212-edit-context", "5 edit A -> save -> edit A again loads latest saved data and enabled state", ok, { saved, editAgain, errs });
    await ctx.close();
  }

  // 6. Create task -> cancel -> edit existing task.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "");
    const baseline = await v3212Snap(page);
    await page.click(".mg-add-btn");
    await page.waitForTimeout(120);
    const create = await v3212Snap(page);
    await page.fill("#auto-name", "不会保存的新建任务");
    await page.fill("#auto-schedule", "每周五 18:00");
    await page.fill("#auto-cmd", "pnpm docs:build");
    await page.locator("#auto-form [data-action='auto-back']").click();
    await page.waitForTimeout(160);
    const cancelled = await v3212Snap(page);
    await page.locator(".mg-list-pane .mg-list-main").nth(1).click();
    await page.waitForTimeout(120);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(140);
    const editB = await v3212Snap(page);
    const ok =
      create.view === "create" &&
      create.route.view === "create" &&
      create.draft?.mode === "create" &&
      create.draft?.taskId === null &&
      create.form?.mode === "create" &&
      create.form?.taskId === "" &&
      create.form?.name === "" &&
      create.form?.schedule === "" &&
      create.form?.command === "" &&
      cancelled.view === "list" &&
      cancelled.draft === null &&
      cancelled.taskCount === baseline.taskCount &&
      v3212OthersUnchanged(cancelled.tasks, baseline) &&
      editB.view === "edit" &&
      editB.activeId === "nightly-test" &&
      editB.draft?.mode === "edit" &&
      editB.draft?.taskId === "nightly-test" &&
      v3212FormMatches(editB, "nightly-test", V3212_B) &&
      !v3212FormMatches(editB, "nightly-test", { name: "不会保存的新建任务", schedule: "每周五 18:00", command: "pnpm docs:build", enabled: true }) &&
      v3212OthersUnchanged(editB.tasks, baseline, ["nightly-test"]) &&
      errs.length === 0;
    check("v3212-edit-context", "6 create -> cancel -> edit existing never reuses create draft or adds a task", ok, { create: { route: create.route, draft: create.draft, form: create.form }, cancelled: { view: cancelled.view, taskCount: cancelled.taskCount }, editB: { route: editB.route, draft: editB.draft, form: editB.form }, errs });
    await ctx.close();
  }

  // 7. Edit existing -> cancel -> create task.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=detail&task=dep-health");
    const baseline = await v3212Snap(page);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(120);
    await page.fill("#auto-name", "编辑草稿不应进入新建");
    await page.locator("#auto-form [data-action='auto-back']").click();
    await page.waitForTimeout(140);
    const cancelled = await v3212Snap(page);
    await page.locator(".mg-detail-content .mg-compact-nav .mg-back").click();
    await page.waitForTimeout(140);
    await page.click(".mg-add-btn");
    await page.waitForTimeout(140);
    const create = await v3212Snap(page);
    const ok =
      cancelled.view === "detail" &&
      cancelled.draft === null &&
      v3212TaskEquals(cancelled.tasks["dep-health"], V3212_A) &&
      create.view === "create" &&
      create.draft?.mode === "create" &&
      create.draft?.taskId === null &&
      create.form?.mode === "create" &&
      create.form?.taskId === "" &&
      create.form?.name === "" &&
      create.form?.schedule === "" &&
      create.form?.command === "" &&
      create.tasks["dep-health"].name === V3212_A.name &&
      v3212OthersUnchanged(create.tasks, baseline) &&
      errs.length === 0;
    check("v3212-edit-context", "7 edit existing -> cancel -> create starts clean and never reuses edit draft", ok, { cancelled: { view: cancelled.view, draft: cancelled.draft }, create: { route: create.route, draft: create.draft, form: create.form }, errs });
    await ctx.close();
  }

  // 8. Direct URL into a specific task edit page.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await page.goto(`${v32Base}?screen=automation&state=edit&task=dep-health&embed=1`);
    await page.waitForTimeout(200);
    const direct = await v3212Snap(page);
    const baseline = await v3212Snap(page);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(180);
    const after = await v3212Snap(page);
    const ok =
      direct.screen === "automation" &&
      direct.view === "edit" &&
      direct.route.view === "edit" &&
      direct.route.task === "dep-health" &&
      direct.activeId === "dep-health" &&
      direct.draft?.mode === "edit" &&
      direct.draft?.taskId === "dep-health" &&
      v3212FormMatches(direct, "dep-health", V3212_A) &&
      after.view === "detail" &&
      after.activeId === "dep-health" &&
      after.draft === null &&
      v3212TaskEquals(after.tasks["dep-health"], V3212_A) &&
      v3212OthersUnchanged(after.tasks, baseline, ["dep-health"]) &&
      errs.length === 0;
    check("v3212-edit-context", "8 direct URL edit&task=dep-health initializes real task data (not new template)", ok, { direct: { route: direct.route, activeId: direct.activeId, draft: direct.draft, form: direct.form }, after: { view: after.view, draft: after.draft }, errs });
    await ctx.close();
  }

  // 9. Non-existent task id shows error state and can return to list.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "");
    const baseline = await v3212Snap(page);
    await page.goto(`${v32Base}?screen=automation&state=edit&task=missing-task-id&embed=1`);
    await page.waitForTimeout(200);
    const missing = await v3212Snap(page);
    const buttons = await page.locator(".mg-empty [data-action='auto-go-list']").count();
    const formCount = await page.locator("#auto-form").count();
    await page.locator(".mg-empty [data-action='auto-go-list']").click();
    await page.waitForTimeout(180);
    const listed = await v3212Snap(page);
    const ok =
      missing.view === "edit" &&
      missing.activeId === "missing-task-id" &&
      missing.draft === null &&
      missing.form === null &&
      formCount === 0 &&
      missing.errorState &&
      /missing-task-id/.test(missing.errorText) &&
      /不存在|已被删除|找不到/.test(missing.errorText) &&
      buttons === 1 &&
      listed.view === "list" &&
      listed.route.view === "list" &&
      listed.draft === null &&
      listed.taskCount === baseline.taskCount &&
      v3212OthersUnchanged(listed.tasks, baseline) &&
      errs.length === 0;
    check("v3212-edit-context", "9 non-existent task id shows error state (no edit form/template) and returns to list", ok, { missing: { route: missing.route, activeId: missing.activeId, errorText: missing.errorText, formCount, buttons }, listed: { view: listed.view, route: listed.route, taskCount: listed.taskCount }, errs });
    await ctx.close();
  }

  // 10. Draft taskId disagrees with route taskId -> save blocked.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await page.goto(`${v32Base}?screen=automation&state=edit&task=dep-health&embed=1`);
    await page.waitForTimeout(180);
    const before = await v3212Snap(page);
    await page.fill("#auto-name", "不应覆盖任务");
    await page.evaluate(() => {
      window.__LARNESS_V31__.state.automation.draft.taskId = "nightly-test";
    });
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(160);
    const blocked = await v3212Snap(page);
    const ok =
      before.draft?.taskId === "dep-health" &&
      blocked.view === "edit" &&
      blocked.route.task === "dep-health" &&
      blocked.activeId === "dep-health" &&
      blocked.draft?.taskId === "nightly-test" &&
      blocked.formErrorVisible &&
      /不一致|阻止保存/.test(blocked.formErrorText) &&
      v3212TaskEquals(blocked.tasks["dep-health"], V3212_A) &&
      v3212TaskEquals(blocked.tasks["nightly-test"], V3212_B) &&
      v3212OthersUnchanged(blocked.tasks, before, ["dep-health", "nightly-test"]) &&
      errs.length === 0;
    check("v3212-edit-context", "10 draft.taskId vs route.task mismatch blocks save and mutates no task", ok, { blocked: { route: blocked.route, activeId: blocked.activeId, draft: blocked.draft, formErrorText: blocked.formErrorText, tasks: blocked.tasks }, errs });
    await ctx.close();
  }
}

/* --- P1. Schedule parsing, validation, sync and pause/resume --- */
{
  const validCases = [
    ["每天 00:00", "明天 00:00"],
    ["每天 09:00", "明天 09:00"],
    ["每天 18:30", "今天 18:30"],
    ["每天 23:59", "今天 23:59"],
    ["工作日 08:30", "明天 08:30"],
    ["每周一 10:00", "周一 10:00"],
    ["每周日 21:30", "周日 21:30"],
    ["每天 9:00", "明天 09:00"],
    ["每天  18:30", "今天 18:30"],
    ["每周一10:00", "周一 10:00"],
  ];
  for (const [schedule, expectedNext] of validCases) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "");
    const baseline = await v3212Snap(page);
    await page.click(".mg-add-btn");
    await page.waitForTimeout(100);
    await page.fill("#auto-name", "合法计划 ");
    await page.fill("#auto-schedule", schedule);
    await page.fill("#auto-cmd", "echo ok");
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(180);
    const snap = await v3212Snap(page);
    const created = Object.values(snap.tasks).find((t) => t.name === "合法计划");
    const ok =
      snap.view === "detail" &&
      snap.draft === null &&
      snap.taskCount === baseline.taskCount + 1 &&
      v3212OthersUnchanged(snap.tasks, baseline) &&
      created &&
      created.schedule === schedule.trim().replace(/\s+/g, " ") &&
      created.nextRun === expectedNext &&
      errs.length === 0;
    check("v3212-schedule", `valid input "${schedule}" saves and computes next run ${expectedNext}`, ok, { view: snap.view, created, expectedNext, taskCount: snap.taskCount, errs });
    await ctx.close();
  }

  const invalidCases = [
    "每天 09:60",
    "每天 09:75",
    "每天 24:00",
    "每天 25:30",
    "每天 99:99",
    "每天 -1:30",
    "每天 10:99",
    "工作日 24:00",
    "每周一 12:70",
    "",
  ];
  for (const schedule of invalidCases) {
    const expectedMsg = ["每天 -1:30", ""].includes(schedule) ? "请输入有效的运行计划，例如每天 09:00。" : "时间无效，请输入 00:00 至 23:59 之间的时间。";
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await page.goto(`${v32Base}?screen=automation&state=edit&task=dep-health&embed=1`);
    await page.waitForTimeout(180);
    const baseline = await v3212Snap(page);
    await page.fill("#auto-name", "保留填写内容");
    await page.fill("#auto-cmd", "保留执行命令");
    await page.fill("#auto-schedule", schedule);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(140);
    const blocked = await v3212Snap(page);
    const focusId = await page.evaluate(() => document.activeElement?.id || "");
    const fieldAfterInput = await page.evaluate(() => {
      const input = document.querySelector("#auto-schedule");
      return { hasError: Boolean(document.querySelector("#auto-schedule-error") && !document.querySelector("#auto-schedule-error").hidden), message: document.querySelector("#auto-schedule-error")?.textContent || "" };
    });
    const ok =
      blocked.view === "edit" &&
      blocked.route.task === "dep-health" &&
      blocked.activeId === "dep-health" &&
      blocked.draft?.taskId === "dep-health" &&
      blocked.form?.name === "保留填写内容" &&
      blocked.form?.command === "保留执行命令" &&
      blocked.form?.schedule === schedule &&
      blocked.scheduleErrorVisible &&
      blocked.scheduleInvalid === "true" &&
      blocked.scheduleErrorText === expectedMsg &&
      focusId === "auto-schedule" &&
      v3212TaskEquals(blocked.tasks["dep-health"], V3212_A) &&
      v3212OthersUnchanged(blocked.tasks, baseline, ["dep-health"]) &&
      fieldAfterInput.hasError &&
      errs.length === 0;
    // Correcting the input clears the inline error state immediately.
    await page.fill("#auto-schedule", "每天 09:00");
    await page.waitForTimeout(60);
    const cleared = await page.evaluate(() => ({
      hidden: document.querySelector("#auto-schedule-error")?.hidden === true,
      invalid: document.querySelector("#auto-schedule")?.getAttribute("aria-invalid"),
      fieldText: document.querySelector("#auto-schedule-error")?.textContent || "",
    }));
    check("v3212-schedule", `invalid input "${schedule || "(empty)"}" blocks save, preserves fields, focuses schedule and clears after correction`, ok && cleared.hidden && !cleared.invalid && errs.length === 0, { blocked: { view: blocked.view, form: blocked.form, error: blocked.scheduleErrorText, focusId, task: blocked.tasks["dep-health"] }, cleared, errs });
    await ctx.close();
  }

  // Unsupported complex expressions are allowed and show 待重新计算; malformed/unknown text is blocked.
  for (const schedule of ["每月 1 日 09:00", "每周一、周三 09:00", "每 30 分钟", "0 9 * * *", "每小时"]) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "");
    const baseline = await v3212Snap(page);
    await page.click(".mg-add-btn");
    await page.waitForTimeout(100);
    await page.fill("#auto-name", "复杂计划");
    await page.fill("#auto-schedule", schedule);
    await page.fill("#auto-cmd", "echo complex");
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(180);
    const snap = await v3212Snap(page);
    const created = Object.values(snap.tasks).find((t) => t.name === "复杂计划");
    const ok =
      snap.view === "detail" &&
      created &&
      created.schedule === schedule &&
      created.nextRun === "待重新计算" &&
      snap.taskCount === baseline.taskCount + 1 &&
      v3212OthersUnchanged(snap.tasks, baseline) &&
      errs.length === 0;
    check("v3212-schedule", `legal unsupported complex "${schedule}" saves and shows 待重新计算`, ok, { view: snap.view, created, errs });
    await ctx.close();
  }
  for (const schedule of ["每天", "每周", "每天 9点", "每天 09:00 额外", "每天 9:5", "tomorrow 9am", "每月 32 日 09:00", "每月 1 日 25:00"]) {
    const expectedMsg = schedule === "每月 1 日 25:00" ? "时间无效，请输入 00:00 至 23:59 之间的时间。" : "请输入有效的运行计划，例如每天 09:00。";
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=detail&task=dep-health");
    const baseline = await v3212Snap(page);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(100);
    await page.fill("#auto-schedule", schedule);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(120);
    const blocked = await v3212Snap(page);
    const ok =
      blocked.view === "edit" &&
      blocked.scheduleErrorVisible &&
      blocked.scheduleErrorText === expectedMsg &&
      v3212TaskEquals(blocked.tasks["dep-health"], V3212_A) &&
      v3212OthersUnchanged(blocked.tasks, baseline, ["dep-health"]) &&
      errs.length === 0;
    check("v3212-schedule", `malformed or unknown "${schedule}" is blocked instead of treated as complex`, ok, { view: blocked.view, error: blocked.scheduleErrorText, task: blocked.tasks["dep-health"], errs });
    await ctx.close();
  }

  // Create and edit share the same validation; invalid create adds no task.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "");
    const baseline = await v3212Snap(page);
    await page.click(".mg-add-btn");
    await page.waitForTimeout(100);
    await page.fill("#auto-name", "新建时间校验");
    await page.fill("#auto-schedule", "每天 24:00");
    await page.fill("#auto-cmd", "echo hi");
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(100);
    const blocked = await v3212Snap(page);
    const focusId = await page.evaluate(() => document.activeElement?.id || "");
    await page.fill("#auto-schedule", "每天 10:00");
    await page.waitForTimeout(50);
    const cleared = await page.evaluate(() => document.querySelector("#auto-schedule-error")?.hidden === true);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(160);
    const saved = await v3212Snap(page);
    const created = Object.values(saved.tasks).find((t) => t.name === "新建时间校验");
    const ok =
      blocked.view === "create" &&
      blocked.scheduleErrorVisible &&
      blocked.scheduleInvalid === "true" &&
      focusId === "auto-schedule" &&
      blocked.form?.name === "新建时间校验" &&
      blocked.form?.command === "echo hi" &&
      blocked.taskCount === baseline.taskCount &&
      v3212OthersUnchanged(blocked.tasks, baseline) &&
      cleared &&
      saved.view === "detail" &&
      created &&
      created.schedule === "每天 10:00" &&
      created.nextRun === "明天 10:00" &&
      saved.taskCount === baseline.taskCount + 1 &&
      v3212OthersUnchanged(saved.tasks, baseline) &&
      errs.length === 0;
    check("v3212-schedule", "create flow uses same validation, preserves inputs and adds no invalid task", ok, { blocked: { view: blocked.view, form: blocked.form, error: blocked.scheduleErrorText, focusId, taskCount: blocked.taskCount }, created, errs });
    await ctx.close();
  }

  // Edit valid schedule syncs next run; pause/resume keep truthful next-run data.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=detail&task=dep-health");
    const baseline = await v3212Snap(page);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(100);
    await page.fill("#auto-schedule", "每天 18:30");
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(160);
    const edited = await v3212Snap(page);
    const nextRows = await page.evaluate(() => [...document.querySelectorAll(".detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " ")));
    await page.locator(".mg-detail-content [data-action='auto-toggle']").click();
    await page.waitForTimeout(140);
    const paused = await v3212Snap(page);
    const pausedRows = await page.evaluate(() => [...document.querySelectorAll(".detail-info-row")].map((r) => r.innerText.replace(/\s+/g, " ")));
    await page.locator(".mg-detail-content [data-action='auto-toggle']").click();
    await page.waitForTimeout(140);
    const resumed = await v3212Snap(page);
    const okEdit =
      edited.tasks["dep-health"].schedule === "每天 18:30" &&
      edited.tasks["dep-health"].nextRun === "今天 18:30" &&
      nextRows.includes("计划 每天 18:30") &&
      nextRows.includes("下次运行 今天 18:30") &&
      v3212OthersUnchanged(edited.tasks, baseline, ["dep-health"]);
    const okPause =
      paused.tasks["dep-health"].enabled === false &&
      paused.tasks["dep-health"].nextRun === null &&
      pausedRows.includes("下次运行 暂停期间不执行") &&
      !pausedRows.some((r) => /下次运行 (今天|明天|周.|已暂停)/.test(r)) &&
      v3212OthersUnchanged(paused.tasks, baseline, ["dep-health"]);
    const okResume =
      resumed.tasks["dep-health"].enabled === true &&
      resumed.tasks["dep-health"].nextRun === "今天 18:30" &&
      v3212OthersUnchanged(resumed.tasks, baseline, ["dep-health"]) &&
      errs.length === 0;
    check("v3212-schedule", "editing valid schedule syncs next run; pause hides next run; resume recomputes it", okEdit && okPause && okResume, { okEdit, okPause, okResume, nextRows, pausedRows, resumedTask: resumed.tasks["dep-health"], errs });
    // List shares the updated schedule/next-run state.
    await page.locator(".mg-compact-nav .mg-back, .mg-detail-content .mg-compact-nav .mg-back").first().click();
    await page.waitForTimeout(160);
    const listText = await page.locator(".mg-list-pane .mg-list-row").first().innerText();
    check("v3212-schedule", "automation list reflects updated schedule after edit", /每天 18:30/.test(listText) && !/每天 09:00/.test(listText), listText);
    await ctx.close();
  }
}

/* --- Combined navigation/context regression (revalidated in this round) --- */
{
  const navSnap = (page) =>
    page.evaluate(() => {
      const s = window.__LARNESS_V31__.state;
      return {
        screen: s.screen,
        settingsView: s.settings.view,
        autoView: s.automation.view,
        autoId: s.automation.activeId,
        chatPhase: s.chat.phase,
        stoppedFrom: s.chat.stoppedFrom,
        wsTab: s.workspace.tab,
        wsSub: s.workspace.sub,
        wsService: s.workspace.serviceId,
        draft: document.querySelector(".composer-input")?.value ?? null,
        chatScroll: document.querySelector("#chat-scroll")?.scrollTop ?? null,
        status: document.querySelector(".topbar-status")?.textContent || "",
        question: Boolean(document.querySelector("#question-block")),
        approval: Boolean(document.querySelector(".approval-block, #approval-block, [data-approval]")),
        reconnect: Boolean(document.querySelector(".reconnect-banner")),
        stopped: /已停止当前执行/.test(document.querySelector("#chat-thread")?.innerText || ""),
        historyLen: history.length,
        search: location.search,
      };
    });

  // Chat -> settings -> back and chat -> automation -> back.
  for (const target of ["settings", "automation"]) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "chat", "state=question");
    await page.fill(".composer-input", `返回${target}草稿`);
    await page.evaluate(() => { const sc = document.querySelector("#chat-scroll"); if (sc) sc.scrollTop = 120; });
    const before = await navSnap(page);
    await page.click('[data-action="open-drawer"]');
    await page.waitForTimeout(70);
    await page.click(target === "settings" ? '[data-action="drawer-settings"]' : '[data-action="drawer-automation"]');
    await page.waitForTimeout(130);
    const entered = await navSnap(page);
    const back = entered.screen === "automation" ? page.locator(".mg-primary-back-row .mg-back") : page.locator(".mg-primary-back-row .mg-back");
    await back.click();
    await page.waitForTimeout(160);
    const returned = await navSnap(page);
    const ok =
      entered.screen === target &&
      returned.screen === "chat" &&
      returned.chatPhase === "question" &&
      returned.draft === `返回${target}草稿` &&
      returned.question &&
      Math.abs((returned.chatScroll ?? 0) - 120) <= 4 &&
      returned.historyLen === before.historyLen + 1 &&
      errs.length === 0;
    check("v3212-nav", `chat -> ${target} -> back restores question phase, draft and scroll`, ok, { entered: { screen: entered.screen, historyLen: entered.historyLen }, before: { historyLen: before.historyLen }, returned, errs });
    await ctx.close();
  }

  // Chat -> settings -> automation -> task detail -> stepwise back.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "chat", "state=approval");
    await page.fill(".composer-input", "多层返回草稿");
    await page.click('[data-action="open-drawer"]');
    await page.waitForTimeout(70);
    await page.click('[data-action="drawer-settings"]');
    await page.waitForTimeout(110);
    await page.click('[data-action="open-manage-link"][data-screen="automation"]');
    await page.waitForTimeout(110);
    await page.locator(".mg-list-pane .mg-list-main").first().click();
    await page.waitForTimeout(110);
    const steps = [await navSnap(page)];
    await page.locator(".mg-detail-content .mg-compact-nav .mg-back").click();
    await page.waitForTimeout(130);
    steps.push(await navSnap(page));
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(130);
    steps.push(await navSnap(page));
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    steps.push(await navSnap(page));
    const histUnique = new Set(steps.slice(0, 3).map((s) => s.search)).size === 3;
    const ok =
      steps[0].screen === "automation" &&
      steps[0].autoView === "detail" &&
      steps[1].screen === "automation" &&
      steps[1].autoView === "list" &&
      steps[2].screen === "settings" &&
      steps[2].settingsView === "root" &&
      steps[3].screen === "chat" &&
      steps[3].chatPhase === "approval" &&
      steps[3].draft === "多层返回草稿" &&
      steps[3].approval &&
      histUnique &&
      errs.length === 0;
    check("v3212-nav", "chat -> settings -> automation -> detail steps back level by level without duplicate routes", ok, { steps: steps.map((s) => ({ screen: s.screen, settingsView: s.settingsView, autoView: s.autoView, search: s.search })), errs });
    await ctx.close();
  }

  // Workspace services -> ops -> back.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "workspace", "tab=services&state=detail&service=svc-auth");
    const before = await navSnap(page);
    await page.locator('[data-action="open-ops-from-ws"]').first().click();
    await page.waitForTimeout(130);
    const entered = await navSnap(page);
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    const returned = await navSnap(page);
    const ok =
      entered.screen === "ops" &&
      returned.screen === "workspace" &&
      returned.wsTab === "services" &&
      returned.wsSub === before.wsSub &&
      returned.wsService === before.wsService &&
      errs.length === 0;
    check("v3212-nav", "workspace service detail -> ops -> back restores same service page", ok, { before, entered: { screen: entered.screen }, returned, errs });
    await ctx.close();
  }

  // Pending question/approval and finished/failed/stopped/reconnecting states survive management round trip.
  for (const state of ["question", "approval", "completed", "failed", "stopped-question", "reconnecting"]) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "chat", `state=${state}`);
    const before = await navSnap(page);
    await page.click('[data-action="open-drawer"]');
    await page.waitForTimeout(70);
    await page.click('[data-action="drawer-settings"]');
    await page.waitForTimeout(120);
    await page.click('[data-action="open-manage-link"][data-screen="automation"]');
    await page.waitForTimeout(120);
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(130);
    const inSettings = await navSnap(page);
    await page.locator(".mg-primary-back-row .mg-back").click();
    await page.waitForTimeout(160);
    const after = await navSnap(page);
    const same =
      after.screen === "chat" &&
      after.chatPhase === before.chatPhase &&
      after.stoppedFrom === before.stoppedFrom &&
      after.status === before.status &&
      after.question === before.question &&
      after.approval === before.approval &&
      after.reconnect === before.reconnect &&
      after.stopped === before.stopped &&
      inSettings.screen === "settings" &&
      after.historyLen === before.historyLen + 2 &&
      errs.length === 0;
    check("v3212-nav", `${state}: chat -> settings -> automation -> back preserves latest phase`, same, { before: { screen: before.screen, phase: before.chatPhase, status: before.status, question: before.question, approval: before.approval, reconnect: before.reconnect, stopped: before.stopped }, after: { screen: after.screen, phase: after.chatPhase, status: after.status, question: after.question, approval: after.approval, reconnect: after.reconnect, stopped: after.stopped }, errs });
    await ctx.close();
  }

  // Browser back/forward across management chain does not restore stale form/saved data.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=list");
    const listHist = await page.evaluate(() => history.length);
    await page.locator(".mg-list-pane .mg-list-main").first().click();
    await page.waitForTimeout(110);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(110);
    await page.fill("#auto-schedule", "每天 17:20");
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(160);
    const saved = await v3212Snap(page);
    const histSaved = saved.historyLen;
    await page.goBack();
    await page.waitForTimeout(160);
    const back1 = await v3212Snap(page);
    await page.goForward();
    await page.waitForTimeout(160);
    const back2 = await v3212Snap(page);
    const ok =
      saved.historyLen === listHist + 2 &&
      saved.view === "detail" &&
      saved.tasks["dep-health"].schedule === "每天 17:20" &&
      back1.screen === "automation" &&
      back1.view === "list" &&
      back1.draft === null &&
      back1.tasks["dep-health"].schedule === "每天 17:20" &&
      back2.screen === "automation" &&
      back2.view === "detail" &&
      back2.activeId === "dep-health" &&
      back2.draft === null &&
      back2.tasks["dep-health"].schedule === "每天 17:20" &&
      errs.length === 0;
    check("v3212-nav", "browser back/forward after save does not stack duplicate history entries or stale data", ok, { listHist, histSaved, back1: { view: back1.view, search: back1.route }, back2: { view: back2.view, activeId: back2.activeId, search: back2.route }, errs });
    await ctx.close();
  }
}

/* --- Error-state visual regression across sizes and themes --- */
{
  const cases = [
    [320, 568], [375, 812], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900],
  ];
  for (const theme of ["light", "dark"]) {
    for (const [w, h] of cases) {
      const { ctx, page, errs } = await newPage({ width: w, height: h, theme });
      await openV32(page, "automation", "state=edit&task=dep-health", { theme });
      const before = await page.evaluate(() => {
        const input = document.querySelector("#auto-schedule").getBoundingClientRect();
        const btns = [...document.querySelectorAll("#auto-form .mg-form-actions .btn")].map((b) => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
        const form = document.querySelector("#auto-form").getBoundingClientRect();
        return { inputW: Math.round(input.width), inputH: Math.round(input.height), btns, formW: Math.round(form.width) };
      });
      await page.fill("#auto-schedule", "每天 09:75");
      await page.click("#auto-form [data-action='auto-save']");
      await page.waitForTimeout(100);
      const info = await page.evaluate(() => {
        const input = document.querySelector("#auto-schedule");
        const err = document.querySelector("#auto-schedule-error");
        const ir = input.getBoundingClientRect();
        const er = err.getBoundingClientRect();
        const btns = [...document.querySelectorAll("#auto-form .mg-form-actions .btn")].map((b) => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), left: r.left, right: r.right, bottom: r.bottom, visible: Boolean(b.offsetParent) }; });
        const form = document.querySelector("#auto-form").getBoundingClientRect();
        const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(",").map((x) => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
        const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
        const bgOf = (el) => { let e = el; while (e) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.9) return c; e = e.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; };
        const fg = parse(getComputedStyle(err).color), bg = bgOf(err);
        const L1 = lum(fg), L2 = lum(bg);
        return {
          errHidden: err.hidden,
          errText: err.textContent,
          errTop: er.top, errBottom: er.bottom, errW: Math.round(er.width),
          inputBottom: ir.bottom, inputLeft: ir.left, inputRight: ir.right,
          inputW: Math.round(ir.width), inputH: Math.round(ir.height),
          formW: Math.round(form.width), btns,
          docOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          errorContrast: +((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)).toFixed(2),
          errorColor: getComputedStyle(err).color,
          viewportW: window.innerWidth,
          inputVisible: ir.left >= -1 && ir.right <= window.innerWidth + 1,
          errorVisibleInViewport: er.left >= -1 && er.right <= window.innerWidth + 1,
          btnsInViewport: btns.every((b) => b.left >= -1 && b.right <= window.innerWidth + 1 && b.h >= 43),
        };
      });
      const ok =
        !info.errHidden &&
        /时间无效，请输入 00:00 至 23:59 之间的时间。/.test(info.errText) &&
        info.inputW === before.inputW &&
        info.inputH === before.inputH &&
        info.formW === before.formW &&
        info.errTop >= info.inputBottom - 1 &&
        info.errW >= info.inputW - 2 &&
        JSON.stringify(info.btns.map((b) => ({ w: b.w, h: b.h }))) === JSON.stringify(before.btns) &&
        !info.docOverflowX &&
        info.inputVisible &&
        info.errorVisibleInViewport &&
        info.btnsInViewport &&
        info.errorContrast >= 4.5 &&
        errs.length === 0;
      check("v3212-visual", `${w}×${h} ${theme}: schedule error stays inline without layout break, overflow or low contrast`, ok, { before, info, errs });
      await ctx.close();
    }
  }
}

/* --- Final patch: secondary page title dedupe --- */
{
  const patchViewports = [[320, 568], [390, 844], [430, 932], [1024, 768], [1440, 900]];
  for (const theme of ["light", "dark"]) {
    for (const [w, h] of patchViewports) {
      const { ctx, page, errs } = await newPage({ width: w, height: h, theme });
      const inspect = (expected) =>
        page.evaluate((expectedText) => {
          const visible = (el) => {
            if (!el) return false;
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
          };
          const heads = [...document.querySelectorAll(".manage-content h1, .manage-content .detail-title")].filter(visible);
          const texts = heads.map((e) => e.textContent.trim());
          const head = heads[0];
          const cs = head ? getComputedStyle(head) : null;
          const r = head?.getBoundingClientRect();
          const nav = document.querySelector(".mg-detail-page-head");
          const nr = nav?.getBoundingClientRect();
          const back = nav?.querySelector(".mg-detail-back");
          const form = document.querySelector("#auto-form")?.getBoundingClientRect();
          const content = document.querySelector(".manage-content");
          const allText = content?.innerText || "";
          return {
            headings: texts,
            count: heads.length,
            text: texts[0] || "",
            occurrences: allText.split(expectedText).length - 1,
            fontSize: cs?.fontSize,
            fontWeight: cs?.fontWeight,
            textAlign: cs?.textAlign,
            formTop: form ? Math.round(form.top) : 0,
            gap: form && nr ? Math.round(form.top - nr.bottom) : null,
            backVisible: visible(back),
            backText: back?.textContent.trim() || "",
            hasDetailHead: Boolean(document.querySelector(".manage-content .mg-detail-head")),
            docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            headTop: r ? Math.round(r.top) : 0,
          };
        }, expected);
      await openV32(page, "automation", "state=create", { theme });
      const create = await inspect("新建任务");
      await openV32(page, "automation", "state=edit&task=dep-health", { theme });
      const edit = await inspect("编辑任务");
      const mobile = w < 900;
      const validTitle = (info, title, backLabel) => {
        const typography = mobile
          ? info.textAlign === "center" && info.fontSize === "17px" && info.fontWeight === "600"
          : info.textAlign === "left" && info.fontSize === "22px" && info.fontWeight === "600";
        return (
          info.count === 1 &&
          info.text === title &&
          info.occurrences === 1 &&
          info.backVisible &&
          info.backText === backLabel &&
          typography &&
          !info.hasDetailHead &&
          !info.docOverflow &&
          info.gap !== null &&
          info.gap >= 6 &&
          info.gap <= 20
        );
      };
      const ok = validTitle(create, "新建任务", "自动化") && validTitle(edit, "编辑任务", "任务详情") && errs.length === 0;
      check("v3212-patch-titles", `${w}×${h} ${theme}: create/edit have one visible title, matching nav style and natural form spacing`, ok, { create, edit, mobile, errs });
      await ctx.close();
    }
  }

  // Check settings/connection/detail/log secondary pages for duplicated page titles.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    const pages = [
      ["settings", "state=add-model", "添加模型连接"],
      ["settings", "state=web", "联网搜索"],
      ["settings", "state=models", "模型与凭据"],
      ["settings", "state=connection&connection=deepseek-personal", "连接详情"],
      ["automation", "state=detail&task=dep-health", "任务详情"],
      ["ops", "state=logs&app=larness-web", "日志"],
    ];
    const results = [];
    for (const [screen, params, expected] of pages) {
      await openV32(page, screen, params);
      const info = await page.evaluate((expectedText) => {
        const visible = (el) => {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
        };
        const headings = [...document.querySelectorAll(".manage-content h1, .manage-content h2, .manage-content .detail-title")].filter(visible).map((e) => e.textContent.trim());
        return {
          headings,
          expectedCount: headings.filter((t) => t === expectedText).length,
          duplicateHeadingTexts: [...new Set(headings.filter((t, i) => headings.indexOf(t) !== i))],
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        };
      }, expected);
      results.push({ screen, params, expected, ...info });
      check("v3212-patch-titles", `${screen} ${params}: expected title "${expected}" appears once and headings are not duplicated`, info.expectedCount === 1 && info.duplicateHeadingTexts.length === 0 && !info.overflow, info);
    }
    check("v3212-patch-titles", "settings/automation/ops secondary pages checked without page errors", errs.length === 0 && results.length === pages.length, errs.join(" | "));
    await ctx.close();
  }

  // Edit model connection is a sheet with a single visible title and no duplicate body heading.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "settings", "state=connection&connection=deepseek-personal");
    await page.click('[data-action="open-edit-connection"]');
    await page.waitForTimeout(140);
    const info = await page.evaluate(() => {
      const sheet = document.querySelector(".bottom-sheet");
      const visible = (el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
      };
      const headings = sheet ? [...sheet.querySelectorAll("h1, h2, h3, .sheet-title")].filter(visible).map((e) => e.textContent.trim()) : [];
      return {
        headings,
        titleCount: headings.filter((t) => t === "编辑连接名称").length,
        bodyHeadings: sheet ? [...sheet.querySelectorAll(".mg-sheet-form h1, .mg-sheet-form h2, .mg-sheet-form h3")].filter(visible).length : -1,
        inputVisible: Boolean(sheet?.querySelector("#edit-alias")),
      };
    });
    check("v3212-patch-titles", "edit connection sheet has one visible title and no duplicate form heading", info.titleCount === 1 && info.headings.length === 1 && info.bodyHeadings === 0 && info.inputVisible && errs.length === 0, { info, errs });
    await ctx.close();
  }
}

/* --- Final patch: complex schedule basic validation --- */
{
  const HINT = "请输入有效的运行计划，例如每天 09:00。";
  const INVALID_TIME = "时间无效，请输入 00:00 至 23:59 之间的时间。";

  async function checkBlockedComplex(schedule, expectedMsg) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await page.goto(`${v32Base}?screen=automation&state=edit&task=dep-health&embed=1`);
    await page.waitForTimeout(180);
    const baseline = await v3212Snap(page);
    await page.fill("#auto-name", "保留名称");
    await page.fill("#auto-cmd", "保留命令");
    await page.fill("#auto-schedule", schedule);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(140);
    const blocked = await v3212Snap(page);
    const focusId = await page.evaluate(() => document.activeElement?.id || "");
    await page.fill("#auto-schedule", "每天 09:00");
    await page.waitForTimeout(60);
    const cleared = await page.evaluate(() => ({
      hidden: document.querySelector("#auto-schedule-error")?.hidden === true,
      invalid: document.querySelector("#auto-schedule")?.getAttribute("aria-invalid"),
    }));
    const ok =
      blocked.view === "edit" &&
      blocked.route.task === "dep-health" &&
      blocked.activeId === "dep-health" &&
      blocked.draft?.taskId === "dep-health" &&
      blocked.form?.name === "保留名称" &&
      blocked.form?.command === "保留命令" &&
      blocked.form?.schedule === schedule &&
      blocked.scheduleErrorVisible &&
      blocked.scheduleErrorText === expectedMsg &&
      blocked.scheduleInvalid === "true" &&
      focusId === "auto-schedule" &&
      v3212TaskEquals(blocked.tasks["dep-health"], V3212_A) &&
      v3212OthersUnchanged(blocked.tasks, baseline, ["dep-health"]) &&
      cleared.hidden &&
      !cleared.invalid &&
      errs.length === 0;
    check("v3212-patch-schedule", `illegal complex "${schedule}" is blocked, preserves fields/task and clears after correction`, ok, { blocked: { view: blocked.view, form: blocked.form, error: blocked.scheduleErrorText, focusId, task: blocked.tasks["dep-health"] }, cleared, errs });
    await ctx.close();
  }

  for (const schedule of ["每0分钟", "每0小时", "每0天", "每0周", "每0个月", "每0.0小时", "每-1分钟"]) await checkBlockedComplex(schedule, HINT);
  for (const schedule of [
    "99 99 * * *",
    "60 9 * * *",
    "0 24 * * *",
    "0 9 32 * *",
    "0 9 * 13 *",
    "0 9 * * 8",
    "*/0 * * * *",
    "*/-1 * * * *",
    "0,,5 9 * * *",
    "5-1 9 * * *",
    "0 9 * * 1-8",
    "*/1.5 * * * *",
    "0 9 * * * *",
    "0 9 * *",
  ]) await checkBlockedComplex(schedule, HINT);

  // Invalid complex expressions on create also add no task.
  for (const schedule of ["每0分钟", "99 99 * * *"]) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "");
    const baseline = await v3212Snap(page);
    await page.click(".mg-add-btn");
    await page.waitForTimeout(100);
    await page.fill("#auto-name", "不应创建");
    await page.fill("#auto-cmd", "echo no");
    await page.fill("#auto-schedule", schedule);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(140);
    const blocked = await v3212Snap(page);
    const focusId = await page.evaluate(() => document.activeElement?.id || "");
    const ok =
      blocked.view === "create" &&
      blocked.scheduleErrorVisible &&
      blocked.scheduleErrorText === HINT &&
      blocked.scheduleInvalid === "true" &&
      focusId === "auto-schedule" &&
      blocked.form?.name === "不应创建" &&
      blocked.form?.command === "echo no" &&
      blocked.form?.schedule === schedule &&
      blocked.taskCount === baseline.taskCount &&
      v3212OthersUnchanged(blocked.tasks, baseline) &&
      errs.length === 0;
    check("v3212-patch-schedule", `create with illegal complex "${schedule}" is blocked and adds no task`, ok, { blocked: { view: blocked.view, form: blocked.form, error: blocked.scheduleErrorText, focusId, taskCount: blocked.taskCount }, errs });
    await ctx.close();
  }

  // Legal complex schedules continue to save and show 待重新计算.
  for (const schedule of [
    "0 9 * * *",
    "30 18 * * *",
    "*/5 * * * *",
    "0 9 * * 1-5",
    "0 8,12,18 * * *",
    "0 0 1 * *",
    "0 9 * * 7",
    "0 9 * * 0-7",
    "0 9 */2 * *",
    "0 9 * 1-12/2 *",
    "每 30 分钟",
    "每2小时",
    "每0.5小时",
    "每半小时",
    "每小时",
    "每月 1 日 09:00",
    "每周一、周三 09:00",
  ]) {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "");
    const baseline = await v3212Snap(page);
    await page.click(".mg-add-btn");
    await page.waitForTimeout(100);
    await page.fill("#auto-name", "合法复杂计划");
    await page.fill("#auto-cmd", "echo complex");
    await page.fill("#auto-schedule", schedule);
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(180);
    const snap = await v3212Snap(page);
    const created = Object.values(snap.tasks).find((t) => t.name === "合法复杂计划");
    const ok =
      snap.view === "detail" &&
      snap.draft === null &&
      created &&
      created.schedule === schedule &&
      created.nextRun === "待重新计算" &&
      snap.taskCount === baseline.taskCount + 1 &&
      v3212OthersUnchanged(snap.tasks, baseline) &&
      errs.length === 0;
    check("v3212-patch-schedule", `legal complex "${schedule}" saves and stays 待重新计算`, ok, { view: snap.view, created, errs });
    await ctx.close();
  }

  // Last-round history recovery plus illegal complex edit never overwrites the saved task.
  {
    const { ctx, page, errs } = await newPage({ width: 390, height: 844 });
    await openV32(page, "automation", "state=list");
    await page.locator(".mg-list-pane .mg-list-main").first().click();
    await page.waitForTimeout(110);
    await page.locator(".mg-detail-content [data-action='auto-edit']").first().click();
    await page.waitForTimeout(110);
    await page.fill("#auto-schedule", "每天 07:45");
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(170);
    await page.goForward();
    await page.waitForTimeout(180);
    const restored = await v3212Snap(page);
    const titleInfo = await page.evaluate(() => {
      const heads = [...document.querySelectorAll(".manage-content h1, .manage-content .detail-title")].filter((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return cs.display !== "none" && r.width > 0 && r.height > 0;
      });
      return { count: heads.length, text: heads[0]?.textContent.trim() || "" };
    });
    await page.fill("#auto-schedule", "每0分钟");
    await page.click("#auto-form [data-action='auto-save']");
    await page.waitForTimeout(140);
    const blocked = await v3212Snap(page);
    await page.fill("#auto-schedule", "每天 07:45");
    await page.waitForTimeout(60);
    const cleared = await page.evaluate(() => document.querySelector("#auto-schedule-error")?.hidden === true);
    const ok =
      restored.view === "edit" &&
      restored.route.task === "dep-health" &&
      restored.activeId === "dep-health" &&
      restored.draft?.taskId === "dep-health" &&
      restored.form?.schedule === "每天 07:45" &&
      restored.title === "编辑任务" &&
      titleInfo.count === 1 &&
      titleInfo.text === "编辑任务" &&
      restored.tasks["dep-health"].schedule === "每天 07:45" &&
      blocked.view === "edit" &&
      blocked.scheduleErrorVisible &&
      blocked.scheduleErrorText === HINT &&
      blocked.tasks["dep-health"].schedule === "每天 07:45" &&
      cleared &&
      errs.length === 0;
    check("v3212-patch-schedule", "edit history recovery still rebuilds saved draft; illegal complex does not overwrite it", ok, { restored: { view: restored.view, title: restored.title, form: restored.form, draft: restored.draft, task: restored.tasks["dep-health"] }, blocked: { error: blocked.scheduleErrorText, task: blocked.tasks["dep-health"] }, titleInfo, cleared, errs });
    await ctx.close();
  }
}

/* ---------------- Finalize report ---------------- */
report.summary = {
  checksTotal: report.checks.length,
  checksPassed: report.checks.filter((c) => c.pass).length,
  checksFailed: report.checks.filter((c) => !c.pass).length,
  screenshots: report.screenshots.length,
  failures: report.failures.slice(),
};
if (!skipShots) {
  writeFileSync(resolve(here, "verification-report.json"), JSON.stringify(report, null, 2));
  writeFileSync(resolve(here, "js/report-summary.js"), `// Generated by capture.mjs\nwindow.V32Report = ${JSON.stringify({ version: report.version, generatedAt: report.generatedAt, matrix: report.matrix, summary: report.summary }, null, 2)};\n`);
}
await browser.close();
console.log(JSON.stringify(report.summary, null, 2));
if (report.failures.length) {
  console.error("\nFailures:\n" + report.failures.map((f) => " - " + f).join("\n"));
  process.exitCode = 1;
}
