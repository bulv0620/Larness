import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const EXPECTED_STATE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
