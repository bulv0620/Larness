import { type GitHistoryFile, GitHistoryList } from "@/features/git/GitHistoryList";
import { useGitStatus } from "@/features/git/useGitStatus";
import { USE_MOCKS } from "@/lib/env";
import { useWindowStore } from "@/stores/windowStore";

export function GitHistoryPanel({
  projectId,
  active,
}: {
  projectId: string | null;
  /** Only the visible resource segment reads Git and history. */
  active: boolean;
}) {
  if (USE_MOCKS) {
    return (
      <div data-testid="git-history-panel" className="px-2 py-3">
        <p className="text-[10.5px] leading-5 text-ink-3">示例模式不提供提交历史</p>
      </div>
    );
  }
  return <RealGitHistoryPanel projectId={projectId} active={active} />;
}

function RealGitHistoryPanel({ projectId, active }: { projectId: string | null; active: boolean }) {
  const open = useWindowStore((state) => state.open);
  const status = useGitStatus(projectId, active);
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

  if (projectId === null)
    return <p className="px-2 py-3 text-[10.5px] text-ink-3">暂无 Git 仓库</p>;
  if (status.isPending) return <p className="px-2 py-3 text-[10.5px] text-ink-3">读取 Git 状态…</p>;
  if (status.isError && !status.data)
    return <p className="px-2 py-3 text-[10.5px] text-ink-3">Git 暂不可用</p>;
  const data = status.data;
  if (!data) return null;

  return (
    <div data-testid="git-history-panel" className="h-full min-h-0 overflow-auto px-0.5">
      <GitHistoryList
        projectId={projectId}
        head={data.head}
        active={active}
        onOpenFile={openCommitDiff}
      />
    </div>
  );
}
