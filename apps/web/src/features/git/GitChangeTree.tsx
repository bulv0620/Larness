import { GIT_BATCH_PATH_LIMIT } from "@larness/shared";
import { ChevronRight, Folder, Minus, Plus, Undo2 } from "lucide-react";
import { useState } from "react";
import { FileTypeIcon } from "@/features/files/FileTypeIcon";
export interface GitTreeChange {
  path: string;
  status: string;
  staged: boolean;
  origPath?: string | null;
  /** Only present for demo fixtures; the real status endpoint does not return line counts. */
  additions?: number;
  deletions?: number;
}

export interface GitSelectedChange {
  path: string;
  staged: boolean;
}
interface Node {
  folders: Map<string, Node>;
  files: GitTreeChange[];
}
function node(): Node {
  return { folders: new Map(), files: [] };
}
function tree(changes: GitTreeChange[]) {
  const root = node();
  for (const change of changes) {
    let current = root;
    for (const part of change.path.split("/").slice(0, -1)) {
      if (!current.folders.has(part)) current.folders.set(part, node());
      const next = current.folders.get(part);
      if (next) current = next;
    }
    current.files.push(change);
  }
  return root;
}
const letters: Record<string, string> = {
  modified: "M",
  added: "A",
  deleted: "D",
  renamed: "R",
  untracked: "U",
  conflicted: "!",
};
const rowLabelClass = "min-w-0 flex-1 text-left";

function collectPaths(current: Node, staged: boolean): string[] {
  return [
    ...current.files
      .filter((file) => file.staged === staged && file.status !== "conflicted")
      .map((file) => file.path),
    ...[...current.folders.values()].flatMap((child) => collectPaths(child, staged)),
  ];
}

function FolderAction({
  path,
  paths,
  staged,
  disabled,
  onApply,
}: {
  path: string;
  paths: string[];
  staged: boolean;
  disabled: boolean;
  onApply: (paths: string[]) => void;
}) {
  if (!paths.length) return null;
  const label = staged ? "取消暂存" : "暂存";
  const exceedsLimit = paths.length > GIT_BATCH_PATH_LIMIT;
  const title = exceedsLimit
    ? `此目录下有 ${paths.length} 个文件，单次最多处理 ${GIT_BATCH_PATH_LIMIT} 个，请选择子目录或文件`
    : `${label}此目录下 ${paths.length} 个文件`;
  const Icon = staged ? Minus : Plus;
  return (
    <button
      type="button"
      disabled={disabled || exceedsLimit}
      aria-label={`${label}目录 ${path}`}
      title={title}
      onClick={() => onApply(paths)}
      className="res321-git-tree-action"
    >
      <Icon size={16} />
    </button>
  );
}

export function GitChangeTree({
  changes,
  disabled,
  selected,
  onOpen,
  onStage,
  onUnstage,
  onStageFolder,
  onUnstageFolder,
  onDiscard,
}: {
  changes: GitTreeChange[];
  disabled: boolean;
  selected?: GitSelectedChange | null;
  onOpen: (change: GitTreeChange) => void;
  onStage: (path: string) => void;
  onUnstage: (path: string) => void;
  onStageFolder: (paths: string[]) => void;
  onUnstageFolder: (paths: string[]) => void;
  onDiscard: (change: GitTreeChange) => void;
}) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

  function branch(current: Node, depth: number, prefix: string) {
    return (
      <>
        {[...current.folders]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, first]) => {
            let child = first,
              label = name;
            while (!child.files.length && child.folders.size === 1) {
              const next = [...child.folders][0];
              if (!next) break;
              label += `/${next[0]}`;
              child = next[1];
            }
            const key = `${prefix}${name}`;
            const folderPath = `${prefix}${label}`;
            const closed = collapsed.has(key);
            return (
              <div key={name}>
                <div
                  style={{ paddingLeft: 6 + depth * 8 }}
                  className="res321-git-tree-row is-folder"
                >
                  <button
                    type="button"
                    aria-expanded={!closed}
                    title={folderPath}
                    className={`${rowLabelClass} res321-git-tree-label`}
                    onClick={() =>
                      setCollapsed((previous) => {
                        const next = new Set(previous);
                        if (next.has(key)) next.delete(key);
                        else next.add(key);
                        return next;
                      })
                    }
                  >
                    <ChevronRight
                      size={16}
                      className={`shrink-0 transition-transform motion-reduce:transition-none ${closed ? "" : "rotate-90"}`}
                    />
                    <Folder size={16} className="shrink-0 text-ds-ink-2" />
                    <span className="truncate">{label}</span>
                  </button>
                  <span className="res321-git-tree-actions">
                    <FolderAction
                      path={folderPath}
                      paths={collectPaths(child, false)}
                      staged={false}
                      disabled={disabled}
                      onApply={onStageFolder}
                    />
                    <FolderAction
                      path={folderPath}
                      paths={collectPaths(child, true)}
                      staged
                      disabled={disabled}
                      onApply={onUnstageFolder}
                    />
                  </span>
                </div>
                {!closed && branch(child, depth + 1, `${folderPath}/`)}
              </div>
            );
          })}
        {current.files
          .sort((a, b) => a.path.localeCompare(b.path))
          .map((change) => {
            const isSelected =
              selected !== undefined &&
              selected !== null &&
              selected.path === change.path &&
              selected.staged === change.staged;
            return (
              <div
                key={change.path}
                style={{ paddingLeft: 6 + depth * 8 }}
                className={`res321-git-tree-row is-file${isSelected ? " is-selected" : ""}`}
              >
                <button
                  type="button"
                  title={change.origPath ? `${change.origPath} → ${change.path}` : change.path}
                  aria-label={`查看差异 ${change.path}${change.staged ? "（已暂存）" : ""}`}
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => onOpen(change)}
                  className={`${rowLabelClass} res321-git-tree-label`}
                >
                  <span className="w-4 shrink-0" aria-hidden="true" />
                  <FileTypeIcon path={change.path} size={16} />
                  <span className="truncate">{change.path.split("/").at(-1)}</span>
                </button>
                <span className="res321-git-tree-actions">
                  {!change.staged && change.status !== "conflicted" ? (
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`暂存 ${change.path}`}
                      title="暂存更改"
                      onClick={() => onStage(change.path)}
                      className="res321-git-tree-action"
                    >
                      <Plus size={16} />
                    </button>
                  ) : null}
                  {change.staged ? (
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`取消暂存 ${change.path}`}
                      title="取消暂存（保留工作区修改）"
                      onClick={() => onUnstage(change.path)}
                      className="res321-git-tree-action"
                    >
                      <Minus size={16} />
                    </button>
                  ) : change.status !== "conflicted" ? (
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`放弃更改 ${change.path}`}
                      title={
                        change.status === "untracked"
                          ? "放弃更改（删除未跟踪文件）"
                          : "放弃未暂存更改"
                      }
                      onClick={() => onDiscard(change)}
                      className="res321-git-tree-action is-danger"
                    >
                      <Undo2 size={16} />
                    </button>
                  ) : null}
                </span>
                <span
                  title={change.status}
                  data-status={change.status}
                  className={`res321-git-tree-status is-${change.status === "deleted" || change.status === "conflicted" ? "danger" : change.status === "untracked" || change.status === "added" ? "success" : "warning"}`}
                >
                  {letters[change.status] ?? change.status.slice(0, 1).toUpperCase()}
                </span>
              </div>
            );
          })}
      </>
    );
  }
  return <div>{branch(tree(changes), 0, "")}</div>;
}
