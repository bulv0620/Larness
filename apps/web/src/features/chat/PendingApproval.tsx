import type { ApprovalItem } from "@larness/shared";
import { Button, ErrorMessage } from "@larness/ui";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { operationError } from "@/lib/api";
import { pendingApprovals } from "@/lib/pendingApprovals";
import { useSnapshot } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";

type FocusTarget = "next" | "prev" | "primary";

const toolLabels: Record<string, string> = {
  run_command: "运行本机命令",
  run_shell: "运行 Shell 命令",
  apply_patch: "修改项目文件",
  write_file: "写入项目文件",
  edit: "编辑项目文件",
  start_process: "启动后台进程",
  stop_process: "停止后台进程",
  start_project_terminal: "启动开发终端",
  send_terminal_input: "控制终端输入",
  interrupt_terminal: "中断终端",
  release_terminal_control: "释放终端控制",
  control_service_ops: "运维控制",
  git_pull: "拉取远端仓库",
  git_push: "推送远端仓库",
};

function approvalTitle(item: ApprovalItem): string {
  if (item.serviceName && !item.toolName) return "允许部署服务？";
  switch (item.toolName) {
    case "run_command":
    case "run_shell":
      return "允许运行本机命令？";
    case "apply_patch":
    case "write_file":
    case "edit":
      return "允许修改项目文件？";
    case "start_process":
    case "start_project_terminal":
      return "允许启动进程或终端？";
    case "stop_process":
    case "send_terminal_input":
    case "interrupt_terminal":
    case "release_terminal_control":
      return "允许控制进程或终端？";
    case "control_service_ops":
      return "允许执行运维控制？";
    case "git_pull":
    case "git_push":
      return "允许执行远端 Git 操作？";
    default:
      return "允许执行这项操作？";
  }
}

