import type { GitAction, GitRemoteActionRequest } from "@larness/shared";
import { ConfirmDialog, ErrorMessage, FormSelect, Input, Textarea } from "@larness/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Check,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  LoaderCircle,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { StatusDot } from "@/components/common/StatusDot";
import {
  createGitAction,
  executeGitAction,
  readGitBranches,
  readGitStatus,
  runGitRemoteAction,
} from "@/features/git/api";
import { GitChangeTree, type GitTreeChange } from "@/features/git/GitChangeTree";
import { type GitHistoryFile, GitHistoryList } from "@/features/git/GitHistoryList";
import { ApiError, operationError } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { useWindowStore } from "@/stores/windowStore";

const statusTone = {
  modified: "waiting",
  added: "running",
  deleted: "error",
  renamed: "info",
} as const;

export function GitPanel({ projectId }: { projectId: string | null }) {
  if (!USE_MOCKS) return <RealGitPanel key={projectId ?? "none"} projectId={projectId} />;
  return <DemoGitPanel projectId={projectId} />;
}

function diffId(projectId: string, path: string) {
  return `diff:${projectId}:${path}`;
}

function remoteError(failure: unknown) {
  if (!(failure instanceof ApiError))
    return "Git 操作结果暂无法确认，请核对本地和远端分支状态后再试。";
  if (failure.code === "GIT_UNAVAILABLE") return "Git 暂不可用，请检查主机上的 Git 和当前仓库。";
  if (failure.status >= 500) return "Git 操作结果暂无法确认，请核对本地和远端分支状态后再试。";
  if (failure.code === "GIT_AUTH_REQUIRED")
    return "远端认证失败，请检查运行 Larness 的主机上的 Git 凭据。";
  if (failure.code === "GIT_CONFLICT") {
    switch (failure.message) {
      case "Git operation would overwrite local changes":
        return "拉取会覆盖本地未提交的改动，请先提交、暂存或移除这些文件再拉取。";
      case "Resolve conflicts before pulling":
        return "还有未解决的冲突，请先处理冲突再拉取。";
      case "Git operation cannot be applied without a merge":
        return "本地与上游分支无法快进，请先在终端处理分叉。";
      case "Git push requires integrating upstream changes":
        return "上游分支有新提交，请先拉取并处理可能的分叉。";
      case "Git command timed out":
        return "Git 操作超时，请核对本地和远端分支状态后再试。";
      default:
        return "Git 操作未完成，请核对当前分支、上游和工作区状态后再试。";
    }
  }
  return operationError(failure, "Git 操作失败，请核对状态后重试。");
}

function localError(failure: unknown) {
  if (!(failure instanceof ApiError)) return "Git 操作失败，请核对状态后重试。";
  if (failure.code === "VERSION_CONFLICT") return "Git 状态已变化，请在列表刷新后重新选择。";
  if (failure.code === "GIT_CONFLICT") {
    // A local action carries its reason only in the message; name the two that
    // a user can act on instead of the generic retry advice.
    switch (failure.message) {
      case "Project is locked by another writer":
        return "项目正被其他写入者占用（Agent 运行或终端命令），请等它结束后重试。";
      case "Repository changed before the Git action executed":
        return "Git 状态在操作执行前发生了变化，请在列表刷新后重新选择。";
      case "Git command timed out":
        return "Git 操作超时，请核对工作区状态后重试。";
      default:
        return "Git 拒绝了这次操作，请核对工作区状态后重试。";
    }
  }
  return operationError(failure, "Git 操作失败，请核对状态后重试。");
}

