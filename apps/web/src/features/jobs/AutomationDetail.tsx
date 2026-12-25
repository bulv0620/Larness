import type { ScheduledJobRunDto, ScheduledJobRunErrorCode } from "@larness/shared";
import {
  Button,
  CompactNavigation,
  ConfirmDialog,
  DetailRow,
  EmptyState,
  GroupedList,
  IconContainer,
  SectionHeader,
  StatusIndicator,
} from "@larness/ui";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, History, Pause, Play, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ManagementActionRow,
  ManagementErrorBlock,
  ManagementInfoBlock,
  ManagementInfoGroup,
  ManagementInfoRow,
  ManagementLogSurface,
} from "@/features/management/ManagementPrimitives";
import { ApiError } from "@/lib/api";
import type { ApiProject } from "@/lib/workspaceApi";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  cancelJobRun,
  deleteJob,
  getJob,
  getJobRun,
  jobKey,
  jobRunsKey,
  jobsKey,
  jobsSummaryKey,
  listJobRuns,
  runJobNow,
  updateJob,
} from "./api";
import {
  formatDateTime,
  formatDuration,
  isJobFailureStatus,
  JOB_KIND_DETAIL_LABEL,
  JOB_STATUS_LABEL,
  JOB_TRIGGER_LABEL,
  jobDetailStatusLabel,
  jobErrorText,
  jobStatusTone,
  runErrorDetail,
  runErrorLabel,
  runSummary,
  scheduleLabel,
} from "./automationHelpers";

export type AutomationNotify = (notice: {
  message: string | null;
  tone?: "success" | "info" | "error";
  retry?: { label: string; run: () => void };
}) => void;

const AUTOMATION_ROOT_URL = "/?view=automation";

type RunBlockCode = "CONFLICT" | "RATE_LIMITED";

function isRunBlockError(error: unknown): error is ApiError & { code: RunBlockCode } {
  return error instanceof ApiError && (error.code === "CONFLICT" || error.code === "RATE_LIMITED");
}

function DetailRowDivider() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-4 top-0 h-px bg-ds-divider"
    />
  );
}

