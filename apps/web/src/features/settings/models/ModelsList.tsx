import { IconContainer, StatusIndicator } from "@larness/ui";
import { ChevronRight, KeyRound, Plus, TriangleAlert } from "lucide-react";
import type { ApiCredential, ApiModelCatalog } from "@/lib/workspaceApi";
import { enabledModelCount } from "./modelHelpers";

export function ModelsList({
  credentials,
  catalog,
  catalogError,
  catalogPending,
  showAdd = false,
  onOpenConnection,
  onAddConnection,
}: {
  credentials: ApiCredential[];
  catalog: ApiModelCatalog | undefined;
  catalogError: boolean;
  catalogPending: boolean;
  showAdd?: boolean;
  onOpenConnection: (id: string) => void;
  onAddConnection: () => void;
}) {
  const groups = catalog?.groups ?? [];
  const defaultSelection = catalog?.defaultSelection ?? null;

  return (
    <section aria-label="模型连接" className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-3 pl-1">
        <h2 className="font-ds ds-type-group-label font-medium text-ds-ink-2">模型连接</h2>
      </div>
      <ul className="m-0 list-none overflow-hidden rounded-ds-group bg-ds-content p-0">
        {credentials.map((credential) => {
          const group = groups.find((item) => item.credentialProfileId === credential.id);
          const enabled = enabledModelCount(group);
          const isDefault = defaultSelection?.credentialProfileId === credential.id;
          const meta = catalogPending
            ? "读取目录中…"
            : group === undefined
              ? catalogError
                ? "目录暂不可用"
                : "目录未同步"
              : `${group.models.length} 个模型 · ${enabled} 个已启用${isDefault ? " · 默认" : ""}`;
          return (
            <li key={credential.id}>
              <button
                type="button"
                data-connection-focus={credential.id}
                onClick={() => onOpenConnection(credential.id)}
                className="ds-list-row flex min-h-[68px] w-full items-center gap-3 px-3.5 py-2.5 text-left font-ds text-ds-ink transition-colors ds-focus-ring-inset hover:bg-ds-hover min-[900px]:min-h-[64px] min-[900px]:py-1.5"
              >
                <IconContainer tone="blue">
                  <KeyRound />
                </IconContainer>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="min-w-0 ds-type-list text-current">{credential.label}</span>
                  <span className="min-w-0 ds-type-caption text-ds-ink-2">{meta}</span>
                  {group?.lastRefreshError ? (
                    <StatusIndicator tone="danger" icon={<TriangleAlert />} label="目录同步失败" />
                  ) : group?.stale && !catalogError ? (
                    <StatusIndicator tone="warn" icon={<TriangleAlert />} label="待刷新" />
                  ) : null}
                </span>
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ds-ink-3" />
              </button>
            </li>
          );
        })}
      </ul>
      {catalogError && credentials.length > 0 ? (
        <p role="status" className="mt-2 pl-1 font-ds ds-type-caption text-ds-ink-2">
          目录暂不可用，已保存的连接仍可选择。
        </p>
      ) : null}
      {showAdd ? (
        <button
          type="button"
          data-connection-focus="add"
          onClick={onAddConnection}
          className="mt-4 flex min-h-[54px] w-full items-center justify-center gap-1.5 rounded-ds-group bg-ds-content font-ds text-[15px] leading-[22px] font-medium text-ds-brand transition-colors hover:bg-ds-selected ds-focus-ring min-[900px]:mt-3 min-[900px]:min-h-[48px] min-[900px]:text-[14px] min-[900px]:leading-[20px]"
        >
          <Plus size={16} aria-hidden="true" />
          <span>添加连接</span>
        </button>
      ) : null}
    </section>
  );
}
