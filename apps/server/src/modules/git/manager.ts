import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import path from "node:path";
import {
  GitError,
  type GitLogEntry,
  gitPrefix,
  parseBranches,
  parseCommitFiles,
  parseLog,
  parseStatus,
  runGit,
  scopeStatusToPrefix,
  snapshotOf,
  validateGitPath,
} from "@larness/resources";
import {
  type GitAction,
  GitActionSchema,
  type GitActionView,
  type GitBatchAction,
  type GitBranchView,
  type GitCommitDiffView,
  type GitCommitView,
  type GitDiffView,
  type GitLogView,
  type GitPresenceView,
  type GitRemoteActionRequest,
  type GitStatusView,
} from "@larness/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../../db/client.js";
import { newId } from "../../db/ids.js";
import { appendAudit } from "../../db/repositories/audit.js";
import { type ResourceActionRow, resourceActions } from "../../db/schema.js";
import { immediateTransaction } from "../../db/transaction.js";
import { HttpError } from "../../errors.js";
import { ProjectLockError, ProjectWriteLock } from "../agent/projectWriteLock.js";
import { getProjectById } from "../projects/repository.js";
import { findOperation, insertOperation, updateOperation } from "../resources/repository.js";

const ACTION_TTL_MS = 5 * 60_000;
// Large repositories make even read-only plumbing (`git status`, `git log`)
// slow on spinning disks, and `git push` / `git pull` can wait on the network.
const READ_TIMEOUT_MS = 30_000;
const WRITE_TIMEOUT_MS = 300_000;
const PRESENCE_TIMEOUT_MS = 5_000;
const COMMIT_FILE_LIMIT = 2_000;
const COMMIT_UNAVAILABLE = "Commit is not available in the local repository";
const COMMIT_HASH = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

export interface GitManagerOptions {
  db: Database;
  now?: () => number;
  lockTtlMs?: number;
}
function fail(
  code: "NOT_FOUND" | "FORBIDDEN" | "APPROVAL_INVALID" | "RESOURCE_LOCKED" | "VERSION_CONFLICT",
  message: string,
): never {
  throw new HttpError(code, message);
}

