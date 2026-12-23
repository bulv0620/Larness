import { BottomSheet, cn, IconButton } from "@larness/ui";
import {
  ChevronLeft,
  ChevronRight,
  FileCode2,
  FolderTree,
  Layers,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { WindowTabs } from "@/components/windows/WindowTabs";
import { useFileDraftStore } from "@/features/files/drafts";
import { GitBranchToolbar } from "@/features/git/GitBranchToolbar";
import { GitHeaderSlotContext } from "@/features/git/gitHeaderSlot";
import { useGitPresence } from "@/features/git/useGitPresence";
import { FileHeaderSlotContext } from "@/features/windows/fileHeaderSlot";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { activeWindowTab } from "@/lib/windowFilters";
import { activeWindowScope } from "@/lib/workspaceScope";
import { useOverlayHistory } from "@/navigation/useOverlayHistory";
import { useNavigationStore } from "@/stores/navigationStore";
import { useResourceLayoutStore } from "@/stores/resourceLayoutStore";
import {
  deriveInitialResourceTab,
  type ResourceTab,
  resourceTabForWindowKind,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
import { ResourceFilesPanel } from "./ResourceFilesPanel";
import { ResourceGitPanel } from "./ResourceGitPanel";
import { ResourcePreviewPanel } from "./ResourcePreviewPanel";
import { ResourceServicesPanel } from "./ResourceServicesPanel";
import { ResourceTerminalPanel } from "./ResourceTerminalPanel";
import { RESOURCE_TAB_ITEMS, ResourceWorkspaceTabs } from "./ResourceWorkspaceTabs";

export type ResourceWorkspaceLayout = "split" | "compact" | "narrow" | "mobile";

export function ResourceWorkspace({
  layout,
  visible = true,
  onQuickOpen,
  onDismissMobile,
}: {
  layout: ResourceWorkspaceLayout;
  visible?: boolean;
  onQuickOpen?: () => void;
  /** Overlay-history dismiss owned by AppShell; falls back to the store action in isolated tests. */
  onDismissMobile?: () => void;
}) {
  const snapshot = useSnapshot();
  const { data } = snapshot;
  const projectId = useNavigationStore((state) => state.projectId);
  const sessionId = useNavigationStore((state) => state.sessionId);
  const scope = activeWindowScope(projectId, sessionId, data.sessions);
  const { repository, confirmedAbsent } = useGitPresence(projectId);
  const activeTab = useResourceWorkspaceStore((state) => state.activeTab);
  const previewView = useResourceWorkspaceStore((state) => state.previewView);
  const initialized = useResourceWorkspaceStore((state) => state.initialized);
  const mobileWorkspaceOpen = useResourceWorkspaceStore((state) => state.mobileWorkspaceOpen);
  const setActiveTab = useResourceWorkspaceStore((state) => state.setActiveTab);
  const initializeTab = useResourceWorkspaceStore((state) => state.initializeTab);
  const revealTab = useResourceWorkspaceStore((state) => state.revealTab);
  const openMobileWorkspace = useResourceWorkspaceStore((state) => state.openMobileWorkspace);
  const closeMobileWorkspace = useResourceWorkspaceStore((state) => state.closeMobileWorkspace);
  const dismissMobile = onDismissMobile ?? closeMobileWorkspace;
  const setNarrowView = useResourceWorkspaceStore((state) => state.setNarrowView);
  const setFileView = useResourceWorkspaceStore((state) => state.setFileView);
  const setGitView = useResourceWorkspaceStore((state) => state.setGitView);
  const setPreviewView = useResourceWorkspaceStore((state) => state.setPreviewView);
  const setCenteredWorkspaceOpen = useResourceWorkspaceStore(
    (state) => state.setCenteredWorkspaceOpen,
  );
  const treeVisible = useResourceLayoutStore((state) => state.treeVisible);
  const workspaceExpanded = useResourceLayoutStore((state) => state.workspaceExpanded);
  const toggleTree = useResourceLayoutStore((state) => state.toggleTree);
  const toggleWorkspaceExpanded = useResourceLayoutStore((state) => state.toggleWorkspaceExpanded);
  const windows = useWindowStore((state) => state.windows);
  const transfersOpen = useResourceWorkspaceStore((state) => state.transfersOpen);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [fileHeaderSlot, setFileHeaderSlot] = useState<HTMLElement | null>(null);
  const [gitHeaderSlot, setGitHeaderSlot] = useState<HTMLElement | null>(null);
  const repositoryRef = useRef(repository);
  const layoutRef = useRef(layout);
  repositoryRef.current = repository;
  layoutRef.current = layout;
  const initializedTab = useRef(false);

  const dismissSheet = useOverlayHistory(sheetOpen, () => setSheetOpen(false));

  // Initialize once from the legacy active window, then keep the resolved tab.
  useEffect(() => {
    if (initializedTab.current || initialized) return;
    initializedTab.current = true;
    const state = useWindowStore.getState();
    const derived = deriveInitialResourceTab(state.windows, state.focusedId, scope);
    const initial = derived === "git" && confirmedAbsent ? "files" : derived;
    initializeTab(initial);
    const scoped = state.windows.filter((win) => windowScopeKeyMatches(win, scope));
    if (
      initial === "git" &&
      scoped.some((win) => win.tabs[0]?.kind === "git-diff" && win.tabs.length > 0)
    ) {
      setGitView("diff");
    }
    if (
      initial === "preview" &&
      scoped.some((win) => win.tabs[0]?.kind === "browser" && win.tabs.length > 0)
    ) {
      setPreviewView("browser");
    }
    if (scoped.some((win) => win.tabs.length > 0)) setCenteredWorkspaceOpen(true);
  }, [
    initialized,
    scope,
    confirmedAbsent,
    initializeTab,
    setGitView,
    setPreviewView,
    setCenteredWorkspaceOpen,
  ]);

  useEffect(() => {
    if (activeTab === "git" && confirmedAbsent) setActiveTab("files");
  }, [activeTab, confirmedAbsent, setActiveTab]);

  // Any explicit activation in windowStore reveals the matching primary tab.
  useEffect(() => {
    const unsubscribe = useWindowStore.subscribe((state, previous) => {
      if (!state.focusedId) return;
      const nextFocused = state.windows.find((win) => win.id === state.focusedId);
      const previousFocused = previous.windows.find((win) => win.id === previous.focusedId);
      if (!nextFocused || !windowScopeKeyMatches(nextFocused, scope)) return;
      const changed =
        state.focusedId !== previous.focusedId ||
        !previousFocused ||
        previousFocused.z !== nextFocused.z ||
        previousFocused.activeTabId !== nextFocused.activeTabId ||
        previousFocused.tabs.length !== nextFocused.tabs.length;
      if (!changed) return;
      const first =
        nextFocused.tabs.find((tab) => tab.id === nextFocused.activeTabId) ?? nextFocused.tabs[0];
      if (!first) return;
      const tab = resourceTabForWindowKind(first.kind);
      if (tab === "git" && !repositoryRef.current) return;
      revealTab(tab);
      if (tab === "files" && nextFocused.tabs.length > 0) setFileView("editor");
      if (tab === "git" && first.kind === "git-diff") setGitView("diff");
      if (tab === "preview" && first.kind === "browser") setPreviewView("browser");
      if (layoutRef.current === "mobile") {
        openMobileWorkspace(tab);
      } else {
        useResourceLayoutStore.getState().setWorkspaceCollapsed(false);
        setCenteredWorkspaceOpen(true);
      }
    });
    return unsubscribe;
  }, [
    scope,
    revealTab,
    openMobileWorkspace,
    setFileView,
    setGitView,
    setPreviewView,
    setCenteredWorkspaceOpen,
  ]);

  // Resizing out of mobile closes the mobile route guard the same way the drawer does.
  useEffect(() => {
    if (layout !== "mobile" && mobileWorkspaceOpen) dismissMobile();
  }, [layout, mobileWorkspaceOpen, dismissMobile]);

  const tabs: ResourceTab[] = repository
    ? ["files", "git", "terminal", "preview", "services"]
    : ["files", "terminal", "preview", "services"];
  const resolvedTab: ResourceTab = tabs.includes(activeTab) ? activeTab : (tabs[0] ?? "files");

  const selectTab = (tab: ResourceTab) => {
    if (!tabs.includes(tab)) return;
    setActiveTab(tab);
    const state = useWindowStore.getState();
    const scoped = state.windows.filter((win) => windowScopeKeyMatches(win, scope));
    const match = scoped.find((win) => {
      const first = win.tabs[0];
      return first !== undefined && resourceTabForWindowKind(first.kind) === tab;
    });
    if (match) {
      state.focus(match.id);
      return;
    }
    if (tab === "terminal") {
      const workspace = activeScope(projectId, sessionId, data.sessions);
      const mockTerminal = USE_MOCKS
        ? (data.terminals.find((item) => item.projectId === projectId) ?? data.terminals[0])
        : undefined;
      state.open({
        kind: "terminal",
        resourceId: mockTerminal?.id ?? "terminal:empty",
        title: mockTerminal?.title ?? "终端",
        projectId: "projectId" in workspace ? workspace.projectId : null,
        sessionId: "sessionId" in workspace ? workspace.sessionId : null,
        source: projectId ? "project" : "sessionId" in workspace ? "session" : "global",
      });
    }
  };

  const session = data.sessions.find((item) => item.id === sessionId);
  const sessionTitle = session?.title ?? "工作空间";
  const activeLabel = RESOURCE_TAB_ITEMS.find((item) => item.id === resolvedTab)?.label ?? "文件";
  const scopedWindows = windows.filter((win) => windowScopeKeyMatches(win, scope));
  const fileWindow = scopedWindows.find((win) => win.tabs[0]?.kind === "files");
  const previewBrowserWindow = scopedWindows.find((win) => win.tabs[0]?.kind === "browser");
  const fileTabs = fileWindow?.tabs ?? [];
  const drafts = useFileDraftStore.getState().drafts;
  const terminalWindow = scopedWindows.find((win) => win.tabs[0]?.kind === "terminal");
  const activeTerminal = terminalWindow
    ? activeWindowTab(terminalWindow.tabs, terminalWindow.activeTabId)
    : undefined;
  const terminalLabel =
    activeTerminal && activeTerminal.resourceId !== "terminal:empty"
      ? `终端 · ${activeTerminal.title}`
      : "终端";

  const openSheetFile = (windowId: string, tabId: string) => {
    const state = useWindowStore.getState();
    state.setActiveTab(windowId, tabId);
    state.focus(windowId);
    setActiveTab("files");
    setFileView("editor");
    dismissSheet();
  };

  const openSheetView = (tab: ResourceTab) => {
    if (!tabs.includes(tab)) return;
    selectTab(tab);
    dismissSheet();
  };

  const closeActiveFile =
    layout !== "mobile" && resolvedTab === "files" ? (
      <IconButton
        appearance="v321"
        size="md"
        label="关闭当前文件"
        disabled={!fileWindow}
        onClick={() => {
          if (!fileWindow) return;
          const activeTabId =
            fileWindow.tabs.find((tab) => tab.id === fileWindow.activeTabId)?.id ??
            fileWindow.tabs[0]?.id;
          if (!activeTabId) return;
          const tab = fileWindow.tabs.find((item) => item.id === activeTabId);
          if (!tab) return;
          if (tab.file && useFileDraftStore.getState().drafts[tab.resourceId]) {
            useFileDraftStore.setState({
              closeRequest: { windowId: fileWindow.id, tabId: tab.id },
            });
          } else {
            useWindowStore.getState().closeTab(fileWindow.id, tab.id);
          }
        }}
      >
        <X size={16} aria-hidden="true" />
      </IconButton>
    ) : null;
  const fileContext =
    layout !== "mobile" && resolvedTab === "files" && !transfersOpen && fileWindow ? (
      <div className="res321-head-context">
        <WindowTabs window={fileWindow} />
        <div ref={setFileHeaderSlot} className="res321-head-file-actions" />
      </div>
    ) : null;
  const previewContext =
    layout !== "mobile" &&
    resolvedTab === "preview" &&
    previewView === "browser" &&
    previewBrowserWindow ? (
      <div className="res321-head-context res321-preview-head-context">
        <WindowTabs window={previewBrowserWindow} />
      </div>
    ) : null;

  const desktop = layout !== "mobile";

  return (
    <aside
      aria-label="项目资源"
      data-project-resources
      data-resource-layout={layout}
      data-resource-visible={visible ? "true" : "false"}
      data-resource-tab={resolvedTab}
      hidden={!visible}
      inert={!visible ? true : undefined}
      aria-hidden={!visible ? true : undefined}
      className={cn("res321-root", desktop ? "res321-desktop" : "res321-mobile")}
    >
      {desktop ? (
        <>
          <header className="res321-head">
            <ResourceWorkspaceTabs
              activeTab={resolvedTab}
              tabs={tabs}
              onSelect={selectTab}
              variant="desktop"
            />
            {fileContext}
            {previewContext}
            {resolvedTab === "git" ? (
              <div className="res321-head-context res321-git-context">
                <GitBranchToolbar
                  projectId={projectId}
                  active={visible && resolvedTab === "git"}
                  layout="header"
                />
                <div ref={setGitHeaderSlot} className="res321-git-segment-slot" />
              </div>
            ) : null}
            <div className="res321-head-actions">
              {layout === "narrow" || layout === "compact" ? (
                <button
                  type="button"
                  className="res321-header-action res321-back-action"
                  onClick={() => setNarrowView("conversation")}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  <span>返回对话</span>
                </button>
              ) : null}
              {resolvedTab === "files" ? (
                <IconButton
                  appearance="v321"
                  size="md"
                  label={treeVisible ? "隐藏文件树" : "显示文件树"}
                  active={treeVisible}
                  onClick={toggleTree}
                >
                  <FolderTree size={16} aria-hidden="true" />
                </IconButton>
              ) : null}
              {closeActiveFile}
              {layout !== "narrow" && layout !== "compact" ? (
                <IconButton
                  appearance="v321"
                  size="md"
                  label={workspaceExpanded ? "返回分栏" : "工作空间全宽"}
                  active={workspaceExpanded}
                  onClick={toggleWorkspaceExpanded}
                >
                  {workspaceExpanded ? (
                    <Minimize2 size={16} aria-hidden="true" />
                  ) : (
                    <Maximize2 size={16} aria-hidden="true" />
                  )}
                </IconButton>
              ) : null}
            </div>
          </header>
          <FileHeaderSlotContext.Provider value={fileHeaderSlot}>
            <GitHeaderSlotContext.Provider value={gitHeaderSlot}>
              <div className="res321-body">
                <ResourcePanel
                  tab="files"
                  active={visible && resolvedTab === "files"}
                  hidden={resolvedTab !== "files"}
                >
                  <ResourceFilesPanel
                    layout={layout}
                    onQuickOpen={onQuickOpen}
                    treeVisible={treeVisible}
                    visible={visible && resolvedTab === "files"}
                  />
                </ResourcePanel>
                <ResourcePanel
                  tab="git"
                  active={visible && resolvedTab === "git"}
                  hidden={resolvedTab !== "git"}
                >
                  <ResourceGitPanel
                    layout={layout}
                    active={visible && resolvedTab === "git"}
                    visible={visible && resolvedTab === "git"}
                  />
                </ResourcePanel>
                <ResourcePanel
                  tab="terminal"
                  active={visible && resolvedTab === "terminal"}
                  hidden={resolvedTab !== "terminal"}
                >
                  <ResourceTerminalPanel
                    layout={layout}
                    visible={visible && resolvedTab === "terminal"}
                  />
                </ResourcePanel>
                <ResourcePanel
                  tab="preview"
                  active={visible && resolvedTab === "preview"}
                  hidden={resolvedTab !== "preview"}
                >
                  <ResourcePreviewPanel
                    layout={layout}
                    active={visible && resolvedTab === "preview"}
                    visible={visible && resolvedTab === "preview"}
                  />
                </ResourcePanel>
                <ResourcePanel
                  tab="services"
                  active={visible && resolvedTab === "services"}
                  hidden={resolvedTab !== "services"}
                >
                  <ResourceServicesPanel
                    layout={layout}
                    active={visible && resolvedTab === "services"}
                  />
                </ResourcePanel>
              </div>
            </GitHeaderSlotContext.Provider>
          </FileHeaderSlotContext.Provider>
        </>
      ) : (
        <>
          <header className="res321-mobile-bar">
            <button
              type="button"
              aria-label="返回对话"
              className="res321-mobile-back"
              onClick={() => dismissMobile()}
            >
              <ChevronLeft size={19} aria-hidden="true" />
              <span>对话</span>
            </button>
            <div className="res321-mobile-title">
              <h1>{activeLabel}</h1>
              <p>{`Larness · ${sessionTitle}`}</p>
            </div>
            <button
              type="button"
              aria-label="已打开的视图"
              className="res321-mobile-open-views"
              onClick={() => setSheetOpen(true)}
            >
              <Layers size={20} aria-hidden="true" />
            </button>
          </header>
          <div className="res321-body res321-mobile-body">
            <ResourcePanel
              tab="files"
              active={visible && resolvedTab === "files"}
              hidden={resolvedTab !== "files"}
            >
              <ResourceFilesPanel
                layout="mobile"
                onQuickOpen={onQuickOpen}
                treeVisible={treeVisible}
                visible={visible && resolvedTab === "files"}
              />
            </ResourcePanel>
            <ResourcePanel
              tab="git"
              active={visible && resolvedTab === "git"}
              hidden={resolvedTab !== "git"}
            >
              <ResourceGitPanel
                layout="mobile"
                active={visible && resolvedTab === "git"}
                visible={visible && resolvedTab === "git"}
              />
            </ResourcePanel>
            <ResourcePanel
              tab="terminal"
              active={visible && resolvedTab === "terminal"}
              hidden={resolvedTab !== "terminal"}
            >
              <ResourceTerminalPanel
                layout="mobile"
                visible={visible && resolvedTab === "terminal"}
              />
            </ResourcePanel>
            <ResourcePanel
              tab="preview"
              active={visible && resolvedTab === "preview"}
              hidden={resolvedTab !== "preview"}
            >
              <ResourcePreviewPanel
                layout="mobile"
                active={visible && resolvedTab === "preview"}
                visible={visible && resolvedTab === "preview"}
              />
            </ResourcePanel>
            <ResourcePanel
              tab="services"
              active={visible && resolvedTab === "services"}
              hidden={resolvedTab !== "services"}
            >
              <ResourceServicesPanel
                layout="mobile"
                active={visible && resolvedTab === "services"}
              />
            </ResourcePanel>
          </div>
          <ResourceWorkspaceTabs
            activeTab={resolvedTab}
            tabs={tabs}
            onSelect={selectTab}
            variant="mobile"
          />
          <BottomSheet
            open={sheetOpen}
            onOpenChange={(open) => {
              if (!open) dismissSheet();
            }}
            title="已打开的视图"
            description="隐藏视图不会终止终端、服务或任务"
          >
            <div className="res321-sheet-list">
              {fileTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className="res321-sheet-row"
                  onClick={() => fileWindow && openSheetFile(fileWindow.id, tab.id)}
                >
                  <FileCode2 size={18} aria-hidden="true" />
                  <span className="res321-sheet-row-label">
                    {tab.title}
                    {drafts[tab.resourceId] ? " · 未保存" : ""}
                  </span>
                  <span className="res321-sheet-meta">文件</span>
                </button>
              ))}
              {RESOURCE_TAB_ITEMS.filter(
                (item) => item.id !== "files" && tabs.includes(item.id),
              ).map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className="res321-sheet-row"
                  onClick={() => openSheetView(id)}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span className="res321-sheet-row-label">
                    {id === "git"
                      ? "Git 工作区"
                      : id === "terminal"
                        ? terminalLabel
                        : id === "preview"
                          ? "预览 · 已登记服务"
                          : "临时开发服务"}
                  </span>
                  <ChevronRight size={16} className="res321-sheet-chevron" aria-hidden="true" />
                </button>
              ))}
            </div>
          </BottomSheet>
        </>
      )}
    </aside>
  );
}

