import {
  Button,
  ConfirmDialog,
  DetailRow,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  Field,
  FormSelect,
  GroupedList,
  IconButton,
  IconContainer,
  Input,
  PageHeader,
  SectionHeader,
  StatusIndicator,
  Switch,
  Toast,
} from "@larness/ui";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Globe,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  MANAGEMENT_FORM_PRIMARY_CLASS,
  MANAGEMENT_FORM_TEXT_CLASS,
  ManagementFormActions,
} from "@/features/management/ManagementPrimitives";
import { ResponsiveOverlay } from "@/features/management/ResponsiveOverlay";
import { operationError } from "@/lib/api";
import { USE_MOCKS } from "@/lib/env";
import { useWebSearchSettings, webSearchSettingsKey } from "@/lib/queries";
import {
  type ApiWebSearchConnection,
  type ApiWebSearchProvider,
  type ApiWebSearchRegion,
  type ApiWebSearchSettings,
  createWebSearchConnection,
  deleteWebSearchConnection,
  saveWebSearchSettings,
  testWebSearchConnection,
  updateWebSearchConnection,
} from "@/lib/workspaceApi";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { useOverlayHistory } from "@/navigation/useOverlayHistory";
import {
  searchProviderLabel,
  searchRegionLabel,
  validateQuotaLimit,
  webSearchProviderOptions,
  webSearchRegionOptions,
  webSearchResultOptions,
} from "./webSearchHelpers";

type Notice = { tone: "success" | "error"; message: string };
type EditorState = ApiWebSearchConnection | "new" | null;

