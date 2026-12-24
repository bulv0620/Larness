import { DEFAULT_PROJECT_ID, type GatewaySnapshot, type SessionSummary } from "@larness/shared";
import { Button, ConfirmDialog, cn, EmptyState, ErrorMessage, Input } from "@larness/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Brain,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Inbox,
  Loader2,
  LogOut,
  PanelLeft,
  Pencil,
  Plus,
  Search,
  Server,
  Settings,
  SquareTerminal,
  Trash2,
  UserRound,
  Workflow,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LarnessLogo } from "@/components/common/LarnessLogo";
import { useLogout } from "@/features/auth/useAuth";
import { RenameSessionDialog } from "@/features/chat/RenameSessionDialog";
import { getJobsSummary, jobsSummaryKey } from "@/features/jobs/api";
import { listProcesses, processesKey } from "@/features/processes/api";
import { ProjectDialog } from "@/features/projects/ProjectDialog";
import { RenameProjectDialog } from "@/features/projects/RenameProjectDialog";
import { operationError } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import { relativeTime } from "@/lib/format";
import { isInteractionScopeActive } from "@/lib/interactionScope";
import { pendingApprovals } from "@/lib/pendingApprovals";
import { pendingInputRequests } from "@/lib/pendingInputRequests";
import { applyProjectOrder, moveProjectId } from "@/lib/projectOrder";
import { useSnapshot } from "@/lib/queries";
import { formatServerHost } from "@/lib/serverHost";
import { useNewSession } from "@/lib/useNewSession";
import { useServerHost } from "@/lib/useServerHost";
import { archiveSession, deleteProject, reorderProjects } from "@/lib/workspaceApi";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { useLocalSessionsStore } from "@/stores/localSessionsStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";

const PROJECT_SESSION_LIMIT = 5;
const PROJECT_SESSION_PAGE = 5;

interface ProjectDragState {
  id: string;
  pointerId: number;
  startY: number;
  moved: boolean;
  targetIndex: number;
}

type ContextTarget =
  | { kind: "project"; id: string; title: string; x: number; y: number }
  | { kind: "session"; id: string; title: string; x: number; y: number };

type SidebarDialog =
  | { kind: "rename-session"; id: string; title: string }
  | { kind: "rename-project"; id: string; title: string }
  | { kind: "archive-session"; id: string; title: string }
  | { kind: "remove-project"; id: string; title: string }
  | null;

