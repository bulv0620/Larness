import type { GitAction } from "@larness/shared";
import {
  Button,
  ConfirmDialog,
  cn,
  EmptyState,
  ErrorMessage,
  ErrorState,
  Textarea,
} from "@larness/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, GitBranch, Layers } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { ResourceWorkspaceLayout } from "@/components/resource/ResourceWorkspace";
import { createGitAction, executeGitAction } from "@/features/git/api";
import { splitGitChanges } from "@/features/git/changes";
import { localError } from "@/features/git/errors";
import { GitBranchToolbar } from "@/features/git/GitBranchToolbar";
import {
  GitChangeTree,
  type GitSelectedChange,
  type GitTreeChange,
} from "@/features/git/GitChangeTree";
import { GitMobileChangeList } from "@/features/git/GitMobileChangeList";
import { useGitStatus } from "@/features/git/useGitStatus";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { useWindowStore } from "@/stores/windowStore";

export type GitChangesMode = "all" | "worktree" | "staged";

export function GitChangesPanel({
  projectId,
  active,
  mode = "all",
  layout = "split",
  selected = null,
  showBranchToolbar = true,
}: {
  projectId: string | null;
  /** Only the visible resource segment reads Git. */
  active: boolean;
  mode?: GitChangesMode;
  layout?: ResourceWorkspaceLayout;
  selected?: GitSelectedChange | null;
  showBranchToolbar?: boolean;
}) {
  if (!USE_MOCKS)
    return (
      <RealGitChangesPanel
        key={projectId ?? "none"}
        projectId={projectId}
        active={active}
        mode={mode}
        layout={layout}
        selected={selected}
        showBranchToolbar={showBranchToolbar}
      />
    );
  return (
    <DemoGitChangesPanel
      projectId={projectId}
      active={active}
      mode={mode}
      layout={layout}
      selected={selected}
    />
  );
}

function diffId(projectId: string, path: string) {
  return `diff:${projectId}:${path}`;
}

function GitEmptyState({ view }: { view: "worktree" | "staged" | "all" }) {
  const worktree = view !== "staged";
  return (
    <EmptyState
      icon={worktree ? <CheckCircle2 /> : <Layers />}
      title={worktree ? "工作区干净" : "暂存区为空"}
      className="h-full py-6"
    />
  );
}

function GitUnavailableState({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="p-3">
      <ErrorState
        title="Git 暂不可用"
        description="无法读取 Git 状态，请稍后重试。"
        action={
          <Button appearance="v321" variant="secondary" size="sm" onClick={onRetry}>
            重试
          </Button>
        }
      />
    </div>
  );
}

