import { Undo2 } from "lucide-react";
import type { GitSelectedChange, GitTreeChange } from "./GitChangeTree";

const letters: Record<string, string> = {
  modified: "M",
  added: "A",
  deleted: "D",
  renamed: "R",
  untracked: "U",
  conflicted: "!",
};

function statusTone(status: string) {
  if (status === "deleted" || status === "conflicted") return "danger";
  if (status === "untracked" || status === "added") return "success";
  return "warning";
}

export function GitMobileChangeList({
  changes,
  disabled,
  selected,
  onOpen,
  onStage,
  onUnstage,
  onDiscard,
}: {
  changes: GitTreeChange[];
  disabled: boolean;
  selected?: GitSelectedChange | null;
  onOpen: (change: GitTreeChange) => void;
  onStage: (path: string) => void;
  onUnstage: (path: string) => void;
  onDiscard: (change: GitTreeChange) => void;
}) {
  return (
    <ul className="res321-git-mobile-list" aria-label="变更文件">
      {changes.map((change) => {
        const parts = change.path.split("/");
        const name = parts.pop() ?? change.path;
        const dir = parts.join("/");
        const isSelected =
          selected !== undefined &&
          selected !== null &&
          selected.path === change.path &&
          selected.staged === change.staged;
        const hasStats =
          typeof change.additions === "number" || typeof change.deletions === "number";
        return (
          <li
            key={`${change.staged ? "staged" : "worktree"}:${change.path}`}
            className={`res321-git-mobile-row${isSelected ? " is-selected" : ""}`}
          >
            <button
              type="button"
              title={change.origPath ? `${change.origPath} → ${change.path}` : change.path}
              aria-label={`查看差异 ${change.path}${change.staged ? "（已暂存）" : ""}`}
              aria-current={isSelected ? "true" : undefined}
              onClick={() => onOpen(change)}
              className="res321-git-mobile-main"
            >
              <span
                title={change.status}
                data-status={change.status}
                className={`res321-git-tree-status is-${statusTone(change.status)}`}
              >
                {letters[change.status] ?? change.status.slice(0, 1).toUpperCase()}
              </span>
              <span className="res321-git-mobile-info">
                <strong>{name}</strong>
                {dir ? <small>{dir}</small> : null}
              </span>
              {hasStats ? (
                <span className="res321-git-mobile-stat">
                  <span className="is-add">+{change.additions ?? 0}</span>{" "}
                  <span className="is-del">−{change.deletions ?? 0}</span>
                </span>
              ) : null}
            </button>
            {!change.staged && change.status !== "conflicted" ? (
              <>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`暂存 ${change.path}`}
                  title="暂存更改"
                  onClick={() => onStage(change.path)}
                  className="res321-git-mobile-op"
                >
                  暂存
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`放弃更改 ${change.path}`}
                  title={
                    change.status === "untracked" ? "放弃更改（删除未跟踪文件）" : "放弃未暂存更改"
                  }
                  onClick={() => onDiscard(change)}
                  className="res321-git-mobile-op is-icon is-danger"
                >
                  <Undo2 size={14} aria-hidden="true" />
                </button>
              </>
            ) : null}
            {change.staged ? (
              <button
                type="button"
                disabled={disabled}
                aria-label={`取消暂存 ${change.path}`}
                title="取消暂存（保留工作区修改）"
                onClick={() => onUnstage(change.path)}
                className="res321-git-mobile-op"
              >
                取消
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