export class GitManager {
  constructor(readonly options: GitManagerOptions) {}
  readonly #emptyTrees = new Map<string, Promise<string>>();
  #now() {
    return this.options.now?.() ?? Date.now();
  }
  #project(projectId: string) {
    const project = getProjectById(this.options.db, projectId);
    if (!project) fail("NOT_FOUND", "Project not found");
    return project;
  }
  async available() {
    try {
      await runGit(process.cwd(), ["--version"], { readOnly: true, timeoutMs: 5_000 });
      return true;
    } catch {
      return false;
    }
  }
  /**
   * `git status` reports repository-root relative paths even when it runs in a
   * project subdirectory, so rebase them before they are listed or reused as
   * pathspecs.
   */
  async #readStatus(root: string, timeoutMs = READ_TIMEOUT_MS) {
    const [reported, prefix] = await Promise.all([
      runGit(root, ["status", "--porcelain=v2", "-z", "--branch", "--untracked-files=all"], {
        readOnly: true,
        timeoutMs,
      }),
      gitPrefix(root, { timeoutMs }),
    ]);
    const raw = scopeStatusToPrefix(reported.stdout, prefix);
    const data = parseStatus(raw);
    return { data, raw, snapshotVersion: snapshotOf(data, raw) };
  }
  async status(projectId: string): Promise<GitStatusView> {
    const project = this.#project(projectId);
    const { data, snapshotVersion } = await this.#readStatus(project.realPath);
    return {
      branch: data.branch,
      head: data.head,
      upstream: data.upstream,
      ahead: data.ahead,
      behind: data.behind,
      staged: data.staged.map(({ path, origPath, status }) => ({ path, origPath, status })),
      unstaged: data.unstaged.map(({ path, origPath, status }) => ({ path, origPath, status })),
      untracked: data.untracked,
      conflicts: data.conflicts.map(({ path, origPath, status }) => ({ path, origPath, status })),
      snapshotVersion,
    };
  }
  /**
   * Whether the project is inside a Git working tree. The resource sidebar polls
   * this to decide if the "changes" / "history" segments exist at all, so it
   * must stay a single cheap plumbing call that never reads the index.
   *
   * Every probe failure (plain directory, timeout, permissions, deleted path)
   * collapses into `repository: false`: turning a transient probe error into a
   * 4xx/5xx would make the sidebar render an error it cannot act on, and would
   * audit a denial on every poll.
   */
  async presence(projectId: string): Promise<GitPresenceView> {
    const project = this.#project(projectId);
    try {
      await gitPrefix(project.realPath, { timeoutMs: PRESENCE_TIMEOUT_MS });
      return { available: true, repository: true };
    } catch (error) {
      if (!(error instanceof GitError)) throw error;
      // Only the failing path pays for a second spawn, and only so a missing
      // binary is reported as such instead of as an ordinary directory.
      return { available: await this.available(), repository: false };
    }
  }
  /**
   * `git diff` only compares the index with the worktree, so a file that is not
   * tracked yet has no baseline and yields no output at all. Detect those paths
   * and compare them with an empty file instead of returning an empty diff.
   */
  async #untracked(root: string, path: string) {
    const { stdout } = await runGit(
      root,
      ["--literal-pathspecs", "ls-files", "--others", "--exclude-standard", "-z", "--", path],
      { readOnly: true, timeoutMs: READ_TIMEOUT_MS },
    );
    return stdout.split("\0").includes(path);
  }
  async diff(projectId: string, value: string, staged: boolean): Promise<GitDiffView> {
    const project = this.#project(projectId);
    const path = validateGitPath(project.realPath, value);
    const untracked = !staged && (await this.#untracked(project.realPath, path));
    const base = [
      "--literal-pathspecs",
      "diff",
      ...(untracked ? ["--no-index"] : []),
      "--no-ext-diff",
      "--no-textconv",
      "--no-color",
      ...(staged ? ["--cached"] : []),
    ];
    // `--no-index` exits with 1 whenever the two sides differ.
    const allowedExitCodes = untracked ? [1] : undefined;
    const targets = untracked ? ["/dev/null", path] : [path];
    const numstat = await runGit(project.realPath, [...base, "--numstat", "--", ...targets], {
      readOnly: true,
      timeoutMs: READ_TIMEOUT_MS,
      allowedExitCodes,
    });
    const binary = numstat.stdout.split("\n").some((line) => line.startsWith("-\t-\t"));
    try {
      const result = await runGit(project.realPath, [...base, "--", ...targets], {
        readOnly: true,
        timeoutMs: READ_TIMEOUT_MS,
        maxBuffer: 1024 * 1024,
        allowedExitCodes,
      });
      return { path, staged, diff: result.stdout, binary, truncated: false };
    } catch (error) {
      if (error instanceof GitError && error.code === "PAYLOAD_TOO_LARGE")
        return { path, staged, diff: "", binary, truncated: true };
      throw error;
    }
  }
  async log(projectId: string, limit: number, cursor: number): Promise<GitLogView[]> {
    const project = this.#project(projectId);
    // An unborn branch has no commits at all; `git log` would fail instead of
    // returning an empty history.
    if ((await this.#head(project.realPath)) === null) return [];
    const prefix = await gitPrefix(project.realPath);
    const { stdout } = await runGit(
      project.realPath,
      [
        "--literal-pathspecs",
        "log",
        "-z",
        "--topo-order",
        "--decorate=short",
        `--max-count=${limit}`,
        `--skip=${cursor}`,
        "--format=%H%x1f%h%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s",
        // A project can be a subdirectory: keep merges without listing commits
        // that never touched it. `-- .` is project-relative because Git runs
        // with the project as its working directory.
        ...(prefix ? ["--full-history", "--", "."] : []),
      ],
      { readOnly: true, timeoutMs: READ_TIMEOUT_MS },
    );
    return parseLog(stdout);
  }
  async #head(root: string): Promise<string | null> {
    const { stdout } = await runGit(root, ["rev-parse", "--verify", "--quiet", "HEAD"], {
      readOnly: true,
      timeoutMs: READ_TIMEOUT_MS,
      allowedExitCodes: [1],
    });
    return stdout.trim() || null;
  }
  /**
   * Only complete, HEAD reachable commit OIDs are accepted so a hash cannot be
   * used to probe arbitrary objects in the repository.
   */
  async #resolveCommit(root: string, hash: string): Promise<GitLogEntry> {
    if (!COMMIT_HASH.test(hash)) throw new HttpError("VALIDATION_ERROR", "Invalid Git commit hash");
    try {
      const { stdout } = await runGit(
        root,
        ["rev-parse", "--verify", "--quiet", `${hash}^{commit}`],
        { readOnly: true, timeoutMs: READ_TIMEOUT_MS },
      );
      const oid = stdout.trim();
      if (!oid) throw new Error("unresolved commit");
      await runGit(root, ["merge-base", "--is-ancestor", oid, "HEAD"], {
        readOnly: true,
        timeoutMs: READ_TIMEOUT_MS,
      });
      const meta = await runGit(
        root,
        ["log", "-1", "-z", "--format=%H%x1f%h%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s", oid],
        { readOnly: true, timeoutMs: READ_TIMEOUT_MS },
      );
      const entry = parseLog(meta.stdout)[0];
      if (!entry) throw new Error("unresolved commit metadata");
      return entry;
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new GitError("GIT_UNAVAILABLE", COMMIT_UNAVAILABLE);
    }
  }
  /**
   * The empty tree object id depends on the repository hash format (SHA-1 or
   * SHA-256), so it is asked from Git instead of being hard coded.
   */
  #emptyTree(root: string): Promise<string> {
    const cached = this.#emptyTrees.get(root);
    if (cached) return cached;
    const pending = runGit(root, ["hash-object", "-t", "tree", "--stdin"], {
      readOnly: true,
      timeoutMs: READ_TIMEOUT_MS,
      stdin: "",
    }).then(({ stdout }) => stdout.trim());
    this.#emptyTrees.set(root, pending);
    pending.catch(() => this.#emptyTrees.delete(root));
    return pending;
  }
  async commit(projectId: string, hash: string): Promise<GitCommitView> {
    const project = this.#project(projectId);
    const entry = await this.#resolveCommit(project.realPath, hash);
    const base = entry.parents[0] ?? null;
    const from = base ?? (await this.#emptyTree(project.realPath));
    const { stdout } = await runGit(
      project.realPath,
      [
        "--literal-pathspecs",
        "diff",
        "--name-status",
        "-z",
        "--find-renames",
        "--relative",
        from,
        entry.hash,
      ],
      { readOnly: true, timeoutMs: READ_TIMEOUT_MS },
    );
    const files = parseCommitFiles(stdout);
    return {
      hash: entry.hash,
      shortHash: entry.shortHash,
      parents: entry.parents,
      base,
      author: entry.author,
      email: entry.email,
      timestamp: entry.timestamp,
      subject: entry.subject,
      filesTruncated: files.length > COMMIT_FILE_LIMIT,
      files: files.slice(0, COMMIT_FILE_LIMIT),
    };
  }
  /**
   * History paths come from the client, so they get the same boundary checks as
   * the worktree diff; a rejected path is a validation error, not a Git
   * conflict.
   */
  #historyPath(root: string, value: string): string {
    try {
      return validateGitPath(root, value);
    } catch {
      throw new HttpError("VALIDATION_ERROR", "Invalid Git path");
    }
  }
  async commitDiff(
    projectId: string,
    hash: string,
    value: string,
    origValue?: string,
  ): Promise<GitCommitDiffView> {
    const project = this.#project(projectId);
    const path = this.#historyPath(project.realPath, value);
    const origPath =
      origValue === undefined ? null : this.#historyPath(project.realPath, origValue);
    const entry = await this.#resolveCommit(project.realPath, hash);
    const base = entry.parents[0] ?? null;
    const from = base ?? (await this.#emptyTree(project.realPath));
    const targets = origPath === null ? [path] : [origPath, path];
    const args = [
      "--literal-pathspecs",
      "diff",
      "--no-ext-diff",
      "--no-textconv",
      "--no-color",
      "--relative",
      "--find-renames",
      from,
      entry.hash,
    ];
    const numstat = await runGit(project.realPath, [...args, "--numstat", "--", ...targets], {
      readOnly: true,
      timeoutMs: READ_TIMEOUT_MS,
    });
    const binary = numstat.stdout.split("\n").some((line) => line.startsWith("-\t-\t"));
    const result: GitCommitDiffView = {
      path,
      commit: entry.hash,
      base,
      origPath,
      diff: "",
      binary,
      truncated: false,
    };
    try {
      const patch = await runGit(project.realPath, [...args, "--", ...targets], {
        readOnly: true,
        timeoutMs: READ_TIMEOUT_MS,
        maxBuffer: 1024 * 1024,
      });
      return { ...result, diff: binary ? "" : patch.stdout };
    } catch (error) {
      if (error instanceof GitError && error.code === "PAYLOAD_TOO_LARGE")
        return { ...result, truncated: true };
      throw error;
    }
  }
  async branches(projectId: string, limit: number, cursor: number): Promise<GitBranchView[]> {
    const project = this.#project(projectId);
    const { stdout } = await runGit(
      project.realPath,
      [
        "for-each-ref",
        "--sort=-committerdate",
        "--format=%(refname:short)\t%(objectname)\t%(HEAD)",
        "refs/heads",
      ],
      { readOnly: true, timeoutMs: READ_TIMEOUT_MS },
    );
    return parseBranches(stdout).slice(cursor, cursor + limit);
  }
  action(id: string) {
    return this.#view(this.#row(id));
  }
  createAction(projectId: string, input: unknown, requestedBy: string) {
    const action = GitActionSchema.safeParse(input);
    if (!action.success) fail("FORBIDDEN", "Invalid Git action");
    const project = this.#project(projectId);
    const payload = action.data;
    return this.#actionSnapshot(projectId, payload).then((snapshot) => {
      if (payload.action === "stageFiles" || payload.action === "unstageFiles") {
        if (snapshot.snapshotVersion !== payload.expectedSnapshot)
          fail("VERSION_CONFLICT", "Git status changed since the batch was selected");
        this.#batchPaths(project.realPath, payload, snapshot);
      }
      return this.#prepareAction(project, payload, requestedBy, snapshot.snapshotVersion).action;
    });
  }
  async runRemoteAction(
    projectId: string,
    request: GitRemoteActionRequest,
    client: string,
    assertAuthorized: () => void,
  ) {
    const project = this.#project(projectId);
    const { action, created } = this.#prepareAction(
      project,
      { action: request.action },
      client,
      request.expectedSnapshot,
      `remote:${request.requestId}`,
    );
    if (!created) return action;
    return this.#executeAction(action.id, client, assertAuthorized);
  }
  #prepareAction(
    project: NonNullable<ReturnType<typeof getProjectById>>,
    payload: GitAction,
    requestedBy: string,
    snapshotVersion: string,
    requestKey?: string,
  ) {
    return immediateTransaction(this.options.db, (tx) => {
      if (requestKey) {
        const prior = findOperation(tx, requestedBy, requestKey, "git.action");
        if (prior) {
          const row = tx
            .select()
            .from(resourceActions)
            .where(eq(resourceActions.operationId, prior.id))
            .get();
          if (!row) fail("NOT_FOUND", "Git action not found");
          if (
            row.projectId !== project.id ||
            row.kind !== payload.action ||
            row.snapshotHash !== snapshotVersion
          )
            throw new GitError(
              "GIT_CONFLICT",
              "Git request ID was already used with different parameters",
            );
          const now = this.#now();
          if (row.status === "PREPARED" && row.expiresAt <= now) {
            tx.update(resourceActions)
              .set({ status: "EXPIRED", endedAt: now })
              .where(eq(resourceActions.id, row.id))
              .run();
            updateOperation(tx, prior.id, {
              status: "FAILED",
              errorCode: "EXPIRED",
              updatedAt: now,
            });
            return {
              action: this.#view({ ...row, status: "EXPIRED", endedAt: now }),
              created: false,
            };
          }
          return { action: this.#view(row), created: false };
        }
      }
      const now = this.#now();
      const risk = payload.action === "pull" || payload.action === "push" ? "L2" : "L1";
      const id = newId("act");
      const operationId = newId("rop");
      const paramsJson = JSON.stringify(payload);
      const paramsHash = createHash("sha256").update(paramsJson).digest("hex");
      const status = risk === "L2" && !requestKey ? "WAITING_APPROVAL" : "PREPARED";
      insertOperation(tx, {
        id: operationId,
        scopeKey: `project:${project.id}`,
        rootRealPath: project.realPath,
        kind: "git.action",
        status: "COMPLETED",
        paramsHash,
        idempotencyKey: requestKey ?? id,
        clientSessionId: requestedBy,
        path: "",
        expectedVersion: "",
        targetVersion: "",
        lockId: "",
        fencingToken: 0,
        resultJson: JSON.stringify({ actionId: id }),
        errorCode: null,
        createdAt: now,
        updatedAt: now,
      });
      const row = tx
        .insert(resourceActions)
        .values({
          id,
          operationId,
          projectId: project.id,
          kind: payload.action,
          risk,
          status,
          paramsJson,
          paramsHash,
          snapshotHash: snapshotVersion,
          requestedBy,
          decidedBy: null,
          expiresAt: now + ACTION_TTL_MS,
          decidedAt: null,
          startedAt: null,
          endedAt: null,
          resultJson: null,
          createdAt: now,
        })
        .returning()
        .get();
      appendAudit(tx, {
        action: requestKey ? "git.action.requested_directly" : "git.action.created",
        decision: requestKey ? "allow" : "info",
        clientSessionId: requestedBy,
        resourceType: "git",
        resourceId: id,
        details: { projectId: project.id, kind: payload.action, risk },
        now,
      });
      return { action: this.#view(row), created: true };
    });
  }
  decideAction(id: string, decision: "approve" | "reject", decidedBy: string) {
    const row = immediateTransaction(this.options.db, (tx) => {
      const current = tx.select().from(resourceActions).where(eq(resourceActions.id, id)).get();
      if (!current) fail("NOT_FOUND", "Git action not found");
      if (current.status !== "WAITING_APPROVAL")
        fail("APPROVAL_INVALID", "Git action is not pending");
      if (current.expiresAt <= this.#now()) {
        tx.update(resourceActions)
          .set({ status: "EXPIRED", endedAt: this.#now() })
          .where(eq(resourceActions.id, id))
          .run();
        return tx
          .select()
          .from(resourceActions)
          .where(eq(resourceActions.id, id))
          .get() as ResourceActionRow;
      }
      const status = decision === "approve" ? "APPROVED" : "REJECTED";
      tx.update(resourceActions)
        .set({
          status,
          decidedBy,
          decidedAt: this.#now(),
          endedAt: decision === "reject" ? this.#now() : null,
        })
        .where(eq(resourceActions.id, id))
        .run();
      if (decision === "reject")
        updateOperation(tx, current.operationId, {
          status: "FAILED",
          errorCode: "REJECTED",
          updatedAt: this.#now(),
        });
      appendAudit(tx, {
        action: decision === "approve" ? "git.action.approved" : "git.action.rejected",
        decision: decision === "approve" ? "allow" : "deny",
        clientSessionId: decidedBy,
        resourceType: "git",
        resourceId: id,
        details: { kind: current.kind, risk: current.risk },
        now: this.#now(),
      });
      return tx
        .select()
        .from(resourceActions)
        .where(eq(resourceActions.id, id))
        .get() as ResourceActionRow;
    });
    if (row.status === "EXPIRED") fail("APPROVAL_INVALID", "Git action expired");
    return this.#view(row);
  }
  executeAction(id: string, client: string) {
    return this.#executeAction(id, client);
  }
  async #executeAction(id: string, client: string, assertAuthorized?: () => void) {
    const action = this.#row(id);
    if (["COMPLETED", "FAILED", "REJECTED", "EXPIRED", "INTERRUPTED"].includes(action.status))
      return this.#view(action);
    const executable =
      action.risk === "L1" || assertAuthorized
        ? action.status === "PREPARED"
        : action.status === "APPROVED";
    if (!executable) fail("APPROVAL_INVALID", "Git action is not approved");
    if (action.expiresAt <= this.#now()) {
      immediateTransaction(this.options.db, (tx) => {
        tx.update(resourceActions)
          .set({ status: "EXPIRED", endedAt: this.#now() })
          .where(eq(resourceActions.id, id))
          .run();
        updateOperation(tx, action.operationId, {
          status: "FAILED",
          errorCode: "EXPIRED",
          updatedAt: this.#now(),
        });
      });
      fail("APPROVAL_INVALID", "Git action expired");
    }
    const project = this.#project(action.projectId);
    const payload = GitActionSchema.parse(JSON.parse(action.paramsJson));
    const batch = payload.action === "stageFiles" || payload.action === "unstageFiles";
    const lock = new ProjectWriteLock({
      db: this.options.db,
      projectId: project.id,
      rootRealPath: project.realPath,
      owner: `git:${action.id}`,
      executionId: action.id,
      ttlMs: assertAuthorized ? WRITE_TIMEOUT_MS + READ_TIMEOUT_MS * 3 : this.options.lockTtlMs,
      now: this.options.now,
    });
    const acquired = lock.acquire();
    if (!acquired && !assertAuthorized)
      throw new GitError("GIT_CONFLICT", "Project is locked by another writer");
    try {
      if (!acquired) fail("RESOURCE_LOCKED", "Project is locked by another writer");
      const latest = this.#row(id);
      if (latest.status !== action.status) return this.#view(latest);
      const locked = await this.#actionSnapshot(project.id, payload);
      if (locked.snapshotVersion !== action.snapshotHash) {
        if (batch) fail("VERSION_CONFLICT", "Git status changed since the batch was selected");
        throw new GitError("GIT_CONFLICT", "Repository changed before the Git action executed");
      }
      const authorizeRemote = assertAuthorized
        ? () => {
            assertAuthorized();
            lock.assertHeld();
            if (action.expiresAt <= this.#now()) fail("APPROVAL_INVALID", "Git action expired");
          }
        : undefined;
      authorizeRemote?.();
      if (batch) lock.assertHeld();
      immediateTransaction(this.options.db, (tx) => {
        tx.update(resourceActions)
          .set({ status: "RUNNING", startedAt: this.#now() })
          .where(eq(resourceActions.id, id))
          .run();
        updateOperation(tx, action.operationId, {
          status: "WRITING",
          lockId: acquired.id,
          fencingToken: acquired.fencingToken,
          updatedAt: this.#now(),
        });
      });
      const result = await this.#run(
        project.realPath,
        payload,
        batch || authorizeRemote ? locked : undefined,
        authorizeRemote,
      );
      immediateTransaction(this.options.db, (tx) => {
        tx.update(resourceActions)
          .set({ status: "COMPLETED", endedAt: this.#now(), resultJson: JSON.stringify(result) })
          .where(eq(resourceActions.id, id))
          .run();
        updateOperation(tx, action.operationId, {
          status: "COMPLETED",
          resultJson: JSON.stringify(result),
          updatedAt: this.#now(),
        });
        appendAudit(tx, {
          action: "git.action.executed",
          decision: "allow",
          clientSessionId: client,
          resourceType: "git",
          resourceId: id,
          details: { projectId: project.id, kind: action.kind },
          now: this.#now(),
        });
      });
      return this.#view(this.#row(id));
    } catch (error) {
      const code =
        error instanceof GitError || error instanceof HttpError || error instanceof ProjectLockError
          ? error.code
          : "INTERNAL";
      immediateTransaction(this.options.db, (tx) => {
        tx.update(resourceActions)
          .set({
            status: "FAILED",
            endedAt: this.#now(),
            resultJson: JSON.stringify({ errorCode: code }),
          })
          .where(eq(resourceActions.id, id))
          .run();
        updateOperation(tx, action.operationId, {
          status: "FAILED",
          errorCode: code,
          updatedAt: this.#now(),
        });
        appendAudit(tx, {
          action: "git.action.failed",
          decision: "deny",
          clientSessionId: client,
          resourceType: "git",
          resourceId: id,
          details: { projectId: project.id, kind: action.kind, errorCode: code },
          now: this.#now(),
        });
      });
      throw error;
    } finally {
      lock.release();
    }
  }

  async #actionSnapshot(projectId: string, action: GitAction) {
    const snapshot = await this.status(projectId);
    if (action.action !== "discard") return snapshot;
    if (
      snapshot.conflicts.some((item) => item.path === action.path) ||
      (!snapshot.unstaged.some((item) => item.path === action.path) &&
        !snapshot.untracked.includes(action.path))
    )
      throw new GitError("GIT_CONFLICT", "File has no discardable worktree change");
    const root = this.#project(projectId).realPath;
    const relative = validateGitPath(root, action.path);
    if (relative.split("/").includes(".git") || (await realpath(root)) !== root)
      throw new GitError("GIT_CONFLICT", "Invalid discard target");
    let target = root,
      missing = false;
    const parts = relative.split("/");
    for (const [index, part] of parts.entries()) {
      target = path.join(target, part);
      try {
        const entry = await lstat(target);
        if (
          entry.isSymbolicLink() ||
          (index === parts.length - 1 ? !entry.isFile() : !entry.isDirectory())
        )
          throw new GitError("GIT_CONFLICT", "Discard requires a regular project file");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT" && index === parts.length - 1)
          missing = true;
        else throw error;
      }
    }
    const hash = createHash("sha256")
      .update(snapshot.snapshotVersion)
      .update(missing ? "missing" : "file");
    if (!missing) {
      const file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW);
      try {
        const before = await file.stat();
        if (!before.isFile()) throw new GitError("GIT_CONFLICT", "Discard requires a regular file");
        const buffer = Buffer.alloc(65536);
        for (;;) {
          const { bytesRead } = await file.read(buffer);
          if (!bytesRead) break;
          hash.update(buffer.subarray(0, bytesRead));
        }
        const after = await file.stat();
        if (before.size !== after.size || before.mtimeMs !== after.mtimeMs)
          throw new GitError("GIT_CONFLICT", "File changed while preparing discard");
      } finally {
        await file.close();
      }
    }
    return { ...snapshot, snapshotVersion: hash.digest("hex") };
  }
  #batchPaths(
    root: string,
    action: GitBatchAction,
    status: Pick<GitStatusView, "staged" | "unstaged" | "untracked">,
  ) {
    const staging = action.action === "stageFiles";
    const entries = new Map(
      (staging ? status.unstaged : status.staged).map((item) => [item.path, item]),
    );
    const untracked = new Set(staging ? status.untracked : []);
    const paths = new Set<string>();
    for (const requested of action.paths) {
      const entry = entries.get(requested);
      if (!entry && !untracked.has(requested))
        throw new GitError("GIT_CONFLICT", "Select exact paths from the current Git changes");
      paths.add(validateGitPath(root, requested, true));
      if (entry?.status === "renamed" && entry.origPath)
        paths.add(validateGitPath(root, entry.origPath, true));
    }
    return [...paths];
  }
  async #run(
    root: string,
    action: GitAction,
    lockedStatus?: GitStatusView,
    authorizeRemote?: () => void,
  ) {
    const status = lockedStatus ?? (await this.#readStatus(root)).data;
    switch (action.action) {
      case "stageFiles":
      case "unstageFiles": {
        const paths = this.#batchPaths(root, action, status);
        const command =
          action.action === "stageFiles"
            ? ["add"]
            : status.head && status.head !== "(initial)"
              ? ["reset", "-q"]
              : ["rm", "--cached", "-f"];
        await runGit(
          root,
          ["--literal-pathspecs", ...command, "--pathspec-from-file=-", "--pathspec-file-nul"],
          {
            timeoutMs: WRITE_TIMEOUT_MS,
            stdin: `${paths.join("\0")}\0`,
          },
        );
        return { action: action.action, paths: paths.length };
      }
      case "add": {
        const paths = action.paths.map((item) => validateGitPath(root, item));
        await runGit(root, ["--literal-pathspecs", "add", "--", ...paths], {
          timeoutMs: WRITE_TIMEOUT_MS,
        });
        return { action: "add", paths: paths.length };
      }
      case "unstage": {
        const paths = new Set<string>();
        for (const value of action.paths) {
          const item = validateGitPath(root, value);
          const entry = status.staged.find((file) => file.path === item);
          if (!entry) throw new GitError("GIT_CONFLICT", "File is no longer staged");
          paths.add(item);
          if (entry.status === "renamed" && entry.origPath)
            paths.add(validateGitPath(root, entry.origPath));
        }
        await runGit(
          root,
          [
            "--literal-pathspecs",
            ...(status.head && status.head !== "(initial)"
              ? ["reset", "-q", "HEAD"]
              : ["rm", "--cached", "-f"]),
            "--",
            ...paths,
          ],
          { timeoutMs: WRITE_TIMEOUT_MS },
        );
        return { action: "unstage", paths: paths.size };
      }
      case "discard": {
        const file = validateGitPath(root, action.path);
        if (status.conflicts.some((item) => item.path === file))
          throw new GitError("GIT_CONFLICT", "Resolve conflicts before discarding");
        if (status.untracked.includes(file))
          await runGit(root, ["--literal-pathspecs", "clean", "-f", "--", file], {
            timeoutMs: WRITE_TIMEOUT_MS,
          });
        else if (status.unstaged.some((item) => item.path === file))
          await runGit(root, ["--literal-pathspecs", "restore", "--worktree", "--", file], {
            timeoutMs: WRITE_TIMEOUT_MS,
          });
        else throw new GitError("GIT_CONFLICT", "File has no discardable worktree change");
        return { action: "discard", path: file };
      }
      case "commit": {
        if (status.staged.length === 0)
          throw new GitError("GIT_CONFLICT", "No staged changes to commit");
        await runGit(root, ["commit", "-m", action.message], { timeoutMs: WRITE_TIMEOUT_MS });
        const { stdout } = await runGit(root, ["rev-parse", "HEAD"], { readOnly: true });
        return { action: "commit", hash: stdout.trim() };
      }
      case "createBranch": {
        this.#requireClean(status);
        await runGit(root, ["check-ref-format", "--branch", action.name], { readOnly: true });
        await runGit(root, ["switch", "-c", action.name], { timeoutMs: WRITE_TIMEOUT_MS });
        return { action: "createBranch", name: action.name };
      }
      case "switchBranch": {
        this.#requireClean(status);
        await runGit(root, ["check-ref-format", "--branch", action.name], { readOnly: true });
        await runGit(root, ["switch", "--no-guess", action.name], { timeoutMs: WRITE_TIMEOUT_MS });
        return { action: "switchBranch", name: action.name };
      }
      case "pull":
      case "push": {
        if (action.action === "pull" && status.conflicts.length)
          throw new GitError("GIT_CONFLICT", "Resolve conflicts before pulling");
        if (!status.upstream || !status.head)
          throw new GitError("GIT_CONFLICT", "Current branch has no upstream");
        if (action.action === "pull" && !authorizeRemote) {
          await runGit(root, ["pull", "--no-rebase", "--ff-only", "--no-recurse-submodules"], {
            timeoutMs: WRITE_TIMEOUT_MS,
          });
          return { action: "pull" };
        }
        const { stdout } = await runGit(
          root,
          [
            "for-each-ref",
            "--format=%(upstream:remotename)%00%(upstream:remoteref)%00%(upstream:short)",
            `refs/heads/${status.branch}`,
          ],
          { readOnly: true, timeoutMs: READ_TIMEOUT_MS },
        );
        const [remote, destination, upstream, extra] = stdout.trimEnd().split("\0");
        if (
          !remote ||
          !destination?.startsWith("refs/heads/") ||
          upstream !== status.upstream ||
          extra !== undefined
        )
          throw new GitError("GIT_CONFLICT", "Current branch has no valid upstream branch");
        authorizeRemote?.();
        if (action.action === "pull") {
          await runGit(
            root,
            [
              "pull",
              "--no-rebase",
              "--ff-only",
              "--no-recurse-submodules",
              "--",
              remote,
              destination,
            ],
            { timeoutMs: WRITE_TIMEOUT_MS },
          );
          return { action: "pull" };
        }
        await runGit(
          root,
          [
            "-c",
            `remote.${remote}.mirror=false`,
            "push",
            "--no-follow-tags",
            "--recurse-submodules=no",
            "--",
            remote,
            `${status.head}:${destination}`,
          ],
          { timeoutMs: WRITE_TIMEOUT_MS },
        );
        return { action: "push", branch: status.branch };
      }
      default:
        throw new GitError("GIT_CONFLICT", "Unsupported Git action");
    }
  }
  #requireClean(status: Pick<GitStatusView, "staged" | "unstaged" | "conflicts">) {
    if (status.staged.length || status.unstaged.length || status.conflicts.length)
      throw new GitError("GIT_CONFLICT", "Working tree or index is not clean");
  }
  #row(id: string) {
    const row = this.options.db
      .select()
      .from(resourceActions)
      .where(eq(resourceActions.id, id))
      .get();
    if (!row) fail("NOT_FOUND", "Git action not found");
    return row;
  }
  #view(row: ResourceActionRow): GitActionView {
    return {
      id: row.id,
      projectId: row.projectId,
      kind: row.kind as GitActionView["kind"],
      risk: row.risk,
      status: row.status,
      params: JSON.parse(row.paramsJson) as GitAction,
      paramsHash: row.paramsHash,
      snapshotVersion: row.snapshotHash,
      requestedBy: row.requestedBy,
      decidedBy: row.decidedBy,
      expiresAt: row.expiresAt,
      decidedAt: row.decidedAt,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      result: row.resultJson ? JSON.parse(row.resultJson) : null,
      createdAt: row.createdAt,
    };
  }
}
