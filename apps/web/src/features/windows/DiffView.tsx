import type { GitDiffView } from "@larness/shared";
import { cn, ErrorMessage } from "@larness/ui";
import { useQuery } from "@tanstack/react-query";
import { Check, GitCompare, Loader2, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { openFile } from "@/features/files/actions";
import { fileError } from "@/features/files/api";
import { readGitCommitDiff, readGitDiff } from "@/features/git/api";
import { USE_MOCKS } from "@/lib/env";
import type { WindowTab } from "@/lib/windowTypes";
import { diffLines, gitChanges } from "@/mocks/fixtures";

export function DiffView({ tab }: { tab: WindowTab }) {
  if (!USE_MOCKS) return <RealDiffView tab={tab} />;
  return <DemoDiffView tab={tab} />;
}

/** Both diff endpoints share the fields the body renders. */
type DiffData = { path: string; diff: string; binary: boolean; truncated: boolean };

function RealDiffView({ tab }: { tab: WindowTab }) {
  const [error, setError] = useState<string | null>(null);
  const projectId = tab.projectId;
  const git = tab.git;
  const commit = git?.kind === "commit" ? git : null;
  const worktree = git?.kind === "worktree" ? git : null;
  const query = useQuery<DiffData>({
    queryKey: [
      "git",
      commit ? "commit-diff" : "diff",
      projectId,
      git?.path,
      commit ? commit.commit : worktree?.staged,
    ],
    queryFn: async (): Promise<DiffData> =>
      commit
        ? readGitCommitDiff(projectId ?? "", commit.commit, commit.path, commit.origPath)
        : readGitDiff(projectId ?? "", worktree?.path ?? "", worktree?.staged === true),
    enabled: projectId !== null && git !== undefined,
    retry: false,
  });
  if (projectId === null || git === undefined)
    return <p className="res321-diff-note">Diff 目标缺少项目或路径，请重新打开。</p>;
  if (query.isPending)
    return (
      <p className="res321-diff-loading">
        <Loader2 size={12} className="animate-spin" aria-hidden="true" /> 读取 Diff…
      </p>
    );
  if (query.isError)
    return (
      <ErrorMessage
        message="差异读取失败，请重新打开或重试。"
        retry={{ label: "重新读取", run: () => void query.refetch() }}
      />
    );
  const data: GitDiffView = query.data as GitDiffView;
  return (
    <DiffBody
      data={data}
      label={commit ? `@ ${commit.commit.slice(0, 7)}` : worktree?.staged ? "已暂存" : "工作区"}
      empty={
        commit
          ? "该提交中的这个文件没有文本改动。"
          : worktree?.staged
            ? "暂存区与 HEAD 没有文本差异。"
            : "工作区没有未暂存的文本差异。"
      }
      hint={
        commit
          ? "重命名但没有内容变化、仅权限变化或二进制内容不会显示在这里。"
          : "未跟踪文件、仅权限或行尾变化、以及只存在于另一侧的改动不会显示在这里；可切换“已暂存 / 工作区”，或直接打开工作区文件。"
      }
    >
      <ErrorMessage message={error} onDismiss={() => setError(null)} />
      {commit ? null : (
        <button
          type="button"
          className="res321-diff-open-file"
          onClick={() => {
            setError(null);
            void openFile({ projectId }, data.path, "project").catch((failure: unknown) =>
              setError(fileError(failure)),
            );
          }}
        >
          打开工作区文件
        </button>
      )}
    </DiffBody>
  );
}

function DiffBody({
  data,
  label,
  empty,
  hint,
  children,
}: {
  data: DiffData;
  label: string;
  empty: string;
  hint: string;
  children?: ReactNode;
}) {
  const lines = data.binary ? [] : data.diff.split("\n");
  return (
    <div className="res321-diff-view">
      <div className="res321-diff-head">
        <GitCompare size={14} className="text-ds-ink-3" aria-hidden="true" />
        <span className="res321-diff-path" title={data.path}>
          {data.path}
        </span>
        <span className="res321-diff-label">{label}</span>
        {children}
      </div>
      {data.binary ? (
        <p className="res321-diff-note">二进制文件不显示文本 Diff；仍可按显式路径暂存 / 提交。</p>
      ) : data.truncated ? (
        <p className="res321-diff-note is-warning">
          Diff 超过 1 MiB，已截断；不自动写入或覆盖文件。
        </p>
      ) : data.diff.trim() === "" ? (
        <div className="res321-diff-empty">
          <p>{empty}</p>
          <p>{hint}</p>
        </div>
      ) : (
        <div className="res321-diff-scroll">
          {lines.map((line, index) => (
            <div
              key={`${index}_${line.slice(0, 16)}`}
              className={cn(
                "res321-diff-line",
                line.startsWith("+") && !line.startsWith("+++") && "is-add",
                line.startsWith("-") && !line.startsWith("---") && "is-del",
              )}
            >
              <span className="res321-diff-sign" aria-hidden="true">
                {line.startsWith("+") && !line.startsWith("+++")
                  ? "+"
                  : line.startsWith("-") && !line.startsWith("---")
                    ? "-"
                    : " "}
              </span>
              <span className="res321-diff-text">{line || " "}</span>
            </div>
          ))}
        </div>
      )}
      <div className="res321-diff-foot">
        <span className="flex items-center gap-1">
          <Check size={11} className="text-success" />
          只读 Diff
        </span>
        <span className="flex items-center gap-1">
          <Plus size={11} className="text-success" />
          新增
        </span>
        <span className="flex items-center gap-1">
          <Trash2 size={11} className="text-danger" />
          删除
        </span>
      </div>
    </div>
  );
}

function DemoDiffView({ tab }: { tab: WindowTab }) {
  const change = gitChanges.find((item) => item.path === tab.resourceId);
  const path = change?.path ?? tab.resourceId;
  return (
    <div className="res321-diff-view">
      <div className="res321-diff-head">
        <GitCompare size={14} className="text-ds-ink-3" aria-hidden="true" />
        <span className="res321-diff-path" title={path}>
          {path}
        </span>
        <span className="font-mono text-[9.5px] text-success">+{change?.additions ?? 0}</span>
        <span className="font-mono text-[9.5px] text-danger">-{change?.deletions ?? 0}</span>
        <span className="ml-1 rounded-full border border-line bg-surface-2 px-1.5 py-[1px] text-[9px] text-ink-3">
          working tree
        </span>
      </div>
      <div className="res321-diff-scroll">
        {diffLines.map((line, index) => (
          <div
            key={`${line.type}_${index}`}
            className={cn(
              "res321-diff-line",
              line.type === "add" && "is-add",
              line.type === "remove" && "is-del",
            )}
          >
            <span className="res321-diff-line-number">{index + 1}</span>
            <span
              className={cn(
                "w-5 shrink-0 select-none text-center",
                line.type === "add"
                  ? "text-success"
                  : line.type === "remove"
                    ? "text-danger"
                    : "text-transparent",
              )}
            >
              {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
            </span>
            <span className="res321-diff-text">{line.text || " "}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
