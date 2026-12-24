import { Button, CompactNavigation, EmptyState, Toast } from "@larness/ui";
import { useQuery } from "@tanstack/react-query";
import { Server } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  MANAGEMENT_CONTENT_CLASS,
  ManagementErrorBlock,
} from "@/features/management/ManagementPrimitives";
import { useManagementLayout } from "@/features/management/ManagementShell";
import { operationError } from "@/lib/api";
import { buildOpsUrl, OPS_ROOT_URL } from "@/navigation/appRoute";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { listFormalServices, serviceOpsServicesKey } from "./api";
import { OpsDetail } from "./OpsDetail";
import { OpsList } from "./OpsList";
import { OpsLogs } from "./OpsLogs";
import { pm2QueryCommand } from "./opsHelpers";

export interface OpsNotice {
  message: string;
  tone: "success" | "info" | "error";
}

export type OpsNotify = (notice: OpsNotice) => void;

export function OpsPage() {
  const nav = useAppNavigation();
  const { isSplit } = useManagementLayout();
  const route = nav.route;
  const isOps = route.view === "ops";
  const appId = isOps ? route.app : null;
  const logsMode = isOps && route.mode === "logs";
  const [notice, setNotice] = useState<OpsNotice | null>(null);
  const [followState, setFollowState] = useState<{ appId: string | null; follow: boolean }>({
    appId,
    follow: true,
  });
  const follow = followState.appId === appId ? followState.follow : true;
  const setFollow = (next: boolean) => setFollowState({ appId, follow: next });

  const servicesQuery = useQuery({
    queryKey: serviceOpsServicesKey,
    queryFn: listFormalServices,
    enabled: isOps,
    staleTime: 0,
    retry: false,
    refetchInterval: 3_000,
  });

  const notify: OpsNotify = (next) => setNotice(next);
  const items = servicesQuery.data?.items ?? [];
  const hasData = servicesQuery.data !== undefined;
  const loading = servicesQuery.isPending;
  const listErrorMessage = servicesQuery.isError
    ? operationError(servicesQuery.error, "服务加载失败，请重试。")
    : undefined;
  const parentLabel = nav.meta?.parent?.label ?? "工作空间";

  const savedListScrollRef = useRef(0);
  const lastServiceRef = useRef<string | null>(null);
  const previousViewRef = useRef<"list" | "detail" | "logs">(
    appId === null ? "list" : logsMode ? "logs" : "detail",
  );
  const [autoServiceId, setAutoServiceId] = useState<string | null>(null);
  const autoSelectionSettledRef = useRef(false);
  const suppressAutoSelectRef = useRef(false);
  const routeMode: "list" | "detail" | "logs" =
    appId === null ? "list" : logsMode ? "logs" : "detail";
  const displayedServiceId =
    appId !== null ? appId : isSplit ? (lastServiceRef.current ?? autoServiceId) : null;
  const selected =
    displayedServiceId === null
      ? undefined
      : items.find((service) => service.targetId === displayedServiceId);
  const selectedFound = selected !== undefined;

  useEffect(() => {
    const container = document.querySelector<HTMLElement>('[data-testid="manage-scroll"]');
    const previous = previousViewRef.current;
    if (previous === "list" && routeMode !== "list") {
      savedListScrollRef.current = container?.scrollTop ?? 0;
    }
    if (previous !== "list" && routeMode === "list" && container) {
      const top = savedListScrollRef.current;
      const focusId = lastServiceRef.current;
      const frame = window.requestAnimationFrame(() => {
        container.scrollTop = top;
        if (focusId !== null) {
          const row = Array.from(
            container.querySelectorAll<HTMLElement>("[data-service-row]"),
          ).find((element) => element.getAttribute("data-service-row") === focusId);
          row?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
        }
      });
      previousViewRef.current = routeMode;
      return () => window.cancelAnimationFrame(frame);
    }
    previousViewRef.current = routeMode;
  }, [routeMode]);

  useEffect(() => {
    if (displayedServiceId !== null && selectedFound) {
      lastServiceRef.current = displayedServiceId;
    }
  }, [displayedServiceId, selectedFound]);

  useEffect(() => {
    if (!isOps || !isSplit || appId !== null || logsMode) return;
    if (autoSelectionSettledRef.current) return;
    if (lastServiceRef.current !== null || suppressAutoSelectRef.current) {
      autoSelectionSettledRef.current = true;
      return;
    }
    if (servicesQuery.data === undefined || servicesQuery.isError) return;
    autoSelectionSettledRef.current = true;
    const first = servicesQuery.data.items[0];
    if (first !== undefined) setAutoServiceId(first.targetId);
  }, [isOps, isSplit, appId, logsMode, servicesQuery.data, servicesQuery.isError]);

  if (!isOps) return null;

  const backToList = () => {
    nav.goBack();
  };

  const openService = (id: string) => {
    if (route.view === "ops" && route.app !== null) {
      nav.navigateOps({ app: id }, { mode: "replace" });
    } else {
      nav.navigateOps({ app: id });
    }
  };

  const openLogs = () => {
    if (selected !== undefined) nav.navigateOpsLogs(selected.targetId);
  };

  const backToDetail = () => {
    if (appId !== null) nav.goBack(buildOpsUrl({ app: appId }));
  };

  const returnToList = () => {
    suppressAutoSelectRef.current = true;
    autoSelectionSettledRef.current = true;
    setAutoServiceId(null);
    lastServiceRef.current = null;
    if (appId === null) return;
    nav.goBack(OPS_ROOT_URL);
  };

  const openProject = (service: NonNullable<typeof selected>) => {
    const navigation = useNavigationStore.getState();
    if (navigation.projectId !== service.projectId || !navigation.sessionId) {
      navigation.startDraft(service.projectId);
    }
    const composer = useComposerStore.getState();
    if (!composer.draft.trim()) {
      composer.setDraft(`请检查 PM2 服务 ${service.pm2Name} 的状态和日志。`);
    }
    navigation.focusComposer();
    nav.goBackToWorkspace();
  };

  const pm2Details = servicesQuery.data?.pm2Home ? (
    <details
      data-testid="pm2-command"
      className="mt-4 rounded-ds-group bg-ds-content px-4 py-3 font-ds text-[12.5px] leading-[18px] text-ds-ink-2 min-[900px]:mt-3 min-[900px]:px-3.5 min-[900px]:py-2.5 min-[900px]:text-[12px]"
    >
      <summary className="cursor-pointer select-none font-medium text-ds-ink">
        本机 PM2 查询命令
      </summary>
      <p className="mb-0 mt-2">终端查询时使用此实例目录，与页面保持一致。</p>
      <code className="mt-1 block select-all break-all font-ds-mono text-ds-ink">
        {pm2QueryCommand(servicesQuery.data.pm2Home)}
      </code>
    </details>
  ) : null;

  const list = (
    <OpsList
      items={items}
      unassociated={servicesQuery.data?.unassociated ?? []}
      loading={loading}
      error={servicesQuery.isError}
      errorMessage={listErrorMessage}
      hasData={hasData}
      onRetry={() => void servicesQuery.refetch()}
      onOpen={openService}
      selectedId={displayedServiceId}
      isSplit={isSplit}
      parentLabel={parentLabel}
      onBack={backToList}
    />
  );

  const detailState = (() => {
    if (displayedServiceId === null) return null;
    if (selected !== undefined) {
      return (
        <OpsDetail
          key={selected.targetId}
          service={selected}
          isSplit={isSplit && !logsMode}
          servicesError={servicesQuery.isError}
          notify={notify}
          onBack={backToList}
          onOpenProject={openProject}
          onOpenLogs={openLogs}
        />
      );
    }
    if (loading) {
      return (
        <div className="min-w-0">
          {!isSplit || logsMode ? (
            <CompactNavigation
              title={logsMode ? "日志" : "应用详情"}
              back={{
                label: logsMode ? "详情" : "运维",
                onClick: logsMode ? backToDetail : backToList,
              }}
            />
          ) : null}
          <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
            正在读取服务…
          </p>
        </div>
      );
    }
    if (servicesQuery.isError && !hasData) {
      return (
        <div className="min-w-0">
          {!isSplit || logsMode ? (
            <CompactNavigation
              title={logsMode ? "日志" : "应用详情"}
              back={{
                label: logsMode ? "详情" : "运维",
                onClick: logsMode ? backToDetail : backToList,
              }}
            />
          ) : null}
          <div role="alert">
            <ManagementErrorBlock
              title={listErrorMessage ?? "服务加载失败，请重试。"}
              onRetry={() => void servicesQuery.refetch()}
            />
          </div>
        </div>
      );
    }
    return (
      <div className="min-w-0">
        {!isSplit || logsMode ? (
          <CompactNavigation
            title={logsMode ? "日志" : "应用详情"}
            back={{
              label: logsMode ? "详情" : "运维",
              onClick: logsMode ? backToDetail : backToList,
            }}
          />
        ) : null}
        <EmptyState
          icon={<Server />}
          title="找不到该服务"
          action={
            <Button appearance="v321" variant="primary" size="sm" onClick={returnToList}>
              返回服务列表
            </Button>
          }
        />
      </div>
    );
  })();

  return (
    <>
      {logsMode && appId !== null ? (
        <div data-testid="ops-page" className={MANAGEMENT_CONTENT_CLASS}>
          {selected ? (
            <OpsLogs
              service={selected}
              follow={follow}
              onFollowChange={setFollow}
              notify={notify}
              onBack={backToDetail}
            />
          ) : (
            detailState
          )}
        </div>
      ) : (
        <div
          data-testid="ops-workspace"
          data-layout={isSplit ? "split" : "stacked"}
          className={MANAGEMENT_CONTENT_CLASS}
        >
          {isSplit ? (
            <div className="grid grid-cols-[minmax(300px,350px)_minmax(0,1fr)] items-start gap-8">
              <div data-testid="ops-list-column" className="min-w-0">
                {list}
                {pm2Details}
              </div>
              <div className="min-w-0">
                {displayedServiceId !== null ? (
                  detailState
                ) : (
                  <EmptyState
                    icon={<Server />}
                    title="选择一个正式应用"
                    className="min-h-[calc(100dvh-64px)]"
                  />
                )}
              </div>
            </div>
          ) : displayedServiceId !== null ? (
            <div className="min-w-0">
              {detailState}
              {pm2Details}
            </div>
          ) : (
            <div data-testid="ops-list-column" className="min-w-0">
              {list}
              {pm2Details}
            </div>
          )}
        </div>
      )}
      <Toast
        appearance="v321"
        message={notice?.message ?? null}
        tone={notice?.tone ?? "info"}
        onDismiss={() => setNotice(null)}
      />
    </>
  );
}
