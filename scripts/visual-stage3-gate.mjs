import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const EXPECTED_STATE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const STAGE3_EXPECTED_MANIFEST_PATH =
  "specs/156-web-conversation-workspace/baselines/stage3-expected-states.v2.json";
export const STAGE3_PARTIAL_EVIDENCE_DIR = ".artifacts/visual/156-partial";
export const STAGE3_FULL_EVIDENCE_DIR = ".artifacts/visual/156";

/** Committed baselines are read-only; changes create a new versioned manifest. */
export function matrixChangeRecovery(manifestPath = STAGE3_EXPECTED_MANIFEST_PATH) {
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

/** Partial runs have completely separate evidence and secret-scan outputs. */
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

/**
 * Complete acceptance requires the exact, duplicate-free expected state id
 * set. Missing, unexpected, duplicate and malformed names are all errors.
 */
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

export function validateBaselineManifest(dir, manifest) {
  const errors = [];
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    return { ok: false, errors: ["baseline manifest is missing or has no files"] };
  }
  if (manifest.samples !== manifest.files.length) {
    errors.push(`baseline manifest samples ${manifest.samples} != files ${manifest.files.length}`);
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

export function acceptanceConclusion({ partial, failures, contrastFailures, secretHits, prototypeComplete, regressionComplete }) {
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

/**
 * Only the explicit workspace-list failure new-chat state may disable the
 * attachment control and skip its center hit test. Every other centered
 * new-chat state must expose an enabled attachment button whose center hits.
 */
export function composerToolbarIssues(state, toolbarItems) {
  const issues = [];
  if (state.kind !== "new-chat" || state.expectDialog !== null) return issues;
  const items = toolbarItems ?? [];
  for (const item of items) {
    if (item.label === "添加附件") continue;
    if (item.hit === false) {
      issues.push(`composer toolbar item center not hit-testable: ${item.label}`);
    }
  }
  const attachment = items.find((item) => item.label === "添加附件");
  if (!attachment) {
    issues.push("composer attachment control missing");
    return issues;
  }
  if (state.expectedWorkspaceStatus === "error") {
    if (attachment.disabled !== true) {
      issues.push("attachment control should be disabled while workspace failed");
    }
    return issues;
  }
  if (attachment.disabled === true) {
    issues.push("attachment control unexpectedly disabled");
  }
  if (attachment.hit !== true) {
    issues.push("attachment control center not hit-testable");
  }
  if (state.wrappedComposer === true || state.expectedWorkspaceStatus === "error") {
    return issues;
  }
  const positioned = (prefix) =>
    items.find(
      (item) => item.label.startsWith(prefix) && Number.isFinite(item.x),
    ) ?? null;
  const attachmentItem = positioned("添加附件");
  const projectItem = positioned("目标项目：");
  const modelItem = positioned("模型与思考：");
  const policyItem = positioned("审批策略：");
  const actionItem =
    items.find(
      (item) => /^(发送消息|停止执行)$/.test(item.label) && Number.isFinite(item.x),
    ) ?? null;
  const ordered = [
    ["添加附件", attachmentItem],
    ...(projectItem === null ? [] : [["目标项目", projectItem]]),
    ["模型与思考", modelItem],
    ["审批策略", policyItem],
    ["发送/停止", actionItem],
  ].filter(([, item]) => item !== null);
  for (let index = 1; index < ordered.length; index += 1) {
    const [previousName, previous] = ordered[index - 1];
    const [name, current] = ordered[index];
    if (!(previous.x < current.x)) {
      issues.push(
        `composer toolbar order expected ${previousName} before ${name}: ${previous.x} >= ${current.x}`,
      );
    }
  }
  return issues;
}