export function AutomationDetail({
  jobId,
  runId,
  isSplit,
  projects,
  notify,
  onEdit,
  onSelectRun,
  onJobLoaded,
  onJobMissing,
  onDeleted,
  onBackToList,
}: {
  jobId: string;
  runId: string | null;
  isSplit: boolean;
  projects: ApiProject[];
  notify: AutomationNotify;
  onEdit: () => void;
  onSelectRun: (runId: string) => void;
  onJobLoaded?: (jobId: string) => void;
  onJobMissing?: (jobId: string) => void;
  onDeleted?: (jobId: string) => void;
  onBackToList?: () => void;
}) {
  const nav = useAppNavigation();
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [runBlock, setRunBlock] = useState<{
    code: RunBlockCode;
    version: string;
  } | null>(null);

  const detail = useQuery({
    queryKey: jobKey(jobId),
    queryFn: () => getJob(jobId),
    enabled: true,
    staleTime: 0,
    retry: false,
    refetchInterval: 2_000,
  });
  const runs = useInfiniteQuery({
    queryKey: jobRunsKey(jobId),
    queryFn: ({ pageParam }) => listJobRuns(jobId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    staleTime: 0,
    retry: false,
    refetchInterval: 2_000,
  });

  const job = detail.data;
  const notFound =
    detail.isError &&
    detail.error instanceof ApiError &&
    (detail.error.code === "NOT_FOUND" || detail.error.status === 404);
  const loadedJobId = job?.id ?? null;
  useEffect(() => {
    if (loadedJobId !== null) onJobLoaded?.(loadedJobId);
  }, [loadedJobId, onJobLoaded]);
  useEffect(() => {
    if (detail.isError) onJobMissing?.(jobId);
  }, [detail.isError, jobId, onJobMissing]);
  const runItems = (runs.data?.pages ?? []).flatMap((page) => page.items);
  const loadedSelected = runId !== null ? runItems.find((item) => item.id === runId) : undefined;
  const deepRun = useQuery({
    queryKey: ["jobs", "run", jobId, runId ?? ""],
    queryFn: () => getJobRun(runId ?? ""),
    enabled: Boolean(runId) && runs.isSuccess && loadedSelected === undefined,
    staleTime: 0,
    retry: false,
  });
  const deepMismatch =
    runId !== null &&
    deepRun.isSuccess &&
    deepRun.data !== undefined &&
    deepRun.data.jobId !== jobId;
  const selectedRun: ScheduledJobRunDto | null =
    runId === null
      ? null
      : (loadedSelected ?? (deepRun.data !== undefined && !deepMismatch ? deepRun.data : null));
  const runMissing =
    runId !== null &&
    runs.isSuccess &&
    loadedSelected === undefined &&
    (deepRun.isError || deepMismatch);
  const runDetailLoading =
    runId !== null &&
    runs.isSuccess &&
    loadedSelected === undefined &&
    deepRun.isPending &&
    !deepRun.isError;
  const failureRun =
    job !== undefined && isJobFailureStatus(job.lastStatus)
      ? runItems.find((item) => isJobFailureStatus(item.status))
      : undefined;
  const activeRun = runItems.some((item) => item.status === "queued" || item.status === "running");
  const serverVersionRef = useRef("");
  const serverVersion = `${detail.dataUpdatedAt}:${runs.dataUpdatedAt}`;
  serverVersionRef.current = serverVersion;

  useEffect(() => {
    if (runBlock === null) return;
    if (serverVersion === runBlock.version) return;
    if (runBlock.code === "CONFLICT" && activeRun) return;
    setRunBlock(null);
  }, [activeRun, runBlock, serverVersion]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: jobsKey });
    void queryClient.invalidateQueries({ queryKey: jobsSummaryKey });
    void queryClient.invalidateQueries({ queryKey: jobKey(jobId) });
    void queryClient.invalidateQueries({ queryKey: jobRunsKey(jobId) });
  };

  const runNow = useMutation({
    mutationFn: () => runJobNow(jobId),
    retry: false,
    onSuccess: () => {
      setRunBlock(null);
      notify({ tone: "success", message: "已开始运行" });
    },
    onError: (error) => {
      if (isRunBlockError(error)) {
        setRunBlock({ code: error.code, version: serverVersionRef.current });
      }
      notify({ tone: "error", message: jobErrorText(error, "执行失败，请重试。", "run") });
    },
    onSettled: (_data, error) => {
      // RATE_LIMITED has no server-provided cooldown; stay disabled until the
      // next regular detail/runs poll refreshes the server snapshot.
      if (error instanceof ApiError && error.code === "RATE_LIMITED") return;
      refresh();
    },
  });

  const cancel = useMutation({
    mutationFn: (id: string) => cancelJobRun(id),
    retry: false,
    onSuccess: () => {
      notify({ tone: "success", message: "已取消运行" });
    },
    onError: (error) => {
      notify({ tone: "error", message: jobErrorText(error, "取消失败，请重试。", "cancel") });
    },
    onSettled: refresh,
  });

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => updateJob(jobId, { enabled }),
    retry: false,
    onSuccess: (_saved, enabled) => {
      notify({ tone: "success", message: enabled ? "任务已启用" : "任务已暂停" });
    },
    onError: (error) => {
      notify({ tone: "error", message: jobErrorText(error, "更新任务失败，请重试。") });
    },
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: () => deleteJob(jobId),
    retry: false,
    onMutate: () => {
      setDeleteError(null);
    },
    onSuccess: () => {
      setConfirmDelete(false);
      onDeleted?.(jobId);
      notify({ tone: "success", message: "任务已删除" });
      queryClient.removeQueries({ queryKey: jobKey(jobId) });
      void queryClient.invalidateQueries({ queryKey: jobsKey });
      void queryClient.invalidateQueries({ queryKey: jobsSummaryKey });
      if (nav.meta?.parent?.to === AUTOMATION_ROOT_URL) {
        nav.goBack(AUTOMATION_ROOT_URL);
      } else {
        nav.navigateAutomation({}, { mode: "replace" });
      }
    },
    onError: (error) => {
      setDeleteError(jobErrorText(error, "删除任务失败，请重试。"));
    },
  });

  const openSession = (sessionId: string) => {
    useNavigationStore.getState().openPinnedSession(sessionId, job?.projectId ?? null);
    nav.goBackToWorkspace();
  };

  const projectLabel =
    job === undefined
      ? ""
      : job.projectId === null
        ? "默认工作区"
        : (projects.find((project) => project.id === job.projectId)?.name ?? job.projectId);

  const backToList = (): void => {
    if (onBackToList) onBackToList();
    else nav.goBack(AUTOMATION_ROOT_URL);
  };

  if (detail.isPending) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!isSplit ? (
          <CompactNavigation title="任务详情" back={{ label: "自动化", onClick: backToList }} />
        ) : null}
        <div
          data-testid="automation-detail-scroll"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
            正在读取任务详情…
          </p>
        </div>
      </div>
    );
  }

  if (detail.isError) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!isSplit ? (
          <CompactNavigation title="任务详情" back={{ label: "自动化", onClick: backToList }} />
        ) : null}
        <div
          data-testid="automation-detail-scroll"
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
        >
          {notFound ? (
            <EmptyState
              icon={<TriangleAlert />}
              title="找不到该自动化任务"
              className="min-h-0 flex-1"
              action={
                <Button appearance="v321" variant="primary" size="sm" onClick={backToList}>
                  返回任务列表
                </Button>
              }
            />
          ) : (
            <div role="alert">
              <ManagementErrorBlock
                title="任务详情读取失败，请重试。"
                onRetry={() => void detail.refetch()}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (job === undefined) return null;

  const failureStatus = isJobFailureStatus(job.lastStatus);
  const statusTone = job.lastStatus ? jobStatusTone(job.lastStatus) : "idle";
  const latestFailedRun = failureRun;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="automation-detail">
      {!isSplit ? (
        <CompactNavigation
          title="任务详情"
          back={{ label: "自动化", onClick: backToList }}
          actions={
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex min-h-11 items-center rounded-ds-control px-1 font-ds text-[15px] leading-[22px] font-medium text-ds-brand ds-focus-ring min-[900px]:min-h-8 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
            >
              编辑
            </button>
          }
        />
      ) : null}

      <div
        data-testid="automation-detail-scroll"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mb-5">
          <div className="flex items-start justify-between gap-3">
            <h1 className="m-0 min-w-0 flex-1 font-ds text-[20px] leading-[26px] font-semibold tracking-[-0.018em] text-ds-ink ds-wrap-anywhere min-[900px]:text-[18px] min-[900px]:leading-[24px]">
              {job.name}
            </h1>
            {isSplit ? (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex min-h-8 shrink-0 items-center rounded-ds-control px-1 font-ds text-[13px] leading-[18px] font-medium text-ds-brand ds-focus-ring"
              >
                编辑
              </button>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-ds ds-type-caption text-ds-ink-2">
            {job.enabled ? (
              <>
                <StatusIndicator
                  tone={statusTone}
                  label={jobDetailStatusLabel(job.lastStatus)}
                  dot={job.lastStatus !== null && !failureStatus}
                  icon={failureStatus ? <TriangleAlert /> : undefined}
                />
                <span>
                  {JOB_KIND_DETAIL_LABEL[job.kind]} · 已启用 · 下次运行{" "}
                  {job.nextRunAt ? formatDateTime(job.nextRunAt) : "—"}
                </span>
              </>
            ) : (
              <>
                <StatusIndicator tone="idle" label="已暂停" icon={<Pause size={13} />} />
                <span>{JOB_KIND_DETAIL_LABEL[job.kind]} · 暂停期间不执行</span>
              </>
            )}
          </div>
        </div>

        <section className="mt-0">
          <SectionHeader title="任务信息" />
          <ManagementInfoGroup aria-label="任务信息">
            <ManagementInfoRow label="项目" value={projectLabel} divider={false} />
            {job.kind === "script" ? (
              <ManagementInfoRow
                label="脚本源码"
                value={
                  <pre className="m-0 max-h-28 max-w-full overflow-auto whitespace-pre-wrap break-words rounded-ds-button bg-ds-secondary px-3 py-1.5 text-left font-ds-mono text-[12px] leading-[19px] text-ds-ink">
                    {job.script?.source ?? ""}
                  </pre>
                }
              />
            ) : (
              <>
                <ManagementInfoRow
                  label="审批策略"
                  value={job.agent?.approvalPolicy === "autonomous" ? "完全自主" : "只读"}
                />
                <ManagementInfoRow label="模型" value={job.agent?.model ?? "继承会话默认"} />
                {job.agent?.sessionId ? (
                  <ManagementInfoRow
                    label="任务会话"
                    value={
                      <button
                        type="button"
                        onClick={() => {
                          if (job.agent?.sessionId) openSession(job.agent.sessionId);
                        }}
                        className="inline-flex min-h-11 items-center rounded-ds-control px-1 font-ds text-[15px] font-medium text-ds-brand ds-focus-ring min-[900px]:min-h-8 min-[900px]:text-[13px]"
                      >
                        打开任务会话
                      </button>
                    }
                  />
                ) : null}
                <ManagementInfoBlock label="Agent 提示词">
                  <div className="whitespace-pre-wrap break-words font-ds text-[14px] leading-[21px] text-ds-ink">
                    {job.agent?.prompt ?? ""}
                  </div>
                </ManagementInfoBlock>
              </>
            )}
          </ManagementInfoGroup>
          {job.kind === "script" ? (
            <p className="mt-2 px-1 font-ds text-[12px] leading-[18px] text-ds-warning">
              {"脚本以本机账户权限运行，可访问项目外文件和网络。输出有长度限制并经过脱敏。"}
            </p>
          ) : null}
        </section>

        <section className="mt-5 min-[900px]:mt-4">
          <SectionHeader title="执行计划" />
          <ManagementInfoGroup aria-label="执行计划">
            <ManagementInfoRow label="计划" value={scheduleLabel(job)} divider={false} />
            <ManagementInfoRow
              label="下次运行"
              value={
                job.enabled
                  ? job.nextRunAt
                    ? formatDateTime(job.nextRunAt)
                    : "—"
                  : "暂停期间不执行"
              }
            />
            <ManagementInfoRow label="状态" value={job.enabled ? "已启用" : "已暂停"} />
            <div
              data-testid="automation-schedule-limits"
              className="relative flex min-h-[54px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 font-ds text-[15px] leading-[22px] min-[900px]:min-h-[36px] min-[900px]:px-3.5 min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
            >
              <DetailRowDivider />
              <dt className="shrink-0 text-ds-ink-2">超时</dt>
              <dd className="m-0 min-w-0 flex-1 text-ds-ink [font-weight:450] [overflow-wrap:anywhere]">
                {job.timeoutSeconds} 秒
              </dd>
              <dt className="shrink-0 text-ds-ink-2">错过触发</dt>
              <dd className="m-0 shrink-0 text-ds-ink [font-weight:450]">
                {job.missedPolicy === "run_once" ? "补跑一次" : "跳过"}
              </dd>
            </div>
          </ManagementInfoGroup>
        </section>

        <section className="mt-5 min-[900px]:mt-4">
          <SectionHeader
            title="最近运行"
            action={
              <button
                type="button"
                onClick={() => runNow.mutate()}
                disabled={runNow.isPending || runBlock !== null}
                className="inline-flex min-h-11 items-center rounded-ds-control px-1 font-ds text-[13px] leading-[18px] font-medium text-ds-brand ds-focus-ring disabled:cursor-not-allowed disabled:text-ds-disabled min-[900px]:min-h-8"
              >
                {runNow.isPending ? "运行中…" : "立即运行"}
              </button>
            }
          />
          {runs.isPending ? (
            <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
              正在读取运行历史…
            </p>
          ) : runs.isError && runItems.length === 0 ? (
            <div role="alert">
              <ManagementErrorBlock
                title="运行历史读取失败，请重试。"
                onRetry={() => void runs.refetch()}
              />
            </div>
          ) : runItems.length === 0 ? (
            <EmptyState size="compact" icon={<History />} title="还没有运行记录。" />
          ) : (
            <>
              {runs.isError ? (
                <div className="mb-2">
                  <ManagementErrorBlock
                    banner
                    tone="warning"
                    title="刷新失败，当前为上次读取结果。"
                    onRetry={() => void runs.refetch()}
                  />
                </div>
              ) : null}
              <ul
                aria-label="运行历史"
                className="m-0 list-none overflow-hidden rounded-ds-group bg-ds-content p-0"
              >
                {runItems.map((run, index) => {
                  const selected = selectedRun?.id === run.id;
                  const previousSelected = index > 0 && selectedRun?.id === runItems[index - 1]?.id;
                  const active = run.status === "running" || run.status === "queued";
                  const failure =
                    run.status === "failed" ||
                    run.status === "timed_out" ||
                    run.status === "interrupted";
                  const failureIcon = failure ? <TriangleAlert /> : null;
                  return (
                    <li key={run.id} data-run-row={run.id} data-selected={selected || undefined}>
                      {index > 0 && !selected && !previousSelected ? (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-[54px] right-0 top-0 h-px bg-ds-divider"
                        />
                      ) : null}
                      <div
                        className={
                          selected
                            ? "flex items-center gap-1 bg-ds-selected pr-3.5"
                            : "flex items-center gap-1 pr-3.5 transition-colors hover:bg-ds-hover"
                        }
                      >
                        <button
                          type="button"
                          aria-current={selected ? "true" : undefined}
                          onClick={() => {
                            if (!selected) onSelectRun(run.id);
                          }}
                          className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 px-3.5 py-2.5 text-left font-ds text-ds-ink ds-focus-ring-inset min-[900px]:min-h-[56px] min-[900px]:py-2"
                        >
                          <IconContainer tone={failure ? "danger" : "gray"}>
                            {failure ? (
                              failureIcon
                            ) : run.status === "succeeded" ? (
                              <Check aria-hidden="true" />
                            ) : (
                              <Clock aria-hidden="true" />
                            )}
                          </IconContainer>
                          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                            <span className="min-w-0 ds-type-list ds-wrap-pretty">
                              {`${formatDateTime(run.startedAt ?? run.createdAt)} · ${JOB_STATUS_LABEL[run.status]}`}
                            </span>
                            <span className="min-w-0 font-ds ds-type-caption text-ds-ink-2 ds-wrap-pretty">
                              {runSummary(run)}
                            </span>
                          </span>
                          <span className="shrink-0 font-ds text-[12.5px] leading-[18px] text-ds-ink-2 tabular-nums min-[900px]:text-[12px]">
                            {formatDuration(run.durationMs)}
                          </span>
                        </button>
                        {active ? (
                          <Button
                            appearance="v321"
                            variant="ghost"
                            size="sm"
                            aria-label="取消运行"
                            disabled={cancel.isPending}
                            onClick={() => cancel.mutate(run.id)}
                            className="shrink-0 px-2"
                          >
                            取消
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {runs.hasNextPage ? (
                <div className="mt-2 flex justify-center">
                  <Button
                    appearance="v321"
                    variant="ghost"
                    size="sm"
                    loading={runs.isFetchingNextPage}
                    onClick={() => void runs.fetchNextPage()}
                  >
                    加载更多
                  </Button>
                </div>
              ) : null}
            </>
          )}

          {runId === null && latestFailedRun !== undefined && !runDetailLoading ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 font-ds ds-type-caption text-ds-ink-2">
              <TriangleAlert size={16} aria-hidden="true" className="text-ds-warning" />
              <span>上次运行失败</span>
              <button
                type="button"
                onClick={() => onSelectRun(latestFailedRun.id)}
                className="inline-flex min-h-11 items-center rounded-ds-control px-1 font-ds text-[13px] font-medium text-ds-brand ds-focus-ring min-[900px]:min-h-8"
              >
                查看并重试
              </button>
            </div>
          ) : null}

          {runId !== null ? (
            runMissing ? (
              <div
                role="alert"
                className="mt-4 rounded-ds-group bg-ds-content p-4 font-ds text-[14px] text-ds-ink"
              >
                <p className="m-0 text-ds-danger">找不到该运行记录。</p>
                <button
                  type="button"
                  onClick={() => nav.navigateAutomation({ task: job.id }, { mode: "replace" })}
                  className="mt-1 inline-flex min-h-11 items-center rounded-ds-control px-1 font-ds text-[13px] font-medium text-ds-brand ds-focus-ring min-[900px]:min-h-8"
                >
                  清除选择
                </button>
              </div>
            ) : runDetailLoading || runs.isPending ? (
              <p role="status" className="mt-4 px-1 font-ds ds-type-caption text-ds-ink-2">
                正在读取运行详情…
              </p>
            ) : selectedRun !== null ? (
              <RunDetail
                run={selectedRun}
                canReRun={
                  selectedRun.status === "failed" ||
                  selectedRun.status === "timed_out" ||
                  selectedRun.status === "interrupted"
                }
                rerunning={runNow.isPending}
                runBlocked={runBlock !== null}
                onRerun={() => runNow.mutate()}
                onOpenSession={openSession}
              />
            ) : null
          ) : null}
        </section>

        <section className="mt-5 min-[900px]:mt-4">
          <SectionHeader title="任务管理" />
          <GroupedList aria-label="任务管理">
            <ManagementActionRow
              icon={job.enabled ? Pause : Play}
              label={job.enabled ? "暂停任务" : "启用任务"}
              disabled={toggle.isPending}
              onClick={() => toggle.mutate(!job.enabled)}
            />
            <ManagementActionRow
              icon={Trash2}
              tone="danger"
              label="删除任务"
              divider
              disabled={remove.isPending}
              onClick={() => {
                setDeleteError(null);
                setConfirmDelete(true);
              }}
            />
          </GroupedList>
        </section>
      </div>

      <ConfirmDialog
        appearance="v321"
        open={confirmDelete}
        title="删除任务？"
        description="删除后不再触发，运行历史保留。运行中的任务会被取消。"
        confirmLabel="确认删除"
        pendingLabel="正在删除…"
        danger
        pending={remove.isPending}
        error={deleteError}
        onDismissError={() => setDeleteError(null)}
        onCancel={() => {
          if (!remove.isPending) {
            setConfirmDelete(false);
            setDeleteError(null);
          }
        }}
        onConfirm={() => remove.mutate()}
      >
        <p className="m-0 py-2 text-center font-ds text-[14px] leading-[21px] font-medium text-ds-ink [overflow-wrap:anywhere]">
          {job.name}
        </p>
      </ConfirmDialog>
    </div>
  );
}

function RunDetail({
  run,
  canReRun,
  rerunning,
  runBlocked,
  onRerun,
  onOpenSession,
}: {
  run: ScheduledJobRunDto;
  canReRun: boolean;
  rerunning: boolean;
  runBlocked: boolean;
  onRerun: () => void;
  onOpenSession: (sessionId: string) => void;
}) {
  const failure = isJobFailureStatus(run.status);
  const errorDetail = runErrorDetail(run);
  const errorLabel = runErrorLabel(run.errorCode as ScheduledJobRunErrorCode | null);
  return (
    <section
      aria-label="运行详情"
      className="mt-4 rounded-ds-group bg-ds-content p-4"
      data-run-id={run.id}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="m-0 font-ds text-[16px] leading-[22px] font-medium text-ds-ink min-[900px]:text-[14px] min-[900px]:leading-[20px]">
          运行详情
        </h3>
        <StatusIndicator
          tone={jobStatusTone(run.status)}
          label={JOB_STATUS_LABEL[run.status]}
          dot={run.status === "succeeded"}
          icon={failure ? <TriangleAlert /> : undefined}
        />
      </div>
      <ManagementInfoGroup className="rounded-[12px] bg-ds-page" aria-label="运行信息">
        <div className="relative">
          <DetailRow
            label="开始时间"
            value={formatDateTime(run.startedAt ?? run.createdAt)}
            className="min-h-[46px] px-3 py-2.5 font-ds text-[13px] leading-[19px] min-[900px]:min-h-[36px] min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
          />
        </div>
        <div className="relative">
          <DetailRowDivider />
          <DetailRow
            label="结束时间"
            value={run.endedAt ? formatDateTime(run.endedAt) : "—"}
            className="min-h-[46px] px-3 py-2.5 font-ds text-[13px] leading-[19px] min-[900px]:min-h-[36px] min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
          />
        </div>
        <div className="relative">
          <DetailRowDivider />
          <DetailRow
            label="耗时"
            value={formatDuration(run.durationMs)}
            className="min-h-[46px] px-3 py-2.5 font-ds text-[13px] leading-[19px] min-[900px]:min-h-[36px] min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
          />
        </div>
        <div className="relative">
          <DetailRowDivider />
          <DetailRow
            label="触发方式"
            value={JOB_TRIGGER_LABEL[run.trigger]}
            className="min-h-[46px] px-3 py-2.5 font-ds text-[13px] leading-[19px] min-[900px]:min-h-[36px] min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
          />
        </div>
        {run.exitCode !== null ? (
          <div className="relative">
            <DetailRowDivider />
            <DetailRow
              label="退出码"
              value={String(run.exitCode)}
              className="min-h-[46px] px-3 py-2.5 font-ds text-[13px] leading-[19px] min-[900px]:min-h-[36px] min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
            />
          </div>
        ) : null}
        {errorLabel ? (
          <div className="relative">
            <DetailRowDivider />
            <DetailRow
              label="错误类型"
              value={errorLabel}
              className="min-h-[46px] px-3 py-2.5 font-ds text-[13px] leading-[19px] min-[900px]:min-h-[36px] min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
            />
          </div>
        ) : null}
        {run.sessionId ? (
          <div className="relative">
            <DetailRowDivider />
            <DetailRow
              label="任务会话"
              value={
                <button
                  type="button"
                  onClick={() => {
                    if (run.sessionId) onOpenSession(run.sessionId);
                  }}
                  className="inline-flex min-h-11 items-center rounded-ds-control px-1 font-ds text-[13px] font-medium text-ds-brand ds-focus-ring min-[900px]:min-h-8"
                >
                  打开会话
                </button>
              }
              className="min-h-[46px] px-3 py-2.5 font-ds text-[13px] leading-[19px] min-[900px]:min-h-[36px] min-[900px]:py-2 min-[900px]:text-[14px] min-[900px]:leading-[20px]"
            />
          </div>
        ) : null}
      </ManagementInfoGroup>
      {errorDetail ? (
        <p className="mt-2 font-ds text-[13px] leading-[19px] text-ds-danger [overflow-wrap:anywhere]">
          {errorDetail}
        </p>
      ) : null}
      {run.output ? (
        <ManagementLogSurface label="运行日志" className="mt-2.5">
          {run.output}
        </ManagementLogSurface>
      ) : null}
      {canReRun ? (
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <Button
            appearance="v321"
            variant="primary"
            size="sm"
            loading={rerunning}
            disabled={runBlocked}
            onClick={onRerun}
          >
            重新运行
          </Button>
          <span className="font-ds ds-type-caption text-ds-ink-2">
            将保存为一次新的运行记录，不覆盖失败记录。
          </span>
        </div>
      ) : null}
    </section>
  );
}