export function ProjectSidebar({
  mobile = false,
  collapsed = false,
  showWorkspaceErrors = true,
  onCloseMobile,
  onNavigateMobile,
}: {
  mobile?: boolean;
  collapsed?: boolean;
  /** When the conversation title owns persistent faults, keep the list quiet. */
  showWorkspaceErrors?: boolean;
  onCloseMobile?: () => void;
  onNavigateMobile?: (mode: "history" | "replace") => void;
}) {
  const fieldId = useId();
  const snapshot = useSnapshot();
  const { data } = snapshot;
  const workspaceStatus = snapshot.status ?? "ready";
  const workspaceReady = workspaceStatus === "ready";
  const workspaceLoading = workspaceStatus === "loading";
  const workspaceRefreshError = workspaceReady && snapshot.isRefetchError === true;
  const refetchWorkspace = snapshot.refetch;
  const {
    projectId,
    sessionId,
    draftSession,
    sidebarWidth,
    expandedProjects,
    toggleProject,
    expandProject,
    setExpandedProjects,
    selectSession,
    startDraft,
    setMobileSidebar,
    toggleSidebar,
    focusComposer,
  } = useNavigationStore();
  const extra = useLocalSessionsStore((state) => state.extra);
  const mockRunningSessionId = useTimelineStore((state) =>
    USE_MOCKS && state.turn.phase !== "idle" ? state.sessionId : null,
  );
  const pendingCount = useTimelineStore((state) => {
    if (state.sessionId !== sessionId) return 0;
    return pendingApprovals(state.items).length + pendingInputRequests(state.items).length;
  });
  const newSession = useNewSession();
  const logout = useLogout();
  const serverHost = formatServerHost(useServerHost());
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [expandedSessionPages, setExpandedSessionPages] = useState<Record<string, number>>({});
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const nav = useAppNavigation();
  const [jobsSeenFailures, setJobsSeenFailures] = useState(0);
  const jobsSummary = useQuery({
    queryKey: jobsSummaryKey,
    queryFn: getJobsSummary,
    enabled: !USE_MOCKS,
    refetchInterval: 15_000,
  });
  const jobsBadge = Math.max(0, (jobsSummary.data?.failedLast24h ?? 0) - jobsSeenFailures);
  const processes = useQuery({
    queryKey: processesKey(),
    queryFn: () => listProcesses(),
    enabled: !USE_MOCKS,
    refetchInterval: 3_000,
  });
  const runningProcessCounts = useMemo(() => {
    const counts = new Map<string | null, number>();
    for (const process of processes.data ?? []) {
      if (process.status !== "RUNNING") continue;
      counts.set(process.projectId, (counts.get(process.projectId) ?? 0) + 1);
    }
    return counts;
  }, [processes.data]);
  useEffect(() => {
    if (nav.route.view === "automation" && jobsSummary.data) {
      setJobsSeenFailures(jobsSummary.data.failedLast24h);
    }
  }, [nav.route.view, jobsSummary.data]);

  // Collapsing a project resets its session list, even if it was fully expanded.
  useEffect(() => {
    setExpandedSessionPages((state) => {
      const collapsed = Object.keys(expandedProjects).filter(
        (id) => expandedProjects[id] === false,
      );
      if (!collapsed.some((id) => state[id] !== undefined)) return state;
      const next = { ...state };
      for (const id of collapsed) delete next[id];
      return next;
    });
  }, [expandedProjects]);

  const [context, setContext] = useState<ContextTarget | null>(null);
  const [dialog, setDialog] = useState<SidebarDialog>(null);
  const [dragState, setDragState] = useState<ProjectDragState | null>(null);
  const [reorderError, setReorderError] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previousUserSelectRef = useRef("");
  const suppressProjectClickRef = useRef(false);
  const dragExpandedSnapshotRef = useRef<Record<string, boolean> | null>(null);

  useEffect(() => {
    if (context === null) return;

    const close = () => {
      if (isInteractionScopeActive(rootRef.current)) setContext(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isInteractionScopeActive(rootRef.current)) return;
      if (event.key === "Escape") setContext(null);
    };

    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", close);
    };
  }, [context]);

  const openContext = (
    event: React.MouseEvent,
    kind: "project" | "session",
    id: string,
    title: string,
  ): void => {
    event.preventDefault();
    event.stopPropagation();
    if (kind === "project" && id === DEFAULT_PROJECT_ID) {
      setContext(null);
      return;
    }
    setContext({ kind, id, title, x: event.clientX, y: event.clientY });
  };

  const sessions = useMemo(
    () => [...(USE_MOCKS ? extra : []), ...data.sessions].sort((a, b) => b.updatedAt - a.updatedAt),
    [extra, data.sessions],
  );

  const closeMobileForNavigation = (mode: "history" | "replace"): void => {
    if (!mobile) return;
    if (onNavigateMobile) onNavigateMobile(mode);
    else setMobileSidebar(false);
  };

  const handleNewSession = (): void => {
    if (!workspaceReady) return;
    closeMobileForNavigation("history");
    void newSession();
  };

  // Starting a session reveals it in the project's session list, so a collapsed
  // project expands instead of hiding the fresh draft row.
  const newProjectSession = (projectId: string): void => {
    if (!workspaceReady) return;
    closeMobileForNavigation("history");
    expandProject(projectId);
    startDraft(projectId === DEFAULT_PROJECT_ID ? null : projectId);
    focusComposer();
  };

  const openSession = (id: string, targetProjectId: string | null): void => {
    closeMobileForNavigation("history");
    selectSession(id, targetProjectId);
  };

  const openDraft = (targetProjectId: string | null): void => {
    closeMobileForNavigation("history");
    startDraft(targetProjectId);
  };

  const navigateToSettings = (target: Parameters<typeof nav.navigateSettings>[0] = {}): void => {
    if (mobile) {
      closeMobileForNavigation("replace");
      nav.navigateSettings(target, { mode: "replace" });
      return;
    }
    setMobileSidebar(false);
    nav.navigateSettings(target);
  };

  const navigateToAutomation = (): void => {
    if (mobile) {
      closeMobileForNavigation("replace");
      nav.navigateAutomation({}, { mode: "replace" });
      return;
    }
    setMobileSidebar(false);
    nav.navigateAutomation({});
  };

  const navigateToOps = (): void => {
    if (mobile) {
      closeMobileForNavigation("replace");
      nav.navigateOps({}, { mode: "replace" });
      return;
    }
    setMobileSidebar(false);
    nav.navigateOps({});
  };

  const handleLogout = (): void => {
    closeMobileForNavigation("history");
    void logout();
  };

  const activeSession = sessions.find((item) => item.id === sessionId);
  const defaultSelected =
    projectId === null && (!activeSession || activeSession.workspaceKind === "default");
  const normalized = query.trim().toLowerCase();
  const isRunning = (session: SessionSummary): boolean =>
    session.status !== "idle" || session.id === mockRunningSessionId;
  const sessionPriority = (session: SessionSummary): number =>
    session.id === sessionId ? 2 : isRunning(session) ? 1 : 0;
  const projects = data.projects.map((project) => {
    const matchesName = project.name.toLowerCase().includes(normalized);
    return {
      ...project,
      matchesName,
      sessions: sessions.filter((session) => {
        const belongs =
          project.kind === "default"
            ? session.workspaceKind === "default"
            : session.projectId === project.id;
        return belongs && (matchesName || session.title.toLowerCase().includes(normalized));
      }),
    };
  });
  const visibleProjects = projects.filter(
    (project) => project.matchesName || project.sessions.length > 0,
  );
  const regularProjects = projects.filter((project) => project.kind !== "default");
  const standaloneSessions = sessions.filter(
    (session) =>
      !session.projectId &&
      session.workspaceKind !== "default" &&
      (!normalized ||
        session.title.toLowerCase().includes(normalized) ||
        "独立会话".includes(normalized)),
  );
  const canReorder = !USE_MOCKS && normalized.length === 0 && regularProjects.length > 1;
  const regularProjectIndex = new Map(
    regularProjects.map((project, index) => [project.id, index] as const),
  );
  const dragFromIndex = dragState
    ? regularProjects.findIndex((project) => project.id === dragState.id)
    : -1;
  const showInsertion =
    dragState?.moved === true &&
    dragState.targetIndex !== dragFromIndex &&
    dragState.targetIndex !== dragFromIndex + 1;

  const restoreUserSelect = (): void => {
    document.body.style.userSelect = previousUserSelectRef.current;
  };

  const collapseProjectsForDrag = (): void => {
    if (dragExpandedSnapshotRef.current !== null) return;
    dragExpandedSnapshotRef.current = expandedProjects;
    setExpandedProjects(Object.fromEntries(projects.map((project) => [project.id, false])));
  };

  const restoreProjectsAfterDrag = (): void => {
    const snapshot = dragExpandedSnapshotRef.current;
    if (snapshot === null) return;
    dragExpandedSnapshotRef.current = null;
    setExpandedProjects(snapshot);
  };

  const commitProjectOrder = async (orderedIds: string[]): Promise<void> => {
    const previous = queryClient.getQueryData<GatewaySnapshot>(["workspace"]);

    if (previous) {
      queryClient.setQueryData<GatewaySnapshot>(["workspace"], {
        ...previous,
        projects: applyProjectOrder(previous.projects, orderedIds),
      });
    }

    try {
      await reorderProjects(orderedIds);
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
      setReorderError(null);
    } catch (error) {
      if (previous) queryClient.setQueryData(["workspace"], previous);
      setReorderError(operationError(error, "调整项目顺序失败"));
      void queryClient.invalidateQueries({ queryKey: ["workspace"] });
    }
  };

  const beginProjectDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    projectId: string,
  ): void => {
    if (dragState !== null || !canReorder || projectId === DEFAULT_PROJECT_ID) return;
    if (event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort; dragging still works while over the project row.
    }
    previousUserSelectRef.current = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    const index = regularProjects.findIndex((project) => project.id === projectId);
    setDragState({
      id: projectId,
      pointerId: event.pointerId,
      startY: event.clientY,
      moved: false,
      targetIndex: Math.max(0, index),
    });
  };

  const moveProjectDrag = (event: React.PointerEvent<HTMLButtonElement>): void => {
    if (dragState === null || dragState.pointerId !== event.pointerId) return;
    if (!dragState.moved && Math.abs(event.clientY - dragState.startY) >= 4) {
      collapseProjectsForDrag();
    }
    const rects = listRef.current
      ? Array.from(listRef.current.querySelectorAll<HTMLElement>("[data-project-drop-index]")).map(
          (element) => {
            const rect = element.getBoundingClientRect();
            return { top: rect.top, bottom: rect.bottom };
          },
        )
      : [];

    setDragState((current) => {
      if (current === null || current.pointerId !== event.pointerId) return current;
      if (!current.moved && Math.abs(event.clientY - current.startY) < 4) return current;
      const target = rects.findIndex((rect) => event.clientY < (rect.top + rect.bottom) / 2);
      const targetIndex = target === -1 ? rects.length : target;
      if (current.moved && current.targetIndex === targetIndex) return current;
      return { ...current, moved: true, targetIndex };
    });
  };

  const endProjectDrag = (event: React.PointerEvent<HTMLButtonElement>): void => {
    if (dragState === null || dragState.pointerId !== event.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be released by the browser.
    }
    restoreUserSelect();
    restoreProjectsAfterDrag();
    const current = dragState;
    setDragState(null);
    if (!current.moved) return;
    suppressProjectClickRef.current = true;
    window.setTimeout(() => {
      suppressProjectClickRef.current = false;
    }, 0);
    const ids = regularProjects.map((project) => project.id);
    const nextIds = moveProjectId(ids, current.id, current.targetIndex);
    if (nextIds === ids) return;
    void commitProjectOrder(nextIds);
  };

  const cancelProjectDrag = (): void => {
    restoreUserSelect();
    restoreProjectsAfterDrag();
    setDragState(null);
  };

  const handleReorderKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    projectId: string,
  ): void => {
    if (!canReorder || projectId === DEFAULT_PROJECT_ID) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const ids = regularProjects.map((project) => project.id);
    const index = ids.indexOf(projectId);
    const target = index + (event.key === "ArrowUp" ? -1 : 1);
    if (index < 0 || target < 0 || target >= ids.length) return;
    const nextIds = [...ids];
    [nextIds[index], nextIds[target]] = [nextIds[target], nextIds[index]];
    void commitProjectOrder(nextIds);
  };

  useEffect(
    () => () => {
      document.body.style.userSelect = previousUserSelectRef.current;
      const snapshot = dragExpandedSnapshotRef.current;
      if (snapshot !== null) {
        dragExpandedSnapshotRef.current = null;
        setExpandedProjects(snapshot);
      }
    },
    [setExpandedProjects],
  );

  const focusPending = (): void => {
    setContext(null);
    const reveal = (): void => {
      const zone = document.querySelector<HTMLElement>('[data-testid="pending-zone"]');
      const control = zone?.querySelector<HTMLElement>(
        "button:not([disabled]), textarea, input, [tabindex]",
      );
      if (zone) {
        zone.scrollIntoView?.({ block: "center" });
        (control ?? zone).focus({ preventScroll: true });
      } else {
        focusComposer();
      }
    };
    if (mobile) {
      if (onNavigateMobile) onNavigateMobile("history");
      else {
        onCloseMobile?.();
        setMobileSidebar(false);
      }
      window.requestAnimationFrame(() => window.requestAnimationFrame(reveal));
      return;
    }
    reveal();
  };

  const openSettings = (): void => {
    navigateToSettings({});
  };

  const rail = collapsed && !mobile;

  return (
    <aside
      ref={rootRef}
      data-collapsed={rail ? "true" : undefined}
      className={cn(
        "ws321-nav font-ds text-ds-ink",
        rail ? "is-collapsed hidden md:flex" : mobile ? "flex h-full" : "hidden md:flex",
      )}
      style={{ width: rail ? 64 : mobile ? undefined : sidebarWidth }}
      aria-label="项目与会话导航"
    >
      {rail ? (
        <>
          <div className="ws321-rail-head">
            <span className="ws321-brand-mark" aria-hidden="true">
              <LarnessLogo className="size-6" />
            </span>
            <button
              type="button"
              aria-label="展开导航"
              title="展开导航"
              onClick={toggleSidebar}
              className="ws321-icon-btn"
            >
              <PanelLeft size={18} />
            </button>
          </div>
          <button
            type="button"
            aria-label="新建对话"
            title="新建对话"
            disabled={!workspaceReady}
            onClick={handleNewSession}
            className="ws321-rail-new"
          >
            <Plus size={18} />
          </button>
          <nav aria-label="主导航" className="ws321-rail-nav">
            <button
              type="button"
              aria-label="搜索项目或会话"
              title="搜索项目或会话"
              onClick={() => {
                toggleSidebar();
                window.requestAnimationFrame(() => {
                  document.getElementById(`${fieldId}-search`)?.focus();
                });
              }}
              className="ws321-rail-btn"
            >
              <Search size={18} />
            </button>
            <button
              type="button"
              aria-label={`待处理${pendingCount > 0 ? `，${pendingCount} 项` : ""}`}
              title="待处理"
              onClick={focusPending}
              className="ws321-rail-btn"
            >
              <Inbox size={18} />
              {pendingCount > 0 ? (
                <span className="ws321-rail-badge" aria-hidden="true">
                  {pendingCount}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              aria-label={jobsBadge > 0 ? `自动化，${jobsBadge} 个失败任务` : "自动化"}
              title="自动化"
              onClick={USE_MOCKS ? undefined : navigateToAutomation}
              disabled={USE_MOCKS}
              className="ws321-rail-btn"
            >
              <Workflow size={18} />
              {jobsBadge > 0 ? <span className="ws321-rail-dot" aria-hidden="true" /> : null}
            </button>
            <button
              type="button"
              aria-label="运维"
              title="运维"
              onClick={navigateToOps}
              className="ws321-rail-btn"
            >
              <Server size={18} />
            </button>
          </nav>
          <span className="flex-1" />
          <button
            type="button"
            aria-label="设置"
            title="设置"
            onClick={openSettings}
            className="ws321-rail-btn"
          >
            <Settings size={18} />
          </button>
          {USE_MOCKS ? null : (
            <button
              type="button"
              aria-label="退出登录"
              title="退出登录"
              data-testid="logout-button"
              onClick={handleLogout}
              className="ws321-rail-btn ws321-rail-logout"
            >
              <LogOut size={18} />
            </button>
          )}
        </>
      ) : (
        <>
          <div className="ws321-nav-head">
            <div className="ws321-brand">
              <LarnessLogo className="size-6" />
              <span>Larness</span>
            </div>
            {mobile ? (
              <button
                type="button"
                aria-label="关闭导航"
                title="关闭导航"
                data-drawer-close
                onClick={() => onCloseMobile?.()}
                className="ws321-icon-btn"
              >
                <X size={18} />
              </button>
            ) : (
              <button
                type="button"
                aria-label="收起导航"
                title="收起导航"
                onClick={toggleSidebar}
                className="ws321-icon-btn"
              >
                <PanelLeft size={18} />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!workspaceReady}
            onClick={handleNewSession}
            className="ws321-new"
          >
            <Plus size={18} aria-hidden="true" />
            <span>新建对话</span>
          </button>

          <div className="ws321-search-row">
            <label htmlFor={`${fieldId}-search`} className="ws321-search">
              <Search size={16} aria-hidden="true" />
              <Input
                id={`${fieldId}-search`}
                variant="bare"
                appearance="v321"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索项目或会话"
                className="ws321-search-input"
                aria-label="搜索项目或会话"
              />
            </label>
          </div>

          <nav aria-label="主导航" className="ws321-nav-primary">
            <button
              type="button"
              onClick={focusPending}
              aria-label={`待处理${pendingCount > 0 ? `，${pendingCount} 项` : ""}`}
              className="ws321-row"
            >
              <Inbox size={18} aria-hidden="true" />
              <span>待处理</span>
              {pendingCount > 0 ? (
                <span className="ws321-count" aria-hidden="true">
                  {pendingCount}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={USE_MOCKS ? undefined : navigateToAutomation}
              disabled={USE_MOCKS}
              aria-label={jobsBadge > 0 ? `自动化，${jobsBadge} 个失败任务` : "自动化"}
              className="ws321-row"
            >
              <Workflow size={18} aria-hidden="true" />
              <span>自动化</span>
              {jobsBadge > 0 ? (
                <span className="ws321-error-meta" aria-hidden="true">
                  {jobsBadge} 项失败
                </span>
              ) : null}
            </button>
            <button type="button" onClick={navigateToOps} aria-label="运维" className="ws321-row">
              <Server size={18} aria-hidden="true" />
              <span>运维</span>
            </button>
          </nav>

          <div className="ws321-label-row">
            <span>项目</span>
            {!USE_MOCKS ? (
              <button
                type="button"
                disabled={!workspaceReady}
                onClick={() => setProjectDialogOpen(true)}
                aria-label="添加项目"
                title="添加项目"
                className="ws321-label-action"
              >
                <FolderPlus size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="ws321-scroll">
            {!workspaceReady ? (
              workspaceLoading ? (
                <div
                  role="status"
                  data-testid="sidebar-workspace-loading"
                  className="ws321-empty-card"
                >
                  正在加载项目与会话…
                </div>
              ) : showWorkspaceErrors ? (
                <div
                  role="alert"
                  data-testid="sidebar-workspace-error"
                  className="ws321-empty-card"
                >
                  项目与会话加载失败，请稍后重试。
                  <button
                    type="button"
                    aria-label="重试加载项目与会话"
                    onClick={() => void refetchWorkspace?.()}
                  >
                    重试加载
                  </button>
                </div>
              ) : null
            ) : (
              <>
                {showWorkspaceErrors && workspaceRefreshError ? (
                  <div
                    role="status"
                    data-testid="sidebar-refresh-error"
                    className="ws321-empty-card"
                  >
                    刷新失败，显示上次加载的数据。
                    <button type="button" onClick={() => void refetchWorkspace?.()}>
                      重试刷新
                    </button>
                  </div>
                ) : null}
                <div ref={listRef} data-project-list>
                  {visibleProjects.map((project) => {
                    const expanded = expandedProjects[project.id] ?? true;
                    const isDefault = project.kind === "default";
                    const runningTerminals = project.runningTerminals ?? 0;
                    const runningServices =
                      runningProcessCounts.get(isDefault ? null : project.id) ?? 0;
                    const regularIndex = isDefault
                      ? -1
                      : (regularProjectIndex.get(project.id) ?? -1);
                    const isDragging = dragState?.id === project.id && dragState.moved;
                    const navigationProjectId = isDefault ? null : project.id;
                    const hasDraft = !normalized && draftSession?.projectId === navigationProjectId;
                    const sessionLimit = PROJECT_SESSION_LIMIT - Number(hasDraft);
                    const canExpandSessions = !normalized && project.sessions.length > sessionLimit;
                    const visibleSessionLimit =
                      sessionLimit + (expandedSessionPages[project.id] ?? 0) * PROJECT_SESSION_PAGE;
                    const allSessionsShown = visibleSessionLimit >= project.sessions.length;
                    let visibleSessions = project.sessions;
                    if (canExpandSessions && !allSessionsShown) {
                      const preferred = new Set(
                        [...visibleSessions]
                          .sort((a, b) => sessionPriority(b) - sessionPriority(a))
                          .slice(0, visibleSessionLimit),
                      );
                      visibleSessions = visibleSessions.filter((session) => preferred.has(session));
                    }
                    return (
                      <div
                        key={project.id}
                        data-project-id={project.id}
                        className={cn("ws321-project-group", isDragging ? "is-dragging" : null)}
                      >
                        {showInsertion &&
                        dragState &&
                        !isDefault &&
                        dragState.targetIndex === regularIndex ? (
                          <div aria-hidden="true" className="ws321-insertion" />
                        ) : null}
                        <div
                          className="ws321-project-row"
                          data-project-drop-index={isDefault ? undefined : regularIndex}
                        >
                          <button
                            type="button"
                            aria-label={isDefault ? "默认工作区" : undefined}
                            aria-keyshortcuts={
                              canReorder && !isDefault ? "ArrowUp ArrowDown" : undefined
                            }
                            aria-pressed={isDefault ? defaultSelected : undefined}
                            title={
                              canReorder && !isDefault
                                ? "拖拽调整项目顺序；聚焦后可按上下方向键"
                                : undefined
                            }
                            onClick={() => {
                              if (suppressProjectClickRef.current) {
                                suppressProjectClickRef.current = false;
                                return;
                              }
                              toggleProject(project.id);
                            }}
                            onPointerDown={(event) => beginProjectDrag(event, project.id)}
                            onPointerMove={moveProjectDrag}
                            onPointerUp={endProjectDrag}
                            onPointerCancel={cancelProjectDrag}
                            onKeyDown={(event) => handleReorderKeyDown(event, project.id)}
                            onContextMenu={(event) =>
                              openContext(event, "project", project.id, project.name)
                            }
                            aria-expanded={expanded}
                            className={cn(
                              "ws321-project",
                              canReorder && !isDefault ? "is-draggable" : null,
                              dragState?.id === project.id ? "is-dragging" : null,
                            )}
                          >
                            <ChevronRight
                              size={14}
                              aria-hidden="true"
                              className={cn("ws321-project-chev", expanded && "is-open")}
                            />
                            {expanded ? (
                              <FolderOpen
                                size={16}
                                aria-hidden="true"
                                className="ws321-project-ic"
                              />
                            ) : (
                              <Folder size={16} aria-hidden="true" className="ws321-project-ic" />
                            )}
                            <span className="ws321-project-name">{project.name}</span>
                            {runningServices > 0 ? (
                              <span
                                className="ws321-project-indicator is-service"
                                title={`${runningServices} 个运行中的后台服务`}
                                aria-hidden="true"
                                data-testid="project-service-indicator"
                              >
                                <Server size={12} strokeWidth={2} />
                                <span>{runningServices}</span>
                              </span>
                            ) : null}
                            {runningTerminals > 0 ? (
                              <span
                                className="ws321-project-indicator is-terminal"
                                title={`${runningTerminals} 个运行中的终端`}
                                aria-hidden="true"
                                data-testid="project-terminal-indicator"
                              >
                                <SquareTerminal size={12} strokeWidth={2} />
                              </span>
                            ) : null}
                            {project.git ? (
                              <span
                                className="ws321-project-indicator"
                                title={project.branch ? `Git · ${project.branch}` : "Git 仓库"}
                                aria-hidden="true"
                                data-testid="project-git-indicator"
                              >
                                <GitBranch size={12} strokeWidth={2} />
                              </span>
                            ) : null}
                            {isDefault ? <span className="ws321-project-builtin">内置</span> : null}
                          </button>
                          {!USE_MOCKS ? (
                            <button
                              type="button"
                              aria-label={`在 ${project.name} 中新建会话`}
                              title="新建会话"
                              onClick={() => newProjectSession(project.id)}
                              className="ws321-project-add"
                            >
                              <Plus size={16} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>

                        {expanded ? (
                          <div className="ws321-sessions">
                            {hasDraft ? (
                              <SessionRow
                                title="新会话"
                                draft
                                active={draftSession?.id === sessionId}
                                running={false}
                                onClick={() => openDraft(navigationProjectId)}
                              />
                            ) : null}
                            {visibleSessions.length ? (
                              visibleSessions.map((session) => (
                                <SessionRow
                                  key={session.id}
                                  sessionId={session.id}
                                  title={session.title}
                                  active={session.id === sessionId}
                                  running={isRunning(session)}
                                  onClick={() => openSession(session.id, navigationProjectId)}
                                  onContextMenu={(event) =>
                                    openContext(event, "session", session.id, session.title)
                                  }
                                />
                              ))
                            ) : hasDraft ? null : (
                              <div className="ws321-empty-row">
                                <Inbox size={14} aria-hidden="true" />
                                <span>暂无会话</span>
                              </div>
                            )}
                            {canExpandSessions ? (
                              <button
                                type="button"
                                aria-expanded={allSessionsShown}
                                onClick={() =>
                                  setExpandedSessionPages((state) => ({
                                    ...state,
                                    [project.id]: allSessionsShown
                                      ? 0
                                      : (state[project.id] ?? 0) + 1,
                                  }))
                                }
                                className="ws321-more-row"
                              >
                                {allSessionsShown ? "收起" : "展开更多"}
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  {showInsertion &&
                  dragState &&
                  dragState.targetIndex === regularProjects.length ? (
                    <div className="relative h-0" aria-hidden="true">
                      <div className="ws321-insertion" />
                    </div>
                  ) : null}
                </div>

                {standaloneSessions.length > 0 ? (
                  <section aria-label="独立会话" className="ws321-standalone">
                    <div className="ws321-label-row">
                      <span>独立会话</span>
                      <span className="ws321-label-count" aria-hidden="true">
                        {standaloneSessions.length}
                      </span>
                    </div>
                    {standaloneSessions.map((session) => (
                      <SessionRow
                        key={`standalone_${session.id}`}
                        sessionId={session.id}
                        title={session.title}
                        active={session.id === sessionId}
                        running={isRunning(session)}
                        titleAttr={relativeTime(session.updatedAt)}
                        onClick={() => openSession(session.id, session.projectId)}
                        onContextMenu={(event) =>
                          openContext(event, "session", session.id, session.title)
                        }
                      />
                    ))}
                  </section>
                ) : null}

                {visibleProjects.length === 0 && standaloneSessions.length === 0 ? (
                  normalized ? (
                    <EmptyState
                      size="compact"
                      icon={<Search />}
                      title="没有匹配的项目或会话"
                      className="min-h-[160px] px-3 py-4"
                    />
                  ) : (
                    <EmptyState
                      size="compact"
                      icon={<FolderOpen />}
                      title="还没有登记项目"
                      action={
                        <Button
                          appearance="v321"
                          variant="secondary"
                          size="sm"
                          onClick={() => setProjectDialogOpen(true)}
                        >
                          添加项目目录
                        </Button>
                      }
                      className="min-h-[200px] px-3 py-4"
                    />
                  )
                ) : null}
              </>
            )}
          </div>

          <div className="ws321-nav-foot">
            <button
              type="button"
              aria-label="设置"
              onClick={openSettings}
              className="ws321-row ws321-settings-row"
            >
              <Settings size={18} aria-hidden="true" />
              <span>设置</span>
            </button>
            <div className="ws321-host-row">
              <div data-testid="server-host-avatar" className="ws321-host-avatar">
                {serverHost.initial}
              </div>
              <div className="ws321-host-info">
                <div
                  data-testid="server-host-name"
                  title={serverHost.rawHostname ?? undefined}
                  className="ws321-host-name truncate"
                >
                  {serverHost.name}
                </div>
                {serverHost.detail === null ? null : (
                  <div data-testid="server-host-platform" className="ws321-host-detail truncate">
                    {serverHost.detail}
                  </div>
                )}
              </div>
              {USE_MOCKS ? (
                <UserRound size={16} className="text-ds-ink-3" aria-hidden="true" />
              ) : (
                <button
                  type="button"
                  aria-label="退出登录"
                  title="退出登录"
                  data-testid="logout-button"
                  onClick={handleLogout}
                  className="ws321-icon-btn ws321-logout"
                >
                  <LogOut size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {context ? (
        <div
          role="menu"
          aria-label="会话或项目操作"
          onPointerDown={(event) => event.stopPropagation()}
          className="ws321-context-menu"
          style={{
            left: Math.min(context.x, window.innerWidth - 196),
            top: Math.min(context.y, window.innerHeight - 112),
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDialog({
                kind: context.kind === "project" ? "rename-project" : "rename-session",
                id: context.id,
                title: context.title,
              });
              setContext(null);
            }}
            className="ws321-context-item"
          >
            <Pencil size={16} aria-hidden="true" />
            {context.kind === "project" ? "重命名项目" : "重命名会话"}
          </button>
          {context.kind === "project" ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContext(null);
                navigateToSettings({
                  section: "memory",
                  scope: "project",
                  project: context.id,
                });
              }}
              className="ws321-context-item"
            >
              <Brain size={16} aria-hidden="true" />
              项目记忆…
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDialog({
                kind: context.kind === "project" ? "remove-project" : "archive-session",
                id: context.id,
                title: context.title,
              });
              setContext(null);
            }}
            className="ws321-context-item is-danger"
          >
            {context.kind === "project" ? (
              <Trash2 size={16} aria-hidden="true" />
            ) : (
              <Archive size={16} aria-hidden="true" />
            )}
            {context.kind === "project" ? "移除项目" : "归档会话"}
          </button>
        </div>
      ) : null}

      <ErrorMessage message={reorderError} onDismiss={() => setReorderError(null)} />

      <RenameSessionDialog
        session={dialog?.kind === "rename-session" ? { id: dialog.id, title: dialog.title } : null}
        open={dialog?.kind === "rename-session"}
        onClose={() => setDialog(null)}
      />
      <RenameProjectDialog
        project={dialog?.kind === "rename-project" ? { id: dialog.id, name: dialog.title } : null}
        open={dialog?.kind === "rename-project"}
        onClose={() => setDialog(null)}
      />
      <ConfirmActionDialog
        open={dialog?.kind === "archive-session"}
        title="归档会话"
        description={`“${dialog?.title ?? ""}”将从列表中隐藏，工作目录与源码不会被删除。`}
        confirmLabel="归档"
        onCancel={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== "archive-session") return;
          await archiveSession(dialog.id);
          await queryClient.invalidateQueries({ queryKey: ["workspace"] });
          if (dialog.id === sessionId) selectSession("", null);
          setDialog(null);
        }}
      />
      <ConfirmActionDialog
        open={dialog?.kind === "remove-project"}
        title="移除项目"
        description={`仅移除“${dialog?.title ?? ""}”的登记，不会删除本地源码；项目内会话会变成独立会话。`}
        confirmLabel="移除项目"
        onCancel={() => setDialog(null)}
        onConfirm={async () => {
          if (dialog?.kind !== "remove-project") return;
          await deleteProject(dialog.id);
          useNavigationStore.getState().discardDraft(dialog.id);
          await queryClient.invalidateQueries({ queryKey: ["workspace"] });
          if (dialog.id === projectId) selectSession("", null);
          setDialog(null);
        }}
      />

      <ProjectDialog open={projectDialogOpen} onOpenChange={setProjectDialogOpen} />
    </aside>
  );
}

function SessionRow({
  title,
  sessionId,
  active,
  running,
  draft = false,
  titleAttr,
  onClick,
  onContextMenu,
}: {
  title: string;
  sessionId?: string;
  active: boolean;
  running: boolean;
  draft?: boolean;
  titleAttr?: string;
  onClick: () => void;
  onContextMenu?: (event: React.MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      data-session-id={sessionId}
      onClick={onClick}
      onContextMenu={onContextMenu}
      aria-current={active ? "true" : undefined}
      aria-busy={running}
      data-active={active ? "true" : undefined}
      title={titleAttr}
      className={cn("ws321-session", active && "is-active")}
    >
      <span className="ws321-session-mark" aria-hidden="true">
        {running ? (
          <Loader2 size={16} className="animate-spin motion-reduce:animate-none" />
        ) : (
          <span className={cn("ws321-session-dot", active && "is-active")} />
        )}
      </span>
      <span className="ws321-session-title">{title}</span>
      {draft ? <span className="ws321-draft-badge">草稿</span> : null}
    </button>
  );
}

function ConfirmActionDialog({
  open,
  title,
  description,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setBusy(false);
      setError(null);
    }
  }, [open]);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);

    try {
      await onConfirm();
    } catch (submitError) {
      setError(operationError(submitError, "操作失败"));
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      open={open}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      danger
      pending={busy}
      error={error}
      onDismissError={() => setError(null)}
      onCancel={onCancel}
      onConfirm={() => void submit()}
    />
  );
}
