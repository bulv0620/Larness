import type { GatewaySnapshot } from "@larness/shared";
import {
  BottomSheet,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  SelectorOption,
} from "@larness/ui";
import { Check, ChevronDown, Folder } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useSnapshot } from "@/lib/queries";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useNavigationStore } from "@/stores/navigationStore";

type SnapshotProject = GatewaySnapshot["projects"][number];
type SnapshotSessions = GatewaySnapshot["sessions"];

function sessionCountFor(
  project: SnapshotProject,
  sessions: SnapshotSessions | undefined,
): number | undefined {
  if (!sessions) return undefined;
  return sessions.filter((session) => {
    const kind = session.workspaceKind ?? (session.projectId ? "project" : "session");
    return project.kind === "default" ? kind === "default" : session.projectId === project.id;
  }).length;
}

/**
 * Target project selector for a new-session draft. It reuses the existing
 * per-project draft buckets (`startDraft`) and never creates a session.
 */
export function ProjectControl({
  variant = "composer",
  className,
}: {
  variant?: "composer" | "chip";
  className?: string;
}) {
  const snapshot = useSnapshot();
  const { data } = snapshot;
  const mobile = useMediaQuery("(max-width: 899px)");
  const workspaceStatus = snapshot.status ?? "ready";
  const workspaceReady = workspaceStatus === "ready";
  const workspaceLoading = workspaceStatus === "loading";
  const workspaceError = workspaceStatus === "error";
  const projectId = useNavigationStore((state) => state.projectId);
  const startDraft = useNavigationStore((state) => state.startDraft);
  const focusComposer = useNavigationStore((state) => state.focusComposer);
  const projects = data.projects;
  const sessions = Array.isArray(data.sessions) ? data.sessions : undefined;
  const current =
    projects.find((project) =>
      projectId === null ? project.kind === "default" : project.id === projectId,
    ) ?? null;
  const label =
    projectId === null
      ? "默认工作区"
      : workspaceLoading
        ? "正在加载项目…"
        : workspaceError
          ? "项目加载失败"
          : (current?.name ?? "项目不可用");
  const blocked = !workspaceReady;
  const [open, setOpen] = useState(false);
  const pendingFocus = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedOptionRef = useRef<HTMLButtonElement | null>(null);
  const summaryIdBase = useId();

  useEffect(() => {
    if (open || !pendingFocus.current) return;
    pendingFocus.current = false;
    const frame = requestAnimationFrame(() => {
      if (triggerRef.current?.isConnected) triggerRef.current.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (blocked && open) setOpen(false);
  }, [blocked, open]);

  const chooseProject = (project: SnapshotProject) => {
    const targetId = project.kind === "default" ? null : project.id;
    const selected = targetId === projectId;
    pendingFocus.current = false;
    setOpen(false);
    if (selected) {
      focusComposer();
      return;
    }
    startDraft(targetId);
    focusComposer();
  };

  const triggerClasses = cn(
    variant === "chip" ? "ws321-project-chip" : "ws321-comp-btn",
    className,
  );
  const triggerContent = (
    <>
      <Folder size={16} aria-hidden="true" />
      <span className="ws321-project-chip-label">{label}</span>
      <ChevronDown size={14} aria-hidden="true" />
    </>
  );

  if (mobile) {
    return (
      <>
        <button
          ref={triggerRef}
          type="button"
          disabled={blocked}
          aria-label={`目标项目：${label}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          title={workspaceError ? "项目列表加载失败，请先重试加载。" : undefined}
          onClick={() => {
            if (blocked) return;
            setOpen(true);
          }}
          className={triggerClasses}
        >
          {triggerContent}
        </button>
        <BottomSheet
          open={open}
          onOpenChange={(next) => {
            if (!next) pendingFocus.current = true;
            setOpen(next);
          }}
          title="目标项目"
          closeLabel="关闭"
          initialFocusRef={selectedOptionRef}
        >
          <div role="menu" aria-label="目标项目" className="-mx-1 mb-1 flex flex-col gap-0.5">
            <span className="sr-only">目标项目</span>
            {!current && projectId !== null ? (
              <SelectorOption
                variant="sheet"
                role="menuitem"
                disabled
                leading={<Folder size={16} aria-hidden="true" />}
                title="当前目标不可用"
              />
            ) : null}
            {projects.length === 0 ? (
              <SelectorOption
                variant="sheet"
                role="menuitem"
                disabled
                leading={<Folder size={16} aria-hidden="true" />}
                title="暂无可用项目"
              />
            ) : null}
            {projects.map((project) => {
              const targetId = project.kind === "default" ? null : project.id;
              const selected = targetId === projectId;
              const count = sessionCountFor(project, sessions);
              const summary = count === undefined ? undefined : `${count} 个会话`;
              const summaryId = `${summaryIdBase}-${project.id}`;
              return (
                <SelectorOption
                  key={project.id}
                  ref={selected ? selectedOptionRef : undefined}
                  variant="sheet"
                  role="menuitem"
                  aria-label={project.name}
                  aria-describedby={summary ? summaryId : undefined}
                  aria-current={selected ? "true" : undefined}
                  selected={selected}
                  leading={<Folder size={16} aria-hidden="true" />}
                  title={project.name}
                  description={summary ? <span id={summaryId}>{summary}</span> : undefined}
                  trailing={
                    selected ? (
                      <Check size={16} aria-hidden="true" className="text-ds-accent" />
                    ) : undefined
                  }
                  onClick={() => chooseProject(project)}
                />
              );
            })}
          </div>
        </BottomSheet>
      </>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          disabled={blocked}
          aria-label={`目标项目：${label}`}
          aria-haspopup="menu"
          title={workspaceError ? "项目列表加载失败，请先重试加载。" : undefined}
          className={triggerClasses}
        >
          {triggerContent}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        appearance="v321"
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={8}
        className="w-[224px] p-1"
      >
        <DropdownMenuLabel className="pb-1 pt-2 text-[12px] leading-[17px]">
          目标项目
        </DropdownMenuLabel>
        {!current && projectId !== null ? (
          <DropdownMenuItem disabled className="min-h-[36px] rounded-[13px] px-2">
            当前目标不可用
          </DropdownMenuItem>
        ) : null}
        {projects.length === 0 ? (
          <DropdownMenuItem disabled className="min-h-[36px] rounded-[13px] px-2">
            暂无可用项目
          </DropdownMenuItem>
        ) : null}
        <div className="flex flex-col gap-0.5">
          {projects.map((project) => {
            const targetId = project.kind === "default" ? null : project.id;
            const selected = targetId === projectId;
            const count = sessionCountFor(project, sessions);
            const summary = count === undefined ? undefined : `${count} 个会话`;
            const summaryId = `${summaryIdBase}-${project.id}`;
            return (
              <DropdownMenuItem
                key={project.id}
                data-selected={selected ? "true" : undefined}
                aria-label={project.name}
                aria-describedby={summary ? summaryId : undefined}
                aria-current={selected ? "true" : undefined}
                leading={
                  <span
                    className={cn(
                      "inline-flex w-[22px] shrink-0 justify-center [&>svg]:size-4",
                      selected ? "text-ds-brand" : "text-ds-ink-2",
                    )}
                  >
                    <Folder size={16} aria-hidden="true" />
                  </span>
                }
                className={cn(
                  "min-h-[36px] gap-[11px] rounded-[13px] px-2 py-1 text-[14px] leading-[20px]",
                  selected && "bg-ds-selected data-[highlighted]:bg-ds-selected",
                )}
                onSelect={() => chooseProject(project)}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={cn(
                      "min-w-0 ds-wrap-anywhere text-[14px] leading-[20px] font-[450]",
                      selected && "font-[550]",
                    )}
                  >
                    {project.name}
                  </span>
                  {summary ? (
                    <span
                      id={summaryId}
                      className="min-w-0 ds-wrap-anywhere text-[12px] leading-[18px] font-normal text-ds-ink-2"
                    >
                      {summary}
                    </span>
                  ) : null}
                </span>
                {selected ? (
                  <Check size={16} aria-hidden="true" className="shrink-0 text-ds-accent" />
                ) : null}
              </DropdownMenuItem>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
