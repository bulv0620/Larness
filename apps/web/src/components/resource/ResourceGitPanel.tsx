import { ChevronLeft } from "lucide-react";
import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { GitChangesPanel } from "@/components/sections/GitChangesPanel";
import { GitHistoryPanel } from "@/components/sections/GitHistoryPanel";
import { WindowTabs } from "@/components/windows/WindowTabs";
import { splitGitChanges } from "@/features/git/changes";
import { GitBranchToolbar } from "@/features/git/GitBranchToolbar";
import type { GitSelectedChange } from "@/features/git/GitChangeTree";
import { GitHeaderSlotContext } from "@/features/git/gitHeaderSlot";
import { useGitStatus } from "@/features/git/useGitStatus";
import { DiffView } from "@/features/windows/DiffView";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { activeWindowTab } from "@/lib/windowFilters";
import { activeWindowScope } from "@/lib/workspaceScope";
import { useNavigationStore } from "@/stores/navigationStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";
import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

type GitSegment = "changes" | "staged" | "history";

export function ResourceGitPanel({
  layout,
  active,
  visible,
}: {
  layout: ResourceWorkspaceLayout;
  active: boolean;
  visible: boolean;
}) {
  const { data } = useSnapshot();
  const projectId = useNavigationStore((state) => state.projectId);
  const sessionId = useNavigationStore((state) => state.sessionId);
  const scope = activeWindowScope(projectId, sessionId, data.sessions);
  const [segment, setSegment] = useState<GitSegment>("changes");
  const [diffActionSlot, setDiffActionSlot] = useState<HTMLElement | null>(null);
  const headerSlot = useContext(GitHeaderSlotContext);
  const gitWindow = useWindowStore((state) =>
    state.windows.find((win) => windowScopeKey(win) === scope && win.tabs[0]?.kind === "git-diff"),
  );
  const activeDiffTab = gitWindow
    ? activeWindowTab(gitWindow.tabs, gitWindow.activeTabId)
    : undefined;
  const gitView = useResourceWorkspaceStore((state) => state.gitView);
  const setGitView = useResourceWorkspaceStore((state) => state.setGitView);
  const mobile = layout === "mobile";
  const portalSegments = !mobile && headerSlot !== null;
  const diffOpen = gitView === "diff" && activeDiffTab !== undefined;
  const panelActive = visible && active;
  const listActive = panelActive && !(mobile && diffOpen);
  const status = useGitStatus(projectId, !USE_MOCKS && listActive);
  const mockProject = data.projects.find((item) => item.id === projectId);
  const mockChanges =
    USE_MOCKS && projectId === "prj_larness" && mockProject?.git ? data.gitChanges : [];
  const counts = USE_MOCKS
    ? {
        changes: mockChanges.filter((item) => !item.staged).length,
        staged: mockChanges.filter((item) => item.staged).length,
        total: mockChanges.length,
      }
    : status.data
      ? splitGitChanges(status.data).counts
      : null;
  const selected: GitSelectedChange | null =
    activeDiffTab?.git?.kind === "worktree"
      ? { path: activeDiffTab.git.path, staged: activeDiffTab.git.staged }
      : null;
  const segmentLabel = segment === "changes" ? "更改" : segment === "staged" ? "暂存区" : "历史";
  const selectSegment = (next: GitSegment) => {
    setSegment(next);
    if (mobile && diffOpen) setGitView("list");
  };
  const segments: Array<{ id: GitSegment; label: string; count?: number }> = [
    { id: "changes", label: "更改", count: counts?.changes },
    { id: "staged", label: "暂存区", count: counts?.staged },
    { id: "history", label: "历史" },
  ];
  const segmentTabs = (
    <div className="res321-seg" role="tablist" aria-label="Git 视图">
      {segments.map(({ id, label, count }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`git-segment-${id}`}
          aria-label={label}
          aria-selected={segment === id}
          aria-controls={`git-segment-panel-${id}`}
          className="res321-seg-btn"
          onClick={() => selectSegment(id)}
        >
          <span>{label}</span>
          {count !== undefined ? <span className="res321-seg-count">{count}</span> : null}
        </button>
      ))}
    </div>
  );

  return (
    <div
      className="res321-git-panel"
      data-testid="git-panel"
      data-layout={layout}
      data-diff-open={diffOpen ? "true" : "false"}
      data-segment={segment}
    >
      {portalSegments ? createPortal(segmentTabs, headerSlot) : null}
      <div className="res321-git-content">
        <div className="res321-git-list-pane" hidden={mobile && diffOpen}>
          {mobile ? (
            <div className="res321-git-mobile-head">
              <GitBranchToolbar projectId={projectId} active={listActive} layout="mobile" />
              {segmentTabs}
            </div>
          ) : !portalSegments ? (
            <div className="res321-git-head">{segmentTabs}</div>
          ) : null}
          <div className="res321-git-list-body">
            <div
              role="tabpanel"
              id="git-segment-panel-changes"
              aria-labelledby="git-segment-changes"
              className="res321-git-segment"
              hidden={segment !== "changes"}
            >
              <GitChangesPanel
                projectId={projectId}
                active={listActive && segment === "changes"}
                mode="worktree"
                layout={layout}
                selected={selected}
                showBranchToolbar={false}
              />
            </div>
            <div
              role="tabpanel"
              id="git-segment-panel-staged"
              aria-labelledby="git-segment-staged"
              className="res321-git-segment"
              hidden={segment !== "staged"}
            >
              <GitChangesPanel
                projectId={projectId}
                active={listActive && segment === "staged"}
                mode="staged"
                layout={layout}
                selected={selected}
                showBranchToolbar={false}
              />
            </div>
            <div
              role="tabpanel"
              id="git-segment-panel-history"
              aria-labelledby="git-segment-history"
              className="res321-git-segment"
              hidden={segment !== "history"}
            >
              <GitHistoryPanel projectId={projectId} active={listActive && segment === "history"} />
            </div>
          </div>
        </div>
        {diffOpen ? (
          <div className="res321-git-diff-pane">
            {mobile ? (
              <div className="res321-git-diff-head">
                <button
                  type="button"
                  className="res321-back-inline"
                  aria-label={`返回${segmentLabel}`}
                  onClick={() => setGitView("list")}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                  <span>{segmentLabel}</span>
                </button>
                <h2 className="res321-git-diff-title">文件差异</h2>
                <div ref={setDiffActionSlot} className="res321-git-diff-slot" />
              </div>
            ) : null}
            <div className="res321-git-diff-body">
              {activeDiffTab ? (
                <DiffView
                  tab={activeDiffTab}
                  layout={mobile ? "mobile" : "desktop"}
                  actionSlot={mobile ? diffActionSlot : null}
                  tabs={!mobile && gitWindow ? <WindowTabs window={gitWindow} /> : undefined}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
