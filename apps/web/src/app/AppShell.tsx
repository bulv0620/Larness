import { ErrorMessage, Toast } from "@larness/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProjectSidebar } from "@/components/layout/ProjectSidebar";
import { SidebarResizeHandle } from "@/components/layout/SidebarResizeHandle";
import { WorkspaceMobileDrawer } from "@/components/layout/WorkspaceMobileDrawer";
import { ResourceSplitter } from "@/components/resource/ResourceSplitter";
import {
  ResourceWorkspace,
  type ResourceWorkspaceLayout,
} from "@/components/resource/ResourceWorkspace";
import { WindowCloseDialog } from "@/components/windows/WindowCloseDialog";
import { ConversationWorkspace } from "@/features/chat/ConversationWorkspace";
import { openFile } from "@/features/files/actions";
import { scopeId } from "@/features/files/api";
import { FileLinkProvider } from "@/features/files/FileLinkProvider";
import { fileLinkError } from "@/features/files/fileLinks";
import { QuickOpenFiles } from "@/features/files/QuickOpenFiles";
import { ManagementPage } from "@/features/management/ManagementPage";
import { USE_MOCKS } from "@/lib/env";
import { canHandleInteractionTarget } from "@/lib/interactionScope";
import { useSnapshot } from "@/lib/queries";
import { useElementWidth } from "@/lib/useElementWidth";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useNewSession } from "@/lib/useNewSession";
import { activeWorkspaceScope } from "@/lib/workspaceScope";
import { useNormalizedAppRoute } from "@/navigation/useAppNavigation";
import { useOverlayHistory } from "@/navigation/useOverlayHistory";
import { useConnectionNoticeStore } from "@/stores/connectionNoticeStore";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  clampConversationWidth,
  resourceLayoutMode,
  useResourceLayoutStore,
} from "@/stores/resourceLayoutStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
import { useTimelineStore } from "@/stores/timelineStore";
import { WorkspaceRuntime } from "./WorkspaceRuntime";
import "@/styles/workspace-v321.css";
import "@/styles/resource-v321.css";

export function AppShell({ version }: { version?: string }) {
  return (
    <WorkspaceRuntime>
      <WorkspacePresentation version={version} />
    </WorkspaceRuntime>
  );
}

