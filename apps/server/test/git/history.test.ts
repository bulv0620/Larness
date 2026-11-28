import { execFileSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseCommitFiles, parseLog } from "@larness/resources";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { resourceActions } from "../../src/db/schema.js";
import { GitManager } from "../../src/modules/git/manager.js";
import { createProject } from "../../src/modules/projects/service.js";
import { withTempDir } from "../helpers.js";
import {
  type AuthorizedServer,
  startAuthorizedServer,
  stopAuthorizedServer,
} from "../support/server.js";

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  }).trim();
}

async function initRepo(root: string) {
  await mkdir(root, { recursive: true });
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.name", "History Fixture");
  git(root, "config", "user.email", "history@example.com");
  git(root, "config", "core.autocrlf", "false");
}

interface Fixture {
  started: AuthorizedServer;
  repo: string;
  projectId: string;
}

async function fixture(
  dir: string,
  options: { repoName?: string; projectPath?: string; seed?: (repo: string) => Promise<void> } = {},
): Promise<Fixture> {
  const repo = path.join(dir, options.repoName ?? "repo");
  await initRepo(repo);
  if (options.seed) await options.seed(repo);
  const started = await startAuthorizedServer(path.join(dir, "data"));
  const project = await createProject(
    { db: started.running.db },
    { rootPath: path.join(repo, options.projectPath ?? "") },
  );
  return { started, repo, projectId: project.id };
}

function headers(f: Fixture) {
  return {
    origin: f.started.origin,
    cookie: f.started.cookie,
    "x-csrf-token": f.started.csrf,
  };
}

interface LogItem {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  timestamp: number;
  subject: string;
  parents: string[];
  refs: string[];
}
interface CommitFile {
  path: string;
  origPath: string | null;
  status: string;
}
interface CommitDetail {
  hash: string;
  shortHash: string;
  parents: string[];
  base: string | null;
  author: string;
  email: string;
  timestamp: number;
  subject: string;
  filesTruncated: boolean;
  files: CommitFile[];
}

async function log(f: Fixture, query = "") {
  const reply = await f.started.running.app.inject({
    url: `/api/projects/${f.projectId}/git/log${query}`,
    headers: headers(f),
  });
  expect(reply.statusCode).toBe(200);
  return (reply.json() as { items: LogItem[] }).items;
}

async function detail(f: Fixture, hash: string) {
  return f.started.running.app.inject({
    url: `/api/projects/${f.projectId}/git/commits/${hash}`,
    headers: headers(f),
  });
}

it("parses parents, decorations and control characters from the log stream", () => {
  expect(parseLog("")).toEqual([]);
  const parentA = "a".repeat(40);
  const parentB = "b".repeat(40);
  const raw = [
    `${"1".repeat(
      40,
    )}\x1f1111111\x1f${parentA} ${parentB}\x1fAda\x1fada@example.com\x1f1700000000\x1fHEAD -> main, tag: v1\x1fmerge feat\0`,
    `${"2".repeat(40)}\x1f2222222\x1f\x1fLin\x1flin@example.com\x1f1700000001\x1f\x1fodd\x1fsubject\0`,
    `${"3".repeat(40)}\x1f3333333\x1f\x1fRoot\x1froot@example.com\x1f1700000002\x1f\x1finitial\0`,
  ].join("");
  const [merge, odd, root] = parseLog(raw);
  expect(merge).toEqual({
    hash: "1".repeat(40),
    shortHash: "1111111",
    author: "Ada",
    email: "ada@example.com",
    timestamp: 1_700_000_000_000,
    subject: "merge feat",
    parents: [parentA, parentB],
    refs: ["HEAD -> main", "tag: v1"],
  });
  expect(odd?.subject).toBe("odd\x1fsubject");
  expect(odd?.parents).toEqual([]);
  expect(odd?.refs).toEqual([]);
  expect(root?.parents).toEqual([]);
});

