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
import { Menu, MoreHorizontal, PanelRight } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { ResourceDock } from "@/components/windows/ResourceDock";
import { operationError } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import { pendingApprovals } from "@/lib/pendingApprovals";
import { pendingInputRequests } from "@/lib/pendingInputRequests";
import { useSnapshot } from "@/lib/queries";
import { archiveSession } from "@/lib/workspaceApi";
import { unassignedWorkspaceLabel } from "@/lib/workspaceScope";
import { useAttachmentDropStore } from "@/stores/attachmentDropStore";
import { useLocalSessionsStore } from "@/stores/localSessionsStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { selectIsStreaming, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";
import { ConversationDropOverlay } from "./ConversationDropOverlay";
import { PendingApproval } from "./PendingApproval";
import { PendingQuestion } from "./PendingQuestion";
import { RenameSessionDialog } from "./RenameSessionDialog";
import { Timeline } from "./Timeline";
import { useConversationFileDrop } from "./useConversationFileDrop";
import { WelcomeBackdrop, WelcomeHeading, WelcomeSuggestions } from "./Welcome";

const EMPTY_TIMELINE_ITEMS: import("@larness/shared").TimelineItem[] = [];

export function ConversationWorkspace() {
  const { data } = useSnapshot();
  const { projectId, sessionId, resourceCollapsed, toggleResource, setMobileSidebar } =
    useNavigationStore();
  const extra = useLocalSessionsStore((state) => state.extra);
  const client = useQueryClient();
  const [renameOpen, setRenameOpen] = useState(false);
  const centered = useTimelineStore(
    (state) =>
      state.sessionId === sessionId &&
      !state.loading &&
      state.turn.phase === "idle" &&
      !state.items.length,
  );
  const timelineItems = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.items : EMPTY_TIMELINE_ITEMS,
  );
  const turnPhase = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.turn.phase : "idle",
  );
  const pendingCount =
    pendingApprovals(timelineItems).length + pendingInputRequests(timelineItems).length;
  const statusText =
    turnPhase === "waiting_input"
      ? "等待回答"
      : turnPhase === "waiting_approval"
        ? "等待批准"
        : turnPhase === "cancelling"
          ? "正在停止"
          : turnPhase !== "idle"
            ? "运行中"
            : "空闲";
  const statusLive =
    turnPhase !== "idle" && turnPhase !== "waiting_input" && turnPhase !== "waiting_approval";
  const composerRef = useRef<HTMLDivElement>(null);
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
  const project = data.projects.find((item) => item.id === projectId);
  const workspaceLabel = project?.name ?? unassignedWorkspaceLabel(sessionId, data.sessions);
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
      className="ws321-conv relative flex min-h-0 min-w-0 flex-1 flex-col"
      data-conversation-surface
      {...fileDrop.handlers}
    >
      <header className={cn("ws321-conv-head hidden md:flex", centered && "is-hidden")}>
        <div className="ws321-conv-head-inner">
          <div className="ws321-conv-title">
            <h1>{session?.title ?? "新会话"}</h1>
            <p className="ws321-conv-status">
              <span
                aria-hidden="true"
                className={cn(
                  "ws321-status-dot",
                  statusLive && "is-live",
                  turnPhase === "waiting_approval" && "is-warn",
                )}
              />
              <span>Larness · {statusText}</span>
            </p>
          </div>
          <div className="ws321-conv-actions">
            <IconButton
              label={resourceCollapsed ? "展开项目资源" : "折叠项目资源"}
              className="hidden xl:inline-flex"
              onClick={toggleResource}
            >
              <PanelRight size={16} />
            </IconButton>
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
            <h1>{centered ? "新对话" : (session?.title ?? "新对话")}</h1>
            {centered ? null : (
              <p className="ws321-mtopbar-status">
                <span
                  aria-hidden="true"
                  className={cn(
                    "ws321-status-dot",
                    statusLive && "is-live",
                    turnPhase === "waiting_approval" && "is-warn",
                  )}
                />
                <span>Larness · {statusText}</span>
              </p>
            )}
          </div>
          <div className="ws321-mtopbar-right">
            <div className="ws321-mtopbar-capsule">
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
            </div>
          </div>
        </div>
      </header>

      {centered ? null : <Timeline />}
      <RenameSessionDialog
        session={session ? { id: session.id, title: session.title } : null}
        onClose={() => setRenameOpen(false)}
        open={renameOpen}
      />
      <div
        data-testid="composer-dock"
        data-placement={centered ? "center" : "bottom"}
        className={cn(
          "ws321-dock relative",
          centered
            ? "is-centered flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            : "shrink-0 pb-3 pt-1",
        )}
      >
        {centered ? <WelcomeBackdrop /> : null}
        <div
          className={cn(
            "relative mx-auto flex w-full max-w-[760px] flex-col",
            centered && "my-auto shrink-0",
          )}
        >
          {centered ? <WelcomeHeading workspaceLabel={workspaceLabel} /> : null}
          {centered ? null : <ResourceDock />}
          <div data-testid="pending-zone" tabIndex={-1} className="ws321-pending-zone">
            <PendingApproval />
            <PendingQuestion />
          </div>
          <div ref={composerRef} data-composer-motion className="relative z-10 min-w-0">
            <Composer centered={centered} onSubmit={captureComposerPosition} />
          </div>
          {centered ? (
            <>
              <WelcomeSuggestions />
              <div className="mt-5">
                <ResourceDock />
              </div>
            </>
          ) : null}
        </div>
      </div>
      {fileDrop.active ? <ConversationDropOverlay /> : null}
    </main>
  );
}
