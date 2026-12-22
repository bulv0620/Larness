import { ChevronLeft } from "lucide-react";
import { FileTreePanel } from "@/components/sections/FileTreePanel";
import { WindowTabs } from "@/components/windows/WindowTabs";
import { useTransferStore } from "@/features/transfers/store";
import { TransferStatusBar, TransferWindow } from "@/features/transfers/TransferWindow";
import { FileWindow } from "@/features/windows/FileWindow";
import { useSnapshot } from "@/lib/queries";
import { activeWindowTab } from "@/lib/windowFilters";
import { activeWindowScope } from "@/lib/workspaceScope";
import { useNavigationStore } from "@/stores/navigationStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";
import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

export function ResourceFilesPanel({
  layout,
  onQuickOpen,
  treeVisible,
  visible,
}: {
  layout: ResourceWorkspaceLayout;
  onQuickOpen?: () => void;
  treeVisible: boolean;
  visible: boolean;
}) {
  const { data } = useSnapshot();
  const projectId = useNavigationStore((state) => state.projectId);
  const sessionId = useNavigationStore((state) => state.sessionId);
  const scope = activeWindowScope(projectId, sessionId, data.sessions);
  const filesWindow = useWindowStore((state) =>
    state.windows.find((win) => windowScopeKey(win) === scope && win.tabs[0]?.kind === "files"),
  );
  const fileView = useResourceWorkspaceStore((state) => state.fileView);
  const setFileView = useResourceWorkspaceStore((state) => state.setFileView);
  const transfersOpen = useResourceWorkspaceStore((state) => state.transfersOpen);
  const openTransfers = useResourceWorkspaceStore((state) => state.openTransfers);
  const closeTransfers = useResourceWorkspaceStore((state) => state.closeTransfers);
  const transfers = useTransferStore((state) => state.transfers);
  const activeTransfers = transfers.filter(
    (item) => item.status === "queued" || item.status === "running",
  ).length;
  const activeTab = filesWindow
    ? activeWindowTab(filesWindow.tabs, filesWindow.activeTabId)
    : undefined;
  const mobile = layout === "mobile";
  const showMobileEditor = mobile && Boolean(activeTab) && fileView === "editor" && !transfersOpen;
  const showMobileTree = mobile && !transfersOpen && !showMobileEditor;
  const treeHidden = mobile ? !showMobileTree : !treeVisible;
  const editorHidden = mobile ? !showMobileEditor : transfersOpen;

  const openFile = () => {
    setFileView("editor");
  };

  return (
    <div
      className="res321-files"
      data-resource-files-layout={layout}
      data-file-view={transfersOpen ? "transfers" : mobile && showMobileEditor ? "editor" : "tree"}
    >
      <div className="res321-files-main" hidden={transfersOpen}>
        <div
          className="res321-tree-pane"
          data-tree-visible={treeHidden ? "false" : "true"}
          hidden={treeHidden}
        >
          <div data-file-tree-scroll className="res321-tree-scroll">
            <FileTreePanel
              projectId={projectId}
              onQuickOpen={onQuickOpen}
              onOpenTransfers={openTransfers}
              transferActive={activeTransfers}
              onOpenFile={openFile}
            />
          </div>
        </div>
        <div className="res321-editor-pane" hidden={editorHidden}>
          {mobile && activeTab ? (
            <div className="res321-file-editor-head">
              <button
                type="button"
                className="res321-back-inline"
                aria-label="返回文件"
                onClick={() => setFileView("tree")}
              >
                <ChevronLeft size={18} aria-hidden="true" />
                <span>文件</span>
              </button>
              <div className="res321-file-editor-tabs">
                {filesWindow ? <WindowTabs window={filesWindow} /> : null}
              </div>
            </div>
          ) : filesWindow ? (
            <div className="res321-file-tabs-row">
              <WindowTabs window={filesWindow} />
            </div>
          ) : null}
          <div className="res321-file-editor-body">
            {activeTab ? (
              <FileWindow tab={activeTab} active={visible && !transfersOpen} />
            ) : (
              <div className="res321-panel-empty">从文件树打开文件</div>
            )}
          </div>
        </div>
      </div>
      <div className="res321-transfers-pane" hidden={!transfersOpen}>
        <div className="res321-subhead">
          <button
            type="button"
            className="res321-back-inline"
            aria-label="返回文件"
            onClick={closeTransfers}
          >
            <ChevronLeft size={18} aria-hidden="true" />
            <span>文件</span>
          </button>
          <strong>传输</strong>
        </div>
        <div className="res321-transfer-body">
          <TransferWindow />
        </div>
      </div>
      <TransferStatusBar hidden={transfersOpen} />
    </div>
  );
}