function RealGitPanel({ projectId }: { projectId: string | null }) {
  const [discardTarget, setDiscardTarget] = useState<GitTreeChange | null>(null);
  const open = useWindowStore((state) => state.open);
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"changes" | "history">("changes");
  const [branchOpen, setBranchOpen] = useState(false);
  const [message, setMessage] = useState("");
  const running = useRef(false);
  const [active, setActive] = useState<"local" | GitRemoteActionRequest["action"] | null>(null);
  const busy = active !== null;
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [branchName, setBranchName] = useState("");
  const status = useQuery({
    queryKey: ["git", "status", projectId],
    queryFn: () => readGitStatus(projectId ?? ""),
    enabled: projectId !== null,
    refetchInterval: 3000,
    retry: false,
  });
  const branches = useQuery({
    queryKey: ["git", "branches", projectId],
    queryFn: () => readGitBranches(projectId ?? ""),
    enabled: projectId !== null,
    retry: false,
  });
  const closeDiscard = () => {
    setDiscardTarget(null);
    setError("");
  };

  if (projectId === null)
    return <p className="px-2 py-3 text-[10.5px] text-ink-3">暂无 Git 仓库</p>;
  if (status.isPending) return <p className="px-2 py-3 text-[10.5px] text-ink-3">读取 Git 状态…</p>;
  if (status.isError && !status.data)
    return <p className="px-2 py-3 text-[10.5px] text-ink-3">Git 暂不可用</p>;
  const data = status.data;
  if (!data) return null;
  const changes = [
    ...data.staged.map((item) => ({ ...item, staged: true })),
    ...data.unstaged.map((item) => ({ ...item, staged: false })),
    ...data.untracked.map((path) => ({
      path,
      origPath: null,
      status: "untracked",
      staged: false,
    })),
    ...data.conflicts.map((item) => ({ ...item, staged: false })),
  ];

  const refresh = async () => {
    await Promise.all([status.refetch(), branches.refetch()]);
  };
  const run = async (action: () => Promise<void>, kind: NonNullable<typeof active> = "local") => {
    if (running.current) return;
    running.current = true;
    setActive(kind);
    setError("");
    setAnnouncement("");
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["git", "history", projectId] });
      await refresh();
    } catch (failure) {
      setError(kind === "local" ? localError(failure) : remoteError(failure));
      await refresh();
    } finally {
      running.current = false;
      setActive(null);
    }
  };
  const runL1 = (action: GitAction) =>
    run(async () => {
      const created = await createGitAction(projectId, action);
      const done = await executeGitAction(created.id);
      if (done.status !== "COMPLETED") throw new Error("Git 操作未完成，请重试核对。");
      if (action.action === "discard") setDiscardTarget(null);
      if (action.action === "commit") setMessage("");
      if (action.action === "createBranch") setBranchName("");
    });
  const runRemote = (action: GitRemoteActionRequest["action"]) =>
    run(async () => {
      const result = await runGitRemoteAction(projectId, {
        action,
        expectedSnapshot: data.snapshotVersion,
        requestId: crypto.randomUUID(),
      });
      if (result.status !== "COMPLETED") throw new Error("Git remote action did not complete");
      setAnnouncement(action === "pull" ? "拉取完成" : "推送完成");
    }, action);
  const staged = changes.filter((item) => item.staged);
  const worktree = [
    ...new Map(changes.filter((item) => !item.staged).map((item) => [item.path, item])).values(),
  ];
  const disabled = busy || status.isError;
  const remoteDisabled = disabled || !data.upstream || !data.head;
  const openDiff = (change: { path: string; staged: boolean }) =>
    open({
      kind: "git-diff",
      resourceId: diffId(projectId, change.path),
      title: change.path.split("/").pop() ?? change.path,
      projectId,
      source: "project",
      git: { kind: "worktree", path: change.path, staged: change.staged },
    });
  const openCommitDiff = (file: GitHistoryFile) =>
    open({
      kind: "git-diff",
      resourceId: `diff:${projectId}:${file.commit}:${file.path}`,
      title: `${file.path.split("/").pop() ?? file.path} @ ${file.commit.slice(0, 7)}`,
      projectId,
      source: "project",
      git: {
        kind: "commit",
        path: file.path,
        commit: file.commit,
        base: file.base,
        origPath: file.origPath,
      },
    });
  const commit = () => {
    if (!disabled && message.trim() && staged.length)
      void runL1({ action: "commit", message: message.trim() });
  };
  return (
    <div data-testid="git-panel" className="relative flex h-full min-h-0 flex-col px-1 pb-1">
      <fieldset
        aria-label="Git 视图"
        className="mb-1 flex shrink-0 gap-1 rounded-lg border-0 bg-surface-2/60 p-0.5 text-[10.5px]"
      >
        {(
          [
            ["changes", "更改"],
            ["history", "历史"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={
              mode === value
                ? "flex-1 rounded-md bg-surface px-2 py-1 text-ink-2 shadow-sm"
                : "flex-1 rounded-md px-2 py-1 text-ink-3 hover:text-ink-2"
            }
          >
            {label}
          </button>
        ))}
      </fieldset>
      {mode === "changes" ? (
        <>
          <div className="shrink-0 px-1 pb-2">
            <div className="relative">
              <Textarea
                aria-label="提交信息"
                value={message}
                disabled={busy}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    commit();
                  }
                }}
                rows={2}
                placeholder="提交信息（⌘ / Ctrl + Enter）"
                className="block resize-none border-line-strong bg-surface pt-2 pb-10 text-[11px]"
              />
              <button
                type="button"
                title="仅提交已暂存的更改"
                aria-label={`提交已暂存 (${staged.length})`}
                disabled={disabled || !message.trim() || !staged.length}
                onClick={commit}
                className="absolute right-2 bottom-2 grid size-7 place-items-center rounded-full bg-accent text-white transition-opacity enabled:hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40"
              >
                <Check size={14} />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {(
              [
                { title: "已暂存", rows: staged },
                { title: "更改", rows: worktree },
              ] as const
            ).map((group) => (
              <details key={group.title} open hidden={!group.rows.length} className="mb-1">
                <summary className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-[11px] font-medium text-ink-2">
                  <span>{group.title}</span>
                  <span className="ml-auto rounded-full bg-accent-soft px-1.5 text-[10px] text-accent">
                    {group.rows.length}
                  </span>
                </summary>
                <GitChangeTree
                  changes={group.rows}
                  disabled={disabled}
                  onOpen={openDiff}
                  onStage={(path) => void runL1({ action: "add", paths: [path] })}
                  onUnstage={(path) => void runL1({ action: "unstage", paths: [path] })}
                  onStageFolder={(paths) =>
                    void runL1({
                      action: "stageFiles",
                      paths,
                      expectedSnapshot: data.snapshotVersion,
                    })
                  }
                  onUnstageFolder={(paths) =>
                    void runL1({
                      action: "unstageFiles",
                      paths,
                      expectedSnapshot: data.snapshotVersion,
                    })
                  }
                  onDiscard={(change) => {
                    setError("");
                    setDiscardTarget(change);
                  }}
                />
              </details>
            ))}
            {!changes.length ? (
              <p className="px-2 py-3 text-[11px] text-ink-3">工作区干净</p>
            ) : null}
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto px-0.5">
          <GitHistoryList projectId={projectId} head={data.head} onOpenFile={openCommitDiff} />
        </div>
      )}
      <div
        className="relative mt-1 flex shrink-0 items-center gap-1 border-t border-line px-1 pt-1.5 text-ink-3"
        role="toolbar"
        aria-label="Git 操作"
      >
        <button
          type="button"
          disabled={disabled}
          aria-label="管理分支"
          title={data.upstream ?? "未设置上游"}
          onClick={() => setBranchOpen((value) => !value)}
          aria-expanded={branchOpen}
          className="flex min-w-0 flex-1 items-center gap-1 rounded px-1 py-1 text-[10.5px] hover:bg-surface-2 disabled:opacity-40"
        >
          <GitBranch size={13} className="shrink-0" />
          <span className="flex min-w-0 flex-col text-left leading-tight">
            <span className="truncate text-ink-2">{data.branch}</span>
            <span className="truncate text-[9px]">{data.upstream ?? "未设置上游"}</span>
          </span>
        </button>
        <span className="shrink-0 font-mono text-[9px]" title="传入 / 传出提交">
          ↓{data.behind} ↑{data.ahead}
        </span>
        <button
          type="button"
          disabled={remoteDisabled}
          aria-label="拉取（仅快进）"
          aria-busy={active === "pull"}
          title={data.upstream ? `从 ${data.upstream} 拉取（仅快进）` : "当前分支未设置上游"}
          onClick={() => void runRemote("pull")}
          className="rounded p-1.5 hover:bg-surface-2 disabled:opacity-40"
        >
          {active === "pull" ? (
            <LoaderCircle size={13} className="animate-spin motion-reduce:animate-none" />
          ) : (
            <ArrowDown size={13} />
          )}
        </button>
        <button
          type="button"
          disabled={remoteDisabled}
          aria-label="推送"
          aria-busy={active === "push"}
          title={data.upstream ? `推送到 ${data.upstream}` : "当前分支未设置上游"}
          onClick={() => void runRemote("push")}
          className="rounded p-1.5 hover:bg-surface-2 disabled:opacity-40"
        >
          {active === "push" ? (
            <LoaderCircle size={13} className="animate-spin motion-reduce:animate-none" />
          ) : (
            <ArrowUp size={13} />
          )}
        </button>
        <button
          type="button"
          disabled={busy}
          aria-label="刷新 Git"
          aria-busy={active === "local"}
          title="刷新 Git"
          onClick={() => void run(async () => {})}
          className="rounded p-1.5 hover:bg-surface-2 disabled:opacity-40"
        >
          <RefreshCw
            size={12}
            className={active === "local" ? "animate-spin motion-reduce:animate-none" : ""}
          />
        </button>
        {branchOpen ? (
          <section
            aria-label="分支管理"
            className="absolute bottom-full left-0 right-0 z-10 mb-2 space-y-2 rounded-xl border border-line bg-surface p-3 shadow-lg"
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-ink-2">
              分支
              <button type="button" aria-label="关闭分支管理" onClick={() => setBranchOpen(false)}>
                <X size={12} />
              </button>
            </div>
            <FormSelect
              label="切换分支"
              value={data.branch}
              disabled={disabled || !branches.data}
              onValueChange={(name) => {
                if (name !== data.branch) void runL1({ action: "switchBranch", name });
              }}
              placeholder={data.branch}
              options={(branches.data ?? []).map((branch) => ({
                value: branch.name,
                label: branch.name,
              }))}
            />
            <form
              className="flex gap-1"
              onSubmit={(event) => {
                event.preventDefault();
                if (!disabled && branchName.trim())
                  void runL1({ action: "createBranch", name: branchName.trim() });
              }}
            >
              <Input
                aria-label="新分支名"
                value={branchName}
                onChange={(event) => setBranchName(event.target.value)}
                placeholder="新分支名"
                className="min-w-0 flex-1 py-1 text-[11px]"
              />
              <button
                type="submit"
                aria-label="创建分支"
                title="创建分支"
                disabled={disabled || !branchName.trim()}
                className="rounded border border-line px-2 disabled:opacity-40"
              >
                <Plus size={13} />
              </button>
            </form>
          </section>
        ) : null}
      </div>

      <ConfirmDialog
        open={discardTarget !== null}
        title="放弃更改？"
        description={
          discardTarget?.status === "untracked"
            ? "该文件尚未被 Git 跟踪，确认后将删除，无法通过 Git 恢复。"
            : "该文件的未暂存修改将丢失，恢复为暂存区版本；已暂存内容会保留。"
        }
        confirmLabel="确认放弃"
        danger
        pending={busy}
        confirmDisabled={status.isError}
        error={error}
        onDismissError={() => setError("")}
        onCancel={closeDiscard}
        onConfirm={() => {
          if (discardTarget)
            void runL1({ action: "discard", path: discardTarget.path, confirmed: true });
        }}
      >
        <p className="break-all rounded bg-surface-2 p-2 font-mono text-xs">
          {discardTarget?.path}
        </p>
      </ConfirmDialog>
      {discardTarget === null ? (
        <ErrorMessage
          message={
            error ||
            (status.isError
              ? "Git 状态读取失败，请刷新后继续。"
              : branchOpen && branches.isError
                ? "分支读取失败，请刷新重试。"
                : null)
          }
          onDismiss={error ? () => setError("") : undefined}
        />
      ) : null}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