function riskLabel(risk: string | undefined): string {
  switch (risk) {
    case "L1":
      return "项目内修改 · 需本次批准";
    case "L2":
      return "高权限 · 逐次批准";
    case "L3":
      return "受限操作 · 默认拒绝";
    default:
      return risk ?? "未声明";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatArgument(value: string): string {
  return /\s/.test(value) ? JSON.stringify(value) : value;
}

/**
 * Context-bound approvals store the redacted parameter JSON on the line after
 * the summary. Show the human command when it is readable and keep the raw
 * summary as the fallback so no approval data disappears.
 */
function approvalCommand(item: ApprovalItem): { command: string; cwd?: string; note?: string } {
  const fallback =
    item.summary ?? (item.serviceName ? `部署 ${item.serviceName}` : item.impact) ?? "请求执行操作";
  if (!fallback.includes("\n")) return { command: fallback };
  const newline = fallback.indexOf("\n");
  const first = fallback.slice(0, newline).trim();
  const rest = fallback.slice(newline + 1).trim();
  try {
    const parsed: unknown = JSON.parse(rest);
    if (isRecord(parsed)) {
      const cwd = typeof parsed.cwd === "string" ? parsed.cwd : undefined;
      if (typeof parsed.executable === "string") {
        const args = Array.isArray(parsed.args)
          ? parsed.args.filter((value): value is string => typeof value === "string")
          : [];
        const command = [parsed.executable, ...args.map(formatArgument)].join(" ");
        return {
          command,
          ...(cwd === undefined ? {} : { cwd }),
          ...(first && first !== command ? { note: first } : {}),
        };
      }
      if (typeof parsed.command === "string") {
        return {
          command: parsed.command,
          ...(cwd === undefined ? {} : { cwd }),
          ...(first && first !== parsed.command ? { note: first } : {}),
        };
      }
    }
  } catch {
    // Keep the original first line when the trailing detail is not JSON.
  }
  return { command: first || fallback };
}

export function PendingApproval() {
  const items = useTimelineStore((state) => state.items);
  const sessionId = useTimelineStore((state) => state.sessionId);
  const pending = pendingApprovals(items);
  const pendingKey = pending.map((item) => item.id).join("|");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const index = Math.max(
    0,
    pending.findIndex((item) => item.id === selectedId),
  );
  const item = pending[index];
  const panelRef = useRef<HTMLElement>(null);
  const previousPendingRef = useRef(pendingKey);
  const navigationTargetRef = useRef<{ id: string; target: FocusTarget } | null>(null);

  useEffect(() => {
    const previous = previousPendingRef.current;
    previousPendingRef.current = pendingKey;
    const active = document.activeElement;
    const lostFocus = active === null || active === document.body;
    if (pendingKey === previous && navigationTargetRef.current === null) return;
    if (pending.length === 0) {
      navigationTargetRef.current = null;
      if (previous !== "" && lostFocus) {
        const nextPrimary = document.querySelector<HTMLButtonElement>(
          '[data-testid="pending-zone"] [data-pending-primary]',
        );
        if (nextPrimary !== null && !nextPrimary.disabled) {
          nextPrimary.focus({ preventScroll: true });
        } else {
          useNavigationStore.getState().focusComposer();
        }
      }
      return;
    }
    const panel = panelRef.current;
    if (panel === null) return;
    const target = navigationTargetRef.current;
    navigationTargetRef.current = null;
    if (!lostFocus) return;
    if (target !== null && target.id === item?.id) {
      const selector =
        target.target === "next"
          ? 'button[aria-label="下一项审批"]'
          : target.target === "prev"
            ? 'button[aria-label="上一项审批"]'
            : "[data-pending-primary]";
      const candidate = panel.querySelector<HTMLButtonElement>(selector);
      if (candidate !== null && !candidate.disabled) {
        candidate.focus({ preventScroll: true });
        return;
      }
      panel
        .querySelector<HTMLButtonElement>("[data-pending-primary]")
        ?.focus({ preventScroll: true });
      return;
    }
    if (previous !== "" && previous !== pendingKey) {
      panel
        .querySelector<HTMLButtonElement>("[data-pending-primary]")
        ?.focus({ preventScroll: true });
    }
  }, [item?.id, pending.length, pendingKey]);

  if (!item) return null;

  const navigate = (offset: number) => {
    const target = pending[index + offset];
    if (!target) return;
    navigationTargetRef.current = {
      id: target.id,
      target: offset > 0 ? "next" : "prev",
    };
    setSelectedId(target.id);
  };

  return (
    <ApprovalPanel
      key={`${sessionId}:${item.id}`}
      item={item}
      index={index}
      total={pending.length}
      panelRef={panelRef}
      navigate={navigate}
    />
  );
}

function ApprovalPanel({
  item,
  index,
  total,
  panelRef,
  navigate,
}: {
  item: ApprovalItem;
  index: number;
  total: number;
  panelRef: RefObject<HTMLElement | null>;
  navigate: (offset: number) => void;
}) {
  const resolve = useTimelineStore((state) => state.resolveApproval);
  const connection = useTimelineStore((state) => state.connection);
  const snapshot = useSnapshot();
  const { data } = snapshot;
  const workspaceStatus = snapshot.status ?? "ready";
  const syncing = connection !== "connected";
  const projectId = useNavigationStore((state) => state.projectId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const sync = () => setNow(Date.now());
    const timer = window.setInterval(sync, 1000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  const expired = item.expiresAt !== undefined && now >= item.expiresAt;
  const expireIfDue = () => {
    if (item.expiresAt === undefined || Date.now() < item.expiresAt) return false;
    setNow(Date.now());
    return true;
  };
  const decide = async (decision: "approve" | "reject") => {
    if (busy || expired || syncing) return;
    if (expireIfDue()) return;
    setBusy(true);
    setError(null);
    try {
      await resolve(item.id, decision);
    } catch (error) {
      setError(operationError(error, "审批提交失败，请重试"));
    } finally {
      setBusy(false);
    }
  };
  const projectName =
    data.projects.find((project) => project.id === projectId)?.name ??
    (projectId === null
      ? "默认工作区"
      : workspaceStatus === "ready"
        ? "项目不可用"
        : "项目信息不可用");
  const { command, cwd, note } = approvalCommand(item);
  const impact = item.impact ?? note;
  const toolLabel = item.toolName
    ? (toolLabels[item.toolName] ?? item.toolName)
    : item.serviceName
      ? "部署服务"
      : "工具操作";
  const scope = item.scope === undefined ? {} : item.scope;
  return (
    <section ref={panelRef} aria-label="待处理审批" className="ws321-pending-card is-approval">
      <div className="ws321-pending-kicker is-warning">
        <ShieldCheck size={16} aria-hidden="true" />
        <span>需要你批准</span>
        {total > 1 ? (
          <div className="ws321-pending-nav">
            <button
              type="button"
              aria-label="上一项审批"
              disabled={busy || index === 0}
              onClick={() => navigate(-1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <span>
              {index + 1}/{total}
            </span>
            <button
              type="button"
              aria-label="下一项审批"
              disabled={busy || index === total - 1}
              onClick={() => navigate(1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
      <h3 className="ws321-pending-title">{approvalTitle(item)}</h3>
      <pre className="ws321-approval-command">{command}</pre>
      <dl className="ws321-approval-facts">
        <div>
          <dt>项目</dt>
          <dd>{projectName}</dd>
        </div>
        <div>
          <dt>操作</dt>
          <dd>{toolLabel}</dd>
        </div>
        {cwd !== undefined ? (
          <div>
            <dt>工作目录</dt>
            <dd>
              <code>{cwd === "." ? "项目根目录" : cwd}</code>
            </dd>
          </div>
        ) : null}
        {item.risk !== undefined ? (
          <div>
            <dt>风险</dt>
            <dd>{riskLabel(item.risk)}</dd>
          </div>
        ) : null}
        {item.serviceName !== undefined ? (
          <div>
            <dt>目标服务</dt>
            <dd>
              {item.serviceName}
              {item.port !== undefined ? ` · 127.0.0.1:${item.port}` : ""}
            </dd>
          </div>
        ) : null}
        {item.version !== undefined ? (
          <div>
            <dt>版本</dt>
            <dd>{item.version}</dd>
          </div>
        ) : null}
        {impact !== undefined && impact !== command ? (
          <div>
            <dt>可能影响</dt>
            <dd>{impact}</dd>
          </div>
        ) : null}
        {item.expiresAt !== undefined ? (
          <div>
            <dt>有效至</dt>
            <dd>{new Date(item.expiresAt).toLocaleTimeString()}</dd>
          </div>
        ) : null}
      </dl>
      <p className="ws321-approval-meta">授权范围：仅本次操作 · 审批仅对本次执行生效</p>
      {expired ? (
        <p role="status" className="ws321-pending-status">
          审批已过期，等待任务更新。
        </p>
      ) : syncing ? (
        <p role="status" className="ws321-pending-status">
          正在同步最新状态，暂不能提交审批。
        </p>
      ) : null}
      <ErrorMessage appearance="v321" message={error} onDismiss={() => setError(null)} />
      <div className="ws321-pending-actions">
        <Button
          appearance="v321"
          variant="primary"
          size="sm"
          className="ws321-pending-primary"
          data-pending-primary="true"
          aria-label={item.toolName ? "批准执行" : "批准部署"}
          title={syncing ? "正在同步最新状态，恢复连接后可提交。" : undefined}
          disabled={busy || expired || syncing}
          onClick={() => void decide("approve")}
        >
          {busy ? "提交中…" : "批准本次"}
        </Button>
        <Button
          appearance="v321"
          variant="ghost"
          size="sm"
          title={syncing ? "正在同步最新状态，恢复连接后可提交。" : undefined}
          disabled={busy || expired || syncing}
          onClick={() => void decide("reject")}
        >
          拒绝
        </Button>
      </div>
      <details className="ws321-approval-details">
        <summary>查看操作详情</summary>
        <div className="ws321-approval-details-body">
          <pre>{typeof scope === "string" ? scope : JSON.stringify(scope, null, 2)}</pre>
        </div>
      </details>
    </section>
  );
}
