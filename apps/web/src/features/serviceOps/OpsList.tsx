import type { ServiceOpsServiceDto } from "@larness/shared";
import {
  EmptyState,
  GroupedList,
  IconContainer,
  PageHeader,
  SectionHeader,
  StatusIndicator,
} from "@larness/ui";
import { ChevronRight, Server, TriangleAlert } from "lucide-react";
import { ManagementErrorBlock } from "@/features/management/ManagementPrimitives";
import {
  OPS_STATE_LABEL,
  opsProjectLabel,
  opsReasonContent,
  opsStateTone,
  unassociatedReasonLabel,
} from "./opsHelpers";

export function OpsList({
  items,
  unassociated,
  loading,
  error,
  errorMessage,
  hasData,
  onRetry,
  onOpen,
  selectedId,
  isSplit,
  parentLabel,
  onBack,
  onListScroll,
}: {
  items: ServiceOpsServiceDto[];
  unassociated: { pm2Name: string; reason: string }[];
  loading: boolean;
  error: boolean;
  errorMessage?: string;
  hasData: boolean;
  onRetry: () => void;
  onOpen: (id: string) => void;
  selectedId: string | null;
  isSplit: boolean;
  parentLabel: string;
  onBack: () => void;
  onListScroll?: (scrollTop: number) => void;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title="运维" variant="primary" back={{ label: parentLabel, onClick: onBack }} />

      <div
        data-testid="ops-list-scroll"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
        onScroll={(event) => onListScroll?.(event.currentTarget.scrollTop)}
      >
        {loading && !hasData ? (
          <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
            正在读取服务…
          </p>
        ) : error && !hasData ? (
          <div role="alert">
            <ManagementErrorBlock
              title={errorMessage ?? "服务加载失败，请重试。"}
              onRetry={onRetry}
            />
          </div>
        ) : (
          <>
            {error && hasData ? (
              <div className="mb-3">
                <ManagementErrorBlock
                  banner
                  tone="warning"
                  title="刷新失败，当前为上次观察结果。"
                  onRetry={onRetry}
                />
              </div>
            ) : null}
            {items.length === 0 ? (
              <EmptyState icon={<Server />} title="暂无正式服务" className="min-h-0 flex-1" />
            ) : (
              <section aria-label="正式应用">
                <SectionHeader title="正式应用" />
                <GroupedList as="ul" aria-label="正式服务列表">
                  {items.map((service, index) => {
                    const selected = isSplit && selectedId === service.targetId;
                    const previousSelected =
                      index > 0 && isSplit && selectedId === items[index - 1]?.targetId;
                    const failed =
                      service.observedState === "failed" || service.observedState === "unhealthy";
                    const reason = opsReasonContent(service.reasonCode);
                    return (
                      <li
                        key={service.targetId}
                        data-service-row={service.targetId}
                        data-selected={selected || undefined}
                      >
                        {index > 0 && !selected && !previousSelected ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-[54px] right-0 top-0 h-px bg-ds-divider"
                          />
                        ) : null}
                        <button
                          type="button"
                          aria-current={selected ? "true" : undefined}
                          onClick={() => onOpen(service.targetId)}
                          className={
                            selected
                              ? "flex min-h-[68px] w-full items-center gap-3 bg-ds-selected px-3.5 py-2.5 text-left font-ds text-ds-ink ds-focus-ring-inset min-[900px]:min-h-[56px] min-[900px]:py-2"
                              : "flex min-h-[68px] w-full items-center gap-3 px-3.5 py-2.5 text-left font-ds text-ds-ink transition-colors hover:bg-ds-hover ds-focus-ring-inset min-[900px]:min-h-[56px] min-[900px]:py-2"
                          }
                        >
                          {failed ? (
                            <div
                              aria-hidden="true"
                              className="grid size-[26px] shrink-0 place-items-center rounded-ds-icon bg-ds-danger-soft text-ds-danger [&>svg]:size-4"
                            >
                              <Server />
                            </div>
                          ) : (
                            <IconContainer
                              tone={service.observedState === "running" ? "teal" : "gray"}
                            >
                              <Server aria-hidden="true" />
                            </IconContainer>
                          )}
                          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                            <span className="min-w-0 ds-type-list ds-wrap-pretty">
                              {service.name}
                            </span>
                            <span className="min-w-0 font-ds ds-type-caption text-ds-ink-2 ds-wrap-pretty">
                              {opsProjectLabel(service)}
                            </span>
                            {failed ? (
                              <span className="mt-0.5 inline-flex items-center gap-1 font-ds ds-type-caption font-medium text-ds-danger">
                                <TriangleAlert size={16} aria-hidden="true" className="shrink-0" />
                                <span>
                                  {OPS_STATE_LABEL[service.observedState]} ·{" "}
                                  {reason?.title ?? "服务异常"}
                                </span>
                              </span>
                            ) : null}
                            {service.namespaceMismatch ? (
                              <span className="mt-0.5 inline-flex items-center gap-1 font-ds ds-type-caption font-medium text-ds-warning">
                                <TriangleAlert size={16} aria-hidden="true" className="shrink-0" />
                                <span>命名空间不一致：{service.namespace}</span>
                              </span>
                            ) : null}
                          </span>
                          {!failed ? (
                            <span className="flex shrink-0 items-center">
                              <StatusIndicator
                                tone={opsStateTone(service.observedState)}
                                label={OPS_STATE_LABEL[service.observedState]}
                                dot={service.observedState === "running"}
                              />
                            </span>
                          ) : null}
                          <ChevronRight
                            size={16}
                            aria-hidden="true"
                            className="shrink-0 text-ds-ink-3"
                          />
                        </button>
                      </li>
                    );
                  })}
                </GroupedList>
              </section>
            )}

            {unassociated.length > 0 ? (
              <section aria-label="未关联项目的 PM2 服务" className="mt-5 min-[900px]:mt-4">
                <SectionHeader title="未关联项目的 PM2 服务" />
                <GroupedList aria-label="未关联的 PM2 服务">
                  {unassociated.map((item) => (
                    <div
                      key={item.pm2Name}
                      className="flex min-h-[54px] flex-col justify-center gap-0.5 px-4 py-2.5 font-ds min-[900px]:min-h-[40px] min-[900px]:px-3.5 min-[900px]:py-2"
                    >
                      <span className="font-ds-mono text-[12.5px] leading-[19px] text-ds-ink [overflow-wrap:anywhere]">
                        {item.pm2Name}
                      </span>
                      <span className="font-ds ds-type-caption text-ds-ink-2">
                        {unassociatedReasonLabel(item.reason)}
                      </span>
                    </div>
                  ))}
                </GroupedList>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