function DemoGitPanel({ projectId }: { projectId: string | null }) {
  const { data } = useSnapshot();
  const open = useWindowStore((state) => state.open);
  const project = data.projects.find((item) => item.id === projectId);
  const changes = projectId === "prj_larness" ? data.gitChanges : [];

  if (!project?.git) {
    return <div className="px-2 py-3 text-[10.5px] leading-5 text-ink-3">暂无 Git 仓库</div>;
  }

  return (
    <div className="px-1.5">
      <div className="mb-1 flex items-center gap-2 rounded-lg px-2 py-1.5">
        <GitBranch size={13} className="text-ink-3" />
        <span className="font-mono text-[10.5px] text-ink-2">{project.branch}</span>
        <span className="ml-auto rounded-full bg-success/10 px-1.5 py-[1px] text-[9.5px] font-medium text-success">
          clean tree
        </span>
      </div>
      <div className="mb-1 flex items-center gap-2 px-2 text-[10px] text-ink-3">
        <GitCommitHorizontal size={11} />
        <span>{changes.length} 个文件改动</span>
        <span className="ml-auto flex items-center gap-1 text-accent">
          <GitPullRequest size={11} />
          PR #128
        </span>
      </div>
      <div className="space-y-px">
        {changes.map((change) => (
          <button
            key={change.path}
            type="button"
            onClick={() =>
              open({
                kind: "git-diff",
                resourceId: change.path,
                title: change.path.split("/").pop() ?? change.path,
                projectId,
                source: "project",
              })
            }
            className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-black/[.035] dark:hover:bg-white/[.05]"
          >
            <StatusDot tone={statusTone[change.status]} />
            <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-ink-2">
              {change.path}
            </span>
            <span className="shrink-0 font-mono text-[9.5px] text-ink-3">
              <span className="text-success">+{change.additions}</span>{" "}
              <span className="text-danger">-{change.deletions}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
