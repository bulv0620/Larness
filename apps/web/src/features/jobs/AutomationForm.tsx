import type { ScheduledJobDto } from "@larness/shared";
import {
  Button,
  Checkbox,
  EmptyState,
  Field,
  FieldError,
  FormSelect,
  Input,
  PageHeader,
  Switch,
  Textarea,
} from "@larness/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  MANAGEMENT_FORM_PRIMARY_CLASS,
  MANAGEMENT_FORM_TEXT_CLASS,
  ManagementErrorBlock,
} from "@/features/management/ManagementPrimitives";
import { ApiError } from "@/lib/api";
import { listModelCatalog, listProjects } from "@/lib/workspaceApi";
import { buildAutomationUrl } from "@/navigation/appRoute";
import { guardNavigation, registerLeaveGuard } from "@/navigation/unsavedGuard";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import type { AutomationNotify } from "./AutomationDetail";
import { createJob, getJob, jobKey, jobRunsKey, jobsKey, jobsSummaryKey, updateJob } from "./api";
import {
  buildJobInput,
  buildJobPatch,
  defaultJobForm,
  firstJobFormError,
  type JobFormErrors,
  type JobFormField,
  type JobFormState,
  jobErrorText,
  jobFormFromJob,
  sameJobForm,
  serverJobFieldErrors,
  splitModelKey,
  validateJobForm,
} from "./automationHelpers";

const AUTOMATION_ROOT_URL = "/?view=automation";

const FIELD_ELEMENT_ID: Record<JobFormField, string> = {
  name: "auto-name",
  project: "auto-project",
  kind: "auto-kind",
  trigger: "auto-schedule-type",
  cron: "auto-cron",
  seconds: "auto-seconds",
  timezone: "auto-timezone",
  timeout: "auto-timeout",
  missed: "auto-missed",
  source: "auto-source",
  prompt: "auto-prompt",
  approval: "auto-approval",
  model: "auto-model",
};

function fieldErrorElement(target: HTMLElement): HTMLElement | null {
  const describedBy = target.getAttribute("aria-describedby");
  if (describedBy) {
    for (const id of describedBy.split(/\s+/)) {
      if (!id) continue;
      const element = document.getElementById(id);
      if (element instanceof HTMLElement) return element;
    }
  }
  return target.closest("div")?.querySelector<HTMLElement>('[role="alert"]') ?? null;
}

function scrollFieldAboveActionBar(target: HTMLElement, actions: HTMLElement): void {
  const scroller =
    target.closest<HTMLElement>('[data-testid="automation-form-scroll"]') ??
    document.querySelector<HTMLElement>('[data-testid="automation-form-scroll"]');
  if (scroller === null) return;
  const scrollerRect = scroller.getBoundingClientRect();
  const actionsRect = actions.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const errorRect = fieldErrorElement(target)?.getBoundingClientRect() ?? null;
  const margin = 12;
  const visibleTop = Math.max(scrollerRect.top, 0) + margin;
  const visibleBottom = Math.min(actionsRect.top, scrollerRect.bottom) - margin;
  if (visibleBottom <= visibleTop) return;
  const unionTop = Math.min(targetRect.top, errorRect?.top ?? targetRect.top);
  const unionBottom = Math.max(targetRect.bottom, errorRect?.bottom ?? targetRect.bottom);
  if (unionBottom > visibleBottom) {
    scroller.scrollTop += unionBottom - visibleBottom;
  } else if (unionTop < visibleTop) {
    scroller.scrollTop -= visibleTop - unionTop;
  }
}

function focusJobField(field: JobFormField, autonomousId: string): void {
  const target =
    field === "approval"
      ? (document.getElementById(autonomousId) ??
        document.getElementById(FIELD_ELEMENT_ID.approval))
      : document.getElementById(FIELD_ELEMENT_ID[field]);
  if (!(target instanceof HTMLElement)) return;
  const actions = document.querySelector<HTMLElement>('[data-testid="automation-form-actions"]');
  if (actions === null || getComputedStyle(actions).position !== "fixed") {
    target.focus({ preventScroll: false });
    return;
  }
  target.focus({ preventScroll: true });
  scrollFieldAboveActionBar(target, actions);
}

function MissingJobError({ taskId, onBack }: { taskId: string | null; onBack: () => void }) {
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[760px] min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <PageHeader variant="detail" title="任务详情" back={{ label: "自动化", onClick: onBack }} />
      <EmptyState
        icon={<TriangleAlert />}
        title="找不到该自动化任务"
        reason={
          taskId === null
            ? "缺少有效的任务 ID，无法打开编辑页面。"
            : `任务 ID「${taskId}」不存在或已被删除。`
        }
        action={
          <Button appearance="v321" variant="primary" size="sm" onClick={onBack}>
            返回任务列表
          </Button>
        }
      />
    </div>
  );
}

