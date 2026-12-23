import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const EXPECTED_STATE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const STAGE4_EXPECTED_MANIFEST_PATH =
  "specs/157-web-resources/baselines/stage4-expected-states.json";
export const STAGE4_FULL_EVIDENCE_DIR = ".artifacts/visual/157";
export const STAGE4_PARTIAL_EVIDENCE_DIR = ".artifacts/visual/157-partial";
export const STAGE4_BASELINE_DIR = "specs/157-web-resources/baselines/stage4-v2";
export const STAGE4_BASELINE_MANIFEST_PATH = `${STAGE4_BASELINE_DIR}/manifest.json`;
export const STAGE3_BASELINE_DIR =
  "specs/156-web-conversation-workspace/baselines/stage2-155";

/** Complete gate pins the exact curated 22 baseline IDs, not just the count. */
export const STAGE4_CURATED_BASELINE_IDS = Object.freeze([
  "layout-1440x900-light",
  "layout-1440x900-dark",
  "layout-1024x768-light",
  "layout-768x1024-light",
  "layout-fullwidth-1440x900-dark",
  "files-editor-1440x900-light",
  "conflict-1440x900-light",
  "git-diff-1440x900-light",
  "git-history-1440x900-dark",
  "terminal-running-1440x900-dark",
  "services-list-1440x900-light",
  "preview-live-1440x900-light",
  "preview-error-1440x900-light",
  "layout-390x844-light",
  "layout-390x844-dark",
  "mobile-git-changes-390x844-light",
  "mobile-terminal-390x844-dark",
  "mobile-services-390x844-dark",
  "mobile-open-views-390x844-light",
  "mobile-safe-area-390x844-light",
  "reg-new-chat-1440x900-light",
  "reg-mobile-settings-390x844-light",
]);

export function sha256Text(value) {
  return createHash("sha256").update(value).digest("hex");
}

export const EMPTY_WORKTREE_STATUS_SHA256 = sha256Text("");

/** Committed baselines are read-only; changes create a new versioned manifest. */
export function matrixChangeRecovery(manifestPath = STAGE4_EXPECTED_MANIFEST_PATH) {
  const versionMatch = /(v)(\d+)(\.json)$/.exec(manifestPath);
  const next = versionMatch
    ? manifestPath.replace(versionMatch[0], `v${Number(versionMatch[2]) + 1}${versionMatch[3]}`)
    : `${manifestPath.replace(/\.json$/, "")}.v2.json`;
  return (
    `Recovery: review the intentional matrix change and add a new versioned manifest ` +
    `(for example ${next}) with the new tests, then update the expected manifest reference in the script. ` +
    `Committed baselines are read-only; scripts/check-artifacts.mjs rejects edits or deletions of tracked baseline files. ` +
    `Never silently drop or rename states and never overwrite an existing baseline manifest.`
  );
}


const PROVENANCE_ENV_KEYS = [
  "os",
  "arch",
  "node",
  "pnpm",
  "playwright",
  "chromium",
  "locale",
  "timezone",
  "deviceScaleFactor",
  "reducedMotion",
  "fixedTime",
];

/**
 * Curated baselines must name a real, clean source commit and environment.
 * The legacy `sourceManifest*` fields pointed at an uncommitted local file and
 * are rejected in versioned baseline manifests.
 */
