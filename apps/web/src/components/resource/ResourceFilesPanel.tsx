import { cn, EmptyState } from "@larness/ui";
import { ChevronLeft, FileText } from "lucide-react";
import { useRef } from "react";
import { FileTreePanel } from "@/components/sections/FileTreePanel";
import { WindowTabs } from "@/components/windows/WindowTabs";
import { useFileDraftStore } from "@/features/files/drafts";
import { useTransferStore } from "@/features/transfers/store";
import { TransferStatusBar, TransferWindow } from "@/features/transfers/TransferWindow";
import { FileWindow } from "@/features/windows/FileWindow";
import { useSnapshot } from "@/lib/queries";
import { useElementWidth } from "@/lib/useElementWidth";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { activeWindowTab } from "@/lib/windowFilters";
import type { ManagedWindow } from "@/lib/windowTypes";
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

function MobileOpenFilesStrip({
  window,
  activeTabId,
  onOpen,
}: {
  window: ManagedWindow | undefined;
  activeTabId?: string;
  onOpen: (tabId: string) => void;
}) {
  const drafts = useFileDraftStore((state) => state.drafts);
  if (!window?.tabs.length) return null;
  return (
    <section className="res321-open-files" data-testid="open-files-strip" aria-label="已打开的文件">
      <span className="res321-open-files-label">已打开</span>
      <div className="res321-open-files-scroll">
        {window.tabs.map((tab) => {
          const dirty = Boolean(drafts[tab.resourceId]);
          const active = tab.id === activeTabId;
          return (
            <button
              key={tab.id}
              type="button"
              className={cn("res321-open-file-chip", active && "is-active")}
              aria-label={`切换到 ${tab.title}${dirty ? "，未保存" : ""}`}
              aria-current={active ? "true" : undefined}
              title={tab.file?.path ?? tab.title}
              onClick={() => onOpen(tab.id)}
            >
              {dirty ? <span className="res321-open-file-dirty" aria-hidden="true" /> : null}
              <span className="res321-open-file-name">{tab.title}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function ResourceFilesPanel({
  layout,
  onQuickOpen,
  treeVisible,
  visible,
  onFileHeaderSlot,
}: {
  layout: ResourceWorkspaceLayout;
  onQuickOpen?: () => void;
  treeVisible: boolean;
  visible: boolean;
  /** Desktop host for FileWindow's per-file actions in the editor tab row. */
  onFileHeaderSlot?: (element: HTMLDivElement | null) => void;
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
  const clearFinished = useTransferStore((state) => state.clearFinished);
  const activeTransfers = transfers.filter(
    (item) => item.status === "queued" || item.status === "running",
  ).length;
  const activeTab = filesWindow
    ? activeWindowTab(filesWindow.tabs, filesWindow.activeTabId)
    : undefined;
  const fileTreeWidthPref = useResourceLayoutStore((state) => state.fileTreeWidth);
  const setFileTreeWidth = useResourceLayoutStore((state) => state.setFileTreeWidth);
  const filesMainRef = useRef<HTMLDivElement>(null);
  const filesMainWidth = useElementWidth(filesMainRef);
  const compactViewport = useMediaQuery("(max-width: 1199px)");
  const treeDefaultWidth = compactViewport
    ? TREE_PANE_COMPACT_DEFAULT_WIDTH
    : TREE_PANE_DEFAULT_WIDTH;
  const treeBounds = treePaneWidthBounds(filesMainWidth);
  const treeWidth = clampTreePaneWidth(filesMainWidth, fileTreeWidthPref, treeDefaultWidth);
  const treeDefaultClamped = clampTreePaneWidth(filesMainWidth, treeDefaultWidth, treeDefaultWidth);
  const mobile = layout === "mobile";
  const showMobileEditor = mobile && Boolean(activeTab) && fileView === "editor" && !transfersOpen;
  const showMobileTree = mobile && !transfersOpen && !showMobileEditor;
  const treeHidden = mobile ? !showMobileTree : !treeVisible;
  const editorHidden = mobile ? !showMobileEditor : transfersOpen;
  const clearable = transfers.some(
    (item) => item.status !== "queued" && item.status !== "running" && item.status !== "conflict",
  );

  const openFile = () => {
    setFileView("editor");
  };

  const openTab = (tabId: string) => {
    if (!filesWindow) return;
    const state = useWindowStore.getState();
    state.setActiveTab(filesWindow.id, tabId);
    state.focus(filesWindow.id);
    useResourceWorkspaceStore.getState().setActiveTab("files");
    setFileView("editor");
  };

  const requestCloseActive = () => {
    if (!filesWindow || !activeTab) return;
    if (activeTab.file && useFileDraftStore.getState().drafts[activeTab.resourceId]) {
      useFileDraftStore.setState({
        closeRequest: { windowId: filesWindow.id, tabId: activeTab.id },
      });
    } else {
      useWindowStore.getState().closeTab(filesWindow.id, activeTab.id);
    }
  };

  const mobileOpenFiles =
    mobile && filesWindow ? (
      <MobileOpenFilesStrip
        window={filesWindow}
        activeTabId={showMobileEditor ? activeTab?.id : undefined}
        onOpen={openTab}
      />
    ) : null;

  return (
    <div
      className="res321-files"
      data-resource-files-layout={layout}
      data-file-view={transfersOpen ? "transfers" : mobile && showMobileEditor ? "editor" : "tree"}
    >
      {mobile && !transfersOpen && showMobileEditor ? mobileOpenFiles : null}
      <div ref={filesMainRef} className="res321-files-main" hidden={transfersOpen}>
        <div
          className="res321-tree-pane"
          data-tree-visible={treeHidden ? "false" : "true"}
          hidden={treeHidden}
          style={mobile ? undefined : { width: `${treeWidth}px` }}
        >
          <div data-file-tree-scroll className="res321-tree-scroll">
            <FileTreePanel
              projectId={projectId}
              onQuickOpen={onQuickOpen}
              onOpenTransfers={openTransfers}
              transferActive={activeTransfers}
              onOpenFile={openFile}
              mobile={mobile}
              openFiles={mobile && showMobileTree ? mobileOpenFiles : undefined}
            />
          </div>
        </div>
        {!mobile && !treeHidden ? (
          <ResourceSplitter
            label="调整文件树宽度"
            value={treeWidth}
            min={treeBounds.min}
            max={treeBounds.max}
            defaultValue={treeDefaultClamped}
            onChange={setFileTreeWidth}
          />
        ) : null}
        <div className="res321-editor-pane" hidden={editorHidden}>
          {!mobile && filesWindow ? (
            <div className="res321-file-editor-head">
              <div className="res321-file-editor-tabs">
                <WindowTabs window={filesWindow} />
              </div>
              <div ref={onFileHeaderSlot} className="res321-head-file-actions" />
            </div>
          ) : null}
          <div className="res321-file-editor-body">
            {activeTab ? (
              <FileWindow
                tab={activeTab}
                active={visible && !transfersOpen}
                mobile={mobile}
                onBack={() => setFileView("tree")}
                onClose={requestCloseActive}
              />
            ) : (
              <EmptyState icon={<FileText />} title="从文件树打开文件" className="h-full py-6" />
            )}
          </div>
        </div>
      </div>
      <div className="res321-transfers-pane" hidden={!transfersOpen}>
        {mobile ? (
          <div className="res321-subhead res321-mobile-subhead">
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
            <button
              type="button"
              className="res321-mobile-text-btn"
              disabled={!clearable}
              onClick={clearFinished}
            >
              清除已完成
            </button>
          </div>
        ) : (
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
        )}
        <div className="res321-transfer-body">
          <TransferWindow mobile={mobile} />
        </div>
      </div>
      <TransferStatusBar hidden={transfersOpen} />
    </div>
  );
}