function RealGitChangesPanel({
  projectId,
  active,
  mode,
  layout,
  selected,
  showBranchToolbar,
}: {
  projectId: string | null;
  active: boolean;
  mode: GitChangesMode;
  layout: ResourceWorkspaceLayout;
  selected: GitSelectedChange | null;
  showBranchToolbar: boolean;
}) {
  const [discardTarget, setDiscardTarget] = useState<GitTreeChange | null>(null);
  const open = useWindowStore((state) => state.open);
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const busy = pending;
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollTopRef = useRef(0);
  const status = useGitStatus(projectId, active);
  const mobile = layout === "mobile";
  useLayoutEffect(() => {
    if (active && scrollRef.current) scrollRef.current.scrollTop = scrollTopRef.current;
  }, [active]);
  const closeDiscard = () => {
    setDiscardTarget(null);
    setError("");
  };

  if (projectId === null)
    return <EmptyState icon={<GitBranch />} title="暂无 Git 仓库" className="h-full py-6" />;
  if (status.isPending)
    return (
      <p role="status" className="m-0 p-3 font-ds ds-type-caption text-ds-ink-2">
        读取 Git 状态…
      </p>
    );
  if (status.isError && !status.data)
    return <GitUnavailableState onRetry={() => void status.refetch()} />;
  const data = status.data;
  if (!data) return null;
  const { staged, worktree } = splitGitChanges(data);
  const totalChanges = staged.length + worktree.length;

  const refresh = async () => {
    await status.refetch();
  };
  const run = async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setError("");
    setAnnouncement("");
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["git", "history", projectId] });
      await refresh();
    } catch (failure) {
      setError(localError(failure));
      await refresh();
    } finally {
      running.current = false;
      setPending(false);
    }
  };
  const runL1 = (action: GitAction) =>
    run(async () => {
      const created = await createGitAction(projectId, action);
      const done = await executeGitAction(created.id);
      if (done.status !== "COMPLETED") throw new Error("Git 操作未完成，请重试核对。");
      if (action.action === "discard") setDiscardTarget(null);
      if (action.action === "commit") setMessage("");
    });
  const disabled = busy || status.isError;
  const openDiff = (change: { path: string; staged: boolean }) =>
    open({
      kind: "git-diff",
      resourceId: diffId(projectId, change.path),
      title: change.path.split("/").pop() ?? change.path,
      projectId,
      source: "project",
      git: { kind: "worktree", path: change.path, staged: change.staged },
    });
  const commit = () => {
    if (!disabled && message.trim() && staged.length)
      void runL1({ action: "commit", message: message.trim() });
  };

  const treeActions = {
    disabled,
    selected,
    onOpen: openDiff,
    onStage: (path: string) => void runL1({ action: "add", paths: [path] }),
    onUnstage: (path: string) => void runL1({ action: "unstage", paths: [path] }),
    onStageFolder: (paths: string[]) =>
      void runL1({ action: "stageFiles", paths, expectedSnapshot: data.snapshotVersion }),
    onUnstageFolder: (paths: string[]) =>
      void runL1({ action: "unstageFiles", paths, expectedSnapshot: data.snapshotVersion }),
    onDiscard: (change: GitTreeChange) => {
      setError("");
      setDiscardTarget(change);
    },
  };

  const renderRows = (rows: GitTreeChange[], view: "worktree" | "staged") => {
    if (!rows.length) {
      return <GitEmptyState view={view} />;
    }
    return mobile ? (
      <GitMobileChangeList changes={rows} {...treeActions} />
    ) : (
      <GitChangeTree changes={rows} {...treeActions} />
    );
  };

  const groups: Array<{ title: string; rows: GitTreeChange[]; view: "worktree" | "staged" }> = [
    { title: "已暂存", rows: staged, view: "staged" },
    { title: "未暂存", rows: worktree, view: "worktree" },
  ];
  const multilineMessage = message.includes("\n");
  const commitRows = multilineMessage ? Math.min(6, message.split("\n").length) : 1;

  return (
    <div className={`res321-git-changes is-${mode}`} data-mode={mode} data-layout={layout}>
      <div
        ref={scrollRef}
        className="res321-git-scroll"
        onScroll={(event) => {
          if (active) scrollTopRef.current = event.currentTarget.scrollTop;
        }}
      >
        {mode === "all" ? (
          <>
            {groups.map((group) => (
              <details
                key={group.title}
                open
                hidden={!group.rows.length}
                className="res321-git-group"
              >
                <summary className="res321-git-group-summary">
                  <span>{group.title}</span>
                  <span className="res321-git-group-count">{group.rows.length}</span>
                </summary>
                {renderRows(group.rows, group.view)}
              </details>
            ))}
            {!totalChanges ? <GitEmptyState view="all" /> : null}
          </>
        ) : mode === "worktree" ? (
          renderRows(worktree, "worktree")
        ) : (
          renderRows(staged, "staged")
        )}
      </div>
      {mode !== "worktree" ? (
        <div className="res321-git-commit">
          <Textarea
            appearance="v321"
            variant="bare"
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
            rows={commitRows}
            placeholder="提交说明…"
            aria-keyshortcuts="Meta+Enter Control+Enter"
            title="⌘ / Ctrl + Enter 可提交；仅提交已暂存内容"
            className={cn("res321-git-commit-input", multilineMessage && "is-multiline")}
          />
          <button
            type="button"
            title="仅提交已暂存的更改"
            aria-label={`提交已暂存 (${staged.length})`}
            disabled={disabled || !message.trim() || !staged.length}
            onClick={commit}
            className="res321-git-commit-button"
          >
            <Check size={16} aria-hidden="true" />
            <span>提交</span>
          </button>
        </div>
      ) : null}
      {showBranchToolbar && !mobile ? (
        <GitBranchToolbar projectId={projectId} active={active} layout="inline" />
      ) : null}

      <ConfirmDialog
        appearance="v321"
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
        <p className="res321-git-discard-path">{discardTarget?.path}</p>
      </ConfirmDialog>
      {discardTarget === null ? (
        <ErrorMessage
          appearance="v321"
          message={error || (status.isError ? "Git 状态读取失败，请刷新后继续。" : null)}
          onDismiss={error ? () => setError("") : undefined}
        />
      ) : null}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

function DemoGitChangesPanel({
  projectId,
  active,
  mode,
  layout,
  selected,
}: {
  projectId: string | null;
  active: boolean;
  mode: GitChangesMode;
  layout: ResourceWorkspaceLayout;
  selected: GitSelectedChange | null;
}) {
  const [demoMessage, setDemoMessage] = useState("");
  const { data } = useSnapshot();
  const open = useWindowStore((state) => state.open);
  const project = data.projects.find((item) => item.id === projectId);
  const changes = projectId === "prj_larness" ? data.gitChanges : [];

  if (!active) return null;
  if (!project?.git) {
    return <EmptyState icon={<GitBranch />} title="暂无 Git 仓库" className="h-full py-6" />;
  }
  const rows: GitTreeChange[] = changes.map((change) => ({
    path: change.path,
    status: change.status,
    staged: change.staged,
    origPath: null,
    additions: change.additions,
    deletions: change.deletions,
  }));
  const staged = rows.filter((item) => item.staged);
  const worktree = rows.filter((item) => !item.staged);
  const openDiff = (change: GitTreeChange) =>
    open({
      kind: "git-diff",
      resourceId: change.path,
      title: change.path.split("/").pop() ?? change.path,
      projectId,
      source: "project",
      git: { kind: "worktree", path: change.path, staged: change.staged },
    });
  const list = (items: GitTreeChange[], view: "worktree" | "staged") => {
    if (!items.length) {
      return <GitEmptyState view={view} />;
    }
    return layout === "mobile" ? (
      <GitMobileChangeList
        changes={items}
        disabled
        selected={selected}
        onOpen={openDiff}
        onStage={() => undefined}
        onUnstage={() => undefined}
        onDiscard={() => undefined}
      />
    ) : (
      <GitChangeTree
        changes={items}
        disabled
        selected={selected}
        onOpen={openDiff}
        onStage={() => undefined}
        onUnstage={() => undefined}
        onStageFolder={() => undefined}
        onUnstageFolder={() => undefined}
        onDiscard={() => undefined}
      />
    );
  };
  return (
    <div
      className={`res321-git-changes res321-git-demo is-${mode}`}
      data-mode={mode}
      data-layout={layout}
    >
      <div className="res321-git-scroll">
        {mode === "all" ? (
          <>
            <details open hidden={!staged.length} className="res321-git-group">
              <summary className="res321-git-group-summary">
                <span>已暂存</span>
                <span className="res321-git-group-count">{staged.length}</span>
              </summary>
              {list(staged, "staged")}
            </details>
            <details open hidden={!worktree.length} className="res321-git-group">
              <summary className="res321-git-group-summary">
                <span>未暂存</span>
                <span className="res321-git-group-count">{worktree.length}</span>
              </summary>
              {list(worktree, "worktree")}
            </details>
            {!rows.length ? <GitEmptyState view="all" /> : null}
          </>
        ) : mode === "worktree" ? (
          list(worktree, "worktree")
        ) : (
          list(staged, "staged")
        )}
      </div>
      {mode !== "worktree" ? (
        <div className="res321-git-commit">
          <Textarea
            appearance="v321"
            variant="bare"
            aria-label="提交信息"
            value={demoMessage}
            onChange={(event) => setDemoMessage(event.target.value)}
            rows={demoMessage.includes("\n") ? Math.min(6, demoMessage.split("\n").length) : 1}
            placeholder="提交说明…"
            className={cn("res321-git-commit-input", demoMessage.includes("\n") && "is-multiline")}
          />
          <button
            type="button"
            title="示例模式不执行 Git 写入"
            aria-label={`提交已暂存 (${staged.length})`}
            disabled={!demoMessage.trim() || !staged.length}
            className="res321-git-commit-button"
          >
            <Check size={16} aria-hidden="true" />
            <span>提交</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
