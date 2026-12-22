import type { ApprovalItem } from "@larness/shared";
import { Button, ErrorMessage } from "@larness/ui";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { operationError } from "@/lib/api";
import { pendingApprovals } from "@/lib/pendingApprovals";
import { useSnapshot } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";

export function PendingApproval() {
  const items = useTimelineStore((state) => state.items);
  const sessionId = useTimelineStore((state) => state.sessionId);
  const pending = pendingApprovals(items);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const index = Math.max(
    0,
    pending.findIndex((item) => item.id === selectedId),
  );
  const item = pending[index];
  if (!item) return null;
  return (
    <ApprovalPanel
      key={`${sessionId}:${item.id}`}
      item={item}
      index={index}
      total={pending.length}
      navigate={(offset) => setSelectedId(pending[index + offset]?.id ?? item.id)}
    />
  );
}

function ApprovalPanel({
  item,
  index,
  total,
  navigate,
}: {
  item: ApprovalItem;
  index: number;
  total: number;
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
  return (
    <section aria-label="待处理审批" className="ws321-pending-card is-approval">
      <div className="ws321-pending-kicker is-warning">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>需要批准</span>
        {total > 1 ? (
          <div className="ws321-pending-nav">
            <button
              type="button"
              aria-label="上一项审批"
              disabled={busy || index === 0}
              onClick={() => navigate(-1)}
            >
              <ChevronLeft size={15} aria-hidden="true" />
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
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
      <pre className="ws321-approval-command">{item.summary ?? item.impact ?? "请求执行操作"}</pre>
      {expired ? (
        <p role="status" className="ws321-pending-status">
          审批已过期，等待任务更新。
        </p>
      ) : syncing ? (
        <p role="status" className="ws321-pending-status">
          正在同步最新状态，暂不能提交审批。
        </p>
      ) : null}
      <ErrorMessage message={error} onDismiss={() => setError(null)} />
      <div className="ws321-approval-foot">
        <details className="ws321-approval-details">
          <summary>查看操作详情</summary>
          <div className="mt-1.5 space-y-1 whitespace-pre-wrap break-words">
            <div>
              {data.projects.find((project) => project.id === projectId)?.name ??
                (projectId === null
                  ? "默认工作区"
                  : workspaceStatus === "ready"
                    ? "项目不可用"
                    : "项目信息不可用")}{" "}
              · {item.toolName ?? item.serviceName ?? "操作"}
            </div>
            <div>授权范围：仅本次操作 · 风险 {item.risk ?? "—"}</div>
            {item.expiresAt !== undefined ? (
              <div>有效至 {new Date(item.expiresAt).toLocaleTimeString()}</div>
            ) : null}
            <pre className="max-h-28 overflow-auto whitespace-pre-wrap">
              {JSON.stringify(item.scope ?? {}, null, 2)}
            </pre>
          </div>
        </details>
        <div className="ws321-pending-actions">
          <Button
            appearance="v321"
            variant="primary"
            size="sm"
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
      </div>
    </section>
  );
}
