import type { GitAction, GitRemoteActionRequest } from "@larness/shared";
import { ErrorMessage, FormSelect, Input } from "@larness/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, GitBranch, LoaderCircle, Plus, RefreshCw, X } from "lucide-react";
import { useRef, useState } from "react";
import { randomUuid } from "@/lib/browser";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { createGitAction, executeGitAction, readGitBranches, runGitRemoteAction } from "./api";
import { statusCounts } from "./changes";
import { localError, remoteError } from "./errors";
import { useGitStatus } from "./useGitStatus";

export type GitBranchToolbarLayout = "inline" | "header" | "mobile";

export function GitBranchToolbar({
  projectId,
  active,
  layout,
}: {
  projectId: string | null;
  active: boolean;
  layout: GitBranchToolbarLayout;
}) {
  const queryClient = useQueryClient();
  const snapshot = useSnapshot();
  const status = useGitStatus(projectId, active && !USE_MOCKS);
  const branches = useQuery({
    queryKey: ["git", "branches", projectId],
    queryFn: () => readGitBranches(projectId ?? ""),
    enabled: projectId !== null && active && !USE_MOCKS,
    retry: false,
  });
  const [branchOpen, setBranchOpen] = useState(false);
  const [branchName, setBranchName] = useState("");
  const running = useRef(false);
  const [pending, setPending] = useState<"local" | GitRemoteActionRequest["action"] | null>(null);
  const busy = pending !== null;
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");

  const project = snapshot.data.projects.find((item) => item.id === projectId);
  const mockChanges = USE_MOCKS ? (project?.git ? snapshot.data.gitChanges : []) : [];
  const mockAdded = mockChanges.reduce((sum, item) => sum + item.additions, 0);
  const mockDeleted = mockChanges.reduce((sum, item) => sum + item.deletions, 0);

  if (USE_MOCKS) {
    if (!project?.git) return null;
    const branch = project.branch ?? "未设置分支";
    const total = mockChanges.length;
    return (
      <div
        className={`res321-git-branchbar res321-git-branchbar-${layout} is-demo`}
        data-layout={layout}
      >
        <span
          className={
            layout === "mobile"
              ? "res321-git-mobile-branch is-static"
              : "res321-git-branch-pill is-static"
          }
        >
          <GitBranch size={16} aria-hidden="true" />
          <span>{branch}</span>
        </span>
        <span
          className={layout === "header" ? "res321-git-context-count" : "res321-git-mobile-total"}
        >
          {total > 0 ? `+${mockAdded} −${mockDeleted}` : `${total} 个文件`}
        </span>
      </div>
    );
  }

  const data = status.data;
  if (projectId === null || !data) return null;
  const counts = statusCounts(data);
  if (!counts) return null;

  const refresh = async () => {
    await Promise.all([status.refetch(), branches.refetch()]);
  };
  const run = async (action: () => Promise<void>, kind: NonNullable<typeof pending> = "local") => {
    if (running.current) return;
    running.current = true;
    setPending(kind);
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
      setPending(null);
    }
  };
  const runLocal = (action: GitAction) =>
    run(async () => {
      const created = await createGitAction(projectId, action);
      const done = await executeGitAction(created.id);
      if (done.status !== "COMPLETED") throw new Error("Git 操作未完成，请重试核对。");
      if (action.action === "createBranch") setBranchName("");
    });
  const runRemote = (action: GitRemoteActionRequest["action"]) =>
    run(async () => {
      const result = await runGitRemoteAction(projectId, {
        action,
        expectedSnapshot: data.snapshotVersion,
        requestId: randomUuid(),
      });
      if (result.status !== "COMPLETED") throw new Error("Git remote action did not complete");
      setAnnouncement(action === "pull" ? "拉取完成" : "推送完成");
    }, action);

  const remoteDisabled = busy || !data.upstream || !data.head;
  const branchText = (
    <span className="res321-git-branch-text">
      <span className="res321-git-branch-name">{data.branch}</span>
      <span className="res321-git-branch-upstream">{data.upstream ?? "未设置上游"}</span>
    </span>
  );
  const branchButton = (
    <button
      type="button"
      disabled={busy}
      aria-label="管理分支"
      title={data.upstream ?? "未设置上游"}
      onClick={() => setBranchOpen((value) => !value)}
      aria-expanded={branchOpen}
      className={
        layout === "inline"
          ? "res321-git-branch-btn"
          : layout === "header"
            ? "res321-git-branch-pill"
            : "res321-git-mobile-branch"
      }
    >
      {layout === "inline" ? (
        branchText
      ) : (
        <>
          <GitBranch size={16} aria-hidden="true" />
          <span>{data.branch}</span>
        </>
      )}
    </button>
  );
  const syncChip = (
    <span className="res321-git-sync-chip" title="传入 / 传出提交">
      ↓{data.behind} ↑{data.ahead}
    </span>
  );
  const actions = (
    <>
      <button
        type="button"
        disabled={remoteDisabled}
        aria-label="拉取（仅快进）"
        aria-busy={pending === "pull"}
        title={data.upstream ? `从 ${data.upstream} 拉取（仅快进）` : "当前分支未设置上游"}
        onClick={() => void runRemote("pull")}
        className="res321-git-tool-btn"
      >
        {pending === "pull" ? (
          <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" />
        ) : (
          <ArrowDown size={16} />
        )}
      </button>
      <button
        type="button"
        disabled={remoteDisabled}
        aria-label="推送"
        aria-busy={pending === "push"}
        title={data.upstream ? `推送到 ${data.upstream}` : "当前分支未设置上游"}
        onClick={() => void runRemote("push")}
        className="res321-git-tool-btn"
      >
        {pending === "push" ? (
          <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" />
        ) : (
          <ArrowUp size={16} />
        )}
      </button>
      <button
        type="button"
        disabled={busy}
        aria-label="刷新 Git"
        aria-busy={pending === "local"}
        title="刷新 Git"
        onClick={() => void run(async () => {})}
        className="res321-git-tool-btn"
      >
        <RefreshCw
          size={16}
          className={pending === "local" ? "animate-spin motion-reduce:animate-none" : ""}
        />
      </button>
    </>
  );
  const popover = branchOpen ? (
    <section
      aria-label="分支管理"
      className={`res321-git-branch-popover${layout === "inline" ? "" : " is-below"}`}
    >
      <div className="res321-git-branch-title">
        分支
        <button type="button" aria-label="关闭分支管理" onClick={() => setBranchOpen(false)}>
          <X size={16} />
        </button>
      </div>
      <p className="res321-git-branch-meta">
        <span>{data.upstream ?? "未设置上游"}</span>
        {syncChip}
      </p>
      <FormSelect
        label="切换分支"
        value={data.branch}
        disabled={busy || !branches.data}
        onValueChange={(name) => {
          if (name !== data.branch) void runLocal({ action: "switchBranch", name });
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
          if (!busy && branchName.trim())
            void runLocal({ action: "createBranch", name: branchName.trim() });
        }}
      >
        <Input
          aria-label="新分支名"
          value={branchName}
          onChange={(event) => setBranchName(event.target.value)}
          placeholder="新分支名"
          className="res321-git-branch-input"
        />
        <button
          type="submit"
          aria-label="创建分支"
          title="创建分支"
          disabled={busy || !branchName.trim()}
          className="res321-git-branch-add"
        >
          <Plus size={16} />
        </button>
      </form>
      {layout === "mobile" ? <div className="res321-git-mobile-actions">{actions}</div> : null}
    </section>
  ) : null;

  if (layout === "inline") {
    return (
      <>
        <div className="res321-git-toolbar" role="toolbar" aria-label="Git 操作">
          <span aria-hidden className="res321-git-toolbar-icon">
            <GitBranch size={16} />
          </span>
          {branchButton}
          <span aria-hidden className="res321-git-toolbar-sep" />
          {syncChip}
          {actions}
          {popover}
        </div>
        <ErrorMessage message={error || null} onDismiss={error ? () => setError("") : undefined} />
        <span role="status" className="sr-only">
          {announcement}
        </span>
      </>
    );
  }

  return (
    <div
      className={`res321-git-branchbar res321-git-branchbar-${layout}`}
      data-layout={layout}
      role="toolbar"
      aria-label="Git 操作"
    >
      {branchButton}
      <span
        className={layout === "header" ? "res321-git-context-count" : "res321-git-mobile-total"}
      >
        {counts.total} 个文件
      </span>
      {layout === "header" && (data.ahead > 0 || data.behind > 0) ? syncChip : null}
      {layout === "header" ? <span className="res321-git-header-actions">{actions}</span> : null}
      {popover}
      <ErrorMessage message={error || null} onDismiss={error ? () => setError("") : undefined} />
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
