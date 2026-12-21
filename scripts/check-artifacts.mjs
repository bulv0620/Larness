import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("..", import.meta.url));
const generated = /^(?:\.artifacts\/|specs\/[^/]+\/(?:screenshots|evidence|reports)\/)|(?:^|\/)(?:test-results|playwright-report|blob-report)\//i;
const baseline = /^specs\/[^/]+\/(?:baselines|evidence\/baseline)\//i;

// Older slices predate .artifacts. Only unchanged historical files may remain.
function legacy(file) {
  return (
    /^specs\/000-visual-demo\/screenshots\/[^/]+\.png$/.test(file) ||
    /^specs\/(016-tui-experience|017-unified-entry|151-access-config|153-web-shell-continuity)\/evidence\/[^/]+\.(png|html|txt)$/.test(file) ||
    /^specs\/151-access-config\/evidence\/review-[23]\/[^/]+\.(png|txt)$/.test(file) ||
    /^specs\/154-web-design-system-auth\/evidence\/baseline\//.test(file) ||
    /^specs\/(154-web-design-system-auth|155-web-navigation-settings)\/evidence\/.*\.md$/.test(file)
  );
}

function paths(...args) {
  return execFileSync("git", [...args, "-z"], { cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
    .split("\0")
    .filter(Boolean);
}

// A full index scan also catches committed artifacts in a fresh checkout.
if (existsSync(new URL("../.git", import.meta.url))) {
  const rejected = new Set(paths("ls-files").filter((file) => generated.test(file) && !legacy(file)));
  const diff = ["diff", "--cached", "--no-renames", "--name-only"];
  for (const file of paths(...diff, "--diff-filter=AMT")) {
    if (generated.test(file)) rejected.add(file);
  }
  for (const file of paths(...diff, "--diff-filter=MDT")) {
    if (baseline.test(file)) rejected.add(file);
  }
  if (rejected.size) {
    console.error("请将验收产物留在 .artifacts/，新增精选基线放入切片 baselines/，保留已有基线。");
    console.error([...rejected].slice(0, 10).join("\n"));
    process.exitCode = 1;
  }
}
