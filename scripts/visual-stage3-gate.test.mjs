import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  acceptanceConclusion,
  sha256File,
  validateBaselineManifest,
  validateExpectedManifest,
  validateStateIdSet,
  validateStateIdNames,
} from "./visual-stage3-gate.mjs";

test("complete state set rejects missing, duplicate, wrong and unexpected ids", () => {
  const expected = ["state-a", "state-b", "state-c"];
  assert.equal(validateStateIdSet(expected, expected).ok, true);
  assert.equal(validateStateIdSet(["state-a", "state-b"], expected).ok, false);
  assert.equal(validateStateIdSet(["state-a", "state-a", "state-b", "state-c"], expected).ok, false);
  assert.equal(validateStateIdSet(["state-a", "state-b", "state-c", "extra"], expected).ok, false);
  assert.deepEqual(validateStateIdNames(["Bad_Name", "state-a"]), ["Bad_Name"]);
  const result = validateStateIdSet(["state-a", "state-a", "Wrong"], expected);
  assert.ok(result.errors.some((line) => line.includes("duplicate")));
  assert.ok(result.errors.some((line) => line.includes("malformed")));
  assert.ok(result.errors.some((line) => line.includes("missing expected")));
});
test("expected manifest must match matrix ids without duplicates", () => {
  assert.equal(validateExpectedManifest({ count: 2, ids: ["a", "b"] }, ["a", "b"]).ok, true);
  assert.equal(validateExpectedManifest({ count: 1, ids: ["a", "b"] }, ["a", "b"]).ok, false);
  assert.equal(validateExpectedManifest({ count: 2, ids: ["a", "a"] }, ["a", "b"]).ok, false);
  assert.equal(validateExpectedManifest({ count: 2, ids: ["a", "c"] }, ["a", "b"]).ok, false);
});
test("missing or altered regression baselines fail complete gate", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "stage3-gate-"));
  try {
    writeFileSync(path.join(dir, "one.png"), "baseline");
    const hash = sha256File(path.join(dir, "one.png"));
    const manifest = { samples: 1, files: [{ id: "one", file: "one.png", sha256: hash, bytes: 8 }] };
    assert.equal(validateBaselineManifest(dir, manifest).ok, true);
    assert.equal(validateBaselineManifest(dir, { samples: 2, files: [...manifest.files, { id: "two", file: "two.png", sha256: "x" }] }).ok, false);
    writeFileSync(path.join(dir, "one.png"), "changed");
    assert.equal(validateBaselineManifest(dir, manifest).ok, false);
    const empty = mkdtempSync(path.join(tmpdir(), "stage3-gate-empty-"));
    mkdirSync(path.join(empty, "nested"));
    rmSync(empty, { recursive: true, force: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("partial runs never claim a complete pass", () => {
  assert.equal(acceptanceConclusion({ partial: true, failures: 0, contrastFailures: 0, secretHits: 0, prototypeComplete: false, regressionComplete: false }), "partial-pass");
  assert.equal(acceptanceConclusion({ partial: true, failures: 1, contrastFailures: 0, secretHits: 0, prototypeComplete: false, regressionComplete: false }), "partial-failed");
  assert.equal(acceptanceConclusion({ partial: false, failures: 0, contrastFailures: 0, secretHits: 0, prototypeComplete: true, regressionComplete: true }), "passed");
  assert.equal(acceptanceConclusion({ partial: false, failures: 0, contrastFailures: 0, secretHits: 0, prototypeComplete: false, regressionComplete: true }), "failed");
});