function WorkspacePresentation({ version }: { version?: string }) {
  const route = useNormalizedAppRoute();
  const inManagement = route.view !== "workspace";
  const { data, status } = useSnapshot();
  const workspaceStatus = status ?? "ready";
  const projectId = useNavigationStore((state) => state.projectId);
  const sessionId = useNavigationStore((state) => state.sessionId);
  const sidebarCollapsed = useNavigationStore((state) => state.sidebarCollapsed);
  const sidebarWidth = useNavigationStore((state) => state.sidebarWidth);
  const setSidebarWidth = useNavigationStore((state) => state.setSidebarWidth);
  const mobileSidebarOpen = useNavigationStore((state) => state.mobileSidebarOpen);
  const toggleSidebar = useNavigationStore((state) => state.toggleSidebar);
  const setMobileSidebar = useNavigationStore((state) => state.setMobileSidebar);

  const isMobile = useMediaQuery("(max-width: 767px)");
  const panelRef = useRef<HTMLDivElement>(null);
  const measuredWidth = useElementWidth(panelRef);
  const fallbackWidth = typeof window === "undefined" ? 1280 : window.innerWidth;
  const panelWidth = measuredWidth > 0 ? measuredWidth : fallbackWidth;
  const desktopMode = resourceLayoutMode(panelWidth);
  const layout: ResourceWorkspaceLayout = isMobile ? "mobile" : desktopMode;

  const workspaceCollapsed = useResourceLayoutStore((state) => state.workspaceCollapsed);
  const workspaceExpanded = useResourceLayoutStore((state) => state.workspaceExpanded);
  const conversationWidthPref = useResourceLayoutStore((state) => state.conversationWidth);
  const setConversationWidth = useResourceLayoutStore((state) => state.setConversationWidth);
  const narrowView = useResourceWorkspaceStore((state) => state.narrowView);
  const setNarrowView = useResourceWorkspaceStore((state) => state.setNarrowView);
  const mobileWorkspaceOpen = useResourceWorkspaceStore((state) => state.mobileWorkspaceOpen);
  const closeMobileWorkspace = useResourceWorkspaceStore((state) => state.closeMobileWorkspace);
  const dismissMobileWorkspace = useOverlayHistory(mobileWorkspaceOpen, closeMobileWorkspace);
  const centeredWorkspaceOpen = useResourceWorkspaceStore((state) => state.centeredWorkspaceOpen);
  const setCenteredWorkspaceOpen = useResourceWorkspaceStore(
    (state) => state.setCenteredWorkspaceOpen,
  );
  const draftSession = useNavigationStore((state) => state.draftSession);
  const centeredDraft = useTimelineStore(
    (state) =>
      state.sessionId === sessionId &&
      !state.loading &&
      state.turn.phase === "idle" &&
      state.items.length === 0 &&
      (sessionId.startsWith("draft_") ||
        sessionId.startsWith("ses_local_") ||
        draftSession?.id === sessionId),
  );
  const wasCenteredDraft = useRef(centeredDraft);
  useEffect(() => {
    if (wasCenteredDraft.current && !centeredDraft) setCenteredWorkspaceOpen(false);
    wasCenteredDraft.current = centeredDraft;
  }, [centeredDraft, setCenteredWorkspaceOpen]);
  const singlePage = desktopMode !== "split";
  const effectiveWorkspaceCollapsed =
    workspaceCollapsed || (centeredDraft && !centeredWorkspaceOpen);

  const resourceVisible = isMobile
    ? mobileWorkspaceOpen
    : singlePage
      ? narrowView === "workspace"
      : workspaceExpanded || !effectiveWorkspaceCollapsed;
  const resourceActive = resourceVisible && !inManagement;
  const conversationVisible = isMobile
    ? !mobileWorkspaceOpen
    : singlePage
      ? narrowView !== "workspace"
      : !workspaceExpanded;

  // While a conversation title is visible its anomaly badge owns every
  // persistent connection fault. Pages without that title (management, new
  // chat hero, workspace-only, collapsed sidebar-only views) keep the
  // original standalone recovery entries.
  const titleAnomalyVisible = !inManagement && conversationVisible && !centeredDraft;
  const authNotice = useConnectionNoticeStore((state) => state.authNotice);

  const splitVisible =
    !isMobile &&
    !singlePage &&
    conversationVisible &&
    resourceVisible &&
    !effectiveWorkspaceCollapsed &&
    !workspaceExpanded;
  const splitMin = Math.min(340, Math.round(panelWidth * 0.5));
  const splitMax = Math.max(splitMin, Math.floor(panelWidth * 0.58));
  const conversationWidth = clampConversationWidth(panelWidth, conversationWidthPref);
  const conversationStyle =
    splitVisible && !isMobile
      ? {
          width: `${conversationWidth}px`,
          flexBasis: `${conversationWidth}px`,
          flexGrow: 0,
          flexShrink: 0,
        }
      : undefined;

  const newSession = useNewSession();
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [quickOpenScope, setQuickOpenScope] = useState<string | null>(null);
  const quickOpenOrigin = useRef<HTMLElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const scope = activeWorkspaceScope(projectId, sessionId, data.sessions);
  const fileScopeId = scopeId(scope);
  const quickOpen = quickOpenScope === fileScopeId;
  const openLinkedFile = useCallback(
    (path: string) => {
      const target = activeWorkspaceScope(projectId, sessionId, data.sessions);
      void openFile(target, path, "agent").catch((error: unknown) => {
        window.dispatchEvent(
          new CustomEvent("larness:workspace-error", { detail: fileLinkError(error) }),
        );
      });
    },
    [projectId, sessionId, data.sessions],
  );
  if (quickOpenScope !== null && !quickOpen) setQuickOpenScope(null);
  const openQuickSearch = useCallback(() => {
    quickOpenOrigin.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuickOpenScope(fileScopeId);
  }, [fileScopeId]);

  useEffect(() => {
    const onError = (event: Event): void => {
      const detail = (event as CustomEvent<string>).detail;
      setWorkspaceError(typeof detail === "string" ? detail : "操作失败");
    };

    window.addEventListener("larness:workspace-error", onError);
    return () => window.removeEventListener("larness:workspace-error", onError);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Hidden workspace presentation, consumed events and modal dialogs must
      // not let background workspace shortcuts fire.
      if (!canHandleInteractionTarget(rootRef.current, event)) return;
      const modifier = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (!USE_MOCKS && modifier && key === "p" && !event.shiftKey && !event.altKey) {
        if (
          !quickOpen &&
          document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')
        )
          return;
        event.preventDefault();
        if (!quickOpen && !event.repeat) openQuickSearch();
        return;
      }
      if (quickOpen) return;

      if (modifier && key === "k") {
        event.preventDefault();
        newSession();
        return;
      }

      if (modifier && key === "b") {
        event.preventDefault();
        toggleSidebar();
        return;
      }

      if (event.key === "Escape" && !modifier) {
        if (!isMobile && singlePage && narrowView === "workspace") {
          event.preventDefault();
          setNarrowView("conversation");
          return;
        }
        if (isMobile && mobileWorkspaceOpen) {
          event.preventDefault();
          dismissMobileWorkspace();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    dismissMobileWorkspace,
    isMobile,
    mobileWorkspaceOpen,
    narrowView,
    newSession,
    openQuickSearch,
    quickOpen,
    setNarrowView,
    singlePage,
    toggleSidebar,
  ]);

  return (
    <div className="h-screen overflow-hidden bg-ds-page font-ds text-ds-ink">
      <div
        ref={rootRef}
        data-testid="workspace-home"
        data-workspace-status={workspaceStatus}
        hidden={inManagement}
        inert={inManagement ? true : undefined}
        aria-hidden={inManagement ? true : undefined}
        className="h-full min-h-0"
      >
        <div data-workspace-shell className="ws321-root">
          <ProjectSidebar collapsed={sidebarCollapsed} showWorkspaceErrors={!titleAnomalyVisible} />
          <SidebarResizeHandle
            side="left"
            label="调整项目侧栏宽度"
            value={sidebarWidth}
            min={220}
            max={360}
            defaultValue={272}
            onChange={setSidebarWidth}
            collapsed={sidebarCollapsed}
            className="ws321-left-resize hidden md:block"
          />
          <div className="ws321-main">
            <div
              ref={panelRef}
              className="ws321-panel res321-shell-panel"
              data-resource-layout={layout}
              data-resource-mode={resourceActive ? "workspace" : "conversation"}
            >
              <div
                className="ws321-conv-pane"
                data-conversation-pane
                hidden={!conversationVisible}
                inert={!conversationVisible ? true : undefined}
                aria-hidden={!conversationVisible ? true : undefined}
                style={conversationStyle}
              >
                <FileLinkProvider onOpen={USE_MOCKS ? null : openLinkedFile}>
                  <ConversationWorkspace
                    resourceLayout={layout}
                    conversationVisible={conversationVisible && !inManagement}
                  />
                </FileLinkProvider>
              </div>
              {splitVisible ? (
                <ResourceSplitter
                  value={conversationWidth}
                  min={splitMin}
                  max={splitMax}
                  defaultValue={clampConversationWidth(panelWidth, null)}
                  onChange={setConversationWidth}
                />
              ) : null}
              <ResourceWorkspace
                layout={layout}
                visible={resourceActive}
                onQuickOpen={openQuickSearch}
                onDismissMobile={dismissMobileWorkspace}
              />
              {!USE_MOCKS ? (
                <QuickOpenFiles
                  scope={scope}
                  open={quickOpen}
                  close={() => setQuickOpenScope(null)}
                  restoreFocus={() => {
                    const origin = quickOpenOrigin.current;
                    if (origin?.isConnected) origin.focus({ preventScroll: true });
                    quickOpenOrigin.current = null;
                  }}
                />
              ) : null}
              <WindowCloseDialog />
              <ErrorMessage
                appearance="v321"
                message={workspaceError}
                onDismiss={() => setWorkspaceError(null)}
              />
            </div>
          </div>

          {mobileSidebarOpen ? (
            <WorkspaceMobileDrawer onClose={() => setMobileSidebar(false)}>
              {(close, navigate) => (
                <ProjectSidebar
                  mobile
                  showWorkspaceErrors={!titleAnomalyVisible}
                  onCloseMobile={close}
                  onNavigateMobile={navigate}
                />
              )}
            </WorkspaceMobileDrawer>
          ) : null}
        </div>
      </div>
      {!titleAnomalyVisible && authNotice ? (
        <Toast
          appearance="v321"
          tone="error"
          message={authNotice.message}
          retry={{ label: "重试", run: authNotice.retry }}
          onDismiss={authNotice.dismiss}
        />
      ) : null}
      {inManagement ? <ManagementPage route={route} version={version} /> : null}
    </div>
  );
}
