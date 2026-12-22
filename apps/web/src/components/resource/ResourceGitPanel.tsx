import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { GitChangesPanel } from "@/components/sections/GitChangesPanel";
import { GitHistoryPanel } from "@/components/sections/GitHistoryPanel";
import { WindowTabs } from "@/components/windows/WindowTabs";
import { DiffView } from "@/features/windows/DiffView";
import { useSnapshot } from "@/lib/queries";
import { activeWindowTab } from "@/lib/windowFilters";
import { activeWindowScope } from "@/lib/workspaceScope";
import { useNavigationStore } from "@/stores/navigationStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";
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
  const gitWindow = useWindowStore((state) =>
    state.windows.find((win) => windowScopeKey(win) === scope && win.tabs[0]?.kind === "git-diff"),
  );
  const activeDiffTab = gitWindow
    ? activeWindowTab(gitWindow.tabs, gitWindow.activeTabId)
    : undefined;
  const gitView = useResourceWorkspaceStore((state) => state.gitView);
  const setGitView = useResourceWorkspaceStore((state) => state.setGitView);
  const mobile = layout === "mobile";
  const diffOpen = gitView === "diff" && activeDiffTab !== undefined;
  const panelActive = visible && active;
  const segmentActive = panelActive && !diffOpen;
  const segmentLabel = segment === "changes" ? "更改" : "历史";
  const selectSegment = (next: GitSegment) => {
    setSegment(next);
    if (mobile && diffOpen) setGitView("list");
  };

  return (
    <div
      className="res321-git-panel"
      data-layout={layout}
      data-diff-open={diffOpen ? "true" : "false"}
      data-segment={segment}
    >
      <div className="res321-git-head">
        <div className="res321-seg" role="tablist" aria-label="Git 视图">
          {(
            [
              ["changes", "更改"],
              ["history", "历史"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`git-segment-${id}`}
              aria-selected={segment === id}
              aria-controls={`git-segment-panel-${id}`}
              className="res321-seg-btn"
              onClick={() => selectSegment(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="res321-git-content">
        <div className="res321-git-list-pane" hidden={mobile && diffOpen}>
          <div
            role="tabpanel"
            id="git-segment-panel-changes"
            aria-labelledby="git-segment-changes"
            className="res321-git-segment"
            hidden={segment !== "changes"}
          >
            <GitChangesPanel
              projectId={projectId}
              active={segmentActive && segment === "changes"}
            />
          </div>
          <div
            role="tabpanel"
            id="git-segment-panel-history"
            aria-labelledby="git-segment-history"
            className="res321-git-segment"
            hidden={segment !== "history"}
          >
            <GitHistoryPanel
              projectId={projectId}
              active={segmentActive && segment === "history"}
            />
          </div>
        </div>
        {diffOpen ? (
          <div className="res321-git-diff-pane">
            <div className="res321-git-diff-head">
              {mobile ? (
                <button
                  type="button"
                  className="res321-back-inline"
                  aria-label={`返回${segmentLabel}`}
                  onClick={() => setGitView("list")}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                  <span>{segmentLabel}</span>
                </button>
              ) : null}
              <div className="res321-git-diff-tabs">
                {gitWindow ? <WindowTabs window={gitWindow} /> : null}
              </div>
            </div>
            <div className="res321-git-diff-body">
              {activeDiffTab ? <DiffView tab={activeDiffTab} /> : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
