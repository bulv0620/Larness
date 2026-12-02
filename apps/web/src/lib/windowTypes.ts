import type { FileScope } from "@larness/shared";
export type WindowKind = "files" | "terminal" | "services" | "browser" | "git-diff" | "transfers";

export type TabOrigin = "global" | "project" | "session" | "agent" | "artifact";

export type ProjectFilter =
  | { mode: "all" }
  | { mode: "global" }
  | { mode: "project"; projectId: string };

export interface WindowTab {
  id: string;
  kind: WindowKind;
  resourceId: string;
  viewKey?: string;
  createdAt?: number;
  title: string;
  projectId: string | null;
  sourceSessionId: string | null;
  originType: TabOrigin;
  preview?: boolean;
  file?: { scope: FileScope; path: string };
  git?: GitTabTarget;
  browser?: { serviceId: string; path: string; targetKind?: "service" | "process" };
}

/**
 * A Git diff tab either compares the worktree / index with HEAD or one file of
 * a specific commit with that commit's first parent. The commit is part of the
 * identity so two revisions of the same file never share a tab.
 */
export type GitTabTarget =
  | { kind: "worktree"; path: string; staged: boolean }
  | {
      kind: "commit";
      path: string;
      commit: string;
      base: string | null;
      origPath: string | null;
    };

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ManagedWindow extends Rect {
  id: string;
  tabs: WindowTab[];
  activeTabId: string | null;
  filter: ProjectFilter;
  z: number;
  minimized: boolean;
  maximized: boolean;
  pinned: boolean;
  restore: Rect | null;
}
