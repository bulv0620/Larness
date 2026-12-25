import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  GroupedList,
  IconContainer,
  Input,
  PageHeader,
  SectionHeader,
  StatusIndicator,
} from "@larness/ui";
import { useQueryClient } from "@tanstack/react-query";
import {
  Box,
  ChevronRight,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  MANAGEMENT_FORM_PRIMARY_CLASS,
  MANAGEMENT_FORM_TEXT_CLASS,
  ManagementFormActions,
} from "@/features/management/ManagementPrimitives";
import { ResponsiveOverlay } from "@/features/management/ResponsiveOverlay";
import { providerLabel } from "@/features/models/catalogView";
import { operationError } from "@/lib/api";
import type { ApiCredential, ApiModelCatalog } from "@/lib/workspaceApi";
import {
  deleteCredential,
  listCredentials,
  listModelCatalog,
  refreshModelCatalog,
  setModelDefault,
  setModelVisibility,
  testModelConnection,
  updateCredentialSettings,
} from "@/lib/workspaceApi";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { useOverlayHistory } from "@/navigation/useOverlayHistory";
import {
  type CapabilityEditTarget,
  CapabilityForm,
  capabilityEditForModel,
  emptyCapabilityEdit,
} from "./CapabilityForm";
import { ModelRow } from "./ModelRow";
import { enabledModelCount, type ModelNotify, syncLabel } from "./modelHelpers";
import { modelCatalogKey, modelCredentialsKey } from "./modelQueries";

