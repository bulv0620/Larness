import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
} from "@larness/ui";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Maximize2,
  Menu,
  Minimize2,
  MoreHorizontal,
  PanelRight,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ResourceWorkspaceLayout } from "@/components/resource/ResourceWorkspace";
import { operationError } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import { pendingApprovals } from "@/lib/pendingApprovals";
import { pendingInputRequests } from "@/lib/pendingInputRequests";
import { useSessionDetail, useSnapshot } from "@/lib/queries";
import { sendTargetIssue, workspaceTrustFromSnapshot } from "@/lib/sendTarget";
import { archiveSession } from "@/lib/workspaceApi";
import { useAttachmentDropStore } from "@/stores/attachmentDropStore";
import { useLocalSessionsStore } from "@/stores/localSessionsStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { useResourceLayoutStore } from "@/stores/resourceLayoutStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
import { selectIsStreaming, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";
import { ConversationDropOverlay } from "./ConversationDropOverlay";
import { conversationDurationLabel, conversationStatus } from "./conversationStatus";
import { ProjectControl } from "./ProjectControl";
import { RenameSessionDialog } from "./RenameSessionDialog";
import { Timeline } from "./Timeline";
import { useConversationFileDrop } from "./useConversationFileDrop";

const EMPTY_TIMELINE_ITEMS: import("@larness/shared").TimelineItem[] = [];

export function ConversationWorkspace({
  resourceLayout = "split",
}: {
  resourceLayout?: ResourceWorkspaceLayout;
}) {
  const snapshot = useSnapshot();
  const { data } = snapshot;
  const workspaceStatus = snapshot.status ?? "ready";
  const workspaceReady = workspaceStatus === "ready";
  const workspaceLoading = workspaceStatus === "loading";
  const workspaceError = workspaceStatus === "error";
  const workspaceRefreshError = workspaceReady && snapshot.isRefetchError === true;
  const refetchWorkspace = snapshot.refetch;
  const { sessionId, projectId, setMobileSidebar, draftSession } = useNavigationStore();
  const workspaceCollapsed = useResourceLayoutStore((state) => state.workspaceCollapsed);
  const workspaceExpanded = useResourceLayoutStore((state) => state.workspaceExpanded);
  const toggleWorkspaceCollapsed = useResourceLayoutStore(
    (state) => state.toggleWorkspaceCollapsed,
  );
  const setWorkspaceExpanded = useResourceLayoutStore((state) => state.setWorkspaceExpanded);
  const narrowView = useResourceWorkspaceStore((state) => state.narrowView);
  const setNarrowView = useResourceWorkspaceStore((state) => state.setNarrowView);
  const openMobileWorkspace = useResourceWorkspaceStore((state) => state.openMobileWorkspace);
  const centeredWorkspaceOpen = useResourceWorkspaceStore((state) => state.centeredWorkspaceOpen);
  const toggleCenteredWorkspaceOpen = useResourceWorkspaceStore(
    (state) => state.toggleCenteredWorkspaceOpen,
  );
  const extra = useLocalSessionsStore((state) => state.extra);
  const client = useQueryClient();
  const [renameOpen, setRenameOpen] = useState(false);
  const emptyTimeline = useTimelineStore(
    (state) =>
      state.sessionId === sessionId &&
      !state.loading &&
      state.turn.phase === "idle" &&
      !state.items.length,
  );
  const draftLike =
    sessionId.startsWith("draft_") ||
    sessionId.startsWith("ses_local_") ||
    draftSession?.id === sessionId;
  const sessionDetail = useSessionDetail(draftLike ? null : sessionId || null);
  const centered = emptyTimeline && draftLike;
  const singlePage = resourceLayout === "narrow" || resourceLayout === "compact";
  const desktopResourceHidden = singlePage
    ? narrowView !== "workspace"
    : centered && resourceLayout !== "mobile"
      ? !centeredWorkspaceOpen
      : workspaceCollapsed;
  const resourceToggleLabel = desktopResourceHidden ? "展开项目资源" : "折叠项目资源";
  const onResourceToggle = () => {
    if (singlePage) {
      setNarrowView(narrowView === "workspace" ? "conversation" : "workspace");
      return;
    }
    if (centered && resourceLayout !== "mobile") {
      if (!centeredWorkspaceOpen && workspaceCollapsed) toggleWorkspaceCollapsed();
      toggleCenteredWorkspaceOpen();
      return;
    }
    toggleWorkspaceCollapsed();
  };
  const timelineItems = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.items : EMPTY_TIMELINE_ITEMS,
  );
  const turnPhase = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.turn.phase : "idle",
  );
  const connection = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.connection : "connected",
  );
  const loading = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.loading : false,
  );
  const loadError = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.loadError : null,
  );
  const timelineSessionId = useTimelineStore((state) => state.sessionId);
  const sendBlockedReason = sendTargetIssue({
    mock: USE_MOCKS,
    sessionId,
    timelineSessionId,
    timelineLoading: loading,
    timelineLoadError: loadError,
    projectId: draftSession?.id === sessionId ? draftSession.projectId : projectId,
    workspace: workspaceTrustFromSnapshot(snapshot),
  });
  const retryConnection = useTimelineStore((state) => state.retryConnection);
  const pendingCount =
    pendingApprovals(timelineItems).length + pendingInputRequests(timelineItems).length;
  const status = conversationStatus(timelineItems, turnPhase, connection, {
    loading,
    error: loadError,
  });
  const durationLabel = conversationDurationLabel(timelineItems);
  const statusText = `${status.text}${durationLabel ? ` · ${durationLabel}` : ""}`;
  const reconnecting = connection !== "connected";
  const reconnectText =
    connection === "connecting" || connection === "awaiting_subscribe"
      ? "正在连接实时通道…"
      : connection === "sync_failed"
        ? "同步失败，请重试。"
        : "连接已断开，正在同步最新进度…";
  const composerRef = useRef<HTMLDivElement>(null);
  const restoreFocusAfterReconnect = useRef(false);
  const wasReconnecting = useRef(reconnecting);
  const departure = useRef<{ sessionId: string; top: number } | null>(null);
  const movement = useRef<Animation | null>(null);
  const isStreaming = useTimelineStore(selectIsStreaming);
  const fileDrop = useConversationFileDrop({
    enabled: Boolean(sessionId) && !isStreaming,
    onFiles: (files) => useAttachmentDropStore.getState().enqueue(files),
  });

  const captureComposerPosition = () => {
    if (
      centered &&
      composerRef.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      departure.current = { sessionId, top: composerRef.current.getBoundingClientRect().top };
    }
  };

  useEffect(() => {
    if (wasReconnecting.current && !reconnecting && restoreFocusAfterReconnect.current) {
      restoreFocusAfterReconnect.current = false;
      const active = document.activeElement;
      if (active === null || active === document.body) {
        const pendingControl = document.querySelector<HTMLElement>(
          '[data-testid="pending-zone"] [data-pending-primary]',
        );
        if (
          pendingControl !== null &&
          !(pendingControl instanceof HTMLButtonElement && pendingControl.disabled)
        ) {
          pendingControl.focus({ preventScroll: true });
        } else {
          useNavigationStore.getState().focusComposer();
        }
      }
    }
    wasReconnecting.current = reconnecting;
  }, [reconnecting]);

  useLayoutEffect(() => {
    if (centered) {
      movement.current?.cancel();
      return;
    }
    const origin = departure.current;
    departure.current = null;
    const composer = composerRef.current;
    if (origin?.sessionId !== sessionId || !composer || typeof composer.animate !== "function")
      return;
    const offset = origin.top - composer.getBoundingClientRect().top;
    if (offset) {
      movement.current = composer.animate(
        [{ transform: `translateY(${offset}px)` }, { transform: "translateY(0)" }],
        { duration: 290, easing: "cubic-bezier(.22,.75,.25,1)" },
      );
    }
  }, [centered, sessionId]);
  const session = [...(USE_MOCKS ? extra : []), ...data.sessions].find(
    (item) => item.id === sessionId,
  );
  const resolvedTitle =
    session?.title ?? (sessionDetail?.id === sessionId ? sessionDetail.title : null);
  const fallbackTitle =
    draftLike || !sessionId
      ? "新会话"
      : workspaceLoading
        ? "正在加载会话…"
        : workspaceError
          ? "会话信息加载失败"
          : "会话不可用";
  const headerTitle = resolvedTitle ?? fallbackTitle;
  const archive = async () => {
    if (!session || USE_MOCKS) return;
    try {
      await archiveSession(session.id);
      await client.invalidateQueries({ queryKey: ["workspace"] });
    } catch (error) {
      window.dispatchEvent(
        new CustomEvent("larness:workspace-error", {
          detail: operationError(error, "归档会话失败"),
        }),
      );
    }
  };
  const hasSessionActions = workspaceReady && session !== undefined;
  const renderSessionMenu = () => (
    <>
      <DropdownMenuItem disabled={!session} onSelect={() => setRenameOpen(true)}>
        重命名会话
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={!session || USE_MOCKS}
        onSelect={() => void archive()}
        className="text-ds-danger focus:text-ds-danger"
      >
        归档会话
      </DropdownMenuItem>
    </>
  );

  return (
    <main
      className={cn(
        "ws321-conv relative flex min-h-0 min-w-0 flex-1 flex-col",
        reconnecting && "has-reconnect",
      )}
      data-conversation-surface
      data-timeline-connection={centered ? "idle" : connection}
      {...fileDrop.handlers}
    >
      <header className={cn("ws321-conv-head hidden md:flex", centered && "is-hidden")}>
        <div className="ws321-conv-head-inner">
          <div className="ws321-conv-title">
            <h1>{headerTitle}</h1>
            <p className="ws321-conv-status">
              <span aria-hidden="true" className="ws321-status-dot" data-tone={status.tone} />
              <span>Larness · {statusText}</span>
            </p>
          </div>
          <div className="ws321-conv-actions">
            {centered ? null : (
              <IconButton
                label={resourceToggleLabel}
                className="hidden md:inline-flex"
                onClick={onResourceToggle}
              >
                <PanelRight size={16} />
              </IconButton>
            )}
            {centered || singlePage ? null : (
              <IconButton
                label={workspaceExpanded ? "返回分栏" : "工作空间全宽"}
                className="hidden md:inline-flex"
                onClick={() => setWorkspaceExpanded(!workspaceExpanded)}
              >
                {workspaceExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </IconButton>
            )}
            {hasSessionActions ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <IconButton label="会话操作">
                    <MoreHorizontal size={16} />
                  </IconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-[190px]">
                  {renderSessionMenu()}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
      </header>

      <header className={cn("ws321-mtopbar md:hidden", centered && "is-centered")}>
        <div className="ws321-mtopbar-inner">
          <div className="ws321-mtopbar-left">
            <button
              type="button"
              aria-label="打开导航"
              className="ws321-menu-btn"
              onClick={() => setMobileSidebar(true)}
            >
              <Menu size={20} aria-hidden="true" />
              {pendingCount > 0 ? (
                <span className="ws321-menu-badge" aria-hidden="true">
                  {pendingCount}
                </span>
              ) : null}
            </button>
          </div>
          <div className="ws321-mtopbar-title">
            <h1>{centered ? "新对话" : headerTitle}</h1>
            {centered ? null : (
              <p className="ws321-mtopbar-status">
                <span aria-hidden="true" className="ws321-status-dot" data-tone={status.tone} />
                <span>Larness · {statusText}</span>
              </p>
            )}
          </div>
          <div className="ws321-mtopbar-right">
            <div className={cn("ws321-mtopbar-capsule", !hasSessionActions && "is-placeholder")}>
              <IconButton label="工作空间" onClick={() => openMobileWorkspace()}>
                <PanelRight size={18} />
              </IconButton>
              {hasSessionActions ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <IconButton label="会话操作">
                      <MoreHorizontal size={18} />
                    </IconButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[190px]">
                    {renderSessionMenu()}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {reconnecting ? (
        <div
          className="ws321-reconnect-banner"
          role="status"
          data-testid="reconnect-banner"
          data-connection={connection}
        >
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{reconnectText}</span>
          <button
            type="button"
            onClick={(event) => {
              const active = document.activeElement;
              restoreFocusAfterReconnect.current =
                active === null || active === document.body || active === event.currentTarget;
              retryConnection();
            }}
          >
            重试
          </button>
        </div>
      ) : null}
      {workspaceError ? (
        <section role="alert" data-testid="workspace-load-error" className="ws321-workspace-error">
          <span>项目与会话加载失败，请稍后重试。</span>
          <button type="button" onClick={() => void refetchWorkspace?.()}>
            重试加载
          </button>
        </section>
      ) : workspaceRefreshError ? (
        <section
          role="status"
          data-testid="workspace-refresh-error"
          className="ws321-workspace-error is-warning"
        >
          <span>工作区刷新失败，正在显示上次加载的数据。</span>
          <button type="button" onClick={() => void refetchWorkspace?.()}>
            重试刷新
          </button>
        </section>
      ) : null}
      {centered ? (
        <div className="ws321-conv-float-actions hidden md:flex">
          <IconButton
            label={resourceToggleLabel}
            className="hidden md:inline-flex"
            onClick={onResourceToggle}
          >
            <PanelRight size={16} />
          </IconButton>
        </div>
      ) : null}
      {centered ? null : <Timeline sendBlockedReason={sendBlockedReason} />}
      <RenameSessionDialog
        session={session ? { id: session.id, title: session.title } : null}
        onClose={() => setRenameOpen(false)}
        open={renameOpen}
      />
      <div
        data-testid="composer-dock"
        data-placement={centered ? "center" : "bottom"}
        className={cn("ws321-dock relative", centered ? "is-centered" : "is-bottom")}
      >
        <div className={centered ? "ws321-newchat" : "ws321-dock-inner"}>
          {centered ? (
            <div className="ws321-newchat-head">
              <h1 className="ws321-newchat-title">今天想做什么？</h1>
              <ProjectControl variant="chip" className="ws321-newchat-project" />
            </div>
          ) : null}
          <div ref={composerRef} data-composer-motion className="relative z-10 min-w-0">
            <Composer centered={centered} onSubmit={captureComposerPosition} />
          </div>
        </div>
      </div>
      {fileDrop.active ? <ConversationDropOverlay /> : null}
    </main>
  );
}
