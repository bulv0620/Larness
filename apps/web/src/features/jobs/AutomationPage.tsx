import { cn, EmptyState, Toast } from "@larness/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Workflow } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LeaveGuardDialog } from "@/features/management/LeaveGuardDialog";
import { MANAGEMENT_FILL_CLASS } from "@/features/management/ManagementPrimitives";
import { useManagementLayout } from "@/features/management/ManagementShell";
import { operationError } from "@/lib/api";
import { listProjects } from "@/lib/workspaceApi";
import { AUTOMATION_ROOT_URL } from "@/navigation/appRoute";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { AutomationDetail, type AutomationNotify } from "./AutomationDetail";
import { AutomationForm } from "./AutomationForm";
import { AutomationList } from "./AutomationList";
import { jobKey, jobRunsKey, jobsKey, jobsSummaryKey, listJobs, updateJob } from "./api";
import { jobErrorText } from "./automationHelpers";

interface Notice {
  message: string;
  tone: "success" | "info" | "error";
  retry?: { label: string; run: () => void };
}

export function AutomationPage() {
  const nav = useAppNavigation();
  const { isSplit } = useManagementLayout();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const notify: AutomationNotify = (next) => {
    if (next.message === null) {
      setNotice(null);
      return;
    }
    setNotice({
      message: next.message,
      tone: next.tone ?? "info",
      ...(next.retry ? { retry: next.retry } : {}),
    });
  };

  const route = nav.route;
  const isAutomation = route.view === "automation";
  const mode = isAutomation ? route.mode : null;
  const taskId = isAutomation ? route.task : null;
  const runId = isAutomation ? route.run : null;
  const pageMode: "list" | "detail" | "create" | "edit" = !isAutomation
    ? "list"
    : mode === "create"
      ? "create"
      : mode === "edit"
        ? "edit"
        : taskId !== null
          ? "detail"
          : "list";

  const listQuery = useQuery({
    queryKey: jobsKey,
    queryFn: listJobs,
    enabled: isAutomation,
    staleTime: 0,
    retry: false,
    refetchInterval: pageMode === "list" || pageMode === "detail" ? 5_000 : false,
  });
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: listProjects,
    // Split list mode can display a read-only detail (selected first or restored
    // task), so project names are still needed even when route.task is absent.
    enabled: isAutomation && (pageMode !== "list" || isSplit),
    staleTime: 0,
    retry: false,
  });

  const refreshAfterToggle = (id: string) => {
    void queryClient.invalidateQueries({ queryKey: jobsKey });
    void queryClient.invalidateQueries({ queryKey: jobsSummaryKey });
    void queryClient.invalidateQueries({ queryKey: jobKey(id) });
    void queryClient.invalidateQueries({ queryKey: jobRunsKey(id) });
  };

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => updateJob(id, { enabled }),
    retry: false,
    onMutate: ({ id }) => {
      setTogglingId(id);
    },
    onSuccess: (_saved, variables) => {
      notify({
        tone: "success",
        message: variables.enabled ? "任务已启用" : "任务已暂停",
      });
    },
    onError: (error) => {
      notify({ tone: "error", message: jobErrorText(error, "更新任务失败，请重试。") });
    },
    onSettled: (_data, _error, variables) => {
      setTogglingId((current) => (current === variables.id ? null : current));
      refreshAfterToggle(variables.id);
    },
  });

  const savedListScrollRef = useRef(0);
  const lastTaskRef = useRef<string | null>(null);
  const previousModeRef = useRef(pageMode);
  const [autoTaskId, setAutoTaskId] = useState<string | null>(null);
  const autoSelectionSettledRef = useRef(false);
  const suppressAutoSelectRef = useRef(false);

  const handleJobLoaded = useCallback((id: string) => {
    lastTaskRef.current = id;
  }, []);

  const handleJobMissing = useCallback(() => {
    suppressAutoSelectRef.current = true;
    autoSelectionSettledRef.current = true;
  }, []);

  const handleJobDeleted = useCallback((id: string) => {
    if (lastTaskRef.current === id) lastTaskRef.current = null;
    suppressAutoSelectRef.current = true;
    autoSelectionSettledRef.current = true;
    setAutoTaskId(null);
  }, []);

  useEffect(() => {
    const container = document.querySelector<HTMLElement>('[data-testid="automation-list-scroll"]');
    const previous = previousModeRef.current;
    if (previous === "list" && pageMode !== "list" && container !== null) {
      savedListScrollRef.current = container.scrollTop;
    }
    if (previous !== "list" && pageMode === "list") {
      const top = savedListScrollRef.current;
      const focusId = lastTaskRef.current;
      const frame = window.requestAnimationFrame(() => {
        const current = document.querySelector<HTMLElement>(
          '[data-testid="automation-list-scroll"]',
        );
        if (current !== null) current.scrollTop = top;
        if (focusId !== null) {
          const row = Array.from(document.querySelectorAll<HTMLElement>("[data-job-row]")).find(
            (element) => element.getAttribute("data-job-row") === focusId,
          );
          row?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
        }
      });
      previousModeRef.current = pageMode;
      return () => window.cancelAnimationFrame(frame);
    }
    previousModeRef.current = pageMode;
  }, [pageMode]);

  useEffect(() => {
    if (!isAutomation || !isSplit || pageMode !== "list") return;
    if (autoSelectionSettledRef.current) return;
    if (lastTaskRef.current !== null || suppressAutoSelectRef.current) {
      autoSelectionSettledRef.current = true;
      return;
    }
    if (listQuery.data === undefined || listQuery.isError) return;
    autoSelectionSettledRef.current = true;
    const first = listQuery.data.items[0];
    if (first !== undefined) setAutoTaskId(first.id);
  }, [isAutomation, isSplit, pageMode, listQuery.data, listQuery.isError]);

  if (!isAutomation) return null;

  const jobs = listQuery.data?.items ?? [];
  const restoredTaskId = pageMode === "list" && isSplit ? lastTaskRef.current : null;
  const displayedTaskId =
    pageMode === "detail"
      ? taskId
      : pageMode === "list" && isSplit
        ? (restoredTaskId ?? autoTaskId)
        : null;
  const parentLabel = nav.meta?.parent?.label ?? "工作空间";

  const openListBack = () => {
    nav.goBack();
  };

  const openTask = (id: string) => {
    if (route.task !== null) {
      nav.navigateAutomation({ task: id }, { mode: "replace" });
    } else {
      nav.navigateAutomation({ task: id });
    }
  };

  const openCreate = () => {
    nav.navigateAutomation({ mode: "create" });
  };

  const openEdit = () => {
    if (displayedTaskId !== null) {
      nav.navigateAutomation({ task: displayedTaskId, mode: "edit" });
    }
  };

  const selectRun = (id: string) => {
    if (displayedTaskId === null) return;
    const target = { task: displayedTaskId, run: id };
    if (taskId !== null) {
      nav.navigateAutomation(target, { mode: "replace" });
    } else {
      nav.navigateAutomation(target);
    }
  };

  const returnToList = () => {
    if (taskId === null) {
      lastTaskRef.current = null;
      suppressAutoSelectRef.current = true;
      autoSelectionSettledRef.current = true;
      setAutoTaskId(null);
      return;
    }
    nav.goBack(AUTOMATION_ROOT_URL);
  };

  const list = (
    <AutomationList
      jobs={jobs}
      loading={listQuery.isPending}
      error={listQuery.isError}
      errorMessage={
        listQuery.isError
          ? operationError(listQuery.error, "任务列表读取失败，请刷新重试。")
          : undefined
      }
      onRetry={() => void listQuery.refetch()}
      onCreate={openCreate}
      onOpen={openTask}
      onToggle={(id, enabled) => toggleMutation.mutate({ id, enabled })}
      togglingId={togglingId}
      selectedId={displayedTaskId}
      isSplit={isSplit}
      parentLabel={parentLabel}
      onBack={openListBack}
      onListScroll={(scrollTop) => {
        savedListScrollRef.current = scrollTop;
      }}
    />
  );

  return (
    <>
      {pageMode === "create" || pageMode === "edit" ? (
        <div data-testid="automation-page" className={cn(MANAGEMENT_FILL_CLASS)}>
          <AutomationForm
            key={`${pageMode}:${taskId ?? ""}`}
            mode={pageMode}
            taskId={taskId}
            notify={notify}
          />
        </div>
      ) : (
        <div
          data-testid="automation-workspace"
          data-layout={isSplit ? "split" : "stacked"}
          className={cn(MANAGEMENT_FILL_CLASS)}
        >
          {isSplit ? (
            <div className="flex min-h-0 min-w-0 flex-1 gap-8 overflow-hidden">
              <div
                data-testid="automation-list-column"
                className="flex min-h-0 min-w-0 max-w-[350px] min-w-[300px] flex-[0_1_350px] flex-col overflow-hidden"
              >
                {list}
              </div>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                {displayedTaskId !== null ? (
                  <AutomationDetail
                    key={displayedTaskId}
                    jobId={displayedTaskId}
                    runId={pageMode === "detail" ? runId : null}
                    isSplit
                    projects={projectsQuery.data ?? []}
                    notify={notify}
                    onEdit={openEdit}
                    onSelectRun={selectRun}
                    onJobLoaded={handleJobLoaded}
                    onJobMissing={handleJobMissing}
                    onDeleted={handleJobDeleted}
                    onBackToList={returnToList}
                  />
                ) : (
                  <EmptyState
                    icon={<Workflow />}
                    title="选择一个自动化任务"
                    className="min-h-0 flex-1"
                  />
                )}
              </div>
            </div>
          ) : displayedTaskId !== null ? (
            <AutomationDetail
              key={displayedTaskId}
              jobId={displayedTaskId}
              runId={runId}
              isSplit={false}
              projects={projectsQuery.data ?? []}
              notify={notify}
              onEdit={openEdit}
              onSelectRun={selectRun}
              onJobLoaded={handleJobLoaded}
              onJobMissing={handleJobMissing}
              onDeleted={handleJobDeleted}
              onBackToList={returnToList}
            />
          ) : (
            list
          )}
        </div>
      )}
      <Toast
        appearance="v321"
        message={notice?.message ?? null}
        tone={notice?.tone ?? "info"}
        retry={notice?.retry}
        onDismiss={() => setNotice(null)}
      />
      <LeaveGuardDialog />
    </>
  );
}