function ConnectionForm({
  editing,
  notify,
  refresh,
  onClose,
}: {
  editing: ApiWebSearchConnection | null;
  notify: (notice: Notice) => void;
  refresh: () => Promise<void>;
  onClose: () => void;
}) {
  const [provider, setProvider] = useState<ApiWebSearchProvider>(editing?.provider ?? "deepseek");
  const [region, setRegion] = useState<ApiWebSearchRegion>(editing?.region ?? "cn");
  const [label, setLabel] = useState(editing?.label ?? "");
  const [apiKey, setApiKey] = useState("");
  const [errors, setErrors] = useState<{ label?: string; apiKey?: string }>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const labelRef = useRef<HTMLInputElement>(null);
  const apiKeyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const submit = async (): Promise<void> => {
    if (savingRef.current) return;
    const nextErrors: { label?: string; apiKey?: string } = {};
    if (label.trim().length === 0) nextErrors.label = "请输入名称";
    if (editing === null && apiKey.trim().length === 0) nextErrors.apiKey = "请输入 API Key";
    setErrors(nextErrors);
    if (nextErrors.label !== undefined) {
      labelRef.current?.focus();
      return;
    }
    if (nextErrors.apiKey !== undefined) {
      apiKeyRef.current?.focus();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      if (editing === null) {
        await createWebSearchConnection({
          provider,
          label: label.trim(),
          apiKey: apiKey.trim(),
          ...(provider === "glm" ? { region } : {}),
        });
      } else {
        await updateWebSearchConnection(editing.id, {
          label: label.trim(),
          ...(provider === "glm" ? { region } : {}),
          ...(apiKey.trim().length > 0 ? { apiKey: apiKey.trim() } : {}),
        });
      }
      setApiKey("");
      await refresh();
      if (mountedRef.current) {
        notify({
          tone: "success",
          message: editing === null ? "搜索 Key 已添加" : "搜索 Key 已更新",
        });
        onClose();
      }
    } catch (cause) {
      if (mountedRef.current) {
        notify({
          tone: "error",
          message: operationError(
            cause,
            editing === null ? "保存搜索 Key 失败" : "更新搜索 Key 失败",
          ),
        });
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-4"
    >
      <FormSelect
        appearance="v321"
        label="服务商"
        showLabel
        value={provider}
        onValueChange={(value) => setProvider(value as ApiWebSearchProvider)}
        options={webSearchProviderOptions}
        disabled={editing !== null || saving}
      />
      {provider === "glm" ? (
        <FormSelect
          appearance="v321"
          label="区域"
          showLabel
          value={region}
          onValueChange={(value) => setRegion(value as ApiWebSearchRegion)}
          options={webSearchRegionOptions}
          disabled={saving}
        />
      ) : null}
      <Field label="名称" htmlFor="web-search-name" error={errors.label ?? null}>
        <Input
          ref={labelRef}
          appearance="v321"
          id="web-search-name"
          aria-label="名称"
          value={label}
          invalid={errors.label !== undefined}
          placeholder="例如：DeepSeek 搜索"
          autoComplete="off"
          onChange={(event) => {
            setLabel(event.target.value);
            setErrors((current) => ({ ...current, label: undefined }));
          }}
        />
      </Field>
      <Field
        label="API Key"
        htmlFor="web-search-api-key"
        error={errors.apiKey ?? null}
        required={editing === null}
      >
        <Input
          ref={apiKeyRef}
          appearance="v321"
          id="web-search-api-key"
          aria-label="API Key"
          type="password"
          value={apiKey}
          invalid={errors.apiKey !== undefined}
          placeholder={editing === null ? "sk-…" : "留空表示不修改"}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="font-ds-mono text-[13px]"
          onChange={(event) => {
            setApiKey(event.target.value);
            setErrors((current) => ({ ...current, apiKey: undefined }));
          }}
        />
      </Field>
      <ManagementFormActions className="pt-1">
        <Button
          appearance="v321"
          type="submit"
          variant="primary"
          size="md"
          loading={saving}
          loadingLabel="正在保存…"
          disabled={saving}
          className={MANAGEMENT_FORM_PRIMARY_CLASS}
        >
          保存
        </Button>
        <Button
          appearance="v321"
          type="button"
          variant="text"
          size="md"
          disabled={saving}
          onClick={onClose}
          className={MANAGEMENT_FORM_TEXT_CLASS}
        >
          取消
        </Button>
      </ManagementFormActions>
    </form>
  );
}

function QuotaForm({
  activeConnectionId,
  initial,
  notify,
  onClose,
}: {
  activeConnectionId: string | null;
  initial: { maxResults: number; maxSearchesPerTurn: number; maxFetchesPerTurn: number };
  notify: (notice: Notice) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [maxResults, setMaxResults] = useState(String(initial.maxResults));
  const [maxSearches, setMaxSearches] = useState(String(initial.maxSearchesPerTurn));
  const [maxFetches, setMaxFetches] = useState(String(initial.maxFetchesPerTurn));
  const [errors, setErrors] = useState<{ searches?: string; fetches?: string }>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const searchesRef = useRef<HTMLInputElement>(null);
  const fetchesRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const submit = async (): Promise<void> => {
    if (savingRef.current) return;
    const searchesError = validateQuotaLimit(maxSearches);
    const fetchesError = validateQuotaLimit(maxFetches);
    const nextErrors: { searches?: string; fetches?: string } = {};
    if (searchesError !== null) nextErrors.searches = searchesError;
    if (fetchesError !== null) nextErrors.fetches = fetchesError;
    setErrors(nextErrors);
    if (nextErrors.searches !== undefined) {
      searchesRef.current?.focus();
      return;
    }
    if (nextErrors.fetches !== undefined) {
      fetchesRef.current?.focus();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const saved = await saveWebSearchSettings({
        activeConnectionId,
        maxResults: Number(maxResults),
        maxSearchesPerTurn: Number(maxSearches.trim()),
        maxFetchesPerTurn: Number(maxFetches.trim()),
      });
      queryClient.setQueryData(webSearchSettingsKey, saved);
      if (mountedRef.current) {
        notify({ tone: "success", message: "每轮配额已保存" });
        onClose();
      }
    } catch (cause) {
      if (mountedRef.current) {
        notify({ tone: "error", message: operationError(cause, "保存每轮配额失败") });
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-4"
    >
      <FormSelect
        appearance="v321"
        label="结果数"
        showLabel
        value={maxResults}
        onValueChange={setMaxResults}
        options={webSearchResultOptions(initial.maxResults)}
        disabled={saving}
      />
      <Field
        label="每轮搜索次数"
        htmlFor="web-search-quota-searches"
        error={errors.searches ?? null}
      >
        <Input
          ref={searchesRef}
          appearance="v321"
          id="web-search-quota-searches"
          aria-label="每轮搜索次数"
          inputMode="numeric"
          value={maxSearches}
          invalid={errors.searches !== undefined}
          onChange={(event) => {
            setMaxSearches(event.target.value);
            setErrors((current) => ({ ...current, searches: undefined }));
          }}
        />
      </Field>
      <Field label="每轮抓取次数" htmlFor="web-search-quota-fetches" error={errors.fetches ?? null}>
        <Input
          ref={fetchesRef}
          appearance="v321"
          id="web-search-quota-fetches"
          aria-label="每轮抓取次数"
          inputMode="numeric"
          value={maxFetches}
          invalid={errors.fetches !== undefined}
          onChange={(event) => {
            setMaxFetches(event.target.value);
            setErrors((current) => ({ ...current, fetches: undefined }));
          }}
        />
      </Field>
      <ManagementFormActions className="pt-1">
        <Button
          appearance="v321"
          type="submit"
          variant="primary"
          size="md"
          loading={saving}
          loadingLabel="正在保存…"
          disabled={saving}
          className={MANAGEMENT_FORM_PRIMARY_CLASS}
        >
          保存
        </Button>
        <Button
          appearance="v321"
          type="button"
          variant="text"
          size="md"
          disabled={saving}
          onClick={onClose}
          className={MANAGEMENT_FORM_TEXT_CLASS}
        >
          取消
        </Button>
      </ManagementFormActions>
    </form>
  );
}

export function WebSearchPage() {
  const nav = useAppNavigation();
  const queryClient = useQueryClient();
  const settings = useWebSearchSettings();
  const [editing, setEditing] = useState<EditorState>(null);
  const [quotaOpen, setQuotaOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ApiWebSearchConnection | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [retrying, setRetrying] = useState(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const dismissDelete = useOverlayHistory(confirmDelete !== null, () => {
    setConfirmDelete(null);
  });

  const connections = settings.data.connections;
  const activeConnection =
    connections.find((connection) => connection.id === settings.data.activeConnectionId) ?? null;
  const enabled = activeConnection !== null;
  const loading = !USE_MOCKS && settings.isPending;
  const loadError = !USE_MOCKS && settings.error !== null && settings.error !== undefined;

  const notify = (next: Notice): void => {
    if (mountedRef.current) setNotice(next);
  };

  const beginBusy = (): boolean => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    return true;
  };

  const endBusy = (): void => {
    busyRef.current = false;
    if (mountedRef.current) setBusy(false);
  };

  const refresh = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: webSearchSettingsKey });
  };

  const retry = async (): Promise<void> => {
    if (retrying) return;
    setRetrying(true);
    try {
      await settings.refetch();
    } finally {
      if (mountedRef.current) setRetrying(false);
    }
  };

  const saveSettings = async (
    activeConnectionId: string | null,
    successMessage: string,
    failureMessage: string,
  ): Promise<void> => {
    setNotice(null);
    try {
      const saved = await saveWebSearchSettings({
        activeConnectionId,
        maxResults: settings.data.maxResults,
        maxSearchesPerTurn: settings.data.maxSearchesPerTurn,
        maxFetchesPerTurn: settings.data.maxFetchesPerTurn,
      });
      queryClient.setQueryData(webSearchSettingsKey, saved);
      notify({ tone: "success", message: successMessage });
    } catch (cause) {
      notify({ tone: "error", message: operationError(cause, failureMessage) });
    }
  };

  const toggleEnabled = async (): Promise<void> => {
    if (!beginBusy()) return;
    try {
      if (activeConnection !== null) {
        await saveSettings(null, "联网搜索已停用", "关闭联网搜索失败");
      } else {
        const first = connections[0];
        if (first === undefined) return;
        await saveSettings(first.id, "联网搜索已启用", "开启联网搜索失败");
      }
    } finally {
      endBusy();
    }
  };

  const activate = async (connection: ApiWebSearchConnection): Promise<void> => {
    if (!beginBusy()) return;
    try {
      await saveSettings(connection.id, `当前搜索 Key：${connection.label}`, "切换搜索 Key 失败");
    } finally {
      endBusy();
    }
  };

  const test = async (connection: ApiWebSearchConnection): Promise<void> => {
    if (!beginBusy()) return;
    setNotice(null);
    setTestingId(connection.id);
    try {
      const result = await testWebSearchConnection(connection.id);
      if (mountedRef.current) {
        notify({
          tone: "success",
          message: `「${connection.label}」连接可用：${result.resultCount} 条结果 · ${result.latencyMs} ms`,
        });
      }
    } catch (cause) {
      if (mountedRef.current) {
        notify({ tone: "error", message: operationError(cause, "搜索 Key 测试失败") });
      }
    } finally {
      if (mountedRef.current) setTestingId(null);
      endBusy();
    }
  };

  const deleteConnection = async (): Promise<void> => {
    if (confirmDelete === null || !beginBusy()) return;
    const target = confirmDelete;
    setNotice(null);
    let deleted = false;
    try {
      await deleteWebSearchConnection(target.id);
      deleted = true;
      dismissDelete();
    } catch (cause) {
      dismissDelete();
      if (mountedRef.current) {
        notify({ tone: "error", message: operationError(cause, "删除搜索 Key 失败") });
      }
    } finally {
      if (deleted) {
        const previous = queryClient.getQueryData<ApiWebSearchSettings>(webSearchSettingsKey);
        if (previous !== undefined) {
          queryClient.setQueryData<ApiWebSearchSettings>(webSearchSettingsKey, {
            ...previous,
            activeConnectionId:
              previous.activeConnectionId === target.id ? null : previous.activeConnectionId,
            connections: previous.connections.filter((item) => item.id !== target.id),
          });
        }
        await refresh().catch(() => undefined);
        if (mountedRef.current) notify({ tone: "success", message: "搜索 Key 已删除" });
      }
      endBusy();
    }
  };

  const closeEditor = (): void => setEditing(null);

  return (
    <div
      data-testid="web-search-page"
      className="w-full max-w-[800px] px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12"
    >
      <PageHeader
        title="联网搜索"
        variant="responsive"
        back={{
          label: nav.meta?.parent?.label ?? "设置",
          onClick: () => nav.goBack(),
        }}
      />

      {loading ? (
        <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
          正在读取联网搜索设置…
        </p>
      ) : loadError ? (
        <ErrorState
          banner
          title="联网搜索设置读取失败"
          description="无法读取搜索连接与每轮配额，请稍后重试。"
          action={
            <Button
              appearance="v321"
              variant="secondary"
              size="sm"
              loading={retrying}
              loadingLabel="正在重试…"
              disabled={retrying}
              onClick={() => void retry()}
            >
              重试
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-5 min-[900px]:gap-4">
          <section>
            <GroupedList aria-label="联网搜索状态">
              <div className="flex min-h-[58px] items-center justify-between gap-4 px-4 py-2.5 min-[900px]:min-h-[56px] min-[900px]:px-3.5 min-[900px]:py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-ds text-[15.5px] leading-[22px] [font-weight:450] text-ds-ink min-[900px]:text-[14px] min-[900px]:leading-[20px]">
                    在会话中启用联网搜索
                  </p>
                  <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1 font-ds text-[12.5px] leading-[18px] text-ds-ink-2 min-[900px]:text-[12px]">
                    {activeConnection !== null ? (
                      <>
                        <span>已配置</span>
                        <span aria-hidden="true">·</span>
                        <span className="min-w-0 break-words">
                          {`当前：${activeConnection.label}`}
                        </span>
                      </>
                    ) : connections.length === 0 ? (
                      "未配置搜索 Key"
                    ) : (
                      "已停用"
                    )}
                  </p>
                </div>
                <Switch
                  checked={enabled}
                  disabled={busy || (!enabled && connections.length === 0)}
                  aria-label="启用联网搜索"
                  onCheckedChange={() => void toggleEnabled()}
                />
              </div>
            </GroupedList>
          </section>

          <section>
            <SectionHeader
              title="搜索连接"
              action={
                connections.length > 0 ? (
                  <Button
                    appearance="v321"
                    variant="secondary"
                    size="sm"
                    leading={<Plus size={16} aria-hidden="true" />}
                    disabled={busy}
                    onClick={() => setEditing("new")}
                  >
                    添加 Key
                  </Button>
                ) : undefined
              }
            />
            {connections.length === 0 ? (
              <EmptyState
                icon={<KeyRound />}
                title="还没有搜索 Key"
                description="添加 DeepSeek 或 GLM 的搜索 Key 后即可开启联网搜索。"
                size="compact"
                action={
                  <Button
                    appearance="v321"
                    variant="secondary"
                    size="sm"
                    leading={<Plus size={16} aria-hidden="true" />}
                    disabled={busy}
                    onClick={() => setEditing("new")}
                  >
                    添加搜索 Key
                  </Button>
                }
              />
            ) : (
              <GroupedList as="ul" aria-label="搜索连接">
                {connections.map((connection) => {
                  const isActive = connection.id === activeConnection?.id;
                  const isTesting = testingId === connection.id;
                  return (
                    <li
                      key={connection.id}
                      data-leading="true"
                      className="ds-list-row px-3.5 py-2.5 min-[900px]:py-1.5"
                    >
                      <div className="flex min-h-[44px] items-center gap-3 min-[900px]:min-h-[36px]">
                        <IconContainer tone={isActive ? "teal" : "gray"}>
                          <Globe />
                        </IconContainer>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span className="min-w-0 break-words font-ds ds-type-list text-ds-ink">
                              {connection.label}
                            </span>
                            {isActive ? <StatusIndicator tone="ok" dot label="当前" /> : null}
                          </div>
                          <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 font-ds ds-type-caption text-ds-ink-2">
                            <span>
                              {searchProviderLabel(connection.provider)} ·{" "}
                              {searchRegionLabel(connection.provider, connection.region)}
                            </span>
                            <span className="min-w-0 break-all font-ds-mono">
                              {connection.maskedKey}
                            </span>
                          </p>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <IconButton
                              appearance="v321"
                              size="sm"
                              label={`${connection.label} 操作`}
                              aria-busy={isTesting || undefined}
                              disabled={busy}
                            >
                              {isTesting ? (
                                <Loader2
                                  size={16}
                                  aria-hidden="true"
                                  className="motion-safe:animate-spin"
                                />
                              ) : (
                                <MoreHorizontal size={16} aria-hidden="true" />
                              )}
                            </IconButton>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent appearance="v321" align="end">
                            <DropdownMenuItem
                              aria-label={`设为当前 ${connection.label}`}
                              disabled={busy || isActive}
                              onSelect={() => void activate(connection)}
                            >
                              <Check size={16} aria-hidden="true" />
                              <span>设为当前</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              aria-label={`测试连接 ${connection.label}`}
                              disabled={busy}
                              onSelect={() => void test(connection)}
                            >
                              <Zap size={16} aria-hidden="true" />
                              <span>测试连接</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              aria-label={`编辑 ${connection.label}`}
                              disabled={busy}
                              onSelect={() => setEditing(connection)}
                            >
                              <Pencil size={16} aria-hidden="true" />
                              <span>编辑</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              danger
                              aria-label={`删除 ${connection.label}`}
                              disabled={busy}
                              onSelect={() => setConfirmDelete(connection)}
                            >
                              <Trash2 size={16} aria-hidden="true" />
                              <span>删除</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      {isTesting ? (
                        <p
                          role="status"
                          className="mt-1 pl-[40px] font-ds ds-type-caption text-ds-ink-2"
                        >
                          测试中…
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </GroupedList>
            )}
          </section>

          <section>
            <SectionHeader
              title="每轮配额"
              action={
                <Button
                  appearance="v321"
                  variant="secondary"
                  size="sm"
                  aria-label="调整每轮配额"
                  leading={<Settings2 size={16} aria-hidden="true" />}
                  disabled={busy}
                  onClick={() => setQuotaOpen(true)}
                >
                  调整
                </Button>
              }
            />
            <GroupedList aria-label="每轮配额摘要">
              <dl className="m-0 divide-y divide-ds-divider">
                <DetailRow label="结果数" value={`${settings.data.maxResults} 条`} />
                <DetailRow label="每轮搜索次数" value={`${settings.data.maxSearchesPerTurn} 次`} />
                <DetailRow label="每轮抓取次数" value={`${settings.data.maxFetchesPerTurn} 次`} />
              </dl>
            </GroupedList>
          </section>
        </div>
      )}

      {editing !== null ? (
        <ResponsiveOverlay
          open
          onClose={closeEditor}
          title={editing === "new" ? "添加搜索 Key" : "编辑搜索 Key"}
          closeLabel={editing === "new" ? "关闭添加搜索 Key" : "关闭编辑搜索 Key"}
        >
          {(dismiss) => (
            <ConnectionForm
              key={editing === "new" ? "new" : editing.id}
              editing={editing === "new" ? null : editing}
              notify={notify}
              refresh={refresh}
              onClose={dismiss}
            />
          )}
        </ResponsiveOverlay>
      ) : null}

      {quotaOpen ? (
        <ResponsiveOverlay
          open
          onClose={() => setQuotaOpen(false)}
          title="每轮配额"
          closeLabel="关闭每轮配额"
        >
          {(dismiss) => (
            <QuotaForm
              activeConnectionId={settings.data.activeConnectionId}
              initial={{
                maxResults: settings.data.maxResults,
                maxSearchesPerTurn: settings.data.maxSearchesPerTurn,
                maxFetchesPerTurn: settings.data.maxFetchesPerTurn,
              }}
              notify={notify}
              onClose={dismiss}
            />
          )}
        </ResponsiveOverlay>
      ) : null}

      <ConfirmDialog
        appearance="v321"
        open={confirmDelete !== null}
        title="删除搜索 Key？"
        description={`将删除「${confirmDelete?.label ?? ""}」及其加密 Key。已开启联网搜索的会话会在下一轮失败关闭，直到重新配置。`}
        confirmLabel="删除"
        pendingLabel="正在删除…"
        danger
        pending={busy}
        onCancel={() => {
          if (!busyRef.current) dismissDelete();
        }}
        onConfirm={() => void deleteConnection()}
      />

      <Toast
        appearance="v321"
        message={notice?.message ?? null}
        tone={notice?.tone ?? "success"}
        onDismiss={() => setNotice(null)}
      />
    </div>
  );
}
