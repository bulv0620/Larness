import type { ServiceOpsServiceDto } from "@larness/shared";
import { CompactNavigation, EmptyState, Switch } from "@larness/ui";
import { useQuery } from "@tanstack/react-query";
import { Terminal } from "lucide-react";
import { useEffect } from "react";
import {
  ManagementErrorBlock,
  ManagementLogSurface,
} from "@/features/management/ManagementPrimitives";
import { readFormalLogs, serviceOpsLogsKey } from "./api";
import type { OpsNotify } from "./OpsPage";

function scrollLogToBottom(): void {
  const surface = document.getElementById("ops-log-full");
  if (surface) surface.scrollTop = surface.scrollHeight;
}

export function OpsLogs({
  service,
  follow,
  onFollowChange,
  notify,
  onBack,
}: {
  service: ServiceOpsServiceDto;
  follow: boolean;
  onFollowChange: (follow: boolean) => void;
  notify: OpsNotify;
  onBack: () => void;
}) {
  const logs = useQuery({
    queryKey: serviceOpsLogsKey(service.targetId),
    queryFn: () => readFormalLogs(service.targetId),
    staleTime: 0,
    retry: false,
    refetchInterval: follow ? 3_000 : false,
  });

  useEffect(() => {
    if (!follow || logs.data === undefined) return;
    scrollLogToBottom();
  }, [follow, logs.data]);

  const toggleFollow = (next: boolean) => {
    onFollowChange(next);
    if (next) void logs.refetch();
  };

  const logsText = logs.data?.text ?? "";
  const hasError = logs.isError && logs.data === undefined;
  const backToLatest = () => {
    scrollLogToBottom();
    notify({ tone: "info", message: "已回到最新日志" });
  };

  return (
    <div
      data-testid="ops-logs-page"
      className="mx-auto flex min-h-0 w-full max-w-[760px] min-w-0 flex-1 flex-col"
    >
      <CompactNavigation
        title="日志"
        back={{ label: "详情", onClick: onBack }}
        className="mb-2 min-[900px]:mb-1"
      />

      <div className="mb-2 mt-1 flex items-center justify-between gap-3 px-1">
        <strong className="min-w-0 truncate font-ds text-[16px] leading-[22px] font-medium text-ds-ink min-[900px]:text-[14px] min-[900px]:leading-[20px]">
          {service.name}
        </strong>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="font-ds ds-type-caption text-ds-ink-2">
            {follow ? "跟随中" : "已暂停"}
          </span>
          <Switch
            size="sm"
            checked={follow}
            aria-label="跟随最新日志"
            onCheckedChange={toggleFollow}
          />
        </div>
      </div>

      {hasError ? (
        <div className="mb-2">
          <div role="alert">
            <ManagementErrorBlock
              title="日志读取失败，请刷新重试。"
              onRetry={() => void logs.refetch()}
            />
          </div>
        </div>
      ) : null}

      <ManagementLogSurface
        id="ops-log-full"
        label="应用日志"
        full
        tabIndex={0}
        className="mt-2 min-h-0 flex-1 max-h-none"
      >
        {logs.isPending ? (
          <span>正在读取日志…</span>
        ) : hasError ? (
          <span>日志暂不可用</span>
        ) : logsText ? (
          logsText
        ) : (
          <EmptyState
            tone="inverse"
            icon={<Terminal />}
            title="暂无日志"
            className="min-h-[180px] py-6"
          />
        )}
      </ManagementLogSurface>

      {logs.data?.truncated ? (
        <p className="mt-1.5 px-1 font-ds text-[12px] leading-[18px] text-ds-ink-2">
          仅显示最近日志。
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-2 px-1 font-ds text-[12.5px] leading-[18px] text-ds-ink-2 min-[900px]:text-[12px]">
        <span>{follow ? "自动跟随最新日志" : "已暂停自动跟随"}</span>
        {!follow ? (
          <button
            type="button"
            onClick={backToLatest}
            className="inline-flex min-h-11 items-center rounded-ds-control px-1 font-ds text-[13px] font-medium text-ds-brand ds-focus-ring min-[900px]:min-h-8"
          >
            回到最新
          </button>
        ) : null}
      </div>
    </div>
  );
}
