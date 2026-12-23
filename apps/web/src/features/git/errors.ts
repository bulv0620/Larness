import { ApiError, operationError } from "@/lib/api";

export function remoteError(failure: unknown) {
  if (!(failure instanceof ApiError))
    return "Git 操作结果暂无法确认，请核对本地和远端分支状态后再试。";
  if (failure.code === "GIT_UNAVAILABLE") return "Git 暂不可用，请检查主机上的 Git 和当前仓库。";
  if (failure.status >= 500) return "Git 操作结果暂无法确认，请核对本地和远端分支状态后再试。";
  if (failure.code === "GIT_AUTH_REQUIRED")
    return "远端认证失败，请检查运行 Larness 的主机上的 Git 凭据。";
  if (failure.code === "GIT_CONFLICT") {
    switch (failure.message) {
      case "Git operation would overwrite local changes":
        return "拉取会覆盖本地未提交的改动，请先提交、暂存或移除这些文件再拉取。";
      case "Resolve conflicts before pulling":
        return "还有未解决的冲突，请先处理冲突再拉取。";
      case "Git operation cannot be applied without a merge":
        return "本地与上游分支无法快进，请先在终端处理分叉。";
      case "Git push requires integrating upstream changes":
        return "上游分支有新提交，请先拉取并处理可能的分叉。";
      case "Git command timed out":
        return "Git 操作超时，请核对本地和远端分支状态后再试。";
      default:
        return "Git 操作未完成，请核对当前分支、上游和工作区状态后再试。";
    }
  }
  return operationError(failure, "Git 操作失败，请核对状态后重试。");
}

export function localError(failure: unknown) {
  if (!(failure instanceof ApiError)) return "Git 操作失败，请核对状态后重试。";
  if (failure.code === "VERSION_CONFLICT") return "Git 状态已变化，请在列表刷新后重新选择。";
  if (failure.code === "GIT_CONFLICT") {
    // A local action carries its reason only in the message; name the two that
    // a user can act on instead of the generic retry advice.
    switch (failure.message) {
      case "Project is locked by another writer":
        return "项目正被其他写入者占用（Agent 运行或终端命令），请等它结束后重试。";
      case "Repository changed before the Git action executed":
        return "Git 状态在操作执行前发生了变化，请在列表刷新后重新选择。";
      case "Git command timed out":
        return "Git 操作超时，请核对工作区状态后重试。";
      default:
        return "Git 拒绝了这次操作，请核对工作区状态后重试。";
    }
  }
  return operationError(failure, "Git 操作失败，请核对状态后重试。");
}
