import { cn, Toast } from "@larness/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { LeaveGuardDialog } from "@/features/management/LeaveGuardDialog";
import { MANAGEMENT_CONTENT_CLASS } from "@/features/management/ManagementPrimitives";
import { useManagementLayout } from "@/features/management/ManagementShell";
import { listProjects } from "@/lib/workspaceApi";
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
    enabled: isAutomation && pageMode !== "list",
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

  useEffect(() => {
    const container = document.querySelector<HTMLElement>('[data-testid="manage-scroll"]');
    const previous = previousModeRef.current;
    if (previous === "list" && pageMode !== "list") {
      savedListScrollRef.current = container?.scrollTop ?? 0;
      if (taskId !== null) lastTaskRef.current = taskId;
    }
    if (pageMode === "detail" && taskId !== null) {
      lastTaskRef.current = taskId;
    }
    if (previous !== "list" && pageMode === "list" && container) {
      const top = savedListScrollRef.current;
      const focusId = lastTaskRef.current;
      const frame = window.requestAnimationFrame(() => {
        container.scrollTop = top;
        if (focusId !== null) {
          const row = Array.from(container.querySelectorAll<HTMLElement>("[data-job-row]")).find(
            (element) => element.getAttribute("data-job-row") === focusId,
          );
          row?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
        }
      });
      previousModeRef.current = pageMode;
      return () => window.cancelAnimationFrame(frame);
    }
    previousModeRef.current = pageMode;
  }, [pageMode, taskId]);

  if (!isAutomation) return null;

  const jobs = listQuery.data?.items ?? [];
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
    if (taskId !== null) {
      nav.navigateAutomation({ task: taskId, mode: "edit" });
    }
  };

  const selectRun = (id: string) => {
    if (taskId !== null) {
      nav.navigateAutomation({ task: taskId, run: id }, { mode: "replace" });
    }
  };

  const list = (
    <AutomationList
      jobs={jobs}
      loading={listQuery.isPending}
      error={listQuery.isError}
      onRetry={() => void listQuery.refetch()}
      onCreate={openCreate}
      onOpen={openTask}
      onToggle={(id, enabled) => toggleMutation.mutate({ id, enabled })}
      togglingId={togglingId}
      selectedId={taskId}
      isSplit={isSplit}
      parentLabel={parentLabel}
      onBack={openListBack}
    />
  );

  return (
    <>
      {pageMode === "create" || pageMode === "edit" ? (
        <div data-testid="automation-page" className={MANAGEMENT_CONTENT_CLASS}>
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
          className={cn(MANAGEMENT_CONTENT_CLASS)}
        >
          {isSplit ? (
            <div className="grid grid-cols-[minmax(300px,350px)_minmax(0,1fr)] items-start gap-8">
              <div className="min-w-0">{list}</div>
              <div className="min-w-0">
                {taskId !== null ? (
                  <AutomationDetail
                    key={taskId}
                    jobId={taskId}
                    runId={runId}
                    isSplit
                    projects={projectsQuery.data ?? []}
                    notify={notify}
                    onEdit={openEdit}
                    onSelectRun={selectRun}
                  />
                ) : (
                  <div className="px-1 py-2 font-ds text-ds-ink-2">
                    <p className="m-0 text-[15px] leading-[22px] [font-weight:450]">
                      选择一个自动化任务
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : taskId !== null ? (
            <AutomationDetail
              key={taskId}
              jobId={taskId}
              runId={runId}
              isSplit={false}
              projects={projectsQuery.data ?? []}
              notify={notify}
              onEdit={openEdit}
              onSelectRun={selectRun}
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