function ActionRow({
  icon,
  label,
  meta,
  danger = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  meta?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-leading="false"
      onClick={onClick}
      className={`ds-list-row flex min-h-[54px] w-full items-center gap-3 px-3.5 py-2 text-left font-ds ds-type-list transition-colors ds-focus-ring-inset min-[900px]:min-h-[48px] min-[900px]:py-0 ${
        danger ? "text-ds-danger hover:bg-ds-danger-soft" : "text-ds-ink hover:bg-ds-hover"
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex size-4 shrink-0 items-center justify-center [&>svg]:size-4 ${
          danger ? "text-ds-danger" : "text-ds-ink-2"
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">{label}</span>
      {meta ? <span className="shrink-0 ds-type-caption text-ds-ink-2">{meta}</span> : null}
      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ds-ink-3" />
    </button>
  );
}

function NameForm({
  credential,
  notify,
  onSaved,
  onClose,
}: {
  credential: ApiCredential;
  notify: ModelNotify;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(credential.label);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const save = async (): Promise<void> => {
    if (saving) return;
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setError("请输入连接名称");
      inputRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await updateCredentialSettings(credential.id, {
        label: trimmed,
        revision: credential.revision,
      });
      await onSaved();
      onClose();
    } catch (cause) {
      if (alive.current) {
        notify({ tone: "error", message: operationError(cause, "更新连接失败") });
      }
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      className="space-y-4"
    >
      <Field label="连接名称" htmlFor="edit-connection-name" error={error}>
        <Input
          ref={inputRef}
          appearance="v321"
          id="edit-connection-name"
          aria-label="连接名称"
          value={name}
          invalid={error !== null}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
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

function ReplaceKeyForm({
  credential,
  notify,
  onSaved,
  onClose,
}: {
  credential: ApiCredential;
  notify: ModelNotify;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const save = async (): Promise<void> => {
    if (saving) return;
    if (apiKey.trim().length === 0) {
      setError("请输入新的 API Key");
      inputRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await updateCredentialSettings(credential.id, {
        apiKey: apiKey.trim(),
        revision: credential.revision,
      });
      setApiKey("");
      await onSaved();
      onClose();
    } catch (cause) {
      if (alive.current) {
        notify({ tone: "error", message: operationError(cause, "更新凭据失败") });
      }
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      className="space-y-4"
    >
      <Field label="新 API Key" htmlFor="replace-credential-key" error={error}>
        <Input
          ref={inputRef}
          appearance="v321"
          id="replace-credential-key"
          aria-label="新 API Key"
          type="password"
          value={apiKey}
          invalid={error !== null}
          placeholder="粘贴新凭据"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="font-ds-mono text-[13px]"
          onChange={(event) => {
            setApiKey(event.target.value);
            setError(null);
          }}
        />
      </Field>
      <p className="pt-2.5 font-ds text-[12.5px] leading-[18px] text-ds-ink-2 min-[900px]:text-[12px]">
        取消或离开时清空输入，不写入日志、草稿或截图。
      </p>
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
          保存新凭据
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

function EndpointForm({
  credential,
  notify,
  onSaved,
  onClose,
}: {
  credential: ApiCredential;
  notify: ModelNotify;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [endpoint, setEndpoint] = useState(credential.endpoint ?? "");
  const [windowK, setWindowK] = useState(
    String(Math.max(1, Math.round((credential.contextWindow ?? 128_000) / 1024))),
  );
  const [errors, setErrors] = useState<{ endpoint?: string; window?: string }>({});
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  const endpointRef = useRef<HTMLInputElement>(null);
  const windowRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const save = async (): Promise<void> => {
    if (saving) return;
    const nextErrors: { endpoint?: string; window?: string } = {};
    if (endpoint.trim().length === 0) nextErrors.endpoint = "请输入端点 URL";
    if (!/^[1-9]\d*$/.test(windowK.trim())) nextErrors.window = "请输入大于 0 的整数";
    setErrors(nextErrors);
    if (nextErrors.endpoint) {
      endpointRef.current?.focus();
      return;
    }
    if (nextErrors.window) {
      windowRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await updateCredentialSettings(credential.id, {
        endpoint: endpoint.trim(),
        contextWindow: Math.max(1, Number(windowK) || 128) * 1024,
      });
      await onSaved();
      onClose();
    } catch (cause) {
      if (alive.current) {
        notify({ tone: "error", message: operationError(cause, "保存兼容端点失败") });
      }
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      className="space-y-4"
    >
      <Field label="端点 URL" htmlFor="edit-credential-endpoint" error={errors.endpoint}>
        <Input
          ref={endpointRef}
          appearance="v321"
          id="edit-credential-endpoint"
          aria-label="端点 URL"
          value={endpoint}
          invalid={errors.endpoint !== undefined}
          autoComplete="off"
          autoCapitalize="off"
          className="font-ds-mono text-[13px]"
          onChange={(event) => {
            setEndpoint(event.target.value);
            setErrors((current) => ({ ...current, endpoint: undefined }));
          }}
        />
      </Field>
      <Field label="上下文窗口（K）" htmlFor="edit-credential-window" error={errors.window}>
        <Input
          ref={windowRef}
          appearance="v321"
          id="edit-credential-window"
          aria-label="上下文窗口（K）"
          inputMode="numeric"
          value={windowK}
          invalid={errors.window !== undefined}
          onChange={(event) => {
            setWindowK(event.target.value);
            setErrors((current) => ({ ...current, window: undefined }));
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
          保存端点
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

export function ConnectionDetail({
  connection,
  credentials,
  catalog,
  catalogError,
  catalogPending,
  notify,
}: {
  connection: string | null;
  credentials: ApiCredential[];
  catalog: ApiModelCatalog | undefined;
  catalogError: boolean;
  catalogPending: boolean;
  notify: ModelNotify;
}) {
  const nav = useAppNavigation();
  const queryClient = useQueryClient();
  const [overlay, setOverlay] = useState<"name" | "key" | "endpoint" | null>(null);
  const [capabilityEdit, setCapabilityEdit] = useState<CapabilityEditTarget | null>(null);
  const [search, setSearch] = useState("");
  const [modelBusy, setModelBusy] = useState(false);
  const [verification, setVerification] = useState<{
    credentialId: string;
    modelId: string;
    status: "testing" | "passed";
  } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionTestResult, setConnectionTestResult] = useState<{
    status: "passed" | "failed";
    message: string;
  } | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const dismissDelete = useOverlayHistory(deleteOpen, () => setDeleteOpen(false));

  const credential =
    connection === null || connection === "new"
      ? undefined
      : credentials.find((item) => item.id === connection);

  const backToList = (): void => {
    nav.goBack();
  };

  if (credential === undefined) {
    return (
      <div className="min-w-0" data-testid="connection-detail">
        <PageHeader
          title="连接详情"
          variant="detail"
          back={{ label: "模型与凭据", onClick: () => nav.goBack() }}
        />
        <div className="pt-1">
          <EmptyState
            icon={<KeyRound />}
            title="找不到该连接"
            action={
              <Button appearance="v321" variant="secondary" size="sm" onClick={backToList}>
                返回模型与凭据
              </Button>
            }
          />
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
  const selectableModel = (model: (typeof models)[number]): boolean =>
    model.visible !== false && (model.agentSelectable ?? model.contextWindow !== null);
  const defaultModel =
    defaultSelection?.credentialProfileId === credential.id
      ? models.find((model) => model.id === defaultSelection.model && selectableModel(model))
      : undefined;
  const testTarget = defaultModel ?? models.find(selectableModel);
  const query = search.trim().toLowerCase();
  const filteredModels =
    query.length === 0
      ? models
      : models.filter((model) => `${model.label} ${model.id}`.toLowerCase().includes(query));

  const reloadAfterCredentialChange = async (options: {
    refreshCatalog?: boolean;
    successMessage: string;
  }): Promise<void> => {
    const [nextCredentials, nextCatalog] = await Promise.all([
      listCredentials(),
      listModelCatalog().catch(() => null),
    ]);
    queryClient.setQueryData(modelCredentialsKey, nextCredentials);
    if (nextCatalog) queryClient.setQueryData(modelCatalogKey, nextCatalog);
    if (options.refreshCatalog) {
      try {
        const refreshed = await refreshModelCatalog({ credentialProfileId: credential.id });
        queryClient.setQueryData(modelCatalogKey, refreshed);
        const refreshedGroup = refreshed.groups.find(
          (item) => item.credentialProfileId === credential.id,
        );
        if (!refreshedGroup || refreshedGroup.lastRefreshError !== null) {
          notify({
            tone: "error",
            message: `${options.successMessage}，目录同步失败。请打开该连接后重试刷新。`,
          });
          return;
        }
        if (refreshed.directoryStatus === "unavailable") {
          notify({
            tone: "error",
            message: `${options.successMessage}，公共能力目录暂不可用，已保留缓存。`,
          });
          return;
        }
      } catch {
        const cached = await listModelCatalog().catch(() => null);
        if (cached) queryClient.setQueryData(modelCatalogKey, cached);
        notify({
          tone: "error",
          message: `${options.successMessage}，目录同步失败。请打开该连接后重试刷新。`,
          retry: {
            label: "重试",
            run: () => {
              void refreshModelCatalog({ credentialProfileId: credential.id })
                .then((refreshed) => {
                  queryClient.setQueryData(modelCatalogKey, refreshed);
                  notify({ tone: "success", message: "目录已刷新" });
                })
                .catch((retryError: unknown) => {
                  notify({
                    tone: "error",
                    message: operationError(retryError, "刷新目录失败"),
                  });
                });
            },
          },
        });
        return;
      }
    }
    if (mountedRef.current) {
      notify({ tone: "success", message: options.successMessage });
    }
  };

  const reloadCatalogCache = async (): Promise<void> => {
    const nextCatalog = await listModelCatalog();
    queryClient.setQueryData(modelCatalogKey, nextCatalog);
  };

  const refresh = async (): Promise<void> => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const nextCatalog = await refreshModelCatalog({
        credentialProfileId: credential.id,
        includePublicDirectory: true,
      });
      queryClient.setQueryData(modelCatalogKey, nextCatalog);
      if (mountedRef.current) {
        const refreshedGroup = nextCatalog.groups.find(
          (item) => item.credentialProfileId === credential.id,
        );
        if (!refreshedGroup || refreshedGroup.lastRefreshError !== null) {
          notify({ tone: "error", message: "目录同步失败，请检查连接后重试。" });
        } else if (nextCatalog.directoryStatus === "unavailable") {
          notify({ tone: "info", message: "公共能力目录暂不可用，已保留缓存。" });
        } else {
          notify({ tone: "success", message: "目录已刷新" });
        }
      }
    } catch (error) {
      const cached = await listModelCatalog().catch(() => null);
      if (cached) queryClient.setQueryData(modelCatalogKey, cached);
      if (mountedRef.current) {
        notify({
          tone: "error",
          message: operationError(error, "刷新目录失败"),
          retry: { label: "重试", run: () => void refresh() },
        });
      }
    } finally {
      if (mountedRef.current) setRefreshing(false);
    }
  };

  const testConnection = async (model: (typeof models)[number]): Promise<void> => {
    if (testingConnection || modelBusy) return;
    setTestingConnection(true);
    setVerification({ credentialId: credential.id, modelId: model.id, status: "testing" });
    setConnectionTestResult(null);
    try {
      await testModelConnection(credential.id, model.id);
      if (mountedRef.current) {
        setVerification({ credentialId: credential.id, modelId: model.id, status: "passed" });
        setConnectionTestResult({ status: "passed", message: `测试通过 · ${model.label}` });
        notify({ tone: "success", message: "连接测试通过" });
      }
    } catch (error) {
      if (mountedRef.current) {
        setVerification(null);
        setConnectionTestResult({ status: "failed", message: "测试失败，请检查凭据" });
        notify({ tone: "error", message: operationError(error, "测试调用失败") });
      }
    } finally {
      if (mountedRef.current) setTestingConnection(false);
    }
  };

  const makeModelDefault = async (model: (typeof models)[number]): Promise<void> => {
    if (modelBusy || testingConnection) return;
    if (model.visible === false) return;
    if (!(model.agentSelectable ?? model.contextWindow !== null)) {
      notify({ tone: "error", message: "该模型未声明上下文窗口，暂时不能设为默认。" });
      return;
    }
    setModelBusy(true);
    try {
      await setModelDefault({ model: model.id, credentialProfileId: credential.id });
      await reloadCatalogCache();
    } catch (error) {
      if (mountedRef.current) {
        notify({ tone: "error", message: operationError(error, "设置默认模型失败") });
      }
    } finally {
      if (mountedRef.current) setModelBusy(false);
    }
  };

  const toggleModelVisibility = async (model: (typeof models)[number]): Promise<void> => {
    if (modelBusy || testingConnection) return;
    setModelBusy(true);
    try {
      await setModelVisibility({
        credentialProfileId: credential.id,
        modelId: model.id,
        visible: model.visible === false,
      });
      await reloadCatalogCache();
    } catch (error) {
      if (mountedRef.current) {
        notify({ tone: "error", message: operationError(error, "更新显示状态失败") });
      }
    } finally {
      if (mountedRef.current) setModelBusy(false);
    }
  };

  const saveCapability = async (removed: boolean): Promise<void> => {
    await reloadCatalogCache();
    if (mountedRef.current) {
      notify({ tone: "success", message: removed ? "模型能力覆盖已移除" : "模型能力已保存" });
    }
  };

  const deleteConnection = async (): Promise<void> => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteCredential(credential.id);
      const [nextCredentials, nextCatalog] = await Promise.all([
        listCredentials(),
        listModelCatalog().catch(() => null),
      ]);
      queryClient.setQueryData(modelCredentialsKey, nextCredentials);
      if (nextCatalog) queryClient.setQueryData(modelCatalogKey, nextCatalog);
      setDeleteOpen(false);
      notify({ tone: "success", message: "连接已删除" });
      nav.goBack();
    } catch (error) {
      dismissDelete();
      if (mountedRef.current) {
        notify({ tone: "error", message: operationError(error, "删除 Key 失败") });
      }
    } finally {
      if (mountedRef.current) setDeleting(false);
    }
  };

  const testStatusText = testingConnection
    ? "正在测试连接…"
    : connectionTestResult !== null
      ? connectionTestResult.message
      : testTarget === undefined
        ? "暂无可测试模型"
        : "尚未测试";

  return (
    <div className="min-w-0" data-testid="connection-detail">
      <PageHeader
        title="连接详情"
        variant="detail"
        back={{ label: "模型与凭据", onClick: () => nav.goBack() }}
      />

      <div className="pt-1">
        <div className="flex items-center gap-3 px-0.5 pb-1 pt-0.5">
          <IconContainer tone="blue" size="md">
            <KeyRound />
          </IconContainer>
          <div className="min-w-0 flex-1">
            <h2 className="m-0 break-words font-ds text-[20px] leading-[26px] font-semibold tracking-[-0.015em] text-ds-ink min-[900px]:text-[18px] min-[900px]:leading-[24px]">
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

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
          <span className="font-ds ds-type-caption text-ds-ink-2">
            {catalogPending ? "正在读取目录…" : catalogError ? "目录暂不可用" : syncLabel(group)}
          </span>
          <Button
            appearance="v321"
            variant="secondary"
            size="sm"
            loading={refreshing}
            loadingLabel="正在刷新…"
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            刷新目录
          </Button>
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

        <div className="mt-4 flex items-center justify-between gap-3 rounded-ds-group bg-ds-content px-4 py-3">
          <div className="min-w-0">
            <p className="font-ds ds-type-body font-[450] text-ds-ink">连接测试</p>
            <p className="mt-0.5 font-ds ds-type-caption text-ds-ink-2">{testStatusText}</p>
          </div>
          <Button
            appearance="v321"
            variant="secondary"
            size="sm"
            loading={testingConnection}
            loadingLabel="测试中…"
            disabled={testTarget === undefined || testingConnection}
            onClick={() => {
              if (testTarget !== undefined) void testConnection(testTarget);
            }}
            className="shrink-0"
          >
            测试连接
          </Button>
        </div>

        <section className="mt-5 min-[900px]:mt-4">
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
            catalogPending ? (
              <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
                正在读取模型目录…
              </p>
            ) : catalogError || directoryUnavailable ? (
              <ErrorState
                title="目录暂不可用"
                description="无法读取此 Key 的模型目录，可稍后刷新重试。"
              />
            ) : (
              <EmptyState size="compact" icon={<Box />} title="目录尚未同步" />
            )
          ) : models.length === 0 ? (
            <EmptyState
              icon={<Box />}
              title="此 Key 暂无模型"
              action={
                <Button
                  appearance="v321"
                  variant="secondary"
                  size="sm"
                  leading={<Plus size={16} aria-hidden="true" />}
                  onClick={() => setCapabilityEdit(emptyCapabilityEdit())}
                >
                  登记模型
                </Button>
              }
            />
          ) : (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1 basis-[180px]">
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-ds-ink-3"
                  />
                  <Input
                    appearance="v321"
                    aria-label="搜索当前 Key 的模型"
                    placeholder="搜索模型"
                    value={search}
                    className="pl-8"
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <Button
                  appearance="v321"
                  variant="secondary"
                  size="sm"
                  leading={<Plus size={16} aria-hidden="true" />}
                  onClick={() => setCapabilityEdit(emptyCapabilityEdit())}
                >
                  登记模型
                </Button>
              </div>
              {filteredModels.length === 0 ? (
                <EmptyState size="compact" icon={<Search />} title="没有匹配的模型" />
              ) : (
                <ul className="m-0 list-none overflow-hidden rounded-ds-group bg-ds-content p-0">
                  {filteredModels.map((model) => (
                    <ModelRow
                      key={model.id}
                      model={model}
                      isDefault={
                        model.visible !== false &&
                        defaultSelection?.model === model.id &&
                        defaultSelection.credentialProfileId === credential.id
                      }
                      busy={modelBusy || testingConnection}
                      verification={
                        verification?.credentialId === credential.id &&
                        verification.modelId === model.id
                          ? verification.status
                          : undefined
                      }
                      makeDefault={() => void makeModelDefault(model)}
                      edit={() => setCapabilityEdit(capabilityEditForModel(model))}
                      verify={() => void testConnection(model)}
                      toggleVisibility={() => void toggleModelVisibility(model)}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        <section className="mt-5 min-[900px]:mt-4">
          <SectionHeader title="连接管理" />
          <GroupedList aria-label="连接管理">
            <ActionRow icon={<Pencil />} label="编辑连接名称" onClick={() => setOverlay("name")} />
            <ActionRow
              icon={<RotateCw />}
              label="更换凭据"
              meta="仅显示掩码"
              onClick={() => setOverlay("key")}
            />
            {credential.provider === "openai-compatible" ? (
              <ActionRow
                icon={<RefreshCw />}
                label="端点与窗口"
                onClick={() => setOverlay("endpoint")}
              />
            ) : null}
            <ActionRow
              icon={<Trash2 />}
              label="删除连接"
              danger
              onClick={() => setDeleteOpen(true)}
            />
          </GroupedList>
        </section>
      </div>

      {overlay === "name" ? (
        <ResponsiveOverlay
          open
          onClose={() => setOverlay(null)}
          title="编辑连接名称"
          closeLabel="关闭编辑连接名称"
        >
          {(dismiss) => (
            <NameForm
              credential={credential}
              notify={notify}
              onSaved={() => reloadAfterCredentialChange({ successMessage: "连接名称已更新" })}
              onClose={dismiss}
            />
          )}
        </ResponsiveOverlay>
      ) : null}
      {overlay === "key" ? (
        <ResponsiveOverlay
          open
          onClose={() => setOverlay(null)}
          title="更换凭据"
          description={`${credential.label} · 当前凭据 ${credential.masked} · 新凭据保存后仅显示掩码`}
          closeLabel="关闭更换凭据"
        >
          {(dismiss) => (
            <ReplaceKeyForm
              credential={credential}
              notify={notify}
              onSaved={() =>
                reloadAfterCredentialChange({
                  refreshCatalog: true,
                  successMessage: "凭据已更换",
                })
              }
              onClose={dismiss}
            />
          )}
        </ResponsiveOverlay>
      ) : null}
      {overlay === "endpoint" ? (
        <ResponsiveOverlay
          open
          onClose={() => setOverlay(null)}
          title="端点与窗口"
          closeLabel="关闭端点与窗口"
        >
          {(dismiss) => (
            <EndpointForm
              credential={credential}
              notify={notify}
              onSaved={() =>
                reloadAfterCredentialChange({
                  refreshCatalog: true,
                  successMessage: "端点与窗口已保存",
                })
              }
              onClose={dismiss}
            />
          )}
        </ResponsiveOverlay>
      ) : null}
      {capabilityEdit !== null ? (
        <ResponsiveOverlay
          open
          onClose={() => setCapabilityEdit(null)}
          title={capabilityEdit.existing ? "模型能力" : "登记模型"}
          closeLabel={capabilityEdit.existing ? "关闭模型能力" : "关闭登记模型"}
        >
          {(dismiss) => (
            <CapabilityForm
              key={`${capabilityEdit.existing ? "edit" : "new"}:${capabilityEdit.modelId}`}
              connectionId={credential.id}
              target={capabilityEdit}
              notify={notify}
              onSaved={saveCapability}
              onClose={dismiss}
            />
          )}
        </ResponsiveOverlay>
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        appearance="v321"
        title="删除连接？"
        description={`「${credential.label}」会从本机移除，对应模型也会从选择器中消失；历史会话记录不会被删除。此操作不可撤销。`}
        confirmLabel="删除连接"
        pendingLabel="正在删除…"
        danger
        pending={deleting}
        error={null}
        onCancel={() => {
          if (!deleting) dismissDelete();
        }}
        onConfirm={() => void deleteConnection()}
      />
    </div>
  );
}
