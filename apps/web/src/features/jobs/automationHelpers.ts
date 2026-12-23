import type {
  ScheduledJobApprovalPolicy,
  ScheduledJobDto,
  ScheduledJobListItemDto,
  ScheduledJobRunDto,
  ScheduledJobRunErrorCode,
  ScheduledJobRunStatus,
  ScheduledJobSchedule,
} from "@larness/shared";
import { ApiError, stableErrorText } from "@/lib/api";

export type JobSummary = ScheduledJobListItemDto | ScheduledJobDto;

export const JOB_STATUS_LABEL: Record<ScheduledJobRunStatus, string> = {
  queued: "排队中",
  running: "运行中",
  succeeded: "成功",
  failed: "失败",
  timed_out: "超时",
  cancelled: "已取消",
  interrupted: "已中断",
  skipped: "已跳过",
};

export const JOB_TRIGGER_LABEL = {
  scheduled: "计划",
  manual: "手动",
  catch_up: "补跑",
} as const;

export const JOB_KIND_LABEL = {
  script: "脚本",
  agent: "Agent",
} as const;

export const JOB_KIND_DETAIL_LABEL = {
  script: "脚本任务",
  agent: "Agent 任务",
} as const;

export type JobStatusTone = "ok" | "idle" | "warn" | "danger" | "info";

export function jobStatusTone(status: ScheduledJobRunStatus): JobStatusTone {
  switch (status) {
    case "succeeded":
      return "ok";
    case "running":
      return "info";
    case "queued":
      return "warn";
    case "failed":
    case "timed_out":
    case "interrupted":
      return "danger";
    default:
      return "idle";
  }
}

export function scheduleLabel(job: {
  schedule: Pick<ScheduledJobSchedule, "type"> & Partial<ScheduledJobSchedule>;
}): string {
  if (job.schedule.type === "cron") {
    const expression = "expression" in job.schedule ? (job.schedule.expression ?? "") : "";
    const timezone = "timezone" in job.schedule ? (job.schedule.timezone ?? "") : "";
    return `Cron ${expression} · ${timezone}`;
  }
  const seconds = "seconds" in job.schedule ? (job.schedule.seconds ?? 0) : 0;
  const timezone = "timezone" in job.schedule ? (job.schedule.timezone ?? "") : "";
  return `每 ${seconds} 秒 · ${timezone}`;
}

export function isJobFailureStatus(status: ScheduledJobRunStatus | null): boolean {
  return status === "failed" || status === "timed_out" || status === "interrupted";
}

export function jobWarning(job: JobSummary): string | null {
  if (!job.enabled) return null;
  if (job.lastStatus === "failed") return "上次运行失败";
  if (job.lastStatus === "timed_out") return "上次运行超时";
  if (job.lastStatus === "interrupted") return "上次运行已中断";
  return null;
}

function jobScheduleSummary(job: JobSummary): string {
  if (job.schedule.type === "cron") {
    const expression = "expression" in job.schedule ? (job.schedule.expression ?? "") : "";
    return expression || "Cron";
  }
  const seconds = "seconds" in job.schedule ? (job.schedule.seconds ?? 0) : 0;
  return `每 ${seconds} 秒`;
}

export function jobListMeta(job: JobSummary): string {
  const schedule = jobScheduleSummary(job);
  if (!job.enabled) return `${schedule} · 已暂停`;
  if (job.lastStatus === null) return `${schedule} · 尚未运行`;
  if (job.lastStatus === "succeeded") return `${schedule} · 上次运行成功`;
  if (isJobFailureStatus(job.lastStatus)) return schedule;
  return `${schedule} · ${JOB_STATUS_LABEL[job.lastStatus]}`;
}

