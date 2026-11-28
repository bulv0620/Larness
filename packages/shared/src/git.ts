import { z } from "zod";

const GitPathSchema = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => !value.includes("\0"), "Git path cannot contain NUL");
const GitBranchNameSchema = z
  .string()
  .min(1)
  .max(255)
  .refine((value) => !value.includes("\0") && !value.startsWith("-"), "Invalid branch name");
const GitSnapshotSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const GIT_BATCH_PATH_LIMIT = 200;
const GitActionPathsSchema = z.array(GitPathSchema).min(1).max(GIT_BATCH_PATH_LIMIT);

export const GitAddActionSchema = z
  .object({ action: z.literal("add"), paths: GitActionPathsSchema })
  .strict();
export const GitUnstageActionSchema = z
  .object({ action: z.literal("unstage"), paths: GitActionPathsSchema })
  .strict();
const GitBatchActionSchema = z
  .object({
    action: z.enum(["stageFiles", "unstageFiles"]),
    paths: GitActionPathsSchema,
    expectedSnapshot: GitSnapshotSchema,
  })
  .strict();
export type GitBatchAction = z.infer<typeof GitBatchActionSchema>;
export const GitDiscardActionSchema = z
  .object({ action: z.literal("discard"), path: GitPathSchema, confirmed: z.literal(true) })
  .strict();
export const GitCommitActionSchema = z
  .object({ action: z.literal("commit"), message: z.string().min(1).max(4000) })
  .strict();
export const GitCreateBranchActionSchema = z
  .object({ action: z.literal("createBranch"), name: GitBranchNameSchema })
  .strict();
export const GitSwitchBranchActionSchema = z
  .object({ action: z.literal("switchBranch"), name: GitBranchNameSchema })
  .strict();
export const GitPullActionSchema = z.object({ action: z.literal("pull") }).strict();
export const GitPushActionSchema = z.object({ action: z.literal("push") }).strict();
export const GitActionSchema = z.union([
  GitAddActionSchema,
  GitUnstageActionSchema,
  GitBatchActionSchema,
  GitDiscardActionSchema,
  GitCommitActionSchema,
  GitCreateBranchActionSchema,
  GitSwitchBranchActionSchema,
  GitPullActionSchema,
  GitPushActionSchema,
]);
export type GitAction = z.infer<typeof GitActionSchema>;
export type GitActionKind = GitAction["action"];

export const GitRemoteActionRequestSchema = z
  .object({
    action: z.enum(["pull", "push"]),
    expectedSnapshot: GitSnapshotSchema,
    requestId: z.uuid(),
  })
  .strict();
export type GitRemoteActionRequest = z.infer<typeof GitRemoteActionRequestSchema>;

export const GitActionDecisionSchema = z
  .object({ decision: z.enum(["approve", "reject"]) })
  .strict();
export const GitDiffQuerySchema = z
  .object({
    path: z.string().min(1).max(4096),
    staged: z.enum(["true", "false"]).default("false"),
  })
  .strict();
const GitCommitHashSchema = z
  .string()
  .regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/, "Invalid Git commit hash");
export const GitCommitParamsSchema = z
  .object({ id: z.string().min(1).max(128), hash: GitCommitHashSchema })
  .strict();
export const GitCommitDiffQuerySchema = z
  .object({
    path: z.string().min(1).max(4096),
    origPath: z.string().min(1).max(4096).optional(),
  })
  .strict();
export const GitLogQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: z.coerce.number().int().nonnegative().default(0),
  })
  .strict();
export const GitBranchesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(100),
    cursor: z.coerce.number().int().nonnegative().default(0),
  })
  .strict();

export interface GitStatusView {
  branch: string;
  head: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  staged: { path: string; origPath: string | null; status: string }[];
  unstaged: { path: string; origPath: string | null; status: string }[];
  untracked: string[];
  conflicts: { path: string; origPath: string | null; status: string }[];
  snapshotVersion: string;
}
/**
 * Cheap "is this project a Git repository" answer for the resource sidebar.
 * `available` only reports that the server can run Git at all; a missing
 * binary and a plain directory both mean "no Git segments".
 */
export interface GitPresenceView {
  available: boolean;
  repository: boolean;
}
export interface GitDiffView {
  path: string;
  staged: boolean;
  diff: string;
  binary: boolean;
  truncated: boolean;
}
export interface GitLogView {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  timestamp: number;
  subject: string;
  /** Complete parent OIDs; more than one means a merge commit. */
  parents: string[];
  /** Decoration names such as `HEAD -> main` or `tag: v0.5.0`; display only. */
  refs: string[];
}
export type GitCommitFileStatus =
  | "added"
  | "modified"
  | "deleted"
  | "renamed"
  | "copied"
  | "typechange"
  | "unknown";
export interface GitCommitFileView {
  path: string;
  origPath: string | null;
  status: GitCommitFileStatus;
}
export interface GitCommitView {
  hash: string;
  shortHash: string;
  parents: string[];
  /** First parent; `null` for a root commit, which is compared with the empty tree. */
  base: string | null;
  author: string;
  email: string;
  timestamp: number;
  subject: string;
  filesTruncated: boolean;
  files: GitCommitFileView[];
}
export interface GitCommitDiffView {
  path: string;
  commit: string;
  base: string | null;
  origPath: string | null;
  diff: string;
  binary: boolean;
  truncated: boolean;
}
export interface GitBranchView {
  name: string;
  current: boolean;
  head: string;
}
export interface GitActionView {
  id: string;
  projectId: string;
  kind: GitActionKind;
  risk: "L1" | "L2";
  status:
    | "PREPARED"
    | "WAITING_APPROVAL"
    | "APPROVED"
    | "RUNNING"
    | "COMPLETED"
    | "FAILED"
    | "REJECTED"
    | "EXPIRED"
    | "INTERRUPTED";
  params: GitAction;
  paramsHash: string;
  snapshotVersion: string;
  requestedBy: string;
  decidedBy: string | null;
  expiresAt: number;
  decidedAt: number | null;
  startedAt: number | null;
  endedAt: number | null;
  result: unknown;
  createdAt: number;
}