export function validateBaselineProvenance(manifest) {
  const errors = [];
  const provenance = manifest?.provenance;
  if (!provenance || typeof provenance !== "object" || Array.isArray(provenance)) {
    return { ok: false, errors: ["baseline provenance is missing"] };
  }
  if (
    typeof provenance.sourceCommit !== "string" ||
    !/^[0-9a-f]{40}$/.test(provenance.sourceCommit)
  ) {
    errors.push("provenance.sourceCommit must be a full 40-character commit SHA");
  }
  if (provenance.sourceWorktree?.clean !== true) {
    errors.push("provenance.sourceWorktree.clean must be true");
  }
  if (
    typeof provenance.sourceWorktree?.statusSha256 !== "string" ||
    !/^[0-9a-f]{64}$/.test(provenance.sourceWorktree.statusSha256)
  ) {
    errors.push("provenance.sourceWorktree.statusSha256 must be a SHA-256");
  } else if (
    provenance.sourceWorktree?.clean === true &&
    provenance.sourceWorktree.statusSha256 !== EMPTY_WORKTREE_STATUS_SHA256
  ) {
    errors.push(
      `provenance.sourceWorktree.statusSha256 must equal sha256("") (${EMPTY_WORKTREE_STATUS_SHA256}) when sourceWorktree.clean is true`,
    );
  }
  if (
    typeof provenance.capturedAt !== "string" ||
    Number.isNaN(Date.parse(provenance.capturedAt))
  ) {
    errors.push("provenance.capturedAt must be an ISO timestamp");
  }
  if (typeof provenance.sourceEvidence !== "string" || provenance.sourceEvidence.trim() === "") {
    errors.push("provenance.sourceEvidence is required");
  }
  const environment = provenance.environment;
  for (const key of PROVENANCE_ENV_KEYS) {
    if (
      environment === null ||
      typeof environment !== "object" ||
      environment[key] === undefined ||
      environment[key] === null ||
      environment[key] === ""
    ) {
      errors.push(`provenance.environment.${key} is required`);
    }
  }
  if ("sourceManifestSha256" in manifest || "sourceManifestCommit" in manifest) {
    errors.push("legacy sourceManifest fields are not allowed in versioned baselines");
  }
  if (provenance.sourceManifestSha256 !== undefined) {
    errors.push("provenance.sourceManifestSha256 is not allowed without an archived source manifest");
  }
  return { ok: errors.length === 0, errors };
}

export function evidenceScope({ partial, evidenceDir, partialDir }) {
  const runDir = partial ? partialDir : evidenceDir;
  return {
    runDir,
    secretScanPath: `${runDir}/secret-scan.json`,
    manifestPath: `${runDir}/manifest.json`,
    isolatedFromFull: partial ? !partialDir.startsWith(`${evidenceDir}/`) : true,
  };
}

export function validateStateIdNames(ids) {
  return ids.filter((id) => typeof id !== "string" || !EXPECTED_STATE_ID_PATTERN.test(id));
}

export function validateStateIdSet(actualIds, expectedIds) {
  const errors = [];
  const actual = new Map();
  const expected = new Set(expectedIds);
  for (const id of actualIds) {
    const count = actual.get(id) ?? 0;
    actual.set(id, count + 1);
    if (count === 1) errors.push(`duplicate visual state id: ${id}`);
  }
  for (const id of validateStateIdNames(actualIds)) {
    errors.push(`malformed visual state id: ${String(id)}`);
  }
  const missing = [...expected].filter((id) => !actual.has(id)).sort();
  const unexpected = [...actual.keys()].filter((id) => !expected.has(id)).sort();
  for (const id of missing) errors.push(`missing expected visual state: ${id}`);
  for (const id of unexpected) errors.push(`unexpected visual state: ${id}`);
  return {
    ok: errors.length === 0,
    errors,
    missing,
    unexpected,
    duplicates: [...actual.entries()].filter(([, count]) => count > 1).map(([id]) => id),
  };
}

export function validateExpectedManifest(manifest, ids) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || !Array.isArray(manifest.ids)) {
    return { ok: false, errors: ["expected state manifest is missing or malformed"] };
  }
  if (manifest.count !== manifest.ids.length) {
    errors.push(`expected state manifest count ${manifest.count} != ids ${manifest.ids.length}`);
  }
  const expectedSet = new Set(ids);
  for (const id of manifest.ids) {
    if (!expectedSet.has(id)) errors.push(`expected manifest id not in current matrix: ${id}`);
  }
  for (const id of expectedSet) {
    if (!manifest.ids.includes(id)) errors.push(`expected manifest missing current id: ${id}`);
  }
  const duplicates = manifest.ids.filter((id, index) => manifest.ids.indexOf(id) !== index);
  for (const id of new Set(duplicates)) errors.push(`expected manifest duplicate id: ${id}`);
  return { ok: errors.length === 0, errors };
}

