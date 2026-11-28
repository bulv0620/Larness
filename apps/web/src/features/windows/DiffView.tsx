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
    return <p className="p-4 text-xs text-ink-3">Diff 目标缺少项目或路径，请重新打开。</p>;
  if (query.isPending)
    return (
      <p className="flex items-center gap-2 p-4 text-xs text-ink-3">
        <Loader2 size={12} className="animate-spin" /> 读取 Diff…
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
          className="shrink-0 rounded px-1 py-0.5 text-ink-2 hover:bg-surface-2"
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
    <div className="flex h-full flex-col bg-surface">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
        <GitCompare size={14} className="text-ink-3" />
        <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-ink-2">
          {data.path}
        </span>
        <span className="rounded-full border border-line bg-surface-2 px-1.5 py-[1px] text-[9px] text-ink-3">
          {label}
        </span>
        {children}
      </div>
      {data.binary ? (
        <p className="p-4 text-xs text-ink-3">
          二进制文件不显示文本 Diff；仍可按显式路径暂存 / 提交。
        </p>
      ) : data.truncated ? (
        <p className="p-4 text-xs text-warning">Diff 超过 1 MiB，已截断；不自动写入或覆盖文件。</p>
      ) : data.diff.trim() === "" ? (
        <div className="space-y-1 p-4 text-xs text-ink-3">
          <p>{empty}</p>
          <p>{hint}</p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto font-mono text-[10.5px] leading-[19px]">
          {lines.map((line, index) => (
            <div
              key={`${index}_${line.slice(0, 16)}`}
              className={cn(
                "flex min-w-max whitespace-pre",
                line.startsWith("+") && !line.startsWith("+++") && "bg-success/[.08]",
                line.startsWith("-") && !line.startsWith("---") && "bg-danger/[.07]",
              )}
            >
              <span className="w-5 shrink-0 select-none text-center text-ink-3/70">
                {line.startsWith("+") && !line.startsWith("+++")
                  ? "+"
                  : line.startsWith("-") && !line.startsWith("---")
                    ? "-"
                    : " "}
              </span>
              <span className="whitespace-pre pr-6 text-ink-2">{line || " "}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex h-8 shrink-0 items-center gap-3 border-t border-line bg-surface-2/40 px-3 text-[10px] text-ink-3">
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
    <div className="flex h-full flex-col bg-surface">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
        <GitCompare size={14} className="text-ink-3" />
        <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-ink-2">{path}</span>
        <span className="font-mono text-[9.5px] text-success">+{change?.additions ?? 0}</span>
        <span className="font-mono text-[9.5px] text-danger">-{change?.deletions ?? 0}</span>
        <span className="ml-1 rounded-full border border-line bg-surface-2 px-1.5 py-[1px] text-[9px] text-ink-3">
          working tree
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto font-mono text-[10.5px] leading-[19px]">
        {diffLines.map((line, index) => (
          <div
            key={`${line.type}_${index}`}
            className={cn(
              "flex min-w-max",
              line.type === "add" && "bg-success/[.08]",
              line.type === "remove" && "bg-danger/[.07]",
            )}
          >
            <span className="w-10 shrink-0 select-none border-r border-line/70 px-2 text-right text-ink-3/50">
              {index + 1}
            </span>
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
            <span className="whitespace-pre pr-6 text-ink-2">{line.text || " "}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
