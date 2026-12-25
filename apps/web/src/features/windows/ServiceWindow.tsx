import type { ProcessDto } from "@larness/shared";
import { Button, ConfirmDialog, EmptyState, ErrorMessage, IconButton } from "@larness/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Monitor,
  RefreshCw,
  Server,
  Square,
  Terminal,
} from "lucide-react";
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

type ServiceWindowLayout = "split" | "compact" | "narrow" | "mobile";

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

function MockServiceWindow({ tab, layout }: { tab: WindowTab; layout: ServiceWindowLayout }) {
  const { data } = useSnapshot();
  const services = data.services.filter((service) => service.projectId === tab.projectId);
  return (
    <div className="res321-service-panel" data-service-layout={layout}>
      <div className="res321-service-head">
        <span className="res321-service-head-icon" aria-hidden="true">
          <Server size={16} />
        </span>
        <span className="res321-service-head-title">服务</span>
        <span className="res321-service-head-count">{services.length}</span>
      </div>
      <div className="res321-service-body">
        {services.length === 0 ? (
          <EmptyState icon={<Server />} title="当前项目暂无后台服务" className="h-full py-6" />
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

export function ServiceWindow({
  tab,
  active = true,
  layout = "split",
}: {
  tab: WindowTab;
  active?: boolean;
  layout?: ServiceWindowLayout;
}) {
  if (USE_MOCKS) return <MockServiceWindow tab={tab} layout={layout} />;
  const projectId = tab.projectId;
  if (!projectId) {
    return <EmptyState icon={<Server />} title="选择一个项目后查看服务" className="h-full py-6" />;
  }
  return (
    <ProcessServiceWindow
      key={`${projectId}:${tab.resourceId}`}
      projectId={projectId}
      initialId={tab.resourceId.startsWith("prc_") ? tab.resourceId : null}
      active={active}
      layout={layout}
    />
  );
}

function ProcessServiceWindow({
  projectId,
  initialId,
  active,
  layout,
}: {
  projectId: string;
  initialId: string | null;
  active: boolean;
  layout: ServiceWindowLayout;
}) {
  const { data: snapshot } = useSnapshot();
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const queryClient = useQueryClient();
  const mobile = layout === "mobile";
  const projectName = snapshot.projects.find((project) => project.id === projectId)?.name ?? null;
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
        projectName={projectName}
        active={active}
        mobile={mobile}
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

  if (mobile) {
    const projectSuffix = projectName ? ` · 项目 ${projectName}` : "";
    return (
      <div className="res321-service-panel is-mobile" data-service-layout="mobile">
        <div className="res321-service-mobile-list">
          <div className="res321-preview-head res321-service-list-head">
            <strong>临时开发服务</strong>
            <span className="res321-preview-head-meta">
              <small>{`${processes.length} 个${projectSuffix}`}</small>
              <IconButton
                appearance="v321"
                size="sm"
                className="res321-service-refresh"
                label="刷新服务"
                onClick={() => void query.refetch()}
                disabled={query.isFetching}
              >
                <RefreshCw size={16} className={query.isFetching ? "animate-spin" : undefined} />
              </IconButton>
            </span>
          </div>
          <ErrorMessage
            appearance="v321"
            message={query.isError ? "服务读取失败，请刷新重试。" : null}
          />
          {processes.length === 0 && !query.isError ? (
            <EmptyState icon={<Server />} title="当前项目暂无后台服务" className="h-full py-6" />
          ) : (
            <ul className="res321-service-list">
              {processes.map((process) => (
                <li key={process.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(process.id)}
                    className="res321-service-row res321-service-mobile-row"
                  >
                    <span className="res321-service-icon" aria-hidden="true">
                      <Server size={18} />
                    </span>
                    <span className="res321-service-info">
                      <strong>{process.name ?? process.executable}</strong>
                      <small>
                        <span
                          className={`res321-status-dot ${statusTone(process.status)}`}
                          aria-hidden="true"
                        />
                        {statusLabel(process.status)} · {process.executable}
                      </small>
                    </span>
                    <ChevronRight
                      size={20}
                      className="res321-service-row-chevron"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="res321-mobile-service-note">
            这里是项目临时开发服务；停止服务、关闭预览与终止终端是三种不同操作。
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="res321-service-panel" data-service-layout="desktop">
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
          <RefreshCw size={16} className={query.isFetching ? "animate-spin" : undefined} />
        </IconButton>
      </div>
      <div className="res321-service-body">
        <ErrorMessage
          appearance="v321"
          message={query.isError ? "服务读取失败，请刷新重试。" : null}
        />
        {processes.length === 0 && !query.isError ? (
          <EmptyState icon={<Server />} title="当前项目暂无后台服务" className="h-full py-6" />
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
                    <Server size={16} />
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
  projectName,
  active,
  mobile,
  onBack,
  onStopped,
}: {
  id: string;
  projectId: string;
  projectName: string | null;
  active: boolean;
  mobile: boolean;
  onBack: () => void;
  onStopped: () => void;
}) {
  const queryClient = useQueryClient();
  const openWindow = useWindowStore((state) => state.open);
  const [view, setView] = useState<"detail" | "logs">("detail");
  const [confirmStop, setConfirmStop] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const [output, setOutput] = useState<string[]>([]);
  const appendedCursor = useRef(0);
  const showLog = !mobile || view === "logs";
  const processQuery = useQuery({
    queryKey: processKey(id),
    queryFn: () => readProcess(id),
    enabled: active,
    refetchInterval: active ? 2_000 : false,
  });
  const outputQuery = useQuery({
    queryKey: ["processes", "output", id, cursor],
    queryFn: () => readProcessOutput(id, cursor, 200),
    enabled: active && showLog,
    refetchInterval: active && showLog ? 1_500 : false,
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
  const previewAvailable = Boolean(process?.previewEligible && process.status === "RUNNING");
  const stoppable = process?.status === "RUNNING" || process?.status === "STARTING";
  const targetName = process?.name ?? process?.executable ?? id;
  const targetMeta = process
    ? [
        process.executable !== targetName ? process.executable : null,
        process.port ? `127.0.0.1:${process.port}` : null,
      ]
        .filter((value): value is string => value !== null)
        .join(" · ")
    : "";
  const openPreview = () => {
    if (!process || !previewAvailable) return;
    openWindow({
      kind: "browser",
      resourceId: `browser:${process.id}:/`,
      browser: { serviceId: process.id, path: "/", targetKind: "process" },
      title: `预览 ${process.name ?? process.executable}`,
      projectId,
      source: "project",
    });
  };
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
  const confirmDialog = (
    <ConfirmDialog
      appearance="v321"
      open={confirmStop}
      title="停止开发服务？"
      description={`将停止「${targetName}」${targetMeta ? `（${targetMeta}）` : ""}及其进程组；未保存的临时状态会丢失。`}
      confirmLabel="确认停止"
      danger
      onCancel={() => setConfirmStop(false)}
      onConfirm={() => void stop()}
    />
  );

  if (mobile) {
    if (view === "logs") {
      return (
        <>
          <div className="res321-service-panel is-mobile" data-service-layout="mobile">
            <div className="res321-service-mobile-subpage res321-service-mobile-logs">
              <div className="res321-subhead res321-mobile-subhead res321-service-subhead">
                <button
                  type="button"
                  className="res321-back-inline"
                  aria-label="返回服务详情"
                  onClick={() => setView("detail")}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                  <span>详情</span>
                </button>
                <strong>实时日志</strong>
              </div>
              <ErrorMessage
                appearance="v321"
                message={
                  error ??
                  (processQuery.isError
                    ? "服务读取失败"
                    : outputQuery.isError
                      ? "日志读取失败，请重试。"
                      : null)
                }
              />
              <pre role="log" aria-label="服务输出" className="res321-service-log">
                {output.length > 0 ? output.join("") : "等待服务输出…"}
              </pre>
            </div>
          </div>
          {confirmDialog}
        </>
      );
    }
    return (
      <>
        <div className="res321-service-panel is-mobile" data-service-layout="mobile">
          <div className="res321-service-mobile-subpage">
            <div className="res321-subhead res321-mobile-subhead res321-service-subhead">
              <button
                type="button"
                className="res321-back-inline"
                aria-label="返回服务列表"
                onClick={onBack}
              >
                <ChevronLeft size={18} aria-hidden="true" />
                <span>服务</span>
              </button>
              <strong>服务详情</strong>
            </div>
            <ErrorMessage
              appearance="v321"
              message={error ?? (processQuery.isError ? "服务读取失败" : null)}
            />
            {process ? (
              <>
                <div className="res321-service-identity">
                  <strong>{process.name ?? process.executable}</strong>
                  <span className="res321-service-state">
                    <span
                      className={`res321-status-dot ${statusTone(process.status)}`}
                      aria-hidden="true"
                    />
                    {statusLabel(process.status)}
                  </span>
                  <span className="res321-service-command">
                    <code>{process.executable}</code>
                  </span>
                </div>
                <dl className="res321-service-mobile-details">
                  {projectName ? (
                    <div>
                      <dt>项目</dt>
                      <dd>{projectName}</dd>
                    </div>
                  ) : null}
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
                      {process.startedAt
                        ? new Date(process.startedAt).toLocaleString("zh-CN")
                        : "—"}
                    </dd>
                  </div>
                </dl>
                <div className="res321-service-mobile-actions">
                  <button
                    type="button"
                    className="res321-service-mobile-action is-primary"
                    disabled={!previewAvailable}
                    title={previewAvailable ? undefined : "当前服务不可预览"}
                    onClick={openPreview}
                  >
                    <Monitor size={17} aria-hidden="true" />
                    <span>打开预览</span>
                  </button>
                  <button
                    type="button"
                    className="res321-service-mobile-action"
                    onClick={() => setView("logs")}
                  >
                    <Terminal size={17} aria-hidden="true" />
                    <span>查看日志</span>
                  </button>
                </div>
                {stoppable ? (
                  <button
                    type="button"
                    className="res321-service-danger-row"
                    onClick={() => setConfirmStop(true)}
                  >
                    <Square size={17} aria-hidden="true" />
                    <span className="res321-service-danger-text">
                      <strong>停止开发服务</strong>
                      <small>终止本机开发服务进程</small>
                    </span>
                  </button>
                ) : null}
                <p className="res321-mobile-service-note">
                  关闭预览或返回对话不会停止服务；停止服务是独立操作。
                </p>
              </>
            ) : !processQuery.isError ? (
              <p role="status" className="res321-preview-empty">
                正在读取服务…
              </p>
            ) : null}
          </div>
        </div>
        {confirmDialog}
      </>
    );
  }

  return (
    <div className="res321-service-panel" data-service-layout="desktop">
      <div className="res321-service-head">
        <IconButton
          appearance="v321"
          size="sm"
          className="res321-service-back"
          label="返回服务列表"
          onClick={onBack}
        >
          <ArrowLeft size={16} />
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
              appearance="v321"
              size="sm"
              variant="secondary"
              leading={<Monitor size={16} />}
              disabled={!previewAvailable}
              onClick={openPreview}
            >
              预览
            </Button>
          ) : null}
          {stoppable ? (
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
        <ErrorMessage
          appearance="v321"
          message={error ?? (processQuery.isError ? "服务读取失败" : null)}
        />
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
      {confirmDialog}
    </div>
  );
}
