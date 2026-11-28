import { execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { resourceActions } from "../../src/db/schema.js";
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
  git(root, "config", "user.name", "Presence Fixture");
  git(root, "config", "user.email", "presence@example.com");
  git(root, "config", "core.autocrlf", "false");
}

interface PresenceBody {
  available: boolean;
  repository: boolean;
}

async function presence(started: AuthorizedServer, projectId: string) {
  return started.running.app.inject({
    url: `/api/projects/${projectId}/git/presence`,
    headers: {
      origin: started.origin,
      cookie: started.cookie,
      "x-csrf-token": started.csrf,
    },
  });
}

it("detects repositories, plain directories and repository subdirectories", async () => {
  await withTempDir(async (dir) => {
    const repo = path.join(dir, "repo");
    await initRepo(repo);
    await mkdir(path.join(repo, "apps", "web"), { recursive: true });
    await writeFile(path.join(repo, "apps", "web", "a.ts"), "one\n");
    git(repo, "add", ".");
    git(repo, "commit", "-q", "-m", "seed");

    const plain = path.join(dir, "plain");
    await mkdir(plain, { recursive: true });
    await writeFile(path.join(plain, "b.txt"), "two\n");

    const started = await startAuthorizedServer(path.join(dir, "data"));
    try {
      const repository = await createProject({ db: started.running.db }, { rootPath: repo });
      const directory = await createProject({ db: started.running.db }, { rootPath: plain });
      const nested = await createProject(
        { db: started.running.db },
        { rootPath: path.join(repo, "apps", "web") },
      );

      const repoReply = await presence(started, repository.id);
      expect(repoReply.statusCode).toBe(200);
      expect(repoReply.json()).toEqual({ available: true, repository: true });
      // Only the two booleans: no paths, refs, Git version or stderr.
      expect(Object.keys(repoReply.json() as PresenceBody).sort()).toEqual([
        "available",
        "repository",
      ]);

      const plainReply = await presence(started, directory.id);
      expect(plainReply.statusCode).toBe(200);
      expect(plainReply.json()).toEqual({ available: true, repository: false });

      // A project may live in a subdirectory of a larger repository.
      expect((await presence(started, nested.id)).json()).toEqual({
        available: true,
        repository: true,
      });
    } finally {
      await stopAuthorizedServer(started);
    }
  });
});

it("stays read-only and reports a vanished project as a non-repository", async () => {
  await withTempDir(async (dir) => {
    const repo = path.join(dir, "repo");
    await initRepo(repo);
    await writeFile(path.join(repo, "a.txt"), "one\n");
    git(repo, "add", "a.txt");
    git(repo, "commit", "-q", "-m", "seed");

    const started = await startAuthorizedServer(path.join(dir, "data"));
    try {
      const project = await createProject({ db: started.running.db }, { rootPath: repo });
      const beforeHead = git(repo, "rev-parse", "HEAD");
      const beforeStatus = git(repo, "status", "--porcelain=v2");

      for (let index = 0; index < 3; index += 1) {
        expect((await presence(started, project.id)).statusCode).toBe(200);
      }

      expect(git(repo, "rev-parse", "HEAD")).toBe(beforeHead);
      expect(git(repo, "status", "--porcelain=v2")).toBe(beforeStatus);
      expect(
        started.running.db
          .select()
          .from(resourceActions)
          .where(eq(resourceActions.projectId, project.id))
          .all(),
      ).toEqual([]);

      const unknown = await presence(started, "prj_missing");
      expect(unknown.statusCode).toBe(404);
      const unauthenticated = await started.running.app.inject({
        url: `/api/projects/${project.id}/git/presence`,
        headers: { origin: started.origin },
      });
      expect(unauthenticated.statusCode).toBe(401);

      // A project directory that disappeared must not turn the probe into an
      // error the sidebar would render; it is simply "no repository".
      await rm(repo, { recursive: true, force: true });
      const missing = await presence(started, project.id);
      expect(missing.statusCode).toBe(200);
      expect(missing.json()).toEqual({ available: true, repository: false });
    } finally {
      await stopAuthorizedServer(started);
    }
  });
});