export function AutomationForm({
  mode,
  taskId,
  notify,
}: {
  mode: "create" | "edit";
  taskId: string | null;
  notify: AutomationNotify;
}) {
  const nav = useAppNavigation();
  const queryClient = useQueryClient();
  const fieldBaseId = useId();
  const autonomousId = `${fieldBaseId}-autonomous`;
  const autonomousErrorId = `${fieldBaseId}-autonomous-error`;
  const [initialCreate] = useState<JobFormState | null>(() =>
    mode === "create" ? defaultJobForm() : null,
  );
  const [form, setForm] = useState<JobFormState | null>(initialCreate);
  const baselineRef = useRef<JobFormState | null>(initialCreate);
  const initializedRef = useRef(mode === "create");
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<JobFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{ field: JobFormField } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => registerLeaveGuard(() => dirtyRef.current), []);

  useLayoutEffect(() => {
    if (focusRequest === null) return;
    focusJobField(focusRequest.field, autonomousId);
    setFocusRequest(null);
  }, [autonomousId, focusRequest]);

  useEffect(() => {
    if (!form || !baselineRef.current) {
      dirtyRef.current = false;
      setDirty(false);
      return;
    }
    const next = !sameJobForm(form, baselineRef.current);
    dirtyRef.current = next;
    setDirty(next);
  }, [form]);

  const editQuery = useQuery({
    queryKey: jobKey(taskId ?? ""),
    queryFn: () => getJob(taskId ?? ""),
    enabled: mode === "edit" && taskId !== null,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });

  useEffect(() => {
    if (mode !== "edit" || initializedRef.current) return;
    if (!editQuery.data || !editQuery.isFetchedAfterMount) return;
    const initial = jobFormFromJob(editQuery.data);
    initializedRef.current = true;
    baselineRef.current = initial;
    setForm(initial);
    setErrors({});
    setFormError(null);
  }, [editQuery.data, editQuery.isFetchedAfterMount, mode]);

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: listProjects,
    enabled: form !== null,
    staleTime: 0,
    retry: false,
  });

  const catalogQuery = useQuery({
    queryKey: ["model-catalog"],
    queryFn: listModelCatalog,
    enabled: form !== null && form.kind === "agent",
    staleTime: 0,
    retry: false,
  });

  const projectOptions = useMemo(() => {
    const base = [
      { value: "", label: "默认工作区" },
      ...(projectsQuery.data ?? [])
        .filter((project) => project.kind !== "default")
        .map((project) => ({ value: project.id, label: project.name })),
    ];
    if (form?.projectId && !base.some((option) => option.value === form.projectId)) {
      const name =
        projectsQuery.data?.find((project) => project.id === form.projectId)?.name ??
        form.projectId;
      base.push({ value: form.projectId, label: name });
    }
    return base;
  }, [form?.projectId, projectsQuery.data]);

  const modelOptions = useMemo(() => {
    const base = [{ value: "", label: "继承会话默认" }];
    for (const group of catalogQuery.data?.groups ?? []) {
      for (const model of group.models) {
        if (model.visible === false) continue;
        base.push({
          value: `${group.credentialProfileId}::${model.id}`,
          label: `${group.credentialLabel} · ${model.label}`,
        });
      }
    }
    if (form?.modelKey && !base.some((option) => option.value === form.modelKey)) {
      const selection = splitModelKey(form.modelKey);
      base.push({
        value: form.modelKey,
        label: selection.model
          ? `${selection.credentialProfileId ?? "当前凭据"} · ${selection.model}`
          : form.modelKey,
      });
    }
    return base;
  }, [catalogQuery.data?.groups, form?.modelKey]);

  const update = (patch: Partial<JobFormState>, clearFields: JobFormField[] = []): void => {
    setForm((current) => (current === null ? current : { ...current, ...patch }));
    if (clearFields.length > 0) {
      setErrors((current) => {
        if (!clearFields.some((field) => current[field] !== undefined)) return current;
        const next = { ...current };
        for (const field of clearFields) delete next[field];
        return next;
      });
    }
  };

  const leave = (): void => {
    dirtyRef.current = false;
    setDirty(false);
    if (mode === "create") {
      nav.goBack(AUTOMATION_ROOT_URL);
      return;
    }
    const detailUrl = taskId === null ? AUTOMATION_ROOT_URL : buildAutomationUrl({ task: taskId });
    nav.goBack(detailUrl);
  };

  const handleCancel = (): void => {
    guardNavigation(leave);
  };

  const submit = async (): Promise<void> => {
    if (form === null || savingRef.current) return;
    const route = nav.route;
    if (
      route.view !== "automation" ||
      route.mode !== mode ||
      (mode === "edit" && (taskId === null || route.task !== taskId))
    ) {
      setFormError("任务上下文已变化，请返回任务列表后重试。");
      return;
    }
    if (mode === "edit") {
      if (taskId === null || editQuery.data === undefined || editQuery.data.id !== taskId) {
        setFormError("目标任务不存在或已失效，请返回任务列表。");
        return;
      }
    }

    const nextErrors = validateJobForm(form);
    setErrors(nextErrors);
    setFormError(null);
    const first = firstJobFormError(nextErrors);
    if (first !== null) {
      setFocusRequest({ field: first });
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const saved: ScheduledJobDto =
        mode === "edit" && editQuery.data
          ? await updateJob(editQuery.data.id, buildJobPatch(form, editQuery.data))
          : await createJob(buildJobInput(form));
      queryClient.setQueryData(jobKey(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: jobsKey });
      void queryClient.invalidateQueries({ queryKey: jobsSummaryKey });
      void queryClient.invalidateQueries({ queryKey: jobKey(saved.id) });
      void queryClient.invalidateQueries({ queryKey: jobRunsKey(saved.id) });
      dirtyRef.current = false;
      setDirty(false);
      baselineRef.current = form;
      if (!mountedRef.current) return;
      if (mode === "create") {
        nav.navigateAutomation({ task: saved.id }, { mode: "replace" });
        return;
      }
      const detailUrl = buildAutomationUrl({ task: saved.id });
      if (nav.meta?.parent?.to === detailUrl) {
        nav.goBack(detailUrl);
      } else {
        nav.navigateAutomation({ task: saved.id }, { mode: "replace" });
      }
    } catch (caught) {
      const mapped = serverJobFieldErrors(caught);
      if (Object.keys(mapped.errors).length > 0) {
        setErrors(mapped.errors);
        setFormError(null);
        const mappedFirst = firstJobFormError(mapped.errors);
        if (mappedFirst !== null) setFocusRequest({ field: mappedFirst });
      } else if (
        mapped.unmapped ||
        (caught instanceof ApiError && caught.code === "VALIDATION_ERROR")
      ) {
        setFormError("输入无效，请核对后重试。");
      } else {
        notify({
          tone: "error",
          message: jobErrorText(caught, "保存任务失败，请重试。"),
        });
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  if (mode === "edit" && taskId === null) {
    return <MissingJobError taskId={null} onBack={() => nav.goBack(AUTOMATION_ROOT_URL)} />;
  }

  if (mode === "edit" && editQuery.isError) {
    const notFound =
      editQuery.error instanceof ApiError &&
      (editQuery.error.code === "NOT_FOUND" || editQuery.error.status === 404);
    if (notFound) {
      return <MissingJobError taskId={null} onBack={() => nav.goBack(AUTOMATION_ROOT_URL)} />;
    }
    return (
      <div className="mx-auto flex min-h-0 w-full max-w-[760px] min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        <PageHeader
          variant="detail"
          title="编辑任务"
          back={{ label: "任务详情", onClick: handleCancel }}
        />
        <div role="alert">
          <ManagementErrorBlock
            title="任务详情读取失败，请重试。"
            onRetry={() => void editQuery.refetch()}
          />
        </div>
      </div>
    );
  }

  if (form === null) {
    return (
      <div className="mx-auto flex min-h-0 w-full max-w-[760px] min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        <PageHeader
          variant="detail"
          title="编辑任务"
          back={{ label: "任务详情", onClick: handleCancel }}
        />
        <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
          正在读取任务详情…
        </p>
      </div>
    );
  }

  const isEdit = mode === "edit";
  const title = isEdit ? "编辑任务" : "新建任务";

  return (
    <div
      className="mx-auto flex min-h-0 w-full max-w-[760px] min-w-0 flex-1 flex-col"
      data-testid="automation-form"
    >
      <PageHeader
        variant="detail"
        title={title}
        back={{ label: isEdit ? "任务详情" : "自动化", onClick: handleCancel }}
      />
      <div
        data-testid="automation-form-scroll"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <form
          noValidate
          data-mode={mode}
          data-task-id={isEdit ? (taskId ?? "") : ""}
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="rounded-ds-group bg-ds-content p-4 max-[899px]:pb-8 font-ds"
        >
          <div className="flex flex-col gap-4">
            <Field label="任务名称" htmlFor="auto-name" error={errors.name}>
              <Input
                id="auto-name"
                appearance="v321"
                value={form.name}
                invalid={Boolean(errors.name)}
                autoComplete="off"
                onChange={(event) => update({ name: event.target.value }, ["name"])}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2">
              <Field label="项目" htmlFor="auto-project" error={errors.project}>
                <FormSelect
                  id="auto-project"
                  label="项目"
                  appearance="v321"
                  value={form.projectId}
                  disabled={isEdit}
                  invalid={Boolean(errors.project)}
                  onValueChange={(value) => update({ projectId: value }, ["project"])}
                  options={projectOptions}
                />
              </Field>

              <Field label="类型" htmlFor="auto-kind">
                <FormSelect
                  id="auto-kind"
                  label="类型"
                  appearance="v321"
                  value={form.kind}
                  disabled={isEdit}
                  onValueChange={(value) =>
                    update({ kind: value }, ["source", "prompt", "approval"])
                  }
                  options={[
                    { value: "script", label: "脚本" },
                    { value: "agent", label: "Agent" },
                  ]}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2">
              <Field label="触发方式" htmlFor="auto-schedule-type">
                <FormSelect
                  id="auto-schedule-type"
                  label="触发方式"
                  appearance="v321"
                  value={form.scheduleType}
                  onValueChange={(value) => update({ scheduleType: value }, ["cron", "seconds"])}
                  options={[
                    { value: "cron", label: "Cron" },
                    { value: "interval", label: "固定间隔" },
                  ]}
                />
              </Field>

              {form.scheduleType === "cron" ? (
                <Field label="Cron（分 时 日 月 周）" htmlFor="auto-cron" error={errors.cron}>
                  <Input
                    id="auto-cron"
                    appearance="v321"
                    value={form.cron}
                    invalid={Boolean(errors.cron)}
                    autoComplete="off"
                    onChange={(event) => update({ cron: event.target.value }, ["cron"])}
                  />
                </Field>
              ) : (
                <Field label="间隔（秒）" htmlFor="auto-seconds" error={errors.seconds}>
                  <Input
                    id="auto-seconds"
                    appearance="v321"
                    type="number"
                    min={60}
                    max={604_800}
                    value={form.seconds}
                    invalid={Boolean(errors.seconds)}
                    onChange={(event) => update({ seconds: event.target.value }, ["seconds"])}
                  />
                </Field>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-3 min-[900px]:gap-4">
              <Field
                label="时区（IANA）"
                htmlFor="auto-timezone"
                error={errors.timezone}
                className="col-span-2 min-[900px]:col-span-1"
              >
                <Input
                  id="auto-timezone"
                  appearance="v321"
                  value={form.timezone}
                  invalid={Boolean(errors.timezone)}
                  autoComplete="off"
                  onChange={(event) => update({ timezone: event.target.value }, ["timezone"])}
                />
              </Field>

              <Field label="超时（秒）" htmlFor="auto-timeout" error={errors.timeout}>
                <Input
                  id="auto-timeout"
                  appearance="v321"
                  type="number"
                  min={60}
                  max={3_600}
                  value={form.timeoutSeconds}
                  invalid={Boolean(errors.timeout)}
                  onChange={(event) => update({ timeoutSeconds: event.target.value }, ["timeout"])}
                />
              </Field>

              <Field label="错过触发" htmlFor="auto-missed">
                <FormSelect
                  id="auto-missed"
                  label="错过触发"
                  appearance="v321"
                  value={form.missedPolicy}
                  onValueChange={(value) => update({ missedPolicy: value })}
                  options={[
                    { value: "skip", label: "跳过" },
                    { value: "run_once", label: "补跑一次" },
                  ]}
                />
              </Field>
            </div>

            {form.kind === "script" ? (
              <div className="flex flex-col gap-1.5">
                <Field label="脚本源码（Node ESM）" htmlFor="auto-source" error={errors.source}>
                  <Textarea
                    id="auto-source"
                    appearance="v321"
                    value={form.source}
                    invalid={Boolean(errors.source)}
                    spellCheck={false}
                    onChange={(event) => update({ source: event.target.value }, ["source"])}
                    className="min-h-[104px] resize-y font-ds-mono text-[13px] leading-[21px]"
                  />
                </Field>
                <p className="m-0 font-ds text-[12px] leading-[18px] text-ds-warning">
                  脚本以本机账户权限运行，可访问项目外文件和网络。
                </p>
              </div>
            ) : (
              <>
                <Field label="Agent 提示词" htmlFor="auto-prompt" error={errors.prompt}>
                  <Textarea
                    id="auto-prompt"
                    appearance="v321"
                    value={form.prompt}
                    invalid={Boolean(errors.prompt)}
                    onChange={(event) => update({ prompt: event.target.value }, ["prompt"])}
                    className="min-h-[104px] resize-y leading-relaxed"
                  />
                </Field>
                <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2">
                  <Field
                    label="审批策略"
                    htmlFor="auto-approval"
                    error={
                      errors.approval && form.approvalPolicy !== "autonomous"
                        ? errors.approval
                        : undefined
                    }
                  >
                    <FormSelect
                      id="auto-approval"
                      label="审批策略"
                      appearance="v321"
                      value={form.approvalPolicy}
                      invalid={Boolean(errors.approval)}
                      onValueChange={(value) =>
                        update({ approvalPolicy: value, autonomousConfirmed: false }, ["approval"])
                      }
                      options={[
                        { value: "readonly", label: "只读" },
                        { value: "autonomous", label: "完全自主" },
                      ]}
                    />
                  </Field>
                  <Field label="模型" htmlFor="auto-model" error={errors.model}>
                    <FormSelect
                      id="auto-model"
                      label="模型"
                      appearance="v321"
                      value={form.modelKey}
                      invalid={Boolean(errors.model)}
                      onValueChange={(value) => update({ modelKey: value }, ["model"])}
                      options={modelOptions}
                    />
                  </Field>
                </div>
                {form.approvalPolicy === "autonomous" ? (
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor={autonomousId}
                      className="flex items-start gap-2.5 rounded-ds-button border border-ds-danger-border bg-ds-danger-surface px-3 py-2.5 font-ds text-[13px] leading-[19px] text-ds-ink"
                    >
                      <Checkbox
                        id={autonomousId}
                        appearance="v321"
                        className="mt-0.5"
                        checked={form.autonomousConfirmed}
                        aria-invalid={errors.approval ? true : undefined}
                        aria-describedby={errors.approval ? autonomousErrorId : undefined}
                        onChange={(event) =>
                          update({ autonomousConfirmed: event.target.checked }, ["approval"])
                        }
                      />
                      <span>
                        我了解：该任务无人值守运行，可按完全自主策略执行已登记工具（含文件写入 /
                        命令）。程序以本机账户权限运行，可访问项目外文件和网络。
                      </span>
                    </label>
                    {errors.approval ? (
                      <FieldError id={autonomousErrorId} message={errors.approval} />
                    ) : null}
                  </div>
                ) : null}
              </>
            )}

            <div className="flex items-center justify-between gap-3 rounded-[12px] bg-ds-secondary px-3.5 py-3">
              <div className="min-w-0">
                <div className="font-ds ds-type-body [font-weight:450] text-ds-ink">启用任务</div>
                <div className="font-ds text-[12.5px] leading-[18px] text-ds-ink-2 min-[900px]:text-[12px]">
                  关闭后保留配置与历史记录，不再按计划运行。
                </div>
              </div>
              <Switch
                checked={form.enabled}
                aria-label="启用任务"
                onCheckedChange={(checked) => update({ enabled: checked })}
              />
            </div>

            {formError ? (
              <p role="alert" className="m-0 font-ds text-[13px] leading-[19px] text-ds-danger">
                {formError}
              </p>
            ) : null}

            <fieldset
              aria-label="表单操作"
              data-testid="automation-form-actions"
              className="fixed inset-x-0 bottom-0 z-[var(--ds-z-sticky)] flex min-w-0 flex-wrap items-center gap-2 border-t border-ds-divider bg-ds-content pt-3 pr-[calc(var(--ds-safe-right)+16px)] pb-[calc(var(--ds-safe-bottom)+12px)] pl-[calc(var(--ds-safe-left)+16px)] min-[900px]:static min-[900px]:z-auto min-[900px]:border-t-0 min-[900px]:bg-transparent min-[900px]:p-0"
            >
              <Button
                appearance="v321"
                variant="primary"
                size="sm"
                type="submit"
                loading={saving}
                loadingLabel="保存中…"
                className={MANAGEMENT_FORM_PRIMARY_CLASS}
              >
                {isEdit ? "保存更改" : "创建任务"}
              </Button>
              <Button
                appearance="v321"
                variant="text"
                size="sm"
                type="button"
                onClick={handleCancel}
                className={MANAGEMENT_FORM_TEXT_CLASS}
              >
                取消
              </Button>
            </fieldset>
          </div>
        </form>
      </div>
      {dirty ? <span data-dirty="true" className="sr-only" aria-live="polite" /> : null}
    </div>
  );
}
