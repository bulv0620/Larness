import { useEffect } from "react";
import { WindowTabs } from "@/components/windows/WindowTabs";
import { TerminalWindow } from "@/features/windows/TerminalWindow";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { activeWindowTab } from "@/lib/windowFilters";
import { activeWindowScope, activeWorkspaceScope } from "@/lib/workspaceScope";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";
import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

export function ResourceTerminalPanel({
  layout,
  visible,
}: {
  layout: ResourceWorkspaceLayout;
  visible: boolean;
}) {
  const { data } = useSnapshot();
  const projectId = useNavigationStore((state) => state.projectId);
  const sessionId = useNavigationStore((state) => state.sessionId);
  const scope = activeWindowScope(projectId, sessionId, data.sessions);
  const terminalWindow = useWindowStore((state) =>
    state.windows.find((win) => windowScopeKey(win) === scope && win.tabs[0]?.kind === "terminal"),
  );
  const activeTab = terminalWindow
    ? activeWindowTab(terminalWindow.tabs, terminalWindow.activeTabId)
    : undefined;

  useEffect(() => {
    if (!visible || terminalWindow) return;
    const workspace = activeWorkspaceScope(projectId, sessionId, data.sessions);
    const mockTerminal = USE_MOCKS
      ? (data.terminals.find((item) => item.projectId === projectId) ?? data.terminals[0])
      : undefined;
    useWindowStore.getState().open({
      kind: "terminal",
      resourceId: mockTerminal?.id ?? "terminal:empty",
      title: mockTerminal?.title ?? "终端",
      projectId: "projectId" in workspace ? workspace.projectId : null,
      sessionId: sessionIdValue(workspace),
      source: projectId ? "project" : "sessionId" in workspace ? "session" : "global",
    });
  }, [data.sessions, data.terminals, projectId, sessionId, terminalWindow, visible]);

  return (
    <div
      className="res321-terminal-panel"
      data-layout={layout}
      data-visible={visible ? "true" : "false"}
    >
      <div className="res321-terminal-shell">
        {terminalWindow ? (
          <div className="res321-terminal-tabs">
            <WindowTabs window={terminalWindow} />
          </div>
        ) : null}
        <div className="res321-terminal-body">
          {activeTab ? (
            <TerminalWindow tab={activeTab} visible={visible} />
          ) : (
            <div className="res321-terminal-empty" role="status">
              正在准备终端…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function sessionIdValue(scope: ReturnType<typeof activeWorkspaceScope>): string | null {
  return "sessionId" in scope ? scope.sessionId : null;
}
