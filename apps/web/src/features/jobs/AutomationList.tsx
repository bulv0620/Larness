import type { ScheduledJobListItemDto } from "@larness/shared";
import {
  Button,
  EmptyState,
  GroupedList,
  IconContainer,
  PageHeader,
  SectionHeader,
  Switch,
} from "@larness/ui";
import { ChevronRight, TriangleAlert, Workflow } from "lucide-react";
import {
  ManagementAddButton,
  ManagementErrorBlock,
} from "@/features/management/ManagementPrimitives";
import { jobListMeta, jobWarning } from "./automationHelpers";

export function AutomationList({
  jobs,
  loading,
  error,
  errorMessage,
  onRetry,
  onCreate,
  onOpen,
  onToggle,
  togglingId,
  selectedId,
  isSplit,
  parentLabel,
  onBack,
  onListScroll,
}: {
  jobs: ScheduledJobListItemDto[];
  loading: boolean;
  error: boolean;
  errorMessage?: string;
  onRetry: () => void;
  onCreate: () => void;
  onOpen: (id: string) => void;
  onToggle: (id: string, enabled: boolean) => void;
  togglingId: string | null;
  selectedId: string | null;
  isSplit: boolean;
  parentLabel: string;
  onBack: () => void;
  onListScroll?: (scrollTop: number) => void;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader
        title="自动化"
        variant="primary"
        back={{ label: parentLabel, onClick: onBack }}
        actions={
          loading || (!error && jobs.length === 0) ? undefined : (
            <ManagementAddButton label="新建任务" onClick={onCreate} />
          )
        }
      />

      <div
        data-testid="automation-list-scroll"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
        onScroll={(event) => onListScroll?.(event.currentTarget.scrollTop)}
      >
        {loading ? (
          <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
            正在读取任务…
          </p>
        ) : error && jobs.length === 0 ? (
          <div role="alert">
            <ManagementErrorBlock
              title={errorMessage ?? "任务列表读取失败，请刷新重试。"}
              onRetry={onRetry}
              retryLabel="重试"
            />
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={<Workflow />}
            title="还没有自动化任务"
            className="min-h-0 flex-1"
            action={
              <Button appearance="v321" variant="primary" size="sm" onClick={onCreate}>
                新建任务
              </Button>
            }
          />
        ) : (
          <section aria-label="自动化任务">
            {error ? (
              <div className="mb-3">
                <ManagementErrorBlock
                  banner
                  tone="warning"
                  title="刷新失败，当前为上次读取结果。"
                  onRetry={onRetry}
                />
              </div>
            ) : null}
            <SectionHeader title="任务" />
            <GroupedList as="ul" aria-label="任务列表">
              {jobs.map((job, index) => {
                const selected = isSplit && selectedId === job.id;
                const previousSelected = index > 0 && isSplit && selectedId === jobs[index - 1]?.id;
                const warning = jobWarning(job);
                return (
                  <li key={job.id} data-job-row={job.id} data-selected={selected || undefined}>
                    {index > 0 && !selected && !previousSelected ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-[54px] right-0 top-0 h-px bg-ds-divider"
                      />
                    ) : null}
                    <div
                      className={
                        selected
                          ? "flex items-center gap-2 bg-ds-selected pr-3.5"
                          : "flex items-center gap-2 pr-3.5 transition-colors hover:bg-ds-hover"
                      }
                    >
                      <button
                        type="button"
                        aria-current={selected ? "true" : undefined}
                        onClick={() => onOpen(job.id)}
                        className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 px-3.5 py-2.5 text-left font-ds text-ds-ink ds-focus-ring-inset min-[900px]:min-h-[56px] min-[900px]:py-2"
                      >
                        <IconContainer tone="blue">
                          <Workflow aria-hidden="true" />
                        </IconContainer>
                        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                          <span className="min-w-0 ds-type-list ds-wrap-pretty">{job.name}</span>
                          <span className="min-w-0 font-ds ds-type-caption text-ds-ink-2 ds-wrap-pretty">
                            {jobListMeta(job)}
                          </span>
                          {warning ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 font-ds ds-type-caption font-medium text-ds-warning">
                              <TriangleAlert size={16} aria-hidden="true" className="shrink-0" />
                              <span>{warning}</span>
                            </span>
                          ) : null}
                        </span>
                        <ChevronRight
                          size={16}
                          aria-hidden="true"
                          className="shrink-0 text-ds-ink-3"
                        />
                      </button>
                      <Switch
                        checked={job.enabled}
                        aria-label={`${job.enabled ? "暂停" : "启用"} ${job.name}`}
                        disabled={togglingId === job.id}
                        onCheckedChange={(checked) => onToggle(job.id, checked)}
                      />
                    </div>
                  </li>
                );
              })}
            </GroupedList>
          </section>
        )}
      </div>
    </div>
  );
}
