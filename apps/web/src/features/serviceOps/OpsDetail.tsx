import type { ServiceOpsServiceDto } from "@larness/shared";
import {
  Button,
  CompactNavigation,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  GroupedList,
  SectionHeader,
  StatusIndicator,
} from "@larness/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Play, RotateCw, Square, Terminal } from "lucide-react";
import { useState } from "react";
import {
  ManagementErrorBlock,
  ManagementInfoGroup,
  ManagementInfoRow,
  ManagementLogSurface,
} from "@/features/management/ManagementPrimitives";
import { randomUuid } from "@/lib/browser";
import { relativeTime } from "@/lib/format";
import {
  controlFormalService,
  listFormalDeployments,
  readFormalLogs,
  serviceOpsDeploymentsKey,
  serviceOpsLogsKey,
} from "./api";
import type { OpsNotify } from "./OpsPage";
import {
  DEPLOYMENT_STATUS_LABEL,
  deploymentReasonLabel,
  deploymentStatusTone,
  OPS_ACTION_LABEL,
  OPS_SOURCE_LABEL,
  OPS_STATE_LABEL,
  type OpsAction,
  opsCanRestart,
  opsCanStart,
  opsCanStop,
  opsControlError,
  opsDeployError,
  opsProjectLabel,
  opsReasonContent,
  opsStateTone,
} from "./opsHelpers";

interface ControlRequest {
  service: ServiceOpsServiceDto;
  action: OpsAction;
  requestKey: string;
}

function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
}

