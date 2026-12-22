import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  acceptanceConclusion,
  contrastPairIssues,
  contrastRatio,
  evidenceScope,
  matrixChangeRecovery,
  previewIsolationIssues,
  sha256File,
  STAGE4_BASELINE_DIR,
  STAGE4_EXPECTED_MANIFEST_PATH,
  STAGE4_FULL_EVIDENCE_DIR,
  STAGE4_PARTIAL_EVIDENCE_DIR,
  touchTargetIssues,
  validateBaselineManifest,
  validateBaselineProvenance,
  validateExpectedManifest,
  validateStateIdNames,
  validateStateIdSet,
} from "./visual-stage4-gate.mjs";

test("complete stage4 state set rejects missing, duplicate, wrong and unexpected ids", () => {
  const expected = ["layout-1440x900-light", "mobile-files-390x844-dark", "git-changes-1440x900-light"];
  assert.equal(validateStateIdSet(expected, expected).ok, true);
  assert.equal(validateStateIdSet(["layout-1440x900-light"], expected).ok, false);
  assert.equal(
    validateStateIdSet(["layout-1440x900-light", "layout-1440x900-light"], expected).ok,
    false,
  );
  assert.equal(validateStateIdSet(["Bad_Name", ...expected.slice(1)], expected).ok, false);
  assert.deepEqual(validateStateIdNames(["Bad_Name", "ok-id"]), ["Bad_Name"]);
  const result = validateStateIdSet(["layout-1440x900-light", "layout-1440x900-light", "extra"], expected);
  assert.ok(result.errors.some((line) => line.includes("duplicate")));
  assert.ok(result.errors.some((line) => line.includes("missing expected")));
  assert.ok(result.errors.some((line) => line.includes("unexpected")));
});

test("expected manifest must match matrix ids without duplicates", () => {
  assert.equal(validateExpectedManifest({ count: 2, ids: ["a", "b"] }, ["a", "b"]).ok, true);
  assert.equal(validateExpectedManifest({ count: 1, ids: ["a", "b"] }, ["a", "b"]).ok, false);
  assert.equal(validateExpectedManifest({ count: 2, ids: ["a", "a"] }, ["a", "b"]).ok, false);
  assert.equal(validateExpectedManifest({ count: 2, ids: ["a", "c"] }, ["a", "b"]).ok, false);
});