function ResourcePanel({
  tab,
  active,
  hidden,
  children,
}: {
  tab: ResourceTab;
  active: boolean;
  hidden: boolean;
  children: ReactNode;
}) {
  return (
    <section
      role="tabpanel"
      id={`resource-panel-${tab}`}
      data-testid={`resource-panel-${tab}`}
      data-resource-active={active ? "true" : "false"}
      hidden={hidden}
      inert={hidden ? true : undefined}
      aria-hidden={hidden ? true : undefined}
      className="res321-panel"
    >
      {children}
    </section>
  );
}

function windowScopeKeyMatches(
  win: { tabs: Array<{ projectId: string | null; sourceSessionId: string | null }> },
  scope: string,
): boolean {
  const tab = win.tabs[0];
  if (!tab) return false;
  const key = tab.projectId
    ? `project:${tab.projectId}`
    : tab.sourceSessionId
      ? `session:${tab.sourceSessionId}`
      : "global";
  return key === scope;
}

function activeScope(
  projectId: string | null,
  sessionId: string,
  sessions: Array<{ id: string; workspaceKind?: string }>,
) {
  if (projectId) return { projectId };
  const session = sessions.find((item) => item.id === sessionId);
  return session && session.workspaceKind !== "default"
    ? { sessionId: session.id }
    : { workspace: "default" as const };
}
