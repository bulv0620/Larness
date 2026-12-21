import type { GatewaySnapshot } from "@larness/shared";
import { cn, ErrorMessage } from "@larness/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { CollapsibleSidebar } from "@/components/layout/CollapsibleSidebar";
import { ProjectResourceSidebar } from "@/components/layout/ProjectResourceSidebar";
import { ProjectSidebar } from "@/components/layout/ProjectSidebar";
import { SidebarResizeHandle } from "@/components/layout/SidebarResizeHandle";
import { TopBar } from "@/components/layout/TopBar";
import { WindowLayer } from "@/components/windows/WindowLayer";
import { ConversationWorkspace } from "@/features/chat/ConversationWorkspace";
import { openFile } from "@/features/files/actions";
import { scopeId } from "@/features/files/api";
import { FileLinkProvider } from "@/features/files/FileLinkProvider";
import { fileLinkError } from "@/features/files/fileLinks";
import { QuickOpenFiles } from "@/features/files/QuickOpenFiles";
import { ManagementPage } from "@/features/management/ManagementPage";
import { USE_MOCKS } from "@/lib/env";
import { canHandleInteractionTarget } from "@/lib/interactionScope";
import { queryClient, useSnapshot } from "@/lib/queries";
import { useNewSession } from "@/lib/useNewSession";
import { activeWindowScope, activeWorkspaceScope } from "@/lib/workspaceScope";
import { useNormalizedAppRoute } from "@/navigation/useAppNavigation";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";
import { WorkspaceRuntime } from "./WorkspaceRuntime";

const useAnimatedPresence = (
  open: boolean,
  closeDelayMs = 220,
): { mounted: boolean; visible: boolean } => {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), closeDelayMs);
    return () => window.clearTimeout(timer);
  }, [open, closeDelayMs]);

  return { mounted, visible };
};

export function AppShell({ version }: { version?: string }) {
  return (
    <WorkspaceRuntime>
      <WorkspacePresentation version={version} />
    </WorkspaceRuntime>
  );
}

function WorkspacePresentation({ version }: { version?: string }) {
  const route = useNormalizedAppRoute();
  const inManagement = route.view === "settings";
  const { data } = useSnapshot();
  const projectId = useNavigationStore((state) => state.projectId);
  const sessionId = useNavigationStore((state) => state.sessionId);
  const sidebarCollapsed = useNavigationStore((state) => state.sidebarCollapsed);
  const sidebarWidth = useNavigationStore((state) => state.sidebarWidth);
  const resourceWidth = useNavigationStore((state) => state.resourceWidth);
  const resourceCollapsed = useNavigationStore((state) => state.resourceCollapsed);
  const setSidebarWidth = useNavigationStore((state) => state.setSidebarWidth);
  const setResourceWidth = useNavigationStore((state) => state.setResourceWidth);
  const mobileSidebarOpen = useNavigationStore((state) => state.mobileSidebarOpen);
  const toggleSidebar = useNavigationStore((state) => state.toggleSidebar);
  const setMobileSidebar = useNavigationStore((state) => state.setMobileSidebar);
  const newSession = useNewSession();
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [quickOpenScope, setQuickOpenScope] = useState<string | null>(null);
  const quickOpenOrigin = useRef<HTMLElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const scope = activeWorkspaceScope(projectId, sessionId, data.sessions);
  const fileScopeId = scopeId(scope);
  const fileTreeWidth = resourceCollapsed || window.innerWidth < 1280 ? undefined : resourceWidth;
  const quickOpen = quickOpenScope === fileScopeId;
  const openLinkedFile = useCallback(
    (path: string) => {
      const target = activeWorkspaceScope(projectId, sessionId, data.sessions);
      void openFile(target, path, "agent", { treeWidth: fileTreeWidth }).catch((error: unknown) => {
        window.dispatchEvent(
          new CustomEvent("larness:workspace-error", { detail: fileLinkError(error) }),
        );
      });
    },
    [projectId, sessionId, data.sessions, fileTreeWidth],
  );
  if (quickOpenScope !== null && !quickOpen) setQuickOpenScope(null);
  const openQuickSearch = useCallback(() => {
    quickOpenOrigin.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuickOpenScope(fileScopeId);
  }, [fileScopeId]);
  const mobileDrawer = useAnimatedPresence(mobileSidebarOpen);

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
        const state = useWindowStore.getState();
        const nav = useNavigationStore.getState();
        const sessions = queryClient.getQueryData<GatewaySnapshot>(["workspace"])?.sessions ?? [];
        const scope = activeWindowScope(nav.projectId, nav.sessionId, sessions);
        const top = state.windows
          .filter((win) => !win.minimized && windowScopeKey(win) === scope)
          .sort((a, b) => b.z - a.z)[0];
        if (top) {
          event.preventDefault();
          state.hide(top.id);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [newSession, openQuickSearch, quickOpen, toggleSidebar]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas text-ink">
      <div
        ref={rootRef}
        data-testid="workspace-home"
        hidden={inManagement}
        inert={inManagement ? true : undefined}
        aria-hidden={inManagement ? true : undefined}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TopBar />
        <div className="relative flex min-h-0 flex-1">
          <CollapsibleSidebar
            collapsed={sidebarCollapsed}
            width={sidebarWidth}
            className="hidden md:flex"
          >
            <ProjectSidebar />
          </CollapsibleSidebar>
          <SidebarResizeHandle
            side="left"
            label="调整项目侧栏宽度"
            value={sidebarWidth}
            min={220}
            max={360}
            defaultValue={268}
            onChange={setSidebarWidth}
            collapsed={sidebarCollapsed}
            className="hidden md:block"
          />
          <FileLinkProvider onOpen={USE_MOCKS ? null : openLinkedFile}>
            <ConversationWorkspace />
          </FileLinkProvider>
          <SidebarResizeHandle
            side="right"
            label="调整资源侧栏宽度"
            value={resourceWidth}
            min={280}
            max={460}
            defaultValue={340}
            onChange={setResourceWidth}
            collapsed={resourceCollapsed}
            className="hidden xl:block"
          />
          <CollapsibleSidebar
            collapsed={resourceCollapsed}
            width={resourceWidth}
            side="right"
            className="hidden xl:flex"
          >
            <ProjectResourceSidebar onQuickOpen={openQuickSearch} />
          </CollapsibleSidebar>
          <WindowLayer />
        </div>

        {!USE_MOCKS ? (
          <QuickOpenFiles
            scope={scope}
            treeWidth={fileTreeWidth}
            open={quickOpen}
            close={() => setQuickOpenScope(null)}
            restoreFocus={() => {
              const origin = quickOpenOrigin.current;
              if (origin?.isConnected) origin.focus({ preventScroll: true });
              quickOpenOrigin.current = null;
            }}
          />
        ) : null}
        <ErrorMessage message={workspaceError} onDismiss={() => setWorkspaceError(null)} />

        {mobileDrawer.mounted ? (
          <div className="fixed inset-0 z-[150] md:hidden">
            <button
              type="button"
              aria-label="关闭导航"
              onClick={() => setMobileSidebar(false)}
              className={cn(
                "absolute inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity duration-200",
                mobileDrawer.visible ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            />
            <div
              className={cn(
                "absolute inset-y-0 left-0 w-[280px] shadow-[var(--shadow-window)] transition-transform duration-200 ease-out",
                mobileDrawer.visible ? "translate-x-0" : "pointer-events-none -translate-x-full",
              )}
            >
              <ProjectSidebar mobile />
            </div>
          </div>
        ) : null}
      </div>
      {inManagement ? <ManagementPage route={route} version={version} /> : null}
    </div>
  );
}
