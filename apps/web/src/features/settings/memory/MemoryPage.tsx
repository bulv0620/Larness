import type { MemoryDto } from "@larness/shared";
import { DEFAULT_PROJECT_ID, type MemoryBudget } from "@larness/shared";
import {
  Button,
  EmptyState,
  ErrorState,
  FormSelect,
  GroupedList,
  PageHeader,
  SectionHeader,
  StatusIndicator,
  Switch,
  Toast,
} from "@larness/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, ChevronRight, Pin, Plus, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LeaveGuardDialog } from "@/features/management/LeaveGuardDialog";
import { useManagementLayout } from "@/features/management/ManagementShell";
import { listGlobalMemories, listProjectMemories, memoryKeys } from "@/features/memory/api";
import { ApiError } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import { getProject, listProjects, updateProject } from "@/lib/workspaceApi";
import type { SettingsTarget } from "@/navigation/appRoute";
import { registerLeaveGuard } from "@/navigation/unsavedGuard";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { useNavigationStore } from "@/stores/navigationStore";
import { MemoryCreate } from "./MemoryCreate";
import { MemoryDetail } from "./MemoryDetail";
import {
  formatMemoryBytes,
  type MemoryFilterStatus,
  type MemoryNotice,
  type MemoryNotify,
  memoryBudgetPercent,
  memoryErrorMessage,
  memoryStatusLabel,
  memoryStatusOptions,
  memoryStatusToneClass,
} from "./memoryHelpers";

function MemoryStatusBadge({ status }: { status: MemoryDto["status"] }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 font-ds ds-type-caption font-medium ${memoryStatusToneClass(status)}`}
    >
      {memoryStatusLabel(status)}
    </span>
  );
}

function BudgetBar({ budget }: { budget: MemoryBudget }) {
  const percent = memoryBudgetPercent(budget);
  return (
    <div data-testid="memory-budget">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 font-ds ds-type-caption text-ds-ink-2">
        <span>
          {budget.activeCount} / {budget.limits.activeCount} 条生效中
        </span>
        <span>
          {formatMemoryBytes(budget.activeBytes)} / {formatMemoryBytes(budget.limits.activeBytes)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="记忆预算"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ds-secondary"
      >
        <div
          className={`h-full rounded-full ${percent >= 90 ? "bg-ds-danger" : "bg-ds-accent"}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="mt-1 flex flex-wrap justify-between gap-2 font-ds ds-type-caption text-ds-ink-3">
        <span>待审核 {budget.reviewCount}</span>
        <span>
          总占用 {formatMemoryBytes(budget.totalBytes)} /{" "}
          {formatMemoryBytes(budget.limits.totalBytes)}
        </span>
      </div>
    </div>
  );
}

function PanelHeader({ isSplit, title }: { isSplit: boolean; title: string }) {
  return isSplit ? (
    <h2 className="m-0 mb-4 font-ds text-[18px] leading-[24px] font-semibold tracking-[-0.018em] text-ds-ink">
      {title}
    </h2>
  ) : null;
}

