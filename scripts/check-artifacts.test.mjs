import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

test("the Git index rejects generated evidence and protects selected baselines", (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), "larness-artifacts-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  // Never inherit the caller's index or worktree in the disposable repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  const git = (...args) =>
    execFileSync("git", [
      "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
      "-c", "commit.gpgsign=false", "-c", "core.hooksPath=hooks-disabled", ...args,
    ], { cwd, env });
  const check = () => spawnSync(process.execPath, ["scripts/check-artifacts.mjs"], {
    cwd, env, encoding: "utf8",
  });
  function write(file, content = "fixture") {
    const target = path.join(cwd, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }

  git("init", "-q");
  mkdirSync(path.join(cwd, "scripts"));
  for (const file of [".gitignore", "scripts/check-artifacts.mjs"]) {
    copyFileSync(new URL(`../${file}`, import.meta.url), path.join(cwd, file));
  }
  const baseline = "specs/999-example/baselines/desktop.png";
  for (const file of [baseline, "specs/999-example/acceptance.md", "specs/999-example/fixtures/data.json"]) {
    write(file);
    git("add", "--", file);
  }
  assert.equal(check().status, 0);
  git("commit", "-qm", "fixture");

  const artifacts = [
    ".artifacts/visual/999/manifest.json",
    "specs/999-example/evidence/manifest.json",
    "specs/999-example/evidence/nested/shot.png",
    "specs/999-example/screenshots/one.png",
    "specs/999-example/reports/geometry.json",
    "specs/999-example/evidence/trace.html",
    "test-results/trace.zip",
  ];
  for (const file of artifacts) {
    write(file);
    git("add", "-f", "--", file);
  }
  const result = check();
  assert.equal(result.status, 1);
  for (const file of artifacts) {
    assert.ok(result.stderr.includes(file), file);
    git("check-ignore", "--no-index", "--", file);
  }
  git("restore", "--staged", "--", ...artifacts);
  assert.equal(check().status, 0);
  write(baseline, "overwritten");
  git("add", "--", baseline);
  assert.equal(check().status, 1);
  git("restore", "--staged", "--", baseline);
  git("rm", "--cached", "--", baseline);
  assert.equal(check().status, 1);
  git("restore", "--staged", "--", baseline);
  git("add", "-f", "--", artifacts[1]);
  git("commit", "-qm", "accidental evidence");
  assert.equal(check().status, 1);
});