export function findMissingFiles(ids, dir, suffix = ".png") {
  return ids.filter((id) => !existsSync(path.join(dir, `${id}${suffix}`)));
}

export function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function validateBaselineManifest(dir, manifest, expectedIds = null) {
  const errors = [];
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    return { ok: false, errors: ["baseline manifest is missing or has no files"] };
  }
  if (manifest.samples !== manifest.files.length) {
    errors.push(`baseline manifest samples ${manifest.samples} != files ${manifest.files.length}`);
  }
  if (expectedIds !== null) {
    const expectedSet = new Set(expectedIds);
    const seen = new Map();
    for (const entry of manifest.files) {
      const id = entry?.id;
      if (typeof id !== "string" || id.trim() === "") {
        errors.push("baseline manifest entry is missing an id");
        continue;
      }
      const count = seen.get(id) ?? 0;
      seen.set(id, count + 1);
      if (count === 1) errors.push(`duplicate baseline id: ${id}`);
      if (!expectedSet.has(id)) errors.push(`unexpected baseline id: ${id}`);
    }
    const missing = [...expectedSet].filter((id) => !seen.has(id)).sort();
    for (const id of missing) errors.push(`missing baseline id: ${id}`);
    if (manifest.samples !== expectedIds.length) {
      errors.push(
        `baseline manifest samples ${manifest.samples} != curated baseline ids ${expectedIds.length}`,
      );
    }
  }
  for (const entry of manifest.files) {
    const file = path.join(dir, entry.file ?? `${entry.id}.png`);
    if (!existsSync(file)) {
      errors.push(`missing baseline file: ${entry.file ?? `${entry.id}.png`}`);
      continue;
    }
    const hash = sha256File(file);
    if (hash !== entry.sha256) {
      errors.push(`baseline hash mismatch: ${entry.id} expected ${entry.sha256} got ${hash}`);
    }
    if (entry.bytes !== undefined) {
      const bytes = readFileSync(file).length;
      if (bytes !== entry.bytes) errors.push(`baseline size mismatch: ${entry.id}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * When local full-run evidence exists it must corroborate the committed
 * baseline provenance. A later clean commit may be accepted when the caller
 * has verified provenance.sourceCommit is its ancestor; worktree fields must
 * always match exactly (catching a dirty capture falsely claimed as clean).
 */
export function validateLocalEvidenceProvenance(
  localManifest,
  provenance,
  { sourceCommitIsAncestor = false } = {},
) {
  if (localManifest === null || localManifest === undefined) {
    return { ok: true, present: false, errors: [] };
  }
  const errors = [];
  if (typeof localManifest !== "object" || Array.isArray(localManifest)) {
    return { ok: false, present: true, errors: ["local evidence manifest is malformed"] };
  }
  if (localManifest.partial !== false || localManifest.acceptanceScope !== "full") {
    errors.push("local evidence manifest must be a complete (non-partial) run");
  }
  if (
    typeof localManifest.commit !== "string" ||
    !/^[0-9a-f]{40}$/.test(localManifest.commit)
  ) {
    errors.push("local evidence manifest commit must be a full 40-character commit SHA");
  } else if (
    typeof provenance?.sourceCommit === "string" &&
    localManifest.commit !== provenance.sourceCommit &&
    sourceCommitIsAncestor !== true
  ) {
    errors.push(
      `local evidence manifest commit ${localManifest.commit} does not match baseline provenance sourceCommit ${provenance.sourceCommit}`,
    );
  }
  const localWorktree = localManifest.worktree;
  const baselineWorktree = provenance?.sourceWorktree;
  if (
    localWorktree === null ||
    typeof localWorktree !== "object" ||
    Array.isArray(localWorktree)
  ) {
    errors.push("local evidence manifest worktree is missing or malformed");
  } else if (baselineWorktree && typeof baselineWorktree === "object") {
    if (localWorktree.clean !== baselineWorktree.clean) {
      errors.push(
        `local evidence worktree.clean ${String(localWorktree.clean)} != baseline provenance ${String(baselineWorktree.clean)}`,
      );
    }
    if (localWorktree.statusSha256 !== baselineWorktree.statusSha256) {
      errors.push(
        `local evidence worktree.statusSha256 ${String(localWorktree.statusSha256)} != baseline provenance ${String(baselineWorktree.statusSha256)}`,
      );
    }
  }
  return { ok: errors.length === 0, present: true, errors };
}

export function acceptanceConclusion({
  partial,
  failures,
  contrastFailures,
  secretHits,
  prototypeComplete,
  regressionComplete,
}) {
  if (partial) {
    return failures > 0 || contrastFailures > 0 || secretHits > 0
      ? "partial-failed"
      : "partial-pass";
  }
  const failed =
    failures > 0 ||
    contrastFailures > 0 ||
    secretHits > 0 ||
    !prototypeComplete ||
    !regressionComplete;
  return failed ? "failed" : "passed";
}

export function parseColor(input) {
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
  const modern = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/.exec(
    value,
  );
  if (modern !== null) {
    return {
      r: Number(modern[1]) * 255,
      g: Number(modern[2]) * 255,
      b: Number(modern[3]) * 255,
      a: modern[4] === undefined ? 1 : Number(modern[4]),
    };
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

export function luminance(rgb) {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(foreground, background) {
  const base = parseColor(background);
  const fg = composite(parseColor(foreground), base);
  const l1 = luminance(fg);
  const l2 = luminance(base);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function contrastPairIssues(pairs) {
  return pairs
    .filter((pair) => contrastRatio(pair.foreground, pair.background) < pair.threshold)
    .map(
      (pair) =>
        `contrast ${pair.foregroundRole}/${pair.backgroundRole}: ${contrastRatio(pair.foreground, pair.background).toFixed(2)} < ${pair.threshold}`,
    );
}

/** Mobile/coarse-pointer controls must stay at least 44px in both directions. */
export function touchTargetIssues(viewportWidth, targets) {
  if (viewportWidth >= 768) return [];
  const issues = [];
  for (const target of targets) {
    if (target.width < 43.5 || target.height < 43.5) {
      issues.push(
        `touch target ${target.label} ${target.width.toFixed(1)}x${target.height.toFixed(1)} < 44x44`,
      );
    }
  }
  return issues;
}

/**
 * Preview isolation checks operate only on booleans/metadata; the actual ticket
 * value must never be written into evidence output.
 */
export function previewIsolationIssues(meta) {
  const issues = [];
  if (!meta) return issues;
  if (meta.sandbox !== "allow-scripts allow-forms allow-same-origin") {
    issues.push(`iframe sandbox changed: ${meta.sandbox}`);
  }
  if (meta.referrerPolicy !== "no-referrer") issues.push("iframe referrerPolicy is not no-referrer");
  if (meta.frameSrc !== "about:blank") issues.push("iframe navigates directly by URL");
  if (meta.textInputs > 0) issues.push("preview accepts arbitrary URL/port input");
  if (meta.urlContainsTicket || meta.storageContainsTicket || meta.bodyContainsTicket) {
    issues.push("preview ticket leaked into URL/storage/visible text");
  }
  if (meta.sameOriginFallback) issues.push("preview fell back to same-origin iframe");
  if (meta.hiddenSignedAgain) issues.push("hidden preview requested a new ticket");
  return issues;
}
