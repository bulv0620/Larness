import type { ServiceInfo } from "@larness/shared";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Lock, Monitor, RefreshCw, Server } from "lucide-react";
import { WindowTabs } from "@/components/windows/WindowTabs";
import { listProcesses, processesKey } from "@/features/processes/api";
import { BrowserView } from "@/features/windows/BrowserView";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { activeWindowTab } from "@/lib/windowFilters";
import { activeWindowScope } from "@/lib/workspaceScope";
import { useNavigationStore } from "@/stores/navigationStore";
import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";
import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

interface PreviewTarget {
  id: string;
  name: string;
  statusLabel: string;
  tone: "ok" | "warn" | "idle" | "danger";
  meta: string;
  eligible: boolean;
  badge: string | null;
  targetKind: "process" | "service";
}

function processStatusLabel(status: string): string {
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

function mockServiceLabel(service: ServiceInfo): string {
  switch (service.status) {
    case "running":
      return "运行中";
    case "stopped":
      return "已停止";
    case "failed":
      return "失败";
    default:
      return "部署中";
  }
}

export function ResourcePreviewPanel({
  layout,
  active,
  visible,
}: {
  layout: ResourceWorkspaceLayout;
  active: boolean;
  visible: boolean;
}) {
  const { data } = useSnapshot();
  const projectId = useNavigationStore((state) => state.projectId);
  const sessionId = useNavigationStore((state) => state.sessionId);
  const scope = activeWindowScope(projectId, sessionId, data.sessions);
  const previewView = useResourceWorkspaceStore((state) => state.previewView);
  const setPreviewView = useResourceWorkspaceStore((state) => state.setPreviewView);
  const query = useQuery({
    queryKey: processesKey(projectId),
    queryFn: () => listProcesses(projectId ?? null),
    enabled: !USE_MOCKS && active && projectId !== null,
    refetchInterval: active ? 2_000 : false,
    retry: false,
  });
  const browserWindow = useWindowStore((state) =>
    state.windows.find((win) => windowScopeKey(win) === scope && win.tabs[0]?.kind === "browser"),
  );
  const activeBrowserTab = browserWindow
    ? activeWindowTab(browserWindow.tabs, browserWindow.activeTabId)
    : undefined;
  const showBrowser = previewView === "browser" && activeBrowserTab !== undefined;
  const mobile = layout === "mobile";

  let targets: PreviewTarget[] = [];
  if (USE_MOCKS) {
    if (projectId !== null) {
      targets = data.services
        .filter((service) => service.projectId === projectId && service.kind === "development")
        .map((service) => {
          const running = service.status === "running";
          return {
            id: service.id,
            name: service.name,
            statusLabel: mockServiceLabel(service),
            tone:
              service.status === "running" ? "ok" : service.status === "failed" ? "danger" : "idle",
            meta: `${mockServiceLabel(service)} · 端口 ${service.port}`,
            eligible: running,
            badge: running ? null : "不可用",
            targetKind: "service" as const,
          };
        });
    }
  } else {
    targets = (query.data ?? []).map((process) => {
      const running = process.status === "RUNNING";
      const eligible = process.previewEligible && running;
      return {
        id: process.id,
        name: process.name ?? process.executable,
        statusLabel: processStatusLabel(process.status),
        tone:
          process.status === "RUNNING"
            ? "ok"
            : process.status === "FAILED"
              ? "danger"
              : process.status === "STARTING" || process.status === "STOPPING"
                ? "warn"
                : "idle",
        meta: `${processStatusLabel(process.status)}${
          process.port ? ` · 127.0.0.1:${process.port}` : ""
        }`,
        eligible,
        badge: process.previewEligible
          ? running
            ? null
            : processStatusLabel(process.status)
          : "不可预览",
        targetKind: "process" as const,
      };
    });
  }

  const openPreview = (target: PreviewTarget) => {
    if (!target.eligible) return;
    useWindowStore.getState().open({
      kind: "browser",
      resourceId: `browser:${target.id}:/`,
      title: `预览 ${target.name}`,
      projectId,
      source: "project",
      browser: { serviceId: target.id, path: "/", targetKind: target.targetKind },
    });
    setPreviewView("browser");
  };

  return (
    <div
      className="res321-preview-panel"
      data-layout={layout}
      data-preview-view={showBrowser ? "browser" : "list"}
    >
      <div
        className="res321-preview-list-pane"
        hidden={showBrowser}
        inert={showBrowser ? true : undefined}
      >
        <div className="res321-preview-head">
          <span className="res321-preview-head-title">
            <strong>已登记的服务</strong>
            <small>{targets.length} 个</small>
          </span>
          {!USE_MOCKS ? (
            <button
              type="button"
              className="res321-preview-refresh"
              aria-label="刷新预览列表"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
            >
              <RefreshCw size={14} className={query.isFetching ? "animate-spin" : undefined} />
            </button>
          ) : null}
        </div>
        {!USE_MOCKS && projectId === null ? (
          <p className="res321-preview-empty">选择一个项目后查看服务</p>
        ) : !USE_MOCKS && query.isPending ? (
          <p role="status" className="res321-preview-empty">
            正在读取服务…
          </p>
        ) : !USE_MOCKS && query.isError ? (
          <div className="res321-preview-error" role="alert">
            <p>服务读取失败，请稍后重试。</p>
            <button
              type="button"
              className="res321-preview-error-btn"
              onClick={() => void query.refetch()}
            >
              重试
            </button>
          </div>
        ) : targets.length === 0 ? (
          <p className="res321-preview-empty">暂无已登记的服务</p>
        ) : (
          <ul className="res321-preview-list">
            {targets.map((target) => (
              <li key={target.id}>
                <button
                  type="button"
                  className="res321-preview-row"
                  aria-label={`预览 ${target.name}`}
                  disabled={!target.eligible}
                  title={target.eligible ? undefined : "当前服务不可预览"}
                  onClick={() => openPreview(target)}
                >
                  <span className="res321-preview-row-icon" aria-hidden="true">
                    {target.eligible ? <Monitor size={18} /> : <Server size={18} />}
                  </span>
                  <span className="res321-preview-row-info">
                    <strong>{target.name}</strong>
                    <small>
                      <span className={`res321-status-dot is-${target.tone}`} aria-hidden="true" />
                      {target.meta}
                    </small>
                  </span>
                  {target.badge ? (
                    <span className="res321-preview-row-badge">{target.badge}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="res321-preview-note">
          <Lock size={13} aria-hidden="true" />
          <span>仅预览已登记的本机服务，不在同源 iframe 中加载。</span>
        </p>
      </div>
      {browserWindow ? (
        <div
          className="res321-preview-browser-pane"
          hidden={!showBrowser}
          inert={!showBrowser ? true : undefined}
          aria-hidden={!showBrowser ? true : undefined}
        >
          <div className="res321-preview-browser-head">
            <button
              type="button"
              className="res321-back-inline"
              aria-label="返回预览列表"
              onClick={() => setPreviewView("list")}
            >
              <ChevronLeft size={18} aria-hidden="true" />
              <span>{mobile ? "预览" : "服务列表"}</span>
            </button>
            <div className="res321-preview-browser-tabs">
              <WindowTabs window={browserWindow} />
            </div>
          </div>
          {activeBrowserTab ? (
            <div className="res321-preview-browser-body">
              <BrowserView
                key={activeBrowserTab.id}
                tab={activeBrowserTab}
                visible={visible && showBrowser}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