export function jobDetailStatusLabel(status: ScheduledJobRunStatus | null): string {
  if (status === null) return "未运行";
  if (status === "succeeded") return "上次运行成功";
  if (status === "failed") return "上次运行失败";
  if (status === "timed_out") return "上次运行超时";
  if (status === "interrupted") return "上次运行已中断";
  return JOB_STATUS_LABEL[status];
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  if (ms < 1_000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1_000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1_000)}s`;
}

const RUN_ERROR_LABEL: Record<ScheduledJobRunErrorCode, string> = {
  JOB_SCRIPT_FAILED: "脚本执行失败",
  JOB_TIMEOUT: "执行超时",
  JOB_RUN_CANCELLED: "运行已取消",
  JOB_AGENT_FAILED: "Agent 执行失败",
  JOB_AGENT_INCOMPLETE: "Agent 未完成",
  JOB_INTERRUPTED: "运行被中断",
  JOB_OVERLAP: "上次运行仍在执行",
};

export function runErrorLabel(code: string | null): string | null {
  if (code === null) return null;
  return code in RUN_ERROR_LABEL ? RUN_ERROR_LABEL[code as ScheduledJobRunErrorCode] : null;
}

export function runSummary(run: ScheduledJobRunDto): string {
  const parts = [JOB_TRIGGER_LABEL[run.trigger], formatDuration(run.durationMs)];
  if (run.status === "failed" || run.status === "timed_out" || run.status === "interrupted") {
    const error = run.errorMessage ?? runErrorLabel(run.errorCode);
    if (error) parts.push(error);
  }
  return parts.join(" · ");
}

export function runErrorDetail(run: ScheduledJobRunDto): string | null {
  return run.errorMessage ?? runErrorLabel(run.errorCode);
}

function errorContextFallback(error: unknown, fallback: string): string {
  if (fallback === "run") {
    if (error instanceof ApiError && error.code === "CONFLICT") {
      return "任务正在运行，请等待本次运行结束。";
    }
  }
  if (fallback === "cancel") {
    if (error instanceof ApiError && error.code === "CONFLICT") {
      return "运行已结束或不可取消。";
    }
  }
  return fallback;
}

export function jobErrorText(
  error: unknown,
  fallback = "操作失败，请重试。",
  context?: "run" | "cancel",
): string {
  if (error instanceof ApiError) {
    if (error.code === "NOT_FOUND") return "任务不存在或已删除，请返回任务列表。";
    if (error.code === "CONFLICT") {
      return context === "run"
        ? "任务正在运行，请等待本次运行结束。"
        : context === "cancel"
          ? "运行已结束或不可取消。"
          : stableErrorText(error, "状态已变化，请刷新后重试。");
    }
    if (error.code === "RATE_LIMITED") return "操作过于频繁，请稍后重试。";
  }
  return stableErrorText(error, errorContextFallback(error, fallback));
}

interface ServerIssue {
  path?: unknown;
}

function serverIssues(error: unknown): ServerIssue[] {
  if (!(error instanceof ApiError) || error.code !== "VALIDATION_ERROR") return [];
  const details = error.details;
  if (typeof details !== "object" || details === null) return [];
  const raw = (details as { details?: unknown }).details;
  if (Array.isArray(raw)) return raw as ServerIssue[];
  const field = (details as { field?: unknown }).field;
  return typeof field === "string" ? [{ path: field }] : [];
}

export type JobFormField =
  | "name"
  | "project"
  | "kind"
  | "trigger"
  | "cron"
  | "seconds"
  | "timezone"
  | "timeout"
  | "missed"
  | "source"
  | "prompt"
  | "approval"
  | "model";

export type JobFormErrors = Partial<Record<JobFormField, string>>;

export interface JobFormState {
  name: string;
  projectId: string;
  kind: "script" | "agent";
  scheduleType: "cron" | "interval";
  cron: string;
  seconds: string;
  timezone: string;
  timeoutSeconds: string;
  missedPolicy: "skip" | "run_once";
  source: string;
  prompt: string;
  approvalPolicy: ScheduledJobApprovalPolicy;
  modelKey: string;
  autonomousConfirmed: boolean;
  enabled: boolean;
}

export const DEFAULT_JOB_FORM: JobFormState = {
  name: "",
  projectId: "",
  kind: "script",
  scheduleType: "cron",
  cron: "0 9 * * *",
  seconds: "300",
  timezone: "Asia/Shanghai",
  timeoutSeconds: "600",
  missedPolicy: "skip",
  source: 'console.log("hello")',
  prompt: "",
  approvalPolicy: "readonly",
  modelKey: "",
  autonomousConfirmed: false,
  enabled: true,
};

export function defaultJobForm(): JobFormState {
  let timezone = "Asia/Shanghai";
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved) timezone = resolved;
  } catch {
    // Fall back to a valid IANA zone when the environment cannot resolve one.
  }
  return { ...DEFAULT_JOB_FORM, timezone };
}

export function jobFormFromJob(job: ScheduledJobDto): JobFormState {
  return {
    name: job.name,
    projectId: job.projectId ?? "",
    kind: job.kind,
    scheduleType: job.schedule.type,
    cron: job.schedule.type === "cron" ? job.schedule.expression : "0 9 * * *",
    seconds: job.schedule.type === "interval" ? String(job.schedule.seconds) : "300",
    timezone: job.schedule.timezone,
    timeoutSeconds: String(job.timeoutSeconds),
    missedPolicy: job.missedPolicy,
    source: job.script?.source ?? 'console.log("hello")',
    prompt: job.agent?.prompt ?? "",
    approvalPolicy: job.agent?.approvalPolicy ?? "readonly",
    modelKey:
      job.agent?.model && job.agent.credentialProfileId
        ? `${job.agent.credentialProfileId}::${job.agent.model}`
        : "",
    autonomousConfirmed: job.agent?.approvalPolicy === "autonomous",
    enabled: job.enabled,
  };
}

export function sameJobForm(first: JobFormState, second: JobFormState): boolean {
  const keys = Object.keys(first) as (keyof JobFormState)[];
  return keys.every((key) => first[key] === second[key]);
}

export function splitModelKey(modelKey: string): {
  credentialProfileId: string | null;
  model: string | null;
} {
  if (!modelKey) return { credentialProfileId: null, model: null };
  const index = modelKey.indexOf("::");
  if (index < 0) return { credentialProfileId: null, model: modelKey };
  return {
    credentialProfileId: modelKey.slice(0, index),
    model: modelKey.slice(index + 2),
  };
}

const FIELD_FOCUS_ORDER: JobFormField[] = [
  "name",
  "project",
  "kind",
  "trigger",
  "cron",
  "seconds",
  "timezone",
  "timeout",
  "missed",
  "source",
  "prompt",
  "approval",
  "model",
];

export function firstJobFormError(errors: JobFormErrors): JobFormField | null {
  return FIELD_FOCUS_ORDER.find((field) => errors[field] !== undefined) ?? null;
}

export function validateJobForm(form: JobFormState): JobFormErrors {
  const errors: JobFormErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = "请填写任务名称";
  else if (name.length > 80) errors.name = "任务名称不能超过 80 个字符";

  if (form.scheduleType === "cron") {
    const expression = form.cron.trim();
    if (expression.split(/\s+/).filter(Boolean).length !== 5) {
      errors.cron = "Cron 必须是 5 字段表达式";
    } else if (expression.length > 128) {
      errors.cron = "Cron 表达式过长";
    }
  } else {
    const seconds = Number(form.seconds);
    if (!Number.isInteger(seconds) || seconds < 60) {
      errors.seconds = "间隔需为 60–604800 之间的整数（至少 60 秒）";
    } else if (seconds > 604_800) {
      errors.seconds = "间隔不能超过 604800 秒";
    }
  }

  const timezone = form.timezone.trim();
  if (!timezone) errors.timezone = "请填写 IANA 时区";
  else if (timezone.length > 64) errors.timezone = "时区名称不能超过 64 个字符";

  const timeout = Number(form.timeoutSeconds);
  if (!Number.isInteger(timeout) || timeout < 60 || timeout > 3_600) {
    errors.timeout = "超时需在 60–3600 秒之间";
  }

  if (form.kind === "script") {
    if (!form.source.trim()) errors.source = "请填写脚本源码";
    else if (form.source.length > 65_536) errors.source = "脚本源码不能超过 65536 个字符";
  } else {
    const prompt = form.prompt.trim();
    if (!prompt) errors.prompt = "请填写 Agent 提示词";
    else if (prompt.length > 10_240) errors.prompt = "Agent 提示词不能超过 10240 个字符";
    if (form.approvalPolicy === "autonomous" && !form.autonomousConfirmed) {
      errors.approval = "请先确认完全自主风险";
    }
  }

  return errors;
}

export function serverJobFieldErrors(error: unknown): {
  errors: JobFormErrors;
  unmapped: boolean;
} {
  const issues = serverIssues(error);
  const errors: JobFormErrors = {};
  for (const issue of issues) {
    const path = typeof issue.path === "string" ? issue.path : "";
    if (path === "name") errors.name = "请填写有效的任务名称（最多 80 个字符）。";
    else if (path.startsWith("schedule.expression") || path === "schedule") {
      errors.cron = "Cron 表达式无效，请检查后重试。";
    } else if (path.startsWith("schedule.timezone") || path === "timezone") {
      errors.timezone = "时区无效，请填写 IANA 时区名称。";
    } else if (path.startsWith("schedule.seconds")) {
      errors.seconds = "间隔无效，请输入 60–604800 之间的整数。";
    } else if (path === "timeoutSeconds") {
      errors.timeout = "超时需在 60–3600 秒之间";
    } else if (path.startsWith("script.source")) {
      errors.source = "请输入有效的脚本源码（最多 65536 个字符）。";
    } else if (path.startsWith("agent.prompt")) {
      errors.prompt = "请填写有效的 Agent 提示词（最多 10240 个字符）。";
    } else if (path === "agent.approvalPolicy") {
      errors.approval = "审批策略无效，请重新选择。";
    } else if (path === "agent.model" || path === "agent.credentialProfileId") {
      errors.model = "所选模型当前不可用，请改选或继承会话默认。";
    } else if (path === "projectId") {
      errors.project = "项目不存在或不可用。";
    }
  }
  return { errors, unmapped: Object.keys(errors).length === 0 && issues.length > 0 };
}

/** Build the real API payload for create or update without adding fields. */
export function buildJobInput(form: JobFormState): import("@larness/shared").ScheduledJobInput {
  const schedule: ScheduledJobSchedule =
    form.scheduleType === "cron"
      ? { type: "cron", expression: form.cron.trim(), timezone: form.timezone.trim() }
      : { type: "interval", seconds: Number(form.seconds), timezone: form.timezone.trim() };
  const base = {
    name: form.name.trim(),
    projectId: form.projectId || null,
    schedule,
    enabled: form.enabled,
    timeoutSeconds: Number(form.timeoutSeconds),
    missedPolicy: form.missedPolicy,
  };
  if (form.kind === "script") {
    return { ...base, kind: "script", script: { source: form.source } };
  }
  const selection = splitModelKey(form.modelKey);
  return {
    ...base,
    kind: "agent",
    agent: {
      prompt: form.prompt.trim(),
      model: selection.model,
      credentialProfileId: selection.credentialProfileId,
      thinking: null,
      approvalPolicy: form.approvalPolicy,
    },
  };
}

export function buildJobPatch(
  form: JobFormState,
  existing: ScheduledJobDto,
): import("@larness/shared").ScheduledJobPatch {
  const schedule: ScheduledJobSchedule =
    form.scheduleType === "cron"
      ? { type: "cron", expression: form.cron.trim(), timezone: form.timezone.trim() }
      : { type: "interval", seconds: Number(form.seconds), timezone: form.timezone.trim() };
  const base = {
    name: form.name.trim(),
    enabled: form.enabled,
    schedule,
    timeoutSeconds: Number(form.timeoutSeconds),
    missedPolicy: form.missedPolicy,
  };
  if (form.kind === "script") {
    return { ...base, script: { source: form.source } };
  }
  const selection = splitModelKey(form.modelKey);
  return {
    ...base,
    agent: {
      prompt: form.prompt.trim(),
      model: selection.model,
      credentialProfileId: selection.credentialProfileId,
      thinking: existing.agent?.thinking ?? null,
      approvalPolicy: form.approvalPolicy,
    },
  };
}
