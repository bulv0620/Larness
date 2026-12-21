import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@larness/ui";
import { Check, ChevronDown, Folder } from "lucide-react";
import { useSnapshot } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";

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
  const workspaceStatus = snapshot.status ?? "ready";
  const workspaceReady = workspaceStatus === "ready";
  const workspaceLoading = workspaceStatus === "loading";
  const workspaceError = workspaceStatus === "error";
  const projectId = useNavigationStore((state) => state.projectId);
  const startDraft = useNavigationStore((state) => state.startDraft);
  const focusComposer = useNavigationStore((state) => state.focusComposer);
  const projects = data.projects;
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

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={blocked}
          aria-label={`目标项目：${label}`}
          aria-haspopup="menu"
          title={workspaceError ? "项目列表加载失败，请先重试加载。" : undefined}
          className={cn(variant === "chip" ? "ws321-project-chip" : "ws321-comp-btn", className)}
        >
          <Folder size={16} aria-hidden="true" />
          <span className="ws321-project-chip-label">{label}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        appearance="v321"
        align="start"
        className="w-[min(260px,calc(100vw-32px))]"
      >
        <DropdownMenuLabel>目标项目</DropdownMenuLabel>
        {!current && projectId !== null ? (
          <DropdownMenuItem disabled>当前目标不可用</DropdownMenuItem>
        ) : null}
        {projects.length === 0 ? <DropdownMenuItem disabled>暂无可用项目</DropdownMenuItem> : null}
        {projects.map((project) => {
          const targetId = project.kind === "default" ? null : project.id;
          const selected = targetId === projectId;
          return (
            <DropdownMenuItem
              key={project.id}
              leading={<Folder size={15} aria-hidden="true" className="text-ds-ink-2" />}
              onSelect={() => {
                if (selected) {
                  focusComposer();
                  return;
                }
                startDraft(targetId);
                focusComposer();
              }}
            >
              <span className="min-w-0 flex-1 truncate">{project.name}</span>
              {selected ? (
                <Check size={14} aria-hidden="true" className="shrink-0 text-ds-accent" />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
