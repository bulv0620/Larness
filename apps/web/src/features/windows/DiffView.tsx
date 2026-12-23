import type { GitDiffView } from "@larness/shared";
import { cn, ErrorMessage } from "@larness/ui";
import { useQuery } from "@tanstack/react-query";
import { FileCode2, Loader2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { openFile } from "@/features/files/actions";
import { fileError } from "@/features/files/api";
import { readGitCommitDiff, readGitDiff } from "@/features/git/api";
import { type ParsedDiffRow, parseUnifiedDiff } from "@/features/git/diff";
import { USE_MOCKS } from "@/lib/env";
import type { WindowTab } from "@/lib/windowTypes";
import { diffLines, gitChanges } from "@/mocks/fixtures";

export type DiffViewLayout = "desktop" | "mobile";

export function DiffView({
  tab,
  layout = "desktop",
  tabs,
  actionSlot,
}: {
  tab: WindowTab;
  layout?: DiffViewLayout;
  tabs?: ReactNode;
  actionSlot?: HTMLElement | null;
}) {
  if (!USE_MOCKS)
    return <RealDiffView tab={tab} layout={layout} tabs={tabs} actionSlot={actionSlot} />;
  return <DemoDiffView tab={tab} layout={layout} tabs={tabs} />;
}

/** Both diff endpoints share the fields the body renders. */
type DiffData = { path: string; diff: string; binary: boolean; truncated: boolean };

function splitPath(path: string) {
  const parts = path.split("/");
  const name = parts.pop() ?? path;
  return { name, dir: parts.join("/") };
}

function RealDiffView({
  tab,
  layout,
  tabs,
  actionSlot,
}: {
  tab: WindowTab;
  layout: DiffViewLayout;
  tabs?: ReactNode;
  actionSlot?: HTMLElement | null;
}) {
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
  const openButton = commit ? null : (
    <button
      type="button"
      className="res321-diff-open-file"
      aria-label="打开工作区文件"
      title="打开工作区文件"
      onClick={() => {
        setError(null);
        void openFile({ projectId }, data.path, "project").catch((failure: unknown) =>
          setError(fileError(failure)),
        );
      }}
    >
      <FileCode2 size={14} aria-hidden="true" />
      <span>打开工作区文件</span>
    </button>
  );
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
      layout={layout}
      tabs={tabs}
      action={openButton}
      actionSlot={actionSlot}
      notice={<ErrorMessage message={error} onDismiss={() => setError(null)} />}
    />
  );
}

function DiffBody({
  data,
  label,
  empty,
  hint,
  layout,
  tabs,
  action,
  actionSlot,
  notice,
}: {
  data: DiffData;
  label: string;
  empty: string;
  hint: string;
  layout: DiffViewLayout;
  tabs?: ReactNode;
  action?: ReactNode;
  actionSlot?: HTMLElement | null;
  notice?: ReactNode;
}) {
  const parsed = parseUnifiedDiff(data.diff);
  const { name, dir } = splitPath(data.path);
  const portalAction = layout === "mobile" && actionSlot ? createPortal(action, actionSlot) : null;
  return (
    <div className="res321-diff-view" data-layout={layout}>
      <div className="res321-diff-head">
        {tabs ? <div className="res321-git-diff-tabs">{tabs}</div> : null}
        <div className="res321-diff-summary">
          <span className="res321-diff-path" title={data.path}>
            {dir ? (
              <>
                <span className="res321-diff-dir">{dir}</span>
                <span className="res321-diff-slash">/</span>
              </>
            ) : null}
            <strong className="res321-diff-name">{name}</strong>
          </span>
          {data.binary ? (
            <span className="res321-diff-label">二进制</span>
          ) : (
            <span
              className="res321-diff-stats"
              title={`新增 ${parsed.additions} 行，删除 ${parsed.deletions} 行`}
            >
              <span className="is-add">+{parsed.additions}</span>{" "}
              <span className="is-del">−{parsed.deletions}</span>
            </span>
          )}
          {label && !(layout === "mobile" && label === "工作区") ? (
            <span className="res321-diff-label">{label}</span>
          ) : null}
        </div>
        {action && !portalAction ? action : null}
      </div>
      {portalAction}
      {notice}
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
          <div className="res321-diff-code">
            {parsed.rows.map((row, index) => (
              <DiffRow key={`${index}_${row.kind}_${row.text.slice(0, 16)}`} row={row} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function DiffRow({ row }: { row: ParsedDiffRow }) {
  const lineNumber = row.kind === "add" ? row.newNumber : (row.oldNumber ?? row.newNumber);
  return (
    <div
      className={cn(
        "res321-diff-line",
        row.kind === "add" && "is-add",
        row.kind === "del" && "is-del",
        row.kind === "hunk" && "is-hunk",
        row.kind === "meta" && "is-meta",
      )}
      data-kind={row.kind}
    >
      <span className="res321-diff-line-number" aria-hidden="true">
        {lineNumber ?? ""}
      </span>
      <span className="res321-diff-sign" aria-hidden="true">
        {row.sign}
      </span>
      <span className="res321-diff-text">{row.text || " "}</span>
    </div>
  );
}

function DemoDiffView({
  tab,
  layout,
  tabs,
}: {
  tab: WindowTab;
  layout: DiffViewLayout;
  tabs?: ReactNode;
}) {
  const change = gitChanges.find((item) => item.path === tab.resourceId);
  const path = change?.path ?? tab.resourceId;
  const { name, dir } = splitPath(path);
  const rows = diffLines.map((line, index) => {
    const prefix = line.text[0];
    const kind = line.type === "add" ? "add" : line.type === "remove" ? "del" : "context";
    const sign = kind === "add" ? "+" : kind === "del" ? "−" : "";
    const text = prefix === "+" || prefix === "-" ? line.text.slice(1) : line.text;
    return {
      index,
      kind,
      sign,
      text,
    } as const;
  });
  const additions = change?.additions ?? rows.filter((row) => row.kind === "add").length;
  const deletions = change?.deletions ?? rows.filter((row) => row.kind === "del").length;
  return (
    <div className="res321-diff-view" data-layout={layout}>
      <div className="res321-diff-head">
        {tabs ? <div className="res321-git-diff-tabs">{tabs}</div> : null}
        <div className="res321-diff-summary">
          <span className="res321-diff-path" title={path}>
            {dir ? (
              <>
                <span className="res321-diff-dir">{dir}</span>
                <span className="res321-diff-slash">/</span>
              </>
            ) : null}
            <strong className="res321-diff-name">{name}</strong>
          </span>
          <span className="res321-diff-stats">
            <span className="is-add">+{additions}</span>{" "}
            <span className="is-del">−{deletions}</span>
          </span>
          {!(layout === "mobile") ? <span className="res321-diff-label">工作区</span> : null}
        </div>
      </div>
      <div className="res321-diff-scroll">
        <div className="res321-diff-code">
          {rows.map((row) => (
            <div
              key={`${row.kind}_${row.index}`}
              className={cn(
                "res321-diff-line",
                row.kind === "add" && "is-add",
                row.kind === "del" && "is-del",
              )}
            >
              <span className="res321-diff-line-number" aria-hidden="true">
                {row.index + 1}
              </span>
              <span className="res321-diff-sign" aria-hidden="true">
                {row.sign}
              </span>
              <span className="res321-diff-text">{row.text || " "}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
