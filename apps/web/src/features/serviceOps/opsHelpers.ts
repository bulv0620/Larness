import type {
  ServiceOpsDeploymentStatus,
  ServiceOpsObservedState,
  ServiceOpsServiceDto,
} from "@larness/shared";
import type { StatusIndicatorTone } from "@larness/ui";
import { ApiError, stableErrorText } from "@/lib/api";

export const OPS_STATE_LABEL: Record<ServiceOpsObservedState, string> = {
  stopped: "已停止",
  starting: "启动中",
  running: "运行中",
  unhealthy: "不健康",
  stopping: "停止中",
  failed: "失败",
  unknown: "未知",
};

export function opsStateTone(state: ServiceOpsObservedState): StatusIndicatorTone {
  if (state === "running") return "ok";
  if (state === "failed" || state === "unhealthy") return "danger";
  if (state === "starting" || state === "stopping") return "info";
  return "idle";
}

export const OPS_DESIRED_LABEL = {
  running: "期望运行",
  stopped: "期望停止",
} as const;

export const OPS_SOURCE_LABEL = {
  "pm2-cli": "PM2 命令行",
  deployment: "部署",
} as const;

export const OPS_ACTION_LABEL = {
  start: "启动",
  stop: "停止",
  restart: "重启",
} as const;

export type OpsAction = keyof typeof OPS_ACTION_LABEL;

export interface OpsReasonContent {
  title: string;
  description?: string;
}

const OPS_REASON_CONTENT: Record<string, OpsReasonContent> = {
  PM2_MISSING: {
    title: "PM2 中已无此服务",
    description: "请在项目会话中重新部署。",
  },
  PM2_UNAVAILABLE: {
    title: "PM2 暂不可用",
    description: "请检查主机上的 PM2 环境后重试。",
  },
  PM2_UNKNOWN: {
    title: "PM2 状态未知",
    description: "请稍后刷新状态。",
  },
  PM2_IDENTITY_CONFLICT: {
    title: "PM2 服务身份冲突",
    description: "请检查同名服务或命名空间后重试。",
  },
  DEPLOY_UNAVAILABLE: {
    title: "正式服务暂不可用",
    description: "请稍后刷新状态和日志。",
  },
  DEPLOY_CONFLICT: {
    title: "服务状态或身份已变化",
    description: "请刷新后重试。",
  },
  RESOURCE_LOCKED: {
    title: "项目或服务正在执行其他操作",
    description: "请稍后重试。",
  },
  START_FAILED: {
    title: "启动失败",
  },
  HEALTH_FAILED: {
    title: "健康检查失败",
  },
  IDENTITY_MISMATCH: {
    title: "服务身份不匹配",
  },
  LOCK_LOST: {
    title: "操作锁已失效",
  },
  DEPLOY_SPEC_INVALID: {
    title: "部署配置无效",
  },
  DEPLOY_ARTIFACT_INVALID: {
    title: "部署产物不可用",
  },
};

const KNOWN_HEALTH_REASON = "HEALTH_UNVERIFIED";

export function opsReasonContent(reasonCode: string | null): OpsReasonContent | null {
  if (reasonCode === null || reasonCode === KNOWN_HEALTH_REASON) return null;
  return (
    OPS_REASON_CONTENT[reasonCode] ?? {
      title: "服务状态异常",
      description: "请刷新状态和日志后再试。",
    }
  );
}

export function opsReasonLabel(reasonCode: string | null): string | null {
  const content = opsReasonContent(reasonCode);
  return content === null ? null : content.title;
}

export function opsCanStart(service: ServiceOpsServiceDto): boolean {
  return service.observedState !== "running" && service.reasonCode !== "PM2_MISSING";
}

export function opsCanRestart(service: ServiceOpsServiceDto): boolean {
  return service.observedState !== "stopped";
}

export function opsCanStop(service: ServiceOpsServiceDto): boolean {
  return service.observedState !== "stopped";
}

export function opsControlError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "NOT_FOUND") return "服务不存在或已被移除，请刷新后重试。";
    if (
      error.code === "RESOURCE_LOCKED" ||
      error.code === "DEPLOY_CONFLICT" ||
      error.code === "CONFLICT" ||
      error.status === 409
    ) {
      return "操作失败，请刷新状态和日志后再试。";
    }
  }
  return stableErrorText(error, "操作失败，请刷新状态和日志后再试。");
}

export function opsDeployError(error: unknown): string {
  if (error instanceof ApiError && error.code === "NOT_FOUND") {
    return "服务不存在或已被移除，请返回服务列表。";
  }
  return "部署历史读取失败，请重试。";
}

export const DEPLOYMENT_STATUS_LABEL: Record<ServiceOpsDeploymentStatus, string> = {
  APPLYING: "部署中",
  HEALTH_CHECK: "健康检查",
  SUCCEEDED: "成功",
  FAILED: "失败",
  UNKNOWN: "未知",
};

export function deploymentStatusTone(status: ServiceOpsDeploymentStatus): StatusIndicatorTone {
  if (status === "SUCCEEDED") return "ok";
  if (status === "FAILED") return "danger";
  if (status === "APPLYING" || status === "HEALTH_CHECK") return "info";
  return "idle";
}

export function deploymentReasonLabel(reasonCode: string | null): string | null {
  if (reasonCode === null) return null;
  return opsReasonLabel(reasonCode) ?? "未知原因";
}

export function unassociatedReasonLabel(reason: string): string {
  switch (reason) {
    case "NAMESPACE_UNMANAGED":
      return "命名空间不受 Larness 管理";
    case "PROJECT_ASSOCIATION_MISSING":
      return "缺少项目关联";
    case "PROJECT_ASSOCIATION_INVALID":
      return "项目关联无效";
    case "PROJECT_ASSOCIATION_CONFLICT":
      return "项目关联冲突";
    default:
      return "无法关联项目";
  }
}

export function opsProjectLabel(service: ServiceOpsServiceDto): string {
  return service.projectName ?? service.projectId;
}

export function pm2QueryCommand(pm2Home: string): string {
  return `PM2_HOME='${pm2Home.replaceAll("'", "'\\''")}' pm2 list`;
}
