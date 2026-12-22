import type { ProcessDto } from "@larness/shared";
import { Button, ConfirmDialog, ErrorMessage, IconButton } from "@larness/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, RefreshCw, Server, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  listProcesses,
  processesKey,
  processKey,
  readProcess,
  readProcessOutput,
  stopProcess,
} from "@/features/processes/api";
import { operationError } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import type { WindowTab } from "@/lib/windowTypes";
import { useWindowStore } from "@/stores/windowStore";

function statusLabel(status: ProcessDto["status"]) {
  switch (status) {
    case "RUNNING":
      return "运行中";
    case "STARTING":
      return "启动中";
    case "STOPPING":
      return "停止中";
    case "STOPPED":
      return "已停止";
    case "FAILED":
      return "失败";
    default:
      return "已退出";
  }
}

function statusTone(status: ProcessDto["status"]) {
  return status === "RUNNING"
    ? "is-ok"
    : status === "FAILED"
      ? "is-danger"
      : status === "STARTING" || status === "STOPPING"
        ? "is-warn"
        : "is-idle";
}

function MockServiceWindow({ tab }: { tab: WindowTab }) {
  const { data } = useSnapshot();
  const services = data.services.filter((service) => service.projectId === tab.projectId);
  return (
    <div className="res321-service-panel">
      <div className="res321-service-head">
        <span className="res321-service-head-icon" aria-hidden="true">
          <Server size={16} />
        </span>
        <span className="res321-service-head-title">服务</span>
        <span className="res321-service-head-count">{services.length}</span>
      </div>
      <div className="res321-service-body">
        {services.length === 0 ? (
          <p className="res321-service-empty">当前项目暂无后台服务</p>
        ) : (
          <ul className="res321-service-list">
            {services.map((service) => (
              <li key={service.id} className="res321-service-item">
                <span className="res321-service-icon" aria-hidden="true">
                  <Server size={17} />
                </span>
                <span className="res321-service-info">
                  <strong>{service.name}</strong>
                  <small>
                    {service.status === "running" ? "运行中" : service.status} · {service.port}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ServiceWindow({ tab, active = true }: { tab: WindowTab; active?: boolean }) {
  if (USE_MOCKS) return <MockServiceWindow tab={tab} />;
  const projectId = tab.projectId;
  if (!projectId) {
    return <div className="res321-service-empty-state">选择一个项目后查看服务</div>;
  }
  return (
    <ProcessServiceWindow
      key={`${projectId}:${tab.resourceId}`}
      projectId={projectId}
      initialId={tab.resourceId.startsWith("prc_") ? tab.resourceId : null}
      active={active}
    />
  );
}

function ProcessServiceWindow({
  projectId,
  initialId,
  active,
}: {
  projectId: string;
  initialId: string | null;
  active: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: processesKey(projectId),
    queryFn: () => listProcesses(projectId),
    enabled: active,
    refetchInterval: active ? 2_000 : false,
  });
  if (selectedId) {
    return (
      <ProcessDetail
        id={selectedId}
        projectId={projectId}
        active={active}
        onBack={() => setSelectedId(null)}
        onStopped={() => {
          void queryClient.invalidateQueries({ queryKey: processesKey(projectId) });
          void queryClient.invalidateQueries({ queryKey: processKey(selectedId) });
        }}
      />
    );
  }
  const processes = query.data ?? [];
  const running = processes.filter((process) => process.status === "RUNNING").length;
  return (
    <div className="res321-service-panel">
      <div className="res321-service-head">
        <span className="res321-service-head-icon" aria-hidden="true">
          <Server size={16} />
        </span>
        <span className="res321-service-head-title">服务</span>
        <span className="res321-service-head-count">
          {running}/{processes.length}
        </span>
        <IconButton
          appearance="v321"
          size="sm"
          className="res321-service-refresh"
          label="刷新服务"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          <RefreshCw size={15} className={query.isFetching ? "animate-spin" : undefined} />
        </IconButton>
      </div>
      <div className="res321-service-body">
        <ErrorMessage message={query.isError ? "服务读取失败，请刷新重试。" : null} />
        {processes.length === 0 && !query.isError ? (
          <div className="res321-service-empty">
            <span className="res321-service-empty-icon" aria-hidden="true">
              <Server size={24} />
            </span>
            <p>当前项目暂无后台服务</p>
          </div>
        ) : (
          <ul className="res321-service-list">
            {processes.map((process) => (
              <li key={process.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(process.id)}
                  className="res321-service-row"
                >
                  <span className="res321-service-icon" aria-hidden="true">
                    <Server size={17} />
                  </span>
                  <span className="res321-service-info">
                    <strong>{process.name ?? process.executable}</strong>
                    <small>
                      <span
                        className={`res321-status-dot ${statusTone(process.status)}`}
                        aria-hidden="true"
                      />
                      {statusLabel(process.status)}
                      {process.port ? (
                        <>
                          {" · "}
                          <span>{`127.0.0.1:${process.port}`}</span>
                        </>
                      ) : null}
                    </small>
                    <span className="res321-service-meta">
                      {process.pid ? `PID ${process.pid} · ` : ""}
                      {process.cwd}
                    </span>
                  </span>
                  {process.previewEligible ? (
                    <span className="res321-service-flag">可预览</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ProcessDetail({
  id,
  projectId,
  active,
  onBack,
  onStopped,
}: {
  id: string;
  projectId: string;
  active: boolean;
  onBack: () => void;
  onStopped: () => void;
}) {
  const queryClient = useQueryClient();
  const openWindow = useWindowStore((state) => state.open);
  const [confirmStop, setConfirmStop] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const [output, setOutput] = useState<string[]>([]);
  const appendedCursor = useRef(0);
  const processQuery = useQuery({
    queryKey: processKey(id),
    queryFn: () => readProcess(id),
    enabled: active,
    refetchInterval: active ? 2_000 : false,
  });
  const outputQuery = useQuery({
    queryKey: ["processes", "output", id, cursor],
    queryFn: () => readProcessOutput(id, cursor, 200),
    enabled: active,
    refetchInterval: active ? 1_500 : false,
  });
  useEffect(() => {
    const page = outputQuery.data;
    if (!page) return;
    const fresh = page.chunks.filter((chunk) => chunk.cursor > appendedCursor.current);
    if (fresh.length > 0) {
      appendedCursor.current = fresh[fresh.length - 1]?.cursor ?? appendedCursor.current;
      setOutput((current) => [...current, ...fresh.map((chunk) => chunk.data)].slice(-600));
    }
    if (page.nextCursor > cursor) setCursor(page.nextCursor);
  }, [outputQuery.data, cursor]);
  const process = processQuery.data;
  const stop = async () => {
    try {
      await stopProcess(id);
      setConfirmStop(false);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: processKey(id) });
      await queryClient.invalidateQueries({ queryKey: ["processes"] });
      onStopped();
    } catch (cause) {
      setError(operationError(cause, "停止服务失败，请重试。"));
      setConfirmStop(false);
      await queryClient.invalidateQueries({ queryKey: processKey(id) });
      await queryClient.invalidateQueries({ queryKey: ["processes"] });
      onStopped();
    }
  };
  return (
    <div className="res321-service-panel">
      <div className="res321-service-head">
        <IconButton
          appearance="v321"
          size="sm"
          className="res321-service-back"
          label="返回服务列表"
          onClick={onBack}
        >
          <ArrowLeft size={15} />
        </IconButton>
        <span className="res321-service-head-title">{process?.name ?? "服务详情"}</span>
        {process ? (
          <span className="res321-service-status">
            <span
              className={`res321-status-dot ${statusTone(process.status)}`}
              aria-hidden="true"
            />
            {statusLabel(process.status)}
          </span>
        ) : null}
        <div className="res321-service-head-actions">
          {process?.previewEligible ? (
            <Button
              size="sm"
              variant="secondary"
              leading={<ExternalLink size={12} />}
              onClick={() =>
                openWindow({
                  kind: "browser",
                  resourceId: `browser:${process.id}:/`,
                  browser: { serviceId: process.id, path: "/", targetKind: "process" },
                  title: `预览 ${process.name ?? process.executable}`,
                  projectId,
                  source: "project",
                })
              }
            >
              预览
            </Button>
          ) : null}
          {process?.status === "RUNNING" || process?.status === "STARTING" ? (
            <button
              type="button"
              className="res321-service-stop-btn"
              onClick={() => setConfirmStop(true)}
            >
              <Square size={12} aria-hidden="true" />
              停止
            </button>
          ) : null}
        </div>
      </div>
      <div className="res321-service-body">
        <ErrorMessage message={error ?? (processQuery.isError ? "服务读取失败" : null)} />
        {process ? (
          <dl className="res321-service-detail-list">
            <div>
              <dt>命令</dt>
              <dd>{process.executable}</dd>
            </div>
            <div>
              <dt>目录</dt>
              <dd>{process.cwd}</dd>
            </div>
            <div>
              <dt>端口</dt>
              <dd>{process.port ? `127.0.0.1:${process.port}` : "未声明"}</dd>
            </div>
            <div>
              <dt>PID</dt>
              <dd>{process.pid ?? "—"}</dd>
            </div>
            <div>
              <dt>开始</dt>
              <dd>
                {process.startedAt ? new Date(process.startedAt).toLocaleString("zh-CN") : "—"}
              </dd>
            </div>
          </dl>
        ) : null}
        <pre role="log" aria-label="服务输出" className="res321-service-log">
          {output.length > 0 ? output.join("") : "等待服务输出…"}
        </pre>
      </div>
      <ConfirmDialog
        open={confirmStop}
        title="停止服务？"
        description="将停止该任务及其进程组；未保存的临时状态会丢失。"
        confirmLabel="确认停止"
        danger
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => void stop()}
      />
    </div>
  );
}
