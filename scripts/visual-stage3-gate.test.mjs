import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  acceptanceConclusion,
  composerToolbarIssues,
  evidenceScope,
  matrixChangeRecovery,
  sha256File,
  STAGE3_EXPECTED_MANIFEST_PATH,
  STAGE3_FULL_EVIDENCE_DIR,
  STAGE3_PARTIAL_EVIDENCE_DIR,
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

test("matrix recovery points to a new versioned manifest without touching read-only baselines", () => {
  assert.match(STAGE3_EXPECTED_MANIFEST_PATH, /stage3-expected-states\.v2\.json$/);
  const guidance = matrixChangeRecovery();
  assert.match(guidance, /new versioned manifest/);
  assert.match(guidance, /read-only/);
  assert.match(guidance, /check-artifacts\.mjs/);
  assert.match(guidance, /stage3-expected-states\.v3\.json/);
  assert.doesNotMatch(guidance, /update specs\/156-web-conversation-workspace\/baselines\/stage3-expected-states\.json/);
});
test("partial evidence and secret scan stay outside the complete evidence directory", () => {
  const full = evidenceScope({
    partial: false,
    evidenceDir: STAGE3_FULL_EVIDENCE_DIR,
    partialDir: STAGE3_PARTIAL_EVIDENCE_DIR,
  });
  const partial = evidenceScope({
    partial: true,
    evidenceDir: STAGE3_FULL_EVIDENCE_DIR,
    partialDir: STAGE3_PARTIAL_EVIDENCE_DIR,
  });
  assert.equal(full.runDir, STAGE3_FULL_EVIDENCE_DIR);
  assert.equal(full.isolatedFromFull, true);
  assert.equal(partial.runDir, STAGE3_PARTIAL_EVIDENCE_DIR);
  assert.equal(partial.isolatedFromFull, true);
  assert.notEqual(partial.secretScanPath, full.secretScanPath);
  assert.equal(partial.secretScanPath.startsWith(`${STAGE3_FULL_EVIDENCE_DIR}/`), false);
});

test("normal new-chat attachment control must exist, be enabled and hit-testable", () => {
  const state = {
    kind: "new-chat",
    expectDialog: null,
    expectedWorkspaceStatus: "ready",
  };
  const toolbar = [
    { label: "添加附件", disabled: false, hit: true, x: 0 },
    { label: "目标项目：larness", disabled: false, hit: true, x: 42 },
    { label: "模型与思考：DeepSeek Chat", disabled: false, hit: true, x: 150 },
    { label: "审批策略：标准审批", disabled: false, hit: true, x: 300 },
    { label: "发送消息", disabled: true, hit: true, x: 370 },
  ];
  assert.deepEqual(composerToolbarIssues(state, toolbar), []);

  // A mutated normal state that merely disables the attachment button before
  // capture must fail both the enabled check and the center hit check.
  const disabledMutation = toolbar.map((item) =>
    item.label === "添加附件" ? { ...item, disabled: true, hit: false } : item,
  );
  const mutated = composerToolbarIssues(state, disabledMutation);
  assert.ok(mutated.some((line) => line.includes("unexpectedly disabled")));
  assert.ok(mutated.some((line) => line.includes("attachment control center")));

  // The only allowed disabled exemption is the explicit sessions-list failure state.
  const failedWorkspace = { ...state, expectedWorkspaceStatus: "error" };
  const failedToolbar = toolbar.map((item) =>
    item.label === "添加附件" ? { ...item, disabled: true, hit: false } : item,
  );
  assert.deepEqual(composerToolbarIssues(failedWorkspace, failedToolbar), []);
  const failedButEnabled = toolbar.map((item) =>
    item.label === "添加附件" ? { ...item, disabled: false, hit: false } : item,
  );
  assert.deepEqual(
    composerToolbarIssues(failedWorkspace, failedButEnabled),
    ["attachment control should be disabled while workspace failed"],
  );
  assert.deepEqual(
    composerToolbarIssues(failedWorkspace, toolbar.filter((item) => item.label !== "添加附件")),
    ["composer attachment control missing"],
  );
});

test("centered new-chat toolbar order follows attachment, project, model, policy, send", () => {
  const state = { kind: "new-chat", expectDialog: null, expectedWorkspaceStatus: "ready" };
  const toolbar = [
    { label: "添加附件", disabled: false, hit: true, x: 492 },
    { label: "目标项目：larness", disabled: false, hit: true, x: 534 },
    { label: "模型与思考：DeepSeek Chat", disabled: false, hit: true, x: 642 },
    { label: "审批策略：标准审批", disabled: false, hit: true, x: 1100 },
    { label: "发送消息", disabled: true, hit: true, x: 1172 },
  ];
  assert.deepEqual(composerToolbarIssues(state, toolbar), []);
  const swapped = toolbar.map((item) => {
    if (item.label === "添加附件") return { ...item, x: 534 };
    if (item.label.startsWith("目标项目：")) return { ...item, x: 492 };
    return item;
  });
  const issues = composerToolbarIssues(state, swapped);
  assert.ok(issues.some((line) => line.includes("expected 添加附件 before 目标项目")));
});