test("missing or altered baselines fail complete gate", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "stage4-gate-"));
  try {
    writeFileSync(path.join(dir, "one.png"), "baseline");
    const hash = sha256File(path.join(dir, "one.png"));
    const manifest = { samples: 1, files: [{ id: "one", file: "one.png", sha256: hash, bytes: 8 }] };
    assert.equal(validateBaselineManifest(dir, manifest).ok, true);
    assert.equal(
      validateBaselineManifest(dir, { samples: 2, files: [{ id: "two", file: "two.png", sha256: "x" }] })
        .ok,
      false,
    );
    writeFileSync(path.join(dir, "one.png"), "changed");
    assert.equal(validateBaselineManifest(dir, manifest).ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("partial runs never claim a complete pass", () => {
  assert.equal(
    acceptanceConclusion({
      partial: true,
      failures: 0,
      contrastFailures: 0,
      secretHits: 0,
      prototypeComplete: false,
      regressionComplete: false,
    }),
    "partial-pass",
  );
  assert.equal(
    acceptanceConclusion({
      partial: true,
      failures: 1,
      contrastFailures: 0,
      secretHits: 0,
      prototypeComplete: false,
      regressionComplete: false,
    }),
    "partial-failed",
  );
  assert.equal(
    acceptanceConclusion({
      partial: false,
      failures: 0,
      contrastFailures: 0,
      secretHits: 0,
      prototypeComplete: true,
      regressionComplete: true,
    }),
    "passed",
  );
  assert.equal(
    acceptanceConclusion({
      partial: false,
      failures: 0,
      contrastFailures: 0,
      secretHits: 0,
      prototypeComplete: false,
      regressionComplete: true,
    }),
    "failed",
  );
});

test("matrix recovery points to a new versioned manifest without touching baselines", () => {
  assert.match(STAGE4_EXPECTED_MANIFEST_PATH, /stage4-expected-states\.json$/);
  const guidance = matrixChangeRecovery();
  assert.match(guidance, /new versioned manifest/);
  assert.match(guidance, /read-only/);
  assert.match(guidance, /stage4-expected-states\.v2\.json/);
  assert.match(STAGE4_BASELINE_DIR, /specs\/157-web-resources\/baselines\/stage4-v2$/);
});

test("partial evidence and secret scan stay outside the complete evidence directory", () => {
  const full = evidenceScope({
    partial: false,
    evidenceDir: STAGE4_FULL_EVIDENCE_DIR,
    partialDir: STAGE4_PARTIAL_EVIDENCE_DIR,
  });
  const partial = evidenceScope({
    partial: true,
    evidenceDir: STAGE4_FULL_EVIDENCE_DIR,
    partialDir: STAGE4_PARTIAL_EVIDENCE_DIR,
  });
  assert.equal(full.runDir, STAGE4_FULL_EVIDENCE_DIR);
  assert.equal(full.isolatedFromFull, true);
  assert.equal(partial.runDir, STAGE4_PARTIAL_EVIDENCE_DIR);
  assert.equal(partial.isolatedFromFull, true);
  assert.notEqual(partial.secretScanPath, full.secretScanPath);
  assert.equal(partial.secretScanPath.startsWith(`${STAGE4_FULL_EVIDENCE_DIR}/`), false);
});

test("contrast ratios reject low-contrast resource token combinations", () => {
  assert.ok(contrastRatio("#1d1d1f", "#ffffff") >= 4.5);
  assert.ok(contrastRatio("#e6e9ef", "#0f1115") >= 4.5);
  const issues = contrastPairIssues([
    {
      foregroundRole: "--ds-text-primary",
      backgroundRole: "--ds-bg-content",
      foreground: "#1d1d1f",
      background: "#1d1d1f",
      threshold: 4.5,
    },
  ]);
  assert.equal(issues.length, 1);
});

test("mobile touch targets require at least 44px in both dimensions", () => {
  assert.deepEqual(touchTargetIssues(1440, [{ label: "small", width: 20, height: 20 }]), []);
  assert.deepEqual(
    touchTargetIssues(390, [{ label: "返回对话", width: 64, height: 44 }]),
    [],
  );
  const issues = touchTargetIssues(390, [
    { label: "Tab", width: 40, height: 44 },
    { label: "Esc", width: 44, height: 38 },
  ]);
  assert.equal(issues.length, 2);
  assert.ok(issues[0].includes("Tab"));
  assert.ok(issues[1].includes("Esc"));
});

test("preview isolation rejects sandbox, URL input, same-origin fallback and ticket leaks", () => {
  const good = {
    sandbox: "allow-scripts allow-forms allow-same-origin",
    referrerPolicy: "no-referrer",
    frameSrc: "about:blank",
    textInputs: 0,
    urlContainsTicket: false,
    storageContainsTicket: false,
    bodyContainsTicket: false,
    sameOriginFallback: false,
    hiddenSignedAgain: false,
  };
  assert.deepEqual(previewIsolationIssues(good), []);
  const issues = previewIsolationIssues({
    ...good,
    sandbox: "allow-scripts",
    textInputs: 1,
    urlContainsTicket: true,
    sameOriginFallback: true,
    hiddenSignedAgain: true,
  });
  assert.equal(issues.length, 5);
  assert.ok(issues.some((line) => line.includes("sandbox")));
  assert.ok(issues.some((line) => line.includes("URL/port")));
  assert.ok(issues.some((line) => line.includes("ticket")));
  assert.ok(issues.some((line) => line.includes("same-origin")));
  assert.ok(issues.some((line) => line.includes("hidden preview")));
});

test("baseline provenance requires a clean reproducible source and rejects legacy manifest fields", () => {
  const valid = {
    provenance: {
      sourceCommit: "a".repeat(40),
      sourceWorktree: { clean: true, statusSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" },
      capturedAt: "2026-12-22T12:00:00.000Z",
      sourceEvidence: ".artifacts/visual/157/screens (local, ignored)",
      environment: {
        os: "darwin 27.0.1",
        arch: "arm64",
        node: "v24.22.2",
        pnpm: "10.34.9",
        playwright: "Version 1.65.0",
        chromium: "Playwright bundled Chromium",
        locale: "zh-CN",
        timezone: "Asia/Shanghai",
        deviceScaleFactor: 1,
        reducedMotion: "reduce",
        fixedTime: "2026-12-22T10:00:00.000Z",
      },
    },
  };
  assert.equal(validateBaselineProvenance(valid).ok, true);
  const invalid = {
    sourceManifestSha256: "0".repeat(64),
    provenance: {
      ...valid.provenance,
      sourceCommit: "short",
      sourceWorktree: { clean: false, statusSha256: "nope" },
      capturedAt: "not-a-date",
      sourceEvidence: "",
      environment: { ...valid.provenance.environment, node: "" },
    },
  };
  const result = validateBaselineProvenance(invalid);
  assert.equal(result.ok, false);
  for (const fragment of ["sourceCommit", "clean", "statusSha256", "capturedAt", "sourceEvidence", "environment.node", "sourceManifest"]) {
    assert.ok(result.errors.some((line) => line.includes(fragment)), fragment);
  }
  assert.equal(validateBaselineProvenance({}).ok, false);
});
