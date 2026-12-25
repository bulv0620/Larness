import { ChevronLeft } from "lucide-react";
import { useContext, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GitChangesPanel } from "@/components/sections/GitChangesPanel";
import { GitHistoryPanel } from "@/components/sections/GitHistoryPanel";
import { GitBranchToolbar } from "@/features/git/GitBranchToolbar";
import type { GitSelectedChange } from "@/features/git/GitChangeTree";
import { GitHeaderSlotContext } from "@/features/git/gitHeaderSlot";
import { DiffView } from "@/features/windows/DiffView";
import { useSnapshot } from "@/lib/queries";
import { useElementWidth } from "@/lib/useElementWidth";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { activeWindowTab } from "@/lib/windowFilters";
import { activeWindowScope } from "@/lib/workspaceScope";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  clampTreePaneWidth,
  TREE_PANE_COMPACT_DEFAULT_WIDTH,
  TREE_PANE_DEFAULT_WIDTH,
  treePaneWidthBounds,
  useResourceLayoutStore,
} from "@/stores/resourceLayoutStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";
import { ResourceSplitter } from "./ResourceSplitter";
import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

type GitSegment = "changes" | "history";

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
  const gitListWidthPref = useResourceLayoutStore((state) => state.gitListWidth);
  const setGitListWidth = useResourceLayoutStore((state) => state.setGitListWidth);
  const contentRef = useRef<HTMLDivElement>(null);
  const contentWidth = useElementWidth(contentRef);
  const compactViewport = useMediaQuery("(max-width: 1199px)");
  const listDefaultWidth = compactViewport
    ? TREE_PANE_COMPACT_DEFAULT_WIDTH
    : TREE_PANE_DEFAULT_WIDTH;
  const listBounds = treePaneWidthBounds(contentWidth);
  const listWidth = clampTreePaneWidth(contentWidth, gitListWidthPref, listDefaultWidth);
  const listDefaultClamped = clampTreePaneWidth(contentWidth, listDefaultWidth, listDefaultWidth);
  const mobile = layout === "mobile";
  const portalSegments = !mobile && headerSlot !== null;
  const diffOpen = gitView === "diff" && activeDiffTab !== undefined;
  const panelActive = visible && active;
  const listActive = panelActive && !(mobile && diffOpen);
  const selected: GitSelectedChange | null =
    activeDiffTab?.git?.kind === "worktree"
      ? { path: activeDiffTab.git.path, staged: activeDiffTab.git.staged }
      : null;
  const segmentLabel = segment === "changes" ? "更改" : "历史";
  const selectSegment = (next: GitSegment) => {
    if (next === segment) return;
    setSegment(next);
    if (gitView === "diff") setGitView("list");
  };
  const segments: Array<{ id: GitSegment; label: string }> = [
    { id: "changes", label: "更改" },
    { id: "history", label: "历史" },
  ];
  const segmentTabs = (
    <div className="res321-seg" role="tablist" aria-label="Git 视图">
      {segments.map(({ id, label }) => (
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
      <div ref={contentRef} className="res321-git-content">
        <div
          className="res321-git-list-pane"
          hidden={mobile && diffOpen}
          style={diffOpen && !mobile ? { width: `${listWidth}px` } : undefined}
        >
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
                mode="all"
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
        {diffOpen && !mobile ? (
          <ResourceSplitter
            label="调整 Git 列表宽度"
            value={listWidth}
            min={listBounds.min}
            max={listBounds.max}
            defaultValue={listDefaultClamped}
            onChange={setGitListWidth}
          />
        ) : null}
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
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