it("parses the NUL terminated commit file list including renames and copies", () => {
  const raw = [
    "A\0a.txt",
    "M\0dir/b c.txt",
    "D\0old.txt",
    "R100\0old name.txt\0新 名字.txt",
    "C75\0source.txt\0copy.txt",
    "T\0link",
    "X\0weird.bin",
    "",
  ].join("\0");
  expect(parseCommitFiles(raw)).toEqual([
    { path: "a.txt", origPath: null, status: "added" },
    { path: "dir/b c.txt", origPath: null, status: "modified" },
    { path: "old.txt", origPath: null, status: "deleted" },
    { path: "新 名字.txt", origPath: "old name.txt", status: "renamed" },
    { path: "copy.txt", origPath: "source.txt", status: "copied" },
    { path: "link", origPath: null, status: "typechange" },
    { path: "weird.bin", origPath: null, status: "unknown" },
  ]);
  expect(parseCommitFiles("")).toEqual([]);
});

it("lists topology ordered commits with merges and expands them against the first parent", async () => {
  await withTempDir(async (dir) => {
    let mergeHash = "";
    let afterMergeHash = "";
    let pureMergeHash = "";
    let rootHash = "";
    const f = await fixture(dir, {
      seed: async (repo) => {
        await writeFile(path.join(repo, "a.txt"), "one\n");
        await mkdir(path.join(repo, "apps", "server"), { recursive: true });
        await writeFile(path.join(repo, "apps", "server", "s.txt"), "server\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "initial");
        rootHash = git(repo, "rev-parse", "HEAD");
        git(repo, "checkout", "-qb", "feat");
        await mkdir(path.join(repo, "apps", "web"), { recursive: true });
        await writeFile(path.join(repo, "apps", "web", "f1.txt"), "f1\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "feat one");
        await writeFile(path.join(repo, "apps", "web", "f2.txt"), "f2\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "feat two");
        git(repo, "checkout", "-q", "main");
        await mkdir(path.join(repo, "apps", "web"), { recursive: true });
        await writeFile(path.join(repo, "apps", "web", "m.txt"), "m\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "main one");
        git(repo, "merge", "-q", "--no-ff", "feat", "-m", "merge feat");
        mergeHash = git(repo, "rev-parse", "HEAD");
        git(repo, "tag", "v1");
        await writeFile(path.join(repo, "apps", "web", "after.txt"), "after\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "after merge");
        afterMergeHash = git(repo, "rev-parse", "HEAD");
        git(repo, "checkout", "-qb", "pure");
        await writeFile(path.join(repo, "apps", "web", "pure.txt"), "pure\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "pure side");
        git(repo, "checkout", "-q", "main");
        git(repo, "merge", "-q", "-s", "ours", "--no-ff", "pure", "-m", "pure merge");
        pureMergeHash = git(repo, "rev-parse", "HEAD");
      },
    });
    try {
      const manager = f.started.running.git;
      const items = await log(f);
      expect(items.map((item) => item.subject)).toEqual([
        "pure merge",
        "pure side",
        "after merge",
        "merge feat",
        "feat two",
        "feat one",
        "main one",
        "initial",
      ]);
      expect(items[0]).toMatchObject({
        hash: pureMergeHash,
        parents: [expect.stringMatching(/^[a-f0-9]{40}$/), expect.any(String)],
        refs: ["HEAD -> main"],
        author: "History Fixture",
        email: "history@example.com",
      });
      expect(items[0]?.parents).toHaveLength(2);
      expect(items[3]).toMatchObject({ hash: mergeHash });
      expect(items[3]?.parents).toHaveLength(2);
      expect(items[3]?.refs).toEqual(["tag: v1"]);
      expect(items[7]?.parents).toEqual([]);
      expect(items[7]?.timestamp).toBeGreaterThan(0);

      const merge = await detail(f, mergeHash);
      expect(merge.statusCode).toBe(200);
      expect(merge.json() as CommitDetail).toMatchObject({
        hash: mergeHash,
        base: items[3]?.parents[0],
        parents: items[3]?.parents,
        subject: "merge feat",
        filesTruncated: false,
        files: [
          { path: "apps/web/f1.txt", origPath: null, status: "added" },
          { path: "apps/web/f2.txt", origPath: null, status: "added" },
        ],
      });

      const pure = (await detail(f, pureMergeHash)).json() as CommitDetail;
      expect(pure.files).toEqual([]);
      expect(pure.filesTruncated).toBe(false);
      expect(pure.base).toBe(afterMergeHash);

      expect(items[7]?.hash).toBe(rootHash);
      const root = (await detail(f, rootHash)).json() as CommitDetail;
      expect(root.base).toBeNull();
      expect(root.parents).toEqual([]);
      expect(root.files).toEqual([
        { path: "a.txt", origPath: null, status: "added" },
        { path: "apps/server/s.txt", origPath: null, status: "added" },
      ]);
      const rootDiff = await f.started.running.app.inject({
        url: `/api/projects/${f.projectId}/git/commits/${rootHash}/diff?path=a.txt`,
        headers: headers(f),
      });
      expect(rootDiff.statusCode).toBe(200);
      expect(rootDiff.json()).toMatchObject({ base: null, binary: false, truncated: false });
      expect((rootDiff.json() as { diff: string }).diff).toContain("+one");

      const missing = await detail(f, "f".repeat(40));
      expect(missing.statusCode).toBe(503);
      expect(missing.json()).toMatchObject({ error: { code: "GIT_UNAVAILABLE" } });
      const malformed = await detail(f, "not-a-hash");
      expect(malformed.statusCode).toBe(400);
      expect(malformed.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
      const unknownProject = await f.started.running.app.inject({
        url: `/api/projects/prj_missing/git/commits/${rootHash}`,
        headers: headers(f),
      });
      expect(unknownProject.statusCode).toBe(404);
      const unauthenticated = await f.started.running.app.inject({
        url: `/api/projects/${f.projectId}/git/log`,
        headers: { origin: f.started.origin },
      });
      expect(unauthenticated.statusCode).toBe(401);

      // Reads never take the project write lock or record resource actions.
      expect(await manager.available()).toBe(true);
      expect(
        f.started.running.db
          .select()
          .from(resourceActions)
          .where(eq(resourceActions.projectId, f.projectId))
          .all(),
      ).toEqual([]);
    } finally {
      await stopAuthorizedServer(f.started);
    }
  });
});

it("scopes history to a project that is a repository subdirectory", async () => {
  await withTempDir(async (dir) => {
    let siblingOnly = "";
    const f = await fixture(dir, {
      projectPath: "apps/web",
      seed: async (repo) => {
        await mkdir(path.join(repo, "apps", "web"), { recursive: true });
        await mkdir(path.join(repo, "apps", "server"), { recursive: true });
        await writeFile(path.join(repo, "apps", "web", "a.txt"), "one\n");
        await writeFile(path.join(repo, "apps", "server", "s.txt"), "server\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "initial");
        git(repo, "checkout", "-qb", "feat");
        await writeFile(path.join(repo, "apps", "web", "f.txt"), "f\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "feat web");
        await writeFile(path.join(repo, "apps", "server", "only.txt"), "only\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "feat server only");
        git(repo, "checkout", "-q", "main");
        await writeFile(path.join(repo, "apps", "server", "main.txt"), "main\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "main server only");
        siblingOnly = git(repo, "rev-parse", "HEAD");
        git(repo, "merge", "-q", "--no-ff", "feat", "-m", "merge feat");
      },
    });
    try {
      const items = await log(f);
      expect(items.map((item) => item.subject)).toEqual(["merge feat", "feat web", "initial"]);
      expect(items.some((item) => item.hash === siblingOnly)).toBe(false);
      expect(items[0]?.parents).toHaveLength(2);

      const merge = (await detail(f, items[0]?.hash ?? "")).json() as CommitDetail;
      expect(merge.files).toEqual([{ path: "f.txt", origPath: null, status: "added" }]);

      const initial = (await detail(f, items[2]?.hash ?? "")).json() as CommitDetail;
      expect(initial.files).toEqual([{ path: "a.txt", origPath: null, status: "added" }]);
      expect(initial.files.every((file) => !file.path.startsWith("apps/"))).toBe(true);
    } finally {
      await stopAuthorizedServer(f.started);
    }
  });
});

it("pages through a long history without duplicates and keeps reads side effect free", async () => {
  await withTempDir(async (dir) => {
    const f = await fixture(dir, {
      seed: async (repo) => {
        await writeFile(path.join(repo, "a.txt"), "seed\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "commit 0");
        for (let index = 1; index < 120; index++)
          git(repo, "commit", "-q", "--allow-empty", "-m", `commit ${index}`);
      },
    });
    try {
      const before = {
        head: git(f.repo, "rev-parse", "HEAD"),
        status: git(f.repo, "status", "--porcelain=v2"),
        index: (await stat(path.join(f.repo, ".git", "index"))).mtimeMs,
      };
      const first = await log(f, "?limit=50&cursor=0");
      const second = await log(f, "?limit=50&cursor=50");
      const third = await log(f, "?limit=50&cursor=100");
      expect([first.length, second.length, third.length]).toEqual([50, 50, 20]);
      const hashes = [...first, ...second, ...third].map((item) => item.hash);
      expect(new Set(hashes).size).toBe(120);
      expect(first[0]?.subject).toBe("commit 119");
      expect(third.at(-1)?.subject).toBe("commit 0");
      const after = {
        head: git(f.repo, "rev-parse", "HEAD"),
        status: git(f.repo, "status", "--porcelain=v2"),
        index: (await stat(path.join(f.repo, ".git", "index"))).mtimeMs,
      };
      expect(after).toEqual(before);

      // A commit that exists but is no longer reachable from HEAD is refused.
      const orphan = first[0]?.hash ?? "";
      git(f.repo, "reset", "-q", "--hard", "HEAD~1");
      const gone = await detail(f, orphan);
      expect(gone.statusCode).toBe(503);
      expect(gone.json()).toMatchObject({ error: { code: "GIT_UNAVAILABLE" } });
    } finally {
      await stopAuthorizedServer(f.started);
    }
  });
});

it("returns an empty history for a repository without commits", async () => {
  await withTempDir(async (dir) => {
    const f = await fixture(dir);
    try {
      expect(await log(f)).toEqual([]);
    } finally {
      await stopAuthorizedServer(f.started);
    }
  });
});

it("reports Git unavailable without leaking repository contents", async () => {
  await withTempDir(async (dir) => {
    const f = await fixture(dir, {
      seed: async (repo) => {
        await writeFile(path.join(repo, "secret-name.txt"), "secret\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "secret subject");
      },
    });
    try {
      const manager = new GitManager({ db: f.started.running.db });
      const missing = "0".repeat(40);
      await expect(manager.commit(f.projectId, missing)).rejects.toMatchObject({
        code: "GIT_UNAVAILABLE",
      });
      const reply = await detail(f, missing);
      expect(reply.statusCode).toBe(503);
      expect(reply.json()).toMatchObject({ error: { code: "GIT_UNAVAILABLE" } });
      expect(reply.body).not.toContain("secret");
      expect(reply.body).not.toContain(f.repo);
      expect(await readFile(path.join(f.repo, "secret-name.txt"), "utf8")).toBe("secret\n");
    } finally {
      await stopAuthorizedServer(f.started);
    }
  });
});

it("truncates a commit with more files than the list limit", async () => {
  await withTempDir(async (dir) => {
    const f = await fixture(dir, {
      seed: async (repo) => {
        for (let index = 0; index < 2_001; index++)
          await writeFile(path.join(repo, `file-${String(index).padStart(4, "0")}.txt`), "x\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "many files");
      },
    });
    try {
      const [head] = await log(f);
      const detailReply = await detail(f, head?.hash ?? "");
      expect(detailReply.statusCode).toBe(200);
      const commit = detailReply.json() as CommitDetail;
      expect(commit.filesTruncated).toBe(true);
      expect(commit.files).toHaveLength(2_000);
      expect(commit.files[0]?.path).toBe("file-0000.txt");
    } finally {
      await stopAuthorizedServer(f.started);
    }
  });
});

it("returns single-file revision patches for modified, deleted, renamed and binary files", async () => {
  await withTempDir(async (dir) => {
    let head = "";
    const f = await fixture(dir, {
      seed: async (repo) => {
        await writeFile(path.join(repo, "base.txt"), "one\n");
        await writeFile(path.join(repo, "gone.txt"), "bye\n");
        await writeFile(path.join(repo, "old name.txt"), "line1\nline2\nline3\nline4\nline5\n");
        await writeFile(path.join(repo, "big.txt"), "small\n");
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "base");
        await writeFile(path.join(repo, "base.txt"), "two\n");
        await writeFile(path.join(repo, "gone.txt"), "");
        git(repo, "rm", "-q", "-f", "gone.txt");
        git(repo, "mv", "old name.txt", "new name.txt");
        await writeFile(
          path.join(repo, "new name.txt"),
          "line1\nline2\nline3\nline4\nline5 changed\n",
        );
        await writeFile(path.join(repo, "logo.png"), Buffer.from([0, 1, 2, 3, 0, 255]));
        await writeFile(path.join(repo, "big.txt"), `${"x".repeat(1_200_000)}\n`);
        git(repo, "add", "-A");
        git(repo, "commit", "-qm", "revision");
        head = git(repo, "rev-parse", "HEAD");
      },
    });
    try {
      const detailReply = await detail(f, head);
      expect(detailReply.statusCode).toBe(200);
      const commit = detailReply.json() as CommitDetail;
      expect(commit.files).toEqual([
        { path: "base.txt", origPath: null, status: "modified" },
        { path: "big.txt", origPath: null, status: "modified" },
        { path: "gone.txt", origPath: null, status: "deleted" },
        { path: "logo.png", origPath: null, status: "added" },
        { path: "new name.txt", origPath: "old name.txt", status: "renamed" },
      ]);

      const patch = async (query: string) =>
        f.started.running.app.inject({
          url: `/api/projects/${f.projectId}/git/commits/${head}/diff?${query}`,
          headers: headers(f),
        });

      const modified = await patch(`path=${encodeURIComponent("base.txt")}`);
      expect(modified.statusCode).toBe(200);
      expect(modified.json()).toMatchObject({
        path: "base.txt",
        commit: head,
        base: commit.base,
        origPath: null,
        binary: false,
        truncated: false,
      });
      expect((modified.json() as { diff: string }).diff).toContain("-one");
      expect((modified.json() as { diff: string }).diff).toContain("+two");

      const removed = await patch(`path=${encodeURIComponent("gone.txt")}`);
      expect((removed.json() as { diff: string }).diff).toContain("-bye");

      const renamed = await patch(
        `path=${encodeURIComponent("new name.txt")}&origPath=${encodeURIComponent("old name.txt")}`,
      );
      const renamedDiff = (renamed.json() as { diff: string }).diff;
      expect(renamedDiff).toContain("rename from old name.txt");
      expect(renamedDiff).toContain("rename to new name.txt");
      expect(renamedDiff).toContain("+line5 changed");

      const binary = await patch(`path=${encodeURIComponent("logo.png")}`);
      expect(binary.json()).toMatchObject({ binary: true, truncated: false, diff: "" });

      const big = await patch(`path=${encodeURIComponent("big.txt")}`);
      expect(big.json()).toMatchObject({ binary: false, truncated: true, diff: "" });

      const escaped = await patch("path=..%2F..%2Fetc%2Fpasswd");
      expect(escaped.statusCode).toBe(400);
      expect(escaped.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
      const escapedOrig = await patch("path=base.txt&origPath=..%2Foutside.txt");
      expect(escapedOrig.statusCode).toBe(400);
      const badHash = await f.started.running.app.inject({
        url: `/api/projects/${f.projectId}/git/commits/abc/diff?path=base.txt`,
        headers: headers(f),
      });
      expect(badHash.statusCode).toBe(400);
      const unreachable = await f.started.running.app.inject({
        url: `/api/projects/${f.projectId}/git/commits/${"0".repeat(40)}/diff?path=base.txt`,
        headers: headers(f),
      });
      expect(unreachable.statusCode).toBe(503);
      expect(unreachable.body).not.toContain(f.repo);
    } finally {
      await stopAuthorizedServer(f.started);
    }
  });
});
