import { Button, IconContainer, PageHeader, Toast } from "@larness/ui";
import { KeyRound, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { USE_MOCKS } from "@/lib/env";
import type { ApiCredential } from "@/lib/workspaceApi";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { AddConnectionPage } from "./AddConnectionPage";
import { ConnectionDetail } from "./ConnectionDetail";
import { ModelsList } from "./ModelsList";
import type { ModelNotice } from "./modelHelpers";
import { useCredentialsQuery, useModelCatalogQuery } from "./modelQueries";

export function NoModelsState({
  catalogError,
  onRetry,
  onAdd,
}: {
  catalogError: boolean;
  onRetry: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
      <IconContainer tone={catalogError ? "gray" : "blue"} size="lg">
        {catalogError ? <TriangleAlert /> : <KeyRound />}
      </IconContainer>
      <p className="font-ds text-[17px] leading-[23px] font-semibold text-ds-ink">
        {catalogError ? "目录暂不可用" : "还没有模型连接"}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button
          appearance="v321"
          variant="primary"
          size="sm"
          data-connection-focus="add"
          onClick={onAdd}
        >
          添加连接
        </Button>
        {catalogError ? (
          <Button appearance="v321" variant="secondary" size="sm" onClick={onRetry}>
            重试
          </Button>
        ) : null}
      </div>
    </div>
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
    <div className="rounded-ds-group bg-ds-content p-5 text-center">
      <p className="font-ds text-[15px] leading-[21px] text-ds-ink">模型连接读取失败，请重试。</p>
      <div className="mt-3">
        <Button appearance="v321" variant="secondary" size="sm" onClick={retry}>
          重试
        </Button>
      </div>
    </div>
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
  ) : (
    <NoModelsState catalogError={catalogQuery.isError} onRetry={retry} onAdd={openAdd} />
  );

  const detailState = loading ? (
    <p role="status" className="flex items-center gap-2 px-1 font-ds ds-type-caption text-ds-ink-2">
      正在读取模型连接…
    </p>
  ) : loadError ? (
    <div className="rounded-ds-group bg-ds-content p-5 text-center">
      <p className="font-ds text-[15px] leading-[21px] text-ds-ink">模型连接读取失败，请重试。</p>
      <div className="mt-3">
        <Button appearance="v321" variant="secondary" size="sm" onClick={retry}>
          重试
        </Button>
      </div>
    </div>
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
      className="w-full max-w-[800px] px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12"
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
