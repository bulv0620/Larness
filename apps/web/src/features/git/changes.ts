import type { GitStatusView } from "@larness/shared";
import type { GitTreeChange } from "./GitChangeTree";

export interface GitChangeCounts {
  /** Unstaged, untracked and conflicted paths in the worktree view. */
  changes: number;
  /** Index entries shown in the staged view. */
  staged: number;
  /** Unique paths across both views, used for the branch summary. */
  total: number;
}

export function splitGitChanges(
  status: Pick<GitStatusView, "staged" | "unstaged" | "untracked" | "conflicts">,
): { staged: GitTreeChange[]; worktree: GitTreeChange[]; counts: GitChangeCounts } {
  const staged: GitTreeChange[] = status.staged.map((item) => ({
    path: item.path,
    origPath: item.origPath,
    status: item.status,
    staged: true,
  }));
  const worktreeByPath = new Map<string, GitTreeChange>();
  for (const item of status.unstaged) {
    worktreeByPath.set(item.path, {
      path: item.path,
      origPath: item.origPath,
      status: item.status,
      staged: false,
    });
  }
  for (const path of status.untracked) {
    if (worktreeByPath.has(path)) continue;
    worktreeByPath.set(path, {
      path,
      origPath: null,
      status: "untracked",
      staged: false,
    });
  }
  for (const item of status.conflicts) {
    worktreeByPath.set(item.path, {
      path: item.path,
      origPath: item.origPath,
      status: "conflicted",
      staged: false,
    });
  }
  const worktree = [...worktreeByPath.values()];
  const unique = new Set<string>();
  for (const item of staged) unique.add(item.path);
  for (const item of worktree) unique.add(item.path);
  return {
    staged,
    worktree,
    counts: {
      changes: worktree.length,
      staged: staged.length,
      total: unique.size,
    },
  };
}

export function statusCounts(status: GitStatusView | null | undefined): GitChangeCounts | null {
  if (!status) return null;
  return splitGitChanges(status).counts;
}