export function OpsDetail({
  service,
  isSplit,
  servicesError,
  notify,
  onBack,
  onOpenProject,
  onOpenLogs,
}: {
  service: ServiceOpsServiceDto;
  isSplit: boolean;
  servicesError: boolean;
  notify: OpsNotify;
  onBack: () => void;
  onOpenProject: (service: ServiceOpsServiceDto) => void;
  onOpenLogs: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirmation, setConfirmation] = useState<ControlRequest | null>(null);
  const targetId = service.targetId;

  const deployments = useQuery({
    queryKey: serviceOpsDeploymentsKey(targetId),
    queryFn: () => listFormalDeployments(targetId),
    enabled: service.source !== "pm2-cli",
    staleTime: 0,
    retry: false,
  });
  const logs = useQuery({
    queryKey: serviceOpsLogsKey(targetId),
    queryFn: () => readFormalLogs(targetId),
    staleTime: 0,
    retry: false,
    refetchInterval: 3_000,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["service-ops"] });
  };

  const control = useMutation({
    mutationFn: (request: ControlRequest) =>
      controlFormalService(request.service.targetId, {
        action: request.action,
        requestKey: request.requestKey,
        expectedPm2Name: request.service.pm2Name,
        confirmed: true,
      }),
    retry: false,
    onSuccess: (_saved, request) => {
      setConfirmation(null);
      notify({
        tone: "success",
        message: `已${OPS_ACTION_LABEL[request.action]}「${request.service.name}」`,
      });
    },
    onError: (error) => {
      setConfirmation(null);
      notify({ tone: "error", message: opsControlError(error) });
    },
    onSettled: refresh,
  });

  const startControl = (action: OpsAction) => {
    if (control.isPending) return;
    const request: ControlRequest = {
      service,
      action,
      requestKey: randomUuid(),
    };
    if (action === "start") {
      control.mutate(request);
    } else {
      setConfirmation(request);
    }
  };

  const busy =
    control.isPending ||
    servicesError ||
    service.observedState === "starting" ||
    service.observedState === "stopping" ||
    service.observedState === "unknown";
  const namespaceWarning = service.namespaceMismatch;
  const reason = opsReasonContent(service.reasonCode);
  const logsText = logs.data?.text ?? "";
  const logPreviewError = logs.isError && logs.data === undefined;
  const actionLabel = confirmation ? OPS_ACTION_LABEL[confirmation.action] : "操作";
  const actionTense = confirmation ? (confirmation.action === "stop" ? "停止" : "重启") : "";

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="ops-detail">
      {!isSplit ? (
        <CompactNavigation title="应用详情" back={{ label: "运维", onClick: onBack }} />
      ) : null}

      <div
        data-testid="ops-detail-scroll"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className={isSplit ? "mb-5" : "mb-5 mt-2"}>
          <h1 className="m-0 font-ds text-[20px] leading-[26px] font-semibold tracking-[-0.018em] text-ds-ink ds-wrap-anywhere min-[900px]:text-[18px] min-[900px]:leading-[24px]">
            {service.name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-ds ds-type-caption text-ds-ink-2">
            <StatusIndicator
              tone={opsStateTone(service.observedState)}
              label={OPS_STATE_LABEL[service.observedState]}
              dot={service.observedState === "running"}
            />
            <span>{opsProjectLabel(service)}</span>
            <span aria-hidden="true">·</span>
            <span>{OPS_SOURCE_LABEL[service.source]}</span>
          </div>
        </div>

        {namespaceWarning ? (
          <div className="mb-4">
            <ErrorState
              tone="warning"
              banner
              title={`命名空间不一致：${service.namespace}`}
              description="Larness 期望命名空间为 larness；仍按项目关联展示。"
            />
          </div>
        ) : null}
        {reason ? (
          <div className="mb-4">
            <ErrorState
              tone={
                service.observedState === "failed" || service.reasonCode === "PM2_MISSING"
                  ? "danger"
                  : "warning"
              }
              banner
              title={reason.title}
              description={reason.description}
            />
          </div>
        ) : null}

        <section>
          <SectionHeader title="应用信息" />
          <ManagementInfoGroup aria-label="应用信息">
            <ManagementInfoRow
              label="PID"
              value={service.pid !== null ? String(service.pid) : "—"}
              divider={false}
            />
            <ManagementInfoRow
              label="版本"
              value={
                service.version ? (
                  <span className="font-ds-mono text-[12.5px]">{service.version}</span>
                ) : (
                  "—"
                )
              }
            />
            <div
              data-testid="ops-runtime-summary"
              className="relative flex min-h-[54px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 font-ds text-[15px] leading-[22px] min-[900px]:min-h-[36px] min-[900px]:px-3.5 min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px bg-ds-divider"
              />
              <dt className="shrink-0 text-ds-ink-2">健康检查</dt>
              <dd className="m-0 min-w-0 flex-1 text-ds-ink [font-weight:450] [overflow-wrap:anywhere]">
                {service.lastHealthAt ? relativeTime(service.lastHealthAt) : "未核验"}
              </dd>
              <dt className="shrink-0 text-ds-ink-2">最近观察</dt>
              <dd className="m-0 shrink-0 text-ds-ink [font-weight:450]">
                {relativeTime(service.updatedAt)}
              </dd>
            </div>
            <ManagementInfoRow
              label="PM2 服务"
              value={<span className="font-ds-mono text-[12.5px]">{service.pm2Name}</span>}
            />
            <ManagementInfoRow
              label="命名空间"
              value={<span className="font-ds-mono text-[12.5px]">{service.namespace}</span>}
            />
          </ManagementInfoGroup>
        </section>

        <section className="mt-5 min-[900px]:mt-4">
          <SectionHeader
            title="日志"
            action={
              <button
                type="button"
                onClick={onOpenLogs}
                className="inline-flex min-h-11 items-center rounded-ds-control px-1 font-ds text-[13px] leading-[18px] font-medium text-ds-brand ds-focus-ring min-[900px]:min-h-8"
              >
                查看全部
              </button>
            }
          />
          {logPreviewError ? (
            <div className="mb-2">
              <div role="alert">
                <ManagementErrorBlock
                  title="日志读取失败，请刷新重试。"
                  onRetry={() => void logs.refetch()}
                />
              </div>
            </div>
          ) : null}
          <ManagementLogSurface label="最近日志">
            {logs.isPending ? (
              <span>正在读取日志…</span>
            ) : logPreviewError ? (
              <span>日志暂不可用</span>
            ) : logsText ? (
              logsText
            ) : (
              <EmptyState
                size="compact"
                tone="inverse"
                icon={<Terminal />}
                title="暂无日志"
                className="min-h-[120px] py-4"
              />
            )}
          </ManagementLogSurface>
          {logs.data?.truncated ? (
            <p className="mt-1.5 px-1 font-ds text-[12px] leading-[18px] text-ds-ink-2">
              仅显示最近日志。
            </p>
          ) : null}
        </section>

        <section className="mt-5 min-[900px]:mt-4">
          <SectionHeader title="应用管理" />
          <div className="rounded-ds-group bg-ds-content p-4">
            {control.isPending ? (
              <p role="status" className="mb-3 font-ds ds-type-caption text-ds-ink-2">
                正在{OPS_ACTION_LABEL[control.variables?.action ?? "start"]}，等待 PM2 状态…
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              {service.observedState !== "running" ? (
                <Button
                  appearance="v321"
                  variant="primary"
                  size="sm"
                  leading={<Play size={16} aria-hidden="true" />}
                  disabled={busy || !opsCanStart(service)}
                  onClick={() => startControl("start")}
                >
                  启动应用
                </Button>
              ) : null}
              <Button
                appearance="v321"
                variant="primary"
                size="sm"
                leading={<RotateCw size={16} aria-hidden="true" />}
                disabled={busy || !opsCanRestart(service)}
                onClick={() => startControl("restart")}
              >
                重启应用
              </Button>
              <Button
                appearance="v321"
                variant="secondary"
                size="sm"
                leading={<Square size={16} aria-hidden="true" />}
                disabled={busy || !opsCanStop(service)}
                onClick={() => startControl("stop")}
              >
                停止应用
              </Button>
              <Button
                appearance="v321"
                variant="ghost"
                size="sm"
                onClick={() => onOpenProject(service)}
              >
                在项目会话中处理
              </Button>
            </div>
            <p className="mt-3 font-ds text-[12.5px] leading-[18px] text-ds-ink-2 min-[900px]:text-[12px]">
              正式服务由 PM2 托管；临时开发服务在工作空间「服务」中管理。
            </p>
          </div>
        </section>

        {service.source !== "pm2-cli" ? (
          <section className="mt-5 min-[900px]:mt-4">
            <SectionHeader title="部署历史" />
            {deployments.isPending ? (
              <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
                正在读取部署历史…
              </p>
            ) : deployments.isError && deployments.data === undefined ? (
              <div role="alert">
                <ManagementErrorBlock
                  title={opsDeployError(deployments.error)}
                  onRetry={() => void deployments.refetch()}
                />
              </div>
            ) : (deployments.data ?? []).length === 0 ? (
              <EmptyState size="compact" icon={<History />} title="暂无部署记录" />
            ) : (
              <GroupedList as="ul" aria-label="部署历史">
                {(deployments.data ?? []).map((deployment, index) => {
                  const reasonLabel = deploymentReasonLabel(deployment.reasonCode);
                  return (
                    <li
                      key={deployment.id}
                      className="relative flex min-h-[54px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 font-ds min-[900px]:min-h-[36px] min-[900px]:px-3.5 min-[900px]:py-2"
                    >
                      {index > 0 ? (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-4 top-0 h-px bg-ds-divider"
                        />
                      ) : null}
                      <span className="font-ds-mono text-[12.5px] leading-[19px] text-ds-ink">
                        {deployment.version}
                      </span>
                      <StatusIndicator
                        tone={deploymentStatusTone(deployment.status)}
                        label={DEPLOYMENT_STATUS_LABEL[deployment.status]}
                        dot={deployment.status === "SUCCEEDED"}
                      />
                      <span className="font-ds ds-type-caption text-ds-ink-2">
                        {formatDateTime(deployment.createdAt)}
                      </span>
                      {deployment.previousVersion ? (
                        <span className="font-ds ds-type-caption text-ds-ink-2">
                          上一版本 {deployment.previousVersion}
                        </span>
                      ) : null}
                      {reasonLabel ? (
                        <span className="font-ds ds-type-caption text-ds-danger">
                          {reasonLabel}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </GroupedList>
            )}
          </section>
        ) : null}
      </div>

      <ConfirmDialog
        appearance="v321"
        open={confirmation !== null}
        title={`${actionLabel}服务？`}
        description={
          confirmation?.action === "stop"
            ? "停止后服务将无法访问，可随时重新启动。"
            : "重启期间服务会短暂中断。"
        }
        confirmLabel={`确认${actionTense}`}
        pendingLabel={`正在${actionTense}…`}
        danger={confirmation?.action === "stop"}
        pending={control.isPending}
        onCancel={() => {
          if (!control.isPending) setConfirmation(null);
        }}
        onConfirm={() => {
          if (confirmation) control.mutate(confirmation);
        }}
      >
        {confirmation ? (
          <div className="rounded-ds-button bg-ds-secondary px-3 py-2.5 font-ds">
            <p className="m-0 text-[14px] leading-[20px] font-medium text-ds-ink">
              {confirmation.service.name}
            </p>
            <p className="m-0 mt-1 text-[12.5px] leading-[18px] text-ds-ink-2 min-[900px]:text-[12px]">
              {opsProjectLabel(confirmation.service)}
            </p>
            <p className="m-0 mt-1 break-all font-ds-mono text-[11px] leading-[16px] text-ds-ink-2 min-[900px]:text-[12px]">
              {confirmation.service.pm2Name}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
