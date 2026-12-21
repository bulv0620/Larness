import {
  Button,
  DetailRow,
  ErrorState,
  GroupedList,
  IconContainer,
  PageHeader,
  SectionHeader,
  StatusIndicator,
} from "@larness/ui";
import { KeyRound, TriangleAlert, X } from "lucide-react";
import { providerLabel } from "@/features/models/catalogView";
import { ModelCapabilities } from "@/features/models/ModelCapabilities";
import type { ApiCredential, ApiModelCatalog } from "@/lib/workspaceApi";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { enabledModelCount, syncLabel } from "./modelHelpers";

export function ConnectionDetail({
  connection,
  credentials,
  catalog,
  catalogError,
  catalogPending,
  isSplit,
}: {
  connection: string | null;
  credentials: ApiCredential[];
  catalog: ApiModelCatalog | undefined;
  catalogError: boolean;
  catalogPending: boolean;
  isSplit: boolean;
}) {
  const nav = useAppNavigation();
  const credential =
    connection === null || connection === "new"
      ? undefined
      : credentials.find((item) => item.id === connection);

  const backToList = (): void => {
    nav.navigateConnection(null, { mode: "replace" });
  };

  if (credential === undefined) {
    return (
      <div className="min-w-0">
        {!isSplit ? (
          <PageHeader
            title="连接详情"
            variant="detail"
            back={{ label: "模型与凭据", onClick: () => nav.goBack() }}
          />
        ) : null}
        <div className="rounded-ds-group bg-ds-content p-5 text-center">
          <div className="mx-auto mb-2.5 grid size-11 place-items-center rounded-[14px] bg-ds-secondary text-ds-ink-2">
            <X size={20} aria-hidden="true" />
          </div>
          <p className="font-ds text-[17px] leading-[23px] font-semibold text-ds-ink">
            找不到该连接
          </p>
          <div className="mt-3">
            <Button appearance="v321" variant="secondary" size="sm" onClick={backToList}>
              返回模型与凭据
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const groups = catalog?.groups ?? [];
  const group = groups.find((item) => item.credentialProfileId === credential.id);
  const models = group?.models ?? [];
  const enabled = enabledModelCount(group);
  const defaultSelection = catalog?.defaultSelection ?? null;
  const directoryUnavailable = catalog?.directoryStatus === "unavailable";
  const hasProblem = catalogError || group?.lastRefreshError != null || directoryUnavailable;

  return (
    <div className="min-w-0" data-testid="connection-detail">
      {!isSplit ? (
        <PageHeader
          title="连接详情"
          variant="detail"
          back={{ label: "模型与凭据", onClick: () => nav.goBack() }}
        />
      ) : null}

      <div className="flex items-center gap-3 px-0.5 pb-1 pt-0.5">
        <IconContainer tone="blue" size="md">
          <KeyRound />
        </IconContainer>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 break-words font-ds text-[20px] leading-[26px] font-semibold tracking-[-0.015em] text-ds-ink">
            {credential.label}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-ds ds-type-caption text-ds-ink-2">
            <span>{providerLabel(credential.provider)}</span>
            <span aria-hidden="true">·</span>
            <span>
              凭据 <span className="font-ds-mono">{credential.masked}</span>
            </span>
          </p>
        </div>
        {group?.stale && !hasProblem ? (
          <StatusIndicator tone="warn" icon={<TriangleAlert />} label="待刷新" />
        ) : null}
        {group?.lastRefreshError ? (
          <StatusIndicator tone="danger" icon={<TriangleAlert />} label="同步失败" />
        ) : null}
      </div>

      <div className="mt-2 px-0.5">
        <span className="font-ds ds-type-caption text-ds-ink-2">
          {catalogPending ? "正在读取目录…" : catalogError ? "目录暂不可用" : syncLabel(group)}
        </span>
      </div>

      {hasProblem ? (
        <div className="mt-3.5">
          <ErrorState
            banner
            tone={group?.lastRefreshError ? "danger" : "warning"}
            title={group?.lastRefreshError ? "目录同步失败" : "目录暂不可用"}
            description={
              group?.lastRefreshError
                ? "Key 与缓存已保留，可稍后重试刷新目录。"
                : "已保存的 Key 仍可使用，稍后可重试刷新目录。"
            }
          />
        </div>
      ) : null}

      <section className="mt-6">
        <SectionHeader
          title="模型"
          action={
            group === undefined ? null : (
              <span className="font-ds ds-type-caption text-ds-ink-2">
                {models.length} 个模型 · {enabled} 个已启用
              </span>
            )
          }
        />
        {group === undefined ? (
          <div className="rounded-ds-group bg-ds-content px-4 py-6 text-center font-ds ds-type-caption text-ds-ink-2">
            {catalogPending ? "正在读取模型目录…" : "目录暂不可用"}
          </div>
        ) : models.length === 0 ? (
          <div className="rounded-ds-group bg-ds-content px-4 py-6 text-center font-ds ds-type-caption text-ds-ink-2">
            此 Key 暂无模型
          </div>
        ) : (
          <ul className="m-0 list-none overflow-hidden rounded-ds-group bg-ds-content p-0">
            {models.map((model) => {
              const visible = model.visible !== false;
              const isDefault =
                defaultSelection?.model === model.id &&
                defaultSelection.credentialProfileId === credential.id;
              return (
                <li
                  key={model.id}
                  className={
                    visible
                      ? "ds-list-row flex min-h-[54px] items-center gap-3 px-3.5 py-2.5"
                      : "ds-list-row flex min-h-[54px] items-center gap-3 bg-ds-secondary/50 px-3.5 py-2.5 text-ds-ink-3"
                  }
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="min-w-0 ds-type-list text-current">{model.label}</span>
                      {isDefault ? (
                        <span className="shrink-0 font-ds ds-type-caption text-ds-brand">默认</span>
                      ) : null}
                    </span>
                    <span className="min-w-0 ds-type-caption text-ds-ink-2">
                      {model.capabilities?.inputModalities?.includes("image")
                        ? "支持截图"
                        : "仅文本输入"}
                      {model.capabilities?.tools === false ? " · 不支持工具" : ""}
                      {model.contextWindow !== null
                        ? ` · ${Math.round(model.contextWindow / 1000)}K 上下文`
                        : ""}
                    </span>
                  </span>
                  <ModelCapabilities model={model} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="mt-6">
        <GroupedList aria-label="连接信息">
          <dl className="m-0 divide-y divide-ds-divider">
            <DetailRow label="提供方" value={providerLabel(credential.provider)} />
            <DetailRow
              label="凭据"
              value={<span className="font-ds-mono">{credential.masked}</span>}
            />
            {credential.endpoint ? (
              <DetailRow
                label="端点"
                value={<span className="font-ds-mono">{credential.endpoint}</span>}
              />
            ) : null}
          </dl>
        </GroupedList>
      </div>
    </div>
  );
}
