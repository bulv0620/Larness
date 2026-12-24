import { Button, cn, EmptyState, ErrorState, PageHeader, Toast } from "@larness/ui";
import { KeyRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { operationError } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import type { ApiCredential } from "@/lib/workspaceApi";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { AddConnectionPage } from "./AddConnectionPage";
import { ConnectionDetail } from "./ConnectionDetail";
import { ModelsList } from "./ModelsList";
import type { ModelNotice } from "./modelHelpers";
import { useCredentialsQuery, useModelCatalogQuery } from "./modelQueries";

export function NoModelsState({ onAdd }: { onAdd: () => void }) {
  return (
    <EmptyState
      icon={<KeyRound />}
      title="还没有模型连接"
      action={
        <Button
          appearance="v321"
          variant="primary"
          size="sm"
          data-connection-focus="add"
          onClick={onAdd}
        >
          添加连接
        </Button>
      }
    />
  );
}

export function ModelsPage() {
  const nav = useAppNavigation();
  const route = nav.route;
  const connection =
    route.view === "settings" && route.section === "models" ? route.connection : null;
  const credentialsQuery = useCredentialsQuery();
  const catalogQuery = useModelCatalogQuery();
  const [notice, setNotice] = useState<ModelNotice | null>(null);
  const notify = useCallback((next: ModelNotice) => setNotice(next), []);
  const listScrollRef = useRef(0);
  const restoreFocusRef = useRef<string | null>(null);
  const enteringDetailRef = useRef(false);
  const previousConnectionRef = useRef<string | null>(connection);

  useEffect(() => {
    const previous = previousConnectionRef.current;
    previousConnectionRef.current = connection;
    const scroller = document.querySelector<HTMLElement>('[data-testid="manage-scroll"]');
    if (connection !== null) {
      if (enteringDetailRef.current && scroller !== null) scroller.scrollTop = 0;
      enteringDetailRef.current = false;
      return;
    }
    if (previous === null) return;
    if (scroller !== null) scroller.scrollTop = listScrollRef.current;
    const focusKey = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (focusKey === null) return;
    const target = Array.from(
      document.querySelectorAll<HTMLElement>("[data-connection-focus]"),
    ).find((element) => element.getAttribute("data-connection-focus") === focusKey);
    target?.focus({ preventScroll: true });
  }, [connection]);

  const rememberListContext = (focusKey: string): void => {
    const scroller = document.querySelector<HTMLElement>('[data-testid="manage-scroll"]');
    listScrollRef.current = scroller?.scrollTop ?? 0;
    restoreFocusRef.current = focusKey;
    enteringDetailRef.current = true;
  };

  const openConnection = (id: string): void => {
    rememberListContext(id);
    nav.navigateConnection(id);
  };

  const openAdd = (): void => {
    rememberListContext("add");
    nav.navigateConnection("new");
  };

  const credentials: ApiCredential[] = USE_MOCKS ? [] : (credentialsQuery.data ?? []);
  const catalog = USE_MOCKS ? undefined : catalogQuery.data;
  const loading = !USE_MOCKS && credentialsQuery.isPending;
  const loadError = !USE_MOCKS && credentialsQuery.isError;
  const loadErrorText = loadError
    ? operationError(credentialsQuery.error, "模型连接读取失败，请重试。")
    : "";
  const retry = (): void => {
    void credentialsQuery.refetch();
    void catalogQuery.refetch();
  };

  const hasCredentials = credentials.length > 0;
  const parentLabel = nav.meta?.parent?.label ?? "设置";

  const listState = loading ? (
    <p role="status" className="flex items-center gap-2 px-1 font-ds ds-type-caption text-ds-ink-2">
      正在读取模型连接…
    </p>
  ) : loadError ? (
    <ErrorState
      title={loadErrorText}
      action={
        <Button appearance="v321" variant="secondary" size="sm" onClick={retry}>
          重试
        </Button>
      }
    />
  ) : hasCredentials ? (
    <ModelsList
      credentials={credentials}
      catalog={catalog}
      catalogError={catalogQuery.isError}
      catalogPending={!USE_MOCKS && catalogQuery.isPending}
      showAdd
      onOpenConnection={openConnection}
      onAddConnection={openAdd}
    />
  ) : catalogQuery.isError ? (
    <ErrorState
      title="模型目录读取失败"
      description="无法读取可用的模型目录，请稍后重试。"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            appearance="v321"
            variant="primary"
            size="sm"
            data-connection-focus="add"
            onClick={openAdd}
          >
            添加连接
          </Button>
          <Button appearance="v321" variant="secondary" size="sm" onClick={retry}>
            重试
          </Button>
        </div>
      }
    />
  ) : (
    <NoModelsState onAdd={openAdd} />
  );

  const detailState = loading ? (
    <p role="status" className="flex items-center gap-2 px-1 font-ds ds-type-caption text-ds-ink-2">
      正在读取模型连接…
    </p>
  ) : loadError ? (
    <ErrorState
      title={loadErrorText}
      action={
        <Button appearance="v321" variant="secondary" size="sm" onClick={retry}>
          重试
        </Button>
      }
    />
  ) : connection === "new" ? (
    <AddConnectionPage notify={notify} />
  ) : (
    <ConnectionDetail
      key={connection}
      connection={connection}
      credentials={credentials}
      catalog={catalog}
      catalogError={catalogQuery.isError}
      catalogPending={!USE_MOCKS && catalogQuery.isPending}
      notify={notify}
    />
  );

  return (
    <div
      data-testid="models-page"
      data-layout={connection === null ? "list" : "detail"}
      className={cn(
        "mx-auto w-full max-w-[800px] px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12",
        connection === null && "flex min-h-[calc(100dvh-64px)] flex-col",
      )}
    >
      {connection === null ? (
        <>
          <PageHeader
            title="模型与凭据"
            variant="responsive"
            back={{ label: parentLabel, onClick: () => nav.goBack() }}
          />
          {listState}
        </>
      ) : (
        detailState
      )}
      <Toast
        appearance="v321"
        message={notice?.message ?? null}
        tone={notice?.tone ?? "info"}
        retry={notice?.retry}
        onDismiss={() => setNotice(null)}
      />
    </div>
  );
}
