import type { ApprovalItem } from "@larness/shared";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  IconButton,
} from "@larness/ui";
import { Bell, Monitor, Moon, PanelLeft, Settings, Sun } from "lucide-react";
import { useTheme } from "@/app/ThemeProvider";
import { StatusDot } from "@/components/common/StatusDot";
import { HostMetricsIndicator } from "@/components/layout/HostMetricsIndicator";
import { pendingInputRequests } from "@/lib/pendingInputRequests";
import { useSnapshot } from "@/lib/queries";
import { useHostMetrics } from "@/lib/useHostMetrics";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { unassignedWorkspaceLabel } from "@/lib/workspaceScope";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { useNavigationStore } from "@/stores/navigationStore";
import { selectIsStreaming, useTimelineStore } from "@/stores/timelineStore";

export function TopBar({ version }: { version?: string }) {
  const nav = useAppNavigation();
  const { data } = useSnapshot();
  const { theme, resolved, setTheme } = useTheme();
  const { projectId, sessionId, toggleSidebar, setMobileSidebar } = useNavigationStore();
  const mobile = useMediaQuery("(max-width: 767px)");
  const timelineItems = useTimelineStore((state) => state.items);
  const pendingApprovals = timelineItems.filter(
    (item): item is ApprovalItem => item.kind === "approval" && item.status === "pending",
  );
  const pendingQuestions = pendingInputRequests(timelineItems);
  const isStreaming = useTimelineStore(selectIsStreaming);
  const metrics = useHostMetrics(data.host);
  const project = data.projects.find((item) => item.id === projectId) ?? null;
  const ThemeIcon = theme === "system" ? Monitor : resolved === "dark" ? Moon : Sun;
  const versionLabel =
    typeof version === "string" &&
    version !== "0.0.0" &&
    /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version)
      ? `v${version}`
      : "版本未知";

  return (
    <header className="relative z-50 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface/70 px-2.5 backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-gradient-to-br from-[#3d9bff] to-[#0066d6] text-[11px] font-bold text-white shadow-sm">
          L
        </div>
        <span className="shrink-0 text-[12.5px] font-semibold tracking-[-.01em]">Larness</span>
        <span className="shrink-0 rounded-full border border-line bg-surface-2 px-1.5 py-[1px] font-mono text-[9px] text-ink-3">
          {versionLabel}
        </span>
      </div>

      <IconButton
        label={mobile ? "打开导航" : "切换侧栏"}
        onClick={() => (mobile ? setMobileSidebar(true) : toggleSidebar())}
      >
        <PanelLeft size={15} />
      </IconButton>

      <span className="mx-0.5 h-3.5 w-px shrink-0 bg-line" />

      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-[12.5px] font-semibold tracking-[-.01em]">
          {project?.name ?? unassignedWorkspaceLabel(sessionId, data.sessions)}
        </span>
        <span className="text-ink-3">/</span>
        <span className="flex items-center gap-1.5">
          <StatusDot tone={isStreaming ? "running" : "idle"} pulse={isStreaming} />
          <span className="text-[11px] text-ink-2">{isStreaming ? "Agent 运行中" : "空闲"}</span>
        </span>
        {project?.branch ? (
          <span className="ml-1 hidden items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-[2px] font-mono text-[10px] text-ink-2 md:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-accent/70" />
            {project.branch}
          </span>
        ) : null}
      </div>

      <div className="ml-auto flex items-center gap-1">
        <HostMetricsIndicator metrics={metrics} />

        <IconButton label="设置" onClick={() => nav.navigateSettings({})}>
          <Settings size={15} />
        </IconButton>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label="外观与主题">
              <ThemeIcon size={15} />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>外观</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={theme}
              onValueChange={(value) => setTheme(value as "light" | "dark" | "system")}
            >
              <DropdownMenuRadioItem value="light">
                <Sun size={13} /> 浅色
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">
                <Moon size={13} /> 深色
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">
                <Monitor size={13} /> 跟随系统
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label="通知" className="relative">
              <Bell size={15} />
              {pendingApprovals.length > 0 || pendingQuestions.length > 0 ? (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-danger ring-2 ring-surface" />
              ) : null}
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[280px]">
            <DropdownMenuLabel>通知</DropdownMenuLabel>
            {pendingApprovals.length > 0 || pendingQuestions.length > 0 ? (
              <>
                {pendingApprovals.map((approval) => (
                  <DropdownMenuItem key={approval.id} className="items-start gap-2 py-2">
                    <StatusDot tone="waiting" className="mt-1" />
                    <span>
                      <span className="block text-[12px] font-medium text-ink">
                        {approval.serviceName
                          ? `${approval.serviceName} 部署待批准`
                          : approval.toolName
                            ? `${approval.toolName} 待批准`
                            : "操作待批准"}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-ink-3">
                        {approval.summary ?? "等待你的批准。"}
                      </span>
                    </span>
                  </DropdownMenuItem>
                ))}
                {pendingQuestions.map((question) => (
                  <DropdownMenuItem key={question.id} className="items-start gap-2 py-2">
                    <StatusDot tone="waiting" className="mt-1" />
                    <span>
                      <span className="block text-[12px] font-medium text-ink">
                        Agent 在等待你的回答
                      </span>
                      <span className="mt-0.5 block text-[11px] text-ink-3">
                        {question.questions[0]?.header ?? "需要你的选择"}
                      </span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </>
            ) : (
              <DropdownMenuItem disabled>暂无新通知</DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
