import type { GitCommitFileView, GitCommitView } from "@larness/shared";
import { ErrorMessage } from "@larness/ui";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, GitMerge, Loader2 } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { readGitCommit, readGitLog } from "./api";
import { GitGraphCell, GitGraphRail } from "./GitGraphCell";
import { LANE_WIDTH, layoutGitGraph } from "./gitGraph";
import { visibleHistoryRefs } from "./historyRefs";

/** Padding, both gaps and the chevron; file rows start where the subject does. */
const SUBJECT_OFFSET = 24;

/** Matches the server's default page size so "load more" can derive the cursor. */
const PAGE_SIZE = 50;

export interface GitHistoryFile {
  commit: string;
  base: string | null;
  path: string;
  origPath: string | null;
  status: GitCommitFileView["status"];
}

const FILE_STATUS_LABEL: Record<GitCommitFileView["status"], string> = {
  added: "新增",
  modified: "修改",
  deleted: "删除",
  renamed: "重命名",
  copied: "复制",
  typechange: "类型",
  unknown: "变更",
};

export function relativeTime(timestamp: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 60) return "刚刚";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(timestamp).toLocaleDateString("zh-CN");
}

export function GitHistoryList({
  projectId,
  head,
  active = true,
  onOpenFile,
}: {
  projectId: string;
  head: string | null;
  /** The list stays mounted; only the active segment may read history. */
  active?: boolean;
  /** Wired by the window layer; without it file rows stay inert. */
  onOpenFile?: (file: GitHistoryFile) => void;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const history = useInfiniteQuery({
    queryKey: ["git", "history", projectId, head],
    queryFn: ({ pageParam }) => readGitLog(projectId, PAGE_SIZE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, lastPageParam) =>
      lastPage.length === PAGE_SIZE ? lastPageParam + PAGE_SIZE : undefined,
    enabled: head !== null && active,
    retry: false,
  });
  const toggle = (hash: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(hash)) next.delete(hash);
      else next.add(hash);
      return next;
    });

  if (head === null) return <p className="px-2 py-3 text-[11px] text-ink-3">还没有提交</p>;
  if (history.isPending)
    return (
      <p className="flex items-center gap-2 px-2 py-3 text-[11px] text-ink-3">
        <Loader2 size={12} className="animate-spin motion-reduce:animate-none" /> 读取历史…
      </p>
    );
  if (history.isError && !history.data)
    return (
      <ErrorMessage
        message="历史读取失败，请重试。"
        retry={{ label: "重试", run: () => void history.refetch() }}
      />
    );
  const seen = new Set<string>();
  const items = (history.data?.pages ?? []).flat().filter((item) => {
    if (seen.has(item.hash)) return false;
    seen.add(item.hash);
    return true;
  });
  if (!items.length) return <p className="px-2 py-3 text-[11px] text-ink-3">还没有提交</p>;
  // The layout is derived from the commits already loaded; because it only
  // depends on the rows above, appending a page cannot reshuffle this part.
  const graph = layoutGitGraph(items);
  const graphRows = new Map(graph.rows.map((row) => [row.hash, row]));
  const indent = graph.lanes * LANE_WIDTH + SUBJECT_OFFSET;
  return (
    <div className="min-h-0">
      <ul aria-label="提交历史">
        {items.map((item) => {
          const open = expanded.has(item.hash);
          const merge = item.parents.length > 1;
          const graphRow = graphRows.get(item.hash);
          const refs = visibleHistoryRefs(item.refs);
          return (
            <li key={item.hash}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => toggle(item.hash)}
                className={`relative flex w-full items-stretch gap-1 rounded px-1.5 text-left ${
                  open ? "bg-accent-soft" : "hover:bg-surface-2"
                }`}
              >
                {/* A 2px rail in the gutter marks the open commit without stealing width. */}
                {open ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-0.5 rounded-full bg-accent"
                  />
                ) : null}
                {graphRow ? <GitGraphCell row={graphRow} lanes={graph.lanes} /> : null}
                {open ? (
                  <ChevronDown size={10} className="mt-2 shrink-0 text-ink-3" />
                ) : (
                  <ChevronRight size={10} className="mt-2 shrink-0 text-ink-3" />
                )}
                <span className="min-w-0 flex-1 py-1.5">
                  {/* The graph, one chip and a merge icon frame the subject. */}
                  <span className="flex min-w-0 items-center gap-1">
                    {merge ? (
                      <span
                        data-testid="commit-merge"
                        title="合并提交"
                        className="shrink-0 text-ink-3"
                      >
                        <GitMerge size={10} aria-hidden="true" />
                        <span className="sr-only">合并提交</span>
                      </span>
                    ) : null}
                    <span
                      className="min-w-0 flex-1 truncate text-[11px] text-ink"
                      title={item.subject}
                    >
                      {item.subject}
                    </span>
                    {refs.shown.map((ref) => (
                      <span
                        key={ref}
                        title={ref}
                        className={
                          ref.startsWith("HEAD -> ")
                            ? "max-w-[88px] shrink-0 truncate rounded bg-accent-soft px-1 text-[9px] text-accent"
                            : "max-w-[88px] shrink-0 truncate rounded border border-line px-1 text-[9px] text-ink-3"
                        }
                      >
                        {ref}
                      </span>
                    ))}
                    {refs.hidden.length ? (
                      <span
                        title={refs.hidden.join(", ")}
                        className="shrink-0 text-[9px] text-ink-3"
                      >
                        +{refs.hidden.length}
                        <span className="sr-only">
                          另有 {refs.hidden.length} 个引用：{refs.hidden.join("、")}
                        </span>
                      </span>
                    ) : null}
                  </span>
                  {/* Metadata is quiet: hash, author, time. Nothing here needs a badge. */}
                  <span
                    data-testid="commit-meta"
                    className="flex min-w-0 items-center gap-1 text-[10.5px] text-ink-3"
                  >
                    <span className="shrink-0 font-mono">{item.shortHash}</span>
                    <span aria-hidden="true" className="shrink-0">
                      ·
                    </span>
                    <span className="min-w-0 truncate">{item.author}</span>
                    <span
                      className="ml-auto shrink-0 tabular-nums"
                      title={new Date(item.timestamp).toLocaleString("zh-CN")}
                    >
                      {relativeTime(item.timestamp)}
                    </span>
                  </span>
                </span>
              </button>
              {open ? (
                <div className="relative">
                  {graphRow ? <GitGraphRail row={graphRow} lanes={graph.lanes} /> : null}
                  <CommitFiles
                    projectId={projectId}
                    hash={item.hash}
                    indent={indent}
                    onOpenFile={onOpenFile}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {history.hasNextPage ? (
        <button
          type="button"
          onClick={() => void history.fetchNextPage()}
          disabled={history.isFetchingNextPage}
          aria-busy={history.isFetchingNextPage}
          className="mt-1 w-full rounded px-2 py-1 text-[10.5px] text-ink-3 hover:bg-surface-2 disabled:opacity-50"
        >
          {history.isFetchingNextPage ? "加载中…" : "加载更多"}
        </button>
      ) : (
        <p className="px-2 py-1 text-center text-[10px] text-ink-3">没有更多</p>
      )}
      {history.isError ? (
        <ErrorMessage
          message="加载更多失败，已保留已加载的提交。"
          retry={{ label: "重试", run: () => void history.fetchNextPage() }}
        />
      ) : null}
    </div>
  );
}

function CommitFiles({
  projectId,
  hash,
  indent,
  onOpenFile,
}: {
  projectId: string;
  hash: string;
  /** Left edge of the subject, so file rows line up under it. */
  indent: number;
  onOpenFile?: (file: GitHistoryFile) => void;
}) {
  const commit = useQuery({
    queryKey: ["git", "commit", projectId, hash],
    queryFn: () => readGitCommit(projectId, hash),
    // Expanding is a read of immutable data; keep it cached for the session.
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  if (commit.isPending)
    return (
      <p
        style={{ paddingLeft: indent }}
        className="flex items-center gap-2 py-1 pr-2 text-[10.5px] text-ink-3"
      >
        <Loader2 size={11} className="animate-spin motion-reduce:animate-none" /> 读取文件…
      </p>
    );
  if (commit.isError)
    return (
      <div style={{ paddingLeft: indent }} className="py-1 pr-2">
        <ErrorMessage
          message={
            commit.error instanceof ApiError && commit.error.code === "GIT_UNAVAILABLE"
              ? "该提交已不在本地仓库，请刷新历史。"
              : "提交详情读取失败，请重试。"
          }
          retry={{ label: "重试", run: () => void commit.refetch() }}
        />
      </div>
    );
  const value: GitCommitView = commit.data;
  if (!value.files.length)
    return (
      <p style={{ paddingLeft: indent }} className="py-1 pr-2 text-[10.5px] text-ink-3">
        {value.parents.length > 1 ? "该合并未引入额外文件改动" : "该提交没有文件改动"}
      </p>
    );
  return (
    <div className="pb-1">
      <ul aria-label={`提交 ${value.shortHash} 的文件`} className="space-y-px">
        {value.files.map((file) => (
          <li key={`${file.origPath ?? ""}:${file.path}`}>
            <button
              type="button"
              disabled={onOpenFile === undefined}
              onClick={() =>
                onOpenFile?.({
                  commit: value.hash,
                  base: value.base,
                  path: file.path,
                  origPath: file.origPath,
                  status: file.status,
                })
              }
              style={{ paddingLeft: indent }}
              className="flex w-full items-center gap-2 rounded py-0.5 pr-2 text-left hover:bg-surface-2 disabled:hover:bg-transparent"
            >
              <span className="w-8 shrink-0 text-[9px] text-ink-3">
                {FILE_STATUS_LABEL[file.status]}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-ink-2">
                {file.origPath ? `${file.origPath} → ${file.path}` : file.path}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {value.filesTruncated ? (
        <p style={{ paddingLeft: indent }} className="pt-1 pr-2 text-[10px] text-warning">
          仅显示前 2000 个文件
        </p>
      ) : null}
    </div>
  );
}