export function MemoryPage() {
  const nav = useAppNavigation();
  const queryClient = useQueryClient();
  const { isSplit, isDesktop } = useManagementLayout();
  const route = nav.route;
  const routeScope = route.view === "settings" && route.section === "memory" ? route.scope : null;
  const routeProject =
    route.view === "settings" && route.section === "memory" ? route.project : null;
  const memory = route.view === "settings" && route.section === "memory" ? route.memory : null;
  const currentProjectId = useNavigationStore((state) => state.projectId);
  const [status, setStatus] = useState<MemoryFilterStatus>("active");
  const [notice, setNotice] = useState<MemoryNotice | null>(null);
  const [projectBusy, setProjectBusy] = useState(false);
  const dirtyRef = useRef(false);
  const mountedRef = useRef(true);
  const projectBusyRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const setDirty = useCallback((next: boolean) => {
    dirtyRef.current = next;
  }, []);

  useEffect(() => registerLeaveGuard(() => dirtyRef.current), []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: changing the scoped route resets any pending dirty flag.
  useEffect(() => {
    setDirty(false);
  }, [routeScope, routeProject, memory, setDirty]);

  const notify = useCallback<MemoryNotify>((next) => {
    if (mountedRef.current) setNotice(next);
  }, []);

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: listProjects,
    enabled: !USE_MOCKS,
    staleTime: 0,
    retry: false,
  });
  const projectsPending = !USE_MOCKS && projectsQuery.isPending;
  const selectableProjects = useMemo(
    () =>
      USE_MOCKS
        ? []
        : (projectsQuery.data ?? []).filter(
            (project) => project.kind !== "default" && project.id !== DEFAULT_PROJECT_ID,
          ),
    [projectsQuery.data],
  );

  const resolved = (() => {
    if (projectsPending) return { scope: "global" as const, projectId: null, fallback: false };
    if (routeScope === "global")
      return { scope: "global" as const, projectId: null, fallback: false };
    if (routeScope === "project") {
      if (
        routeProject !== null &&
        selectableProjects.some((project) => project.id === routeProject)
      ) {
        return { scope: "project" as const, projectId: routeProject, fallback: false };
      }
      return { scope: "global" as const, projectId: null, fallback: true };
    }
    if (
      currentProjectId !== null &&
      currentProjectId !== DEFAULT_PROJECT_ID &&
      selectableProjects.some((project) => project.id === currentProjectId)
    ) {
      return { scope: "project" as const, projectId: currentProjectId, fallback: false };
    }
    return { scope: "global" as const, projectId: null, fallback: false };
  })();
  const scope = resolved.scope;
  const projectId = resolved.projectId;

  const listEnabled = !USE_MOCKS && !projectsPending && (scope === "global" || projectId !== null);
  const listQueryKey =
    scope === "project" && projectId !== null
      ? memoryKeys.projectList(projectId, { status, limit: 200 })
      : memoryKeys.globalList({ status, limit: 200 });
  const listQuery = useQuery({
    queryKey: listQueryKey,
    queryFn: () =>
      scope === "project" && projectId !== null
        ? listProjectMemories(projectId, { status, limit: 200 })
        : listGlobalMemories({ status, limit: 200 }),
    enabled: listEnabled,
    staleTime: 0,
    retry: false,
  });

  const lookupParams = { limit: 200 };
  const detailId = memory !== null && memory !== "new" ? memory : null;
  const foundInList =
    detailId !== null ? listQuery.data?.items.find((item) => item.id === detailId) : undefined;
  const needsLookup =
    detailId !== null && listEnabled && listQuery.isSuccess && foundInList === undefined;
  const lookupQuery = useQuery({
    queryKey:
      scope === "project" && projectId !== null
        ? memoryKeys.projectList(projectId, lookupParams)
        : memoryKeys.globalList(lookupParams),
    queryFn: () =>
      scope === "project" && projectId !== null
        ? listProjectMemories(projectId, lookupParams)
        : listGlobalMemories(lookupParams),
    enabled: needsLookup,
    staleTime: 0,
    retry: false,
  });
  const selectedItem =
    foundInList ??
    (needsLookup ? lookupQuery.data?.items.find((item) => item.id === detailId) : undefined);

  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject(projectId ?? ""),
    enabled: !USE_MOCKS && !projectsPending && scope === "project" && projectId !== null,
    staleTime: 0,
    retry: false,
  });

  const memoryDisabledError =
    listQuery.error instanceof ApiError && listQuery.error.code === "MEMORY_DISABLED";
  const projectMemoryDisabled =
    scope === "project" &&
    (projectQuery.data?.settings.memory.enabled === false ||
      (projectQuery.data === undefined && memoryDisabledError));
  const listLoading =
    !USE_MOCKS &&
    listEnabled &&
    (listQuery.isPending || (memoryDisabledError && listQuery.isFetching));
  const listError =
    !USE_MOCKS &&
    listEnabled &&
    listQuery.isError &&
    !projectMemoryDisabled &&
    !(memoryDisabledError && listQuery.isFetching);
  const items = listQuery.data?.items ?? [];
  const budget = listQuery.data?.budget;

  const splitWithDetail = isSplit && memory !== null;
  const isNarrowDetail = memory !== null && !splitWithDetail;
  const widthClass = splitWithDetail ? "max-w-[1120px]" : "max-w-[800px]";
  const parentLabel = nav.meta?.parent?.label ?? "设置";

  const detailLoading =
    detailId !== null &&
    !USE_MOCKS &&
    !projectsPending &&
    listEnabled &&
    (listQuery.isPending || (needsLookup && lookupQuery.isPending));
  const detailError =
    detailId !== null &&
    !USE_MOCKS &&
    !projectsPending &&
    listEnabled &&
    (listQuery.isError || (needsLookup && lookupQuery.isError));

  const listTarget = (): SettingsTarget =>
    scope === "project" && projectId !== null
      ? { section: "memory", scope: "project", project: projectId }
      : { section: "memory", scope: "global" };

  const switchScope = (nextScope: "project" | "global", nextProjectId?: string | null): void => {
    if (nextScope === "global") {
      nav.navigateSettings(
        { section: "memory", scope: "global", memory: null },
        { mode: "replace" },
      );
      return;
    }
    const project = nextProjectId ?? projectId ?? selectableProjects[0]?.id ?? null;
    if (project === null) return;
    nav.navigateSettings(
      { section: "memory", scope: "project", project, memory: null },
      { mode: "replace" },
    );
  };

  const openMemory = (id: string): void => {
    nav.navigateSettings(
      { ...listTarget(), memory: id },
      { mode: memory !== null ? "replace" : "push" },
    );
  };

  const openCreate = (): void => {
    nav.navigateSettings(
      { ...listTarget(), memory: "new" },
      { mode: memory !== null ? "replace" : "push" },
    );
  };

  const returnToList = (): void => {
    nav.navigateSettings(listTarget(), { mode: "replace" });
  };

  const retryDetail = (): void => {
    if (listQuery.isError) void listQuery.refetch();
    if (lookupQuery.isError) void lookupQuery.refetch();
  };

  const toggleProjectSetting = async (key: "enabled" | "globalEnabled"): Promise<void> => {
    if (projectId === null || projectBusyRef.current || projectQuery.data === undefined) {
      return;
    }
    const memorySettings = projectQuery.data.settings.memory;
    const next =
      key === "enabled"
        ? { ...memorySettings, enabled: !memorySettings.enabled }
        : { ...memorySettings, globalEnabled: !memorySettings.globalEnabled };
    projectBusyRef.current = true;
    setProjectBusy(true);
    try {
      await updateProject(projectId, { settings: { memory: next } });
      await queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
      await queryClient.invalidateQueries({ queryKey: memoryKeys.all });
      notify({ tone: "success", message: "项目记忆设置已更新" });
    } catch (cause) {
      notify({
        tone: "error",
        message: memoryErrorMessage(cause, "更新项目记忆设置失败"),
      });
    } finally {
      projectBusyRef.current = false;
      if (mountedRef.current) setProjectBusy(false);
    }
  };

  const emptyTitle =
    status === "review"
      ? "没有待审核的记忆"
      : status === "evicted"
        ? "没有已遗忘的记忆"
        : "还没有记忆";

  return (
    <div
      data-testid="memory-page"
      data-layout={isSplit ? "split" : "stacked"}
      className={`mx-auto flex min-h-[calc(100dvh-64px)] w-full ${widthClass} flex-col px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12`}
    >
      {!isNarrowDetail ? (
        <PageHeader
          title="记忆与偏好"
          variant="responsive"
          back={{ label: parentLabel, onClick: () => nav.goBack() }}
        />
      ) : null}

      {projectsPending ? (
        <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
          正在读取项目…
        </p>
      ) : (
        <>
          {!isNarrowDetail ? (
            <div className="mb-4 flex flex-col gap-3">
              <div className="rounded-ds-group bg-ds-content px-1.5 py-2 min-[900px]:px-3.5 min-[900px]:py-3">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2 min-[900px]:flex-nowrap min-[900px]:items-end min-[900px]:gap-x-3">
                  <fieldset className="m-0 min-w-0 border-0 p-0">
                    <legend
                      className={
                        isDesktop ? "mb-1 p-0 font-ds ds-type-group-label text-ds-ink-2" : "sr-only"
                      }
                    >
                      作用域
                    </legend>
                    <div className="flex min-h-11 w-fit items-center rounded-ds-button border border-ds-interactive bg-ds-content min-[900px]:min-h-9 min-[900px]:p-0.5">
                      <button
                        type="button"
                        aria-pressed={scope === "project"}
                        disabled={selectableProjects.length === 0}
                        onClick={() =>
                          switchScope("project", projectId ?? selectableProjects[0]?.id ?? null)
                        }
                        className={`inline-flex min-h-11 items-center justify-center rounded-ds-control px-1.5 font-ds text-[13px] font-medium transition-colors ds-focus-ring min-[900px]:min-h-8 min-[900px]:px-2 disabled:cursor-not-allowed disabled:text-ds-disabled ${
                          scope === "project"
                            ? "bg-ds-selected text-ds-brand"
                            : "text-ds-ink-2 hover:bg-ds-hover hover:text-ds-ink"
                        }`}
                      >
                        项目记忆
                      </button>
                      <button
                        type="button"
                        aria-pressed={scope === "global"}
                        onClick={() => switchScope("global")}
                        className={`inline-flex min-h-11 items-center justify-center rounded-ds-control px-1.5 font-ds text-[13px] font-medium transition-colors ds-focus-ring min-[900px]:min-h-8 min-[900px]:px-2 ${
                          scope === "global"
                            ? "bg-ds-selected text-ds-brand"
                            : "text-ds-ink-2 hover:bg-ds-hover hover:text-ds-ink"
                        }`}
                      >
                        跨项目偏好
                      </button>
                    </div>
                  </fieldset>
                  {scope === "project" ? (
                    <div className="min-w-[80px] flex-1 min-[900px]:w-[240px] min-[900px]:flex-none">
                      <FormSelect
                        appearance="v321"
                        label="项目"
                        showLabel={isDesktop}
                        value={projectId ?? ""}
                        className="px-2.5 min-[900px]:px-3"
                        options={selectableProjects.map((project) => ({
                          value: project.id,
                          label: project.name,
                        }))}
                        onValueChange={(value) => switchScope("project", value)}
                      />
                    </div>
                  ) : null}
                  <div className="min-w-[84px] min-[900px]:w-[130px] min-[900px]:shrink-0">
                    <FormSelect
                      appearance="v321"
                      label="状态"
                      showLabel={isDesktop}
                      value={status}
                      className="px-2.5 min-[900px]:px-3"
                      options={memoryStatusOptions}
                      onValueChange={(value) => setStatus(value as MemoryFilterStatus)}
                    />
                  </div>
                </div>
                {resolved.fallback ? (
                  <p
                    role="status"
                    className="mt-2 px-2 font-ds ds-type-caption text-ds-ink-2 min-[900px]:px-0"
                  >
                    未选择有效项目，当前显示跨项目偏好。
                  </p>
                ) : null}
                {budget !== undefined ? (
                  <div className="mt-2.5 border-t border-ds-divider px-2 pt-2 min-[900px]:mt-3 min-[900px]:px-0 min-[900px]:pt-2.5">
                    <BudgetBar budget={budget} />
                  </div>
                ) : null}
              </div>
              {scope === "project" && projectId !== null ? (
                projectQuery.isPending ? (
                  <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
                    正在读取项目设置…
                  </p>
                ) : projectQuery.isError ? (
                  <ErrorState
                    banner
                    title="项目记忆设置读取失败"
                    description="无法读取当前的记忆开关，请稍后重试。"
                    action={
                      <Button
                        appearance="v321"
                        variant="secondary"
                        size="sm"
                        onClick={() => void projectQuery.refetch()}
                      >
                        重试
                      </Button>
                    }
                  />
                ) : projectQuery.data !== undefined ? (
                  <GroupedList aria-label="项目记忆设置">
                    <div className="divide-y divide-ds-divider">
                      <div className="flex min-h-[54px] items-center justify-between gap-3 px-3.5 py-1 min-[900px]:min-h-[36px] min-[900px]:py-0">
                        <span className="font-ds ds-type-list text-ds-ink">启用项目记忆</span>
                        <Switch
                          checked={projectQuery.data.settings.memory.enabled}
                          disabled={projectBusy}
                          aria-label="启用项目记忆"
                          onCheckedChange={() => void toggleProjectSetting("enabled")}
                        />
                      </div>
                      <div className="flex min-h-[54px] items-center justify-between gap-3 px-3.5 py-1 min-[900px]:min-h-[36px] min-[900px]:py-0">
                        <span className="font-ds ds-type-list text-ds-ink">允许跨项目偏好</span>
                        <Switch
                          checked={projectQuery.data.settings.memory.globalEnabled}
                          disabled={projectBusy}
                          aria-label="允许跨项目偏好"
                          onCheckedChange={() => void toggleProjectSetting("globalEnabled")}
                        />
                      </div>
                    </div>
                  </GroupedList>
                ) : null
              ) : null}
            </div>
          ) : null}

          <div
            className={
              splitWithDetail
                ? "grid grid-cols-[minmax(300px,350px)_minmax(0,1fr)] items-start gap-8"
                : "flex flex-1 flex-col"
            }
          >
            {!isNarrowDetail ? (
              <div key="list" className="flex min-w-0 flex-1 flex-col">
                <section aria-label="记忆列表" className="flex min-w-0 flex-1 flex-col">
                  <SectionHeader
                    title="记忆"
                    action={
                      projectMemoryDisabled ||
                      (!listLoading && !listError && items.length === 0) ? (
                        projectMemoryDisabled ? (
                          <Button
                            appearance="v321"
                            variant="secondary"
                            size="sm"
                            leading={<Plus size={16} aria-hidden="true" />}
                            disabled
                            onClick={openCreate}
                          >
                            新建记忆
                          </Button>
                        ) : undefined
                      ) : (
                        <Button
                          appearance="v321"
                          variant="secondary"
                          size="sm"
                          leading={<Plus size={16} aria-hidden="true" />}
                          onClick={openCreate}
                        >
                          新建记忆
                        </Button>
                      )
                    }
                  />
                  {projectMemoryDisabled ? (
                    <EmptyState icon={<Brain />} title="项目记忆已停用" size="compact" />
                  ) : listLoading ? (
                    <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
                      正在读取记忆…
                    </p>
                  ) : listError ? (
                    <ErrorState
                      banner
                      title="记忆读取失败"
                      description="无法读取当前作用域的记忆，请稍后重试。"
                      action={
                        <Button
                          appearance="v321"
                          variant="secondary"
                          size="sm"
                          onClick={() => void listQuery.refetch()}
                        >
                          重试
                        </Button>
                      }
                    />
                  ) : items.length === 0 ? (
                    <EmptyState
                      icon={<Brain />}
                      title={emptyTitle}
                      action={
                        <Button
                          appearance="v321"
                          variant="primary"
                          size="sm"
                          leading={<Plus size={16} aria-hidden="true" />}
                          onClick={openCreate}
                        >
                          新建记忆
                        </Button>
                      }
                    />
                  ) : (
                    <ul className="m-0 list-none overflow-hidden rounded-ds-group bg-ds-content p-0">
                      {items.map((item) => {
                        const selected = isSplit && memory === item.id;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              aria-current={selected ? "true" : undefined}
                              onClick={() => openMemory(item.id)}
                              className={`ds-list-row flex min-h-[68px] w-full items-center gap-3 px-3.5 py-2.5 text-left font-ds text-ds-ink transition-colors ds-focus-ring-inset min-[900px]:min-h-[56px] min-[900px]:py-1.5 ${
                                selected
                                  ? "bg-ds-selected hover:bg-ds-selected"
                                  : "hover:bg-ds-hover"
                              }`}
                            >
                              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                  <span className="min-w-0 break-words font-ds ds-type-list text-current">
                                    {item.title}
                                  </span>
                                  {item.pinned ? (
                                    <span
                                      role="img"
                                      aria-label="已固定"
                                      className="shrink-0 text-ds-brand"
                                    >
                                      <Pin size={13} fill="currentColor" aria-hidden="true" />
                                    </span>
                                  ) : null}
                                </span>
                                <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 font-ds ds-type-caption text-ds-ink-2">
                                  <MemoryStatusBadge status={item.status} />
                                  <span>{item.kind}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="min-w-0 break-all font-ds-mono">{item.key}</span>
                                  {item.stale ? (
                                    <StatusIndicator
                                      tone="warn"
                                      icon={<TriangleAlert />}
                                      label="待复核"
                                    />
                                  ) : null}
                                </span>
                              </span>
                              <ChevronRight
                                size={16}
                                aria-hidden="true"
                                className="shrink-0 text-ds-ink-3"
                              />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            ) : null}

            {memory !== null ? (
              <div key="detail" className="min-w-0">
                {memory === "new" ? (
                  <MemoryCreate
                    scope={scope}
                    projectId={projectId}
                    isSplit={splitWithDetail}
                    notify={notify}
                    onDirtyChange={setDirty}
                  />
                ) : detailLoading ? (
                  <div className="min-w-0">
                    <PanelHeader isSplit={splitWithDetail} title="记忆详情" />
                    {!splitWithDetail ? (
                      <PageHeader
                        title="记忆详情"
                        variant="detail"
                        back={{ label: "记忆与偏好", onClick: () => nav.goBack() }}
                      />
                    ) : null}
                    <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
                      正在读取记忆…
                    </p>
                  </div>
                ) : detailError ? (
                  <div className="min-w-0">
                    <PanelHeader isSplit={splitWithDetail} title="记忆详情" />
                    {!splitWithDetail ? (
                      <PageHeader
                        title="记忆详情"
                        variant="detail"
                        back={{ label: "记忆与偏好", onClick: () => nav.goBack() }}
                      />
                    ) : null}
                    <ErrorState
                      banner
                      title="记忆读取失败"
                      description="无法读取这条记忆，请稍后重试。"
                      action={
                        <Button
                          appearance="v321"
                          variant="secondary"
                          size="sm"
                          onClick={retryDetail}
                        >
                          重试
                        </Button>
                      }
                    />
                  </div>
                ) : selectedItem === undefined ? (
                  <div className="min-w-0" data-testid="memory-missing">
                    <PanelHeader isSplit={splitWithDetail} title="记忆详情" />
                    {!splitWithDetail ? (
                      <PageHeader
                        title="记忆详情"
                        variant="detail"
                        back={{ label: "记忆与偏好", onClick: () => nav.goBack() }}
                      />
                    ) : null}
                    <EmptyState
                      icon={<Brain />}
                      title="找不到该记忆"
                      action={
                        <Button
                          appearance="v321"
                          variant="secondary"
                          size="sm"
                          onClick={returnToList}
                        >
                          返回记忆与偏好
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <MemoryDetail
                    key={`${scope}:${projectId ?? ""}:${selectedItem.id}`}
                    item={selectedItem}
                    projectId={projectId}
                    isSplit={splitWithDetail}
                    notify={notify}
                    onDirtyChange={setDirty}
                  />
                )}
              </div>
            ) : null}
          </div>
        </>
      )}

      <LeaveGuardDialog />

      <Toast
        appearance="v321"
        message={notice?.message ?? null}
        tone={notice?.tone ?? "success"}
        onDismiss={() => setNotice(null)}
      />
    </div>
  );
}
