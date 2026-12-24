import { Button, ErrorState, Field, FormSelect, Input, PageHeader } from "@larness/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LeaveGuardDialog } from "@/features/management/LeaveGuardDialog";
import {
  MANAGEMENT_FORM_PRIMARY_CLASS,
  MANAGEMENT_FORM_TEXT_CLASS,
  ManagementFormActions,
} from "@/features/management/ManagementPrimitives";
import { providerLabel } from "@/features/models/catalogView";
import { operationError } from "@/lib/api";
import type { ApiCredential, ApiModelPreset } from "@/lib/workspaceApi";
import { createCredential, listModelCatalog, refreshModelCatalog } from "@/lib/workspaceApi";
import { registerLeaveGuard } from "@/navigation/unsavedGuard";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import type { ModelNotify } from "./modelHelpers";
import { modelCatalogKey, modelCredentialsKey, useModelPresetsQuery } from "./modelQueries";

type ErrorField = "provider" | "label" | "apiKey" | "endpoint" | "window" | "workspaceId";
type Provider = ApiModelPreset["provider"];

interface ConnectionFormSnapshot {
  platform: Provider;
  presetId: string;
  workspaceId: string;
  compatEndpoint: string;
  compatWindowK: string;
  label: string;
  apiKey: string;
}

function sameConnectionForm(
  first: ConnectionFormSnapshot,
  second: ConnectionFormSnapshot,
): boolean {
  return (
    first.platform === second.platform &&
    first.presetId === second.presetId &&
    first.workspaceId === second.workspaceId &&
    first.compatEndpoint === second.compatEndpoint &&
    first.compatWindowK === second.compatWindowK &&
    first.label === second.label &&
    first.apiKey === second.apiKey
  );
}

export function AddConnectionPage({ notify }: { notify: ModelNotify }) {
  const nav = useAppNavigation();
  const queryClient = useQueryClient();
  const presetsQuery = useModelPresetsQuery();
  const presets = presetsQuery.data ?? [];
  const [platform, setPlatform] = useState<Provider>("deepseek");
  const [presetId, setPresetId] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [compatEndpoint, setCompatEndpoint] = useState("");
  const [compatWindowK, setCompatWindowK] = useState("128");
  const [label, setLabel] = useState("DeepSeek Key");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const baselineRef = useRef<ConnectionFormSnapshot | null>(null);
  const dirtyRef = useRef(false);
  const labelRef = useRef<HTMLInputElement>(null);
  const apiKeyRef = useRef<HTMLInputElement>(null);
  const endpointRef = useRef<HTMLInputElement>(null);
  const windowRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<Partial<Record<ErrorField, string>>>({});

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => registerLeaveGuard(() => dirtyRef.current), []);

  const platforms = useMemo(
    () =>
      [...new Set<Provider>(presets.map((preset) => preset.provider))].sort(
        (first, second) =>
          Number(first === "openai-compatible") - Number(second === "openai-compatible"),
      ),
    [presets],
  );
  const platformPresets = presets.filter((preset) => preset.provider === platform);
  const selectedPreset: ApiModelPreset | undefined =
    platformPresets.find((preset) => preset.id === presetId) ??
    (platformPresets.length === 1 ? platformPresets[0] : undefined);
  const selectedPlatformLoaded = platforms.length > 0;
  const needsEndpoint =
    platform === "openai-compatible" || selectedPreset?.fields?.includes("endpoint") === true;
  const needsWorkspace = selectedPreset?.fields?.includes("workspaceId") === true;

  useEffect(() => {
    if (!selectedPlatformLoaded) return;
    if (!platforms.includes(platform)) {
      const next: Provider = platforms.includes("deepseek")
        ? "deepseek"
        : (platforms[0] ?? "deepseek");
      setPlatform(next);
      setLabel(`${providerLabel(next)} Key`);
    }
  }, [platform, platforms, selectedPlatformLoaded]);

  useLayoutEffect(() => {
    if (!selectedPlatformLoaded) return;
    const current: ConnectionFormSnapshot = {
      platform,
      presetId,
      workspaceId,
      compatEndpoint,
      compatWindowK,
      label,
      apiKey,
    };
    if (baselineRef.current === null) {
      if (!platforms.includes(platform)) return;
      baselineRef.current = current;
      dirtyRef.current = false;
      return;
    }
    dirtyRef.current = !sameConnectionForm(current, baselineRef.current);
  }, [
    apiKey,
    compatEndpoint,
    compatWindowK,
    label,
    platform,
    platforms,
    presetId,
    selectedPlatformLoaded,
    workspaceId,
  ]);

  const clearError = (field: ErrorField): void => {
    setErrors((current) => {
      if (current[field] === undefined) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const submit = async (): Promise<void> => {
    if (busyRef.current) return;
    const nextErrors: Partial<Record<ErrorField, string>> = {};
    if (!selectedPreset) {
      nextErrors.provider = "请选择平台与 Key 来源";
    }
    if (label.trim().length === 0) nextErrors.label = "请输入连接名称";
    if (apiKey.trim().length === 0) nextErrors.apiKey = "请输入 API Key";
    if (needsWorkspace && workspaceId.trim().length === 0) {
      nextErrors.workspaceId = "请输入工作空间 ID";
    }
    if (needsEndpoint && compatEndpoint.trim().length === 0) {
      nextErrors.endpoint = "请输入端点 URL";
    }
    if (needsEndpoint && !/^[1-9]\d*$/.test(compatWindowK.trim())) {
      nextErrors.window = "请输入大于 0 的整数";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.label) labelRef.current?.focus();
      else if (nextErrors.apiKey) apiKeyRef.current?.focus();
      else if (nextErrors.endpoint) endpointRef.current?.focus();
      else if (nextErrors.workspaceId) workspaceRef.current?.focus();
      else if (nextErrors.window) windowRef.current?.focus();
      return;
    }
    if (selectedPreset === undefined) return;

    busyRef.current = true;
    setBusy(true);
    const includePublicDirectory =
      selectedPreset.provider === "opencode-go" ||
      selectedPreset.provider === "kimi" ||
      selectedPreset.provider === "bailian";
    try {
      const saved = await createCredential({
        presetId: selectedPreset.id,
        label: label.trim(),
        apiKey: apiKey.trim(),
        ...(platform === "openai-compatible" || selectedPreset.fields?.includes("endpoint")
          ? { endpoint: compatEndpoint.trim() }
          : {}),
        ...(platform === "openai-compatible"
          ? { contextWindow: Math.max(1, Number(compatWindowK) || 128) * 1024 }
          : {}),
        ...(selectedPreset.fields?.includes("workspaceId")
          ? { workspaceId: workspaceId.trim() }
          : {}),
      });
      setApiKey("");
      dirtyRef.current = false;
      baselineRef.current = null;
      const previous = queryClient.getQueryData<ApiCredential[]>(modelCredentialsKey) ?? [];
      queryClient.setQueryData<ApiCredential[]>(modelCredentialsKey, [
        ...previous.filter((item) => item.id !== saved.id),
        saved,
      ]);
      nav.navigateConnection(saved.id, { mode: "replace" });
      try {
        const nextCatalog = await refreshModelCatalog({
          credentialProfileId: saved.id,
          ...(includePublicDirectory ? { includePublicDirectory: true } : {}),
        });
        queryClient.setQueryData(modelCatalogKey, nextCatalog);
        const group = nextCatalog.groups.find((item) => item.credentialProfileId === saved.id);
        if (!group || group.lastRefreshError !== null) {
          notify({
            tone: "error",
            message: "Key 已保存，目录同步失败。请打开该连接后重试刷新。",
          });
        } else if (nextCatalog.directoryStatus === "unavailable") {
          notify({
            tone: "error",
            message: "Key 已保存，公共能力目录暂不可用，已保留缓存。",
          });
        } else {
          notify({ tone: "success", message: "连接已添加" });
        }
      } catch {
        const cached = await listModelCatalog().catch(() => null);
        if (cached) queryClient.setQueryData(modelCatalogKey, cached);
        notify({
          tone: "error",
          message: "Key 已保存，目录同步失败。请打开该连接后重试刷新。",
          retry: {
            label: "重试",
            run: () => {
              void refreshModelCatalog({
                credentialProfileId: saved.id,
                ...(includePublicDirectory ? { includePublicDirectory: true } : {}),
              })
                .then((next) => {
                  queryClient.setQueryData(modelCatalogKey, next);
                  const errorGroup = next.groups.find(
                    (item) => item.credentialProfileId === saved.id,
                  );
                  if (!errorGroup || errorGroup.lastRefreshError !== null) {
                    notify({ tone: "error", message: "目录同步失败，请检查连接后重试。" });
                  } else {
                    notify({ tone: "success", message: "目录已刷新" });
                  }
                })
                .catch((error: unknown) => {
                  notify({
                    tone: "error",
                    message: operationError(error, "刷新目录失败"),
                  });
                });
            },
          },
        });
      }
    } catch (error) {
      if (mountedRef.current) {
        notify({ tone: "error", message: operationError(error, "保存 Key 失败") });
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  };

  const cancel = (): void => {
    dirtyRef.current = false;
    baselineRef.current = null;
    nav.goBack();
  };

  const header = (
    <PageHeader
      title="添加连接"
      variant="detail"
      back={{ label: "模型与凭据", onClick: () => nav.goBack() }}
    />
  );

  if (presetsQuery.isPending && !presetsQuery.isError) {
    return (
      <div data-testid="add-connection-page" className="min-w-0">
        {header}
        <div className="pt-1">
          <p role="status" className="px-1 font-ds ds-type-caption text-ds-ink-2">
            正在读取平台配置…
          </p>
        </div>
      </div>
    );
  }

  if (presetsQuery.isError) {
    return (
      <div data-testid="add-connection-page" className="min-w-0">
        {header}
        <div className="pt-1">
          <ErrorState
            title="平台配置读取失败"
            description="无法读取可用的模型平台，请稍后重试。"
            action={
              <Button
                appearance="v321"
                variant="secondary"
                size="sm"
                onClick={() => void presetsQuery.refetch()}
              >
                重试
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div data-testid="add-connection-page" className="min-w-0">
      {header}
      <div className="pt-1">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="rounded-ds-group bg-ds-content p-4"
        >
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-2 p-0 font-ds ds-type-group-label text-ds-ink-2">提供方</legend>
            <div className="flex flex-wrap gap-2">
              {platforms.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={platform === option}
                  onClick={() => {
                    setPlatform(option);
                    setPresetId("");
                    setLabel(`${providerLabel(option)} Key`);
                    clearError("provider");
                  }}
                  className={
                    platform === option
                      ? "min-h-11 rounded-ds-control border border-ds-accent/35 bg-ds-selected px-3 font-ds text-[13px] leading-[20px] font-semibold text-ds-brand ds-focus-ring min-[900px]:min-h-8"
                      : "min-h-11 rounded-ds-control border border-transparent bg-ds-secondary px-3 font-ds text-[13px] leading-[20px] font-[450] text-ds-ink-2 transition-colors hover:bg-ds-hover ds-focus-ring min-[900px]:min-h-8"
                  }
                >
                  {providerLabel(option)}
                </button>
              ))}
            </div>
          </fieldset>

          {platformPresets.length > 1 ? (
            <div className="mt-4">
              <FormSelect
                appearance="v321"
                label="Key 来源"
                showLabel
                value={presetId}
                onValueChange={(value) => {
                  setPresetId(value);
                  clearError("provider");
                }}
                options={platformPresets.map((preset) => ({
                  value: preset.id,
                  label: preset.label,
                }))}
              />
            </div>
          ) : null}
          {errors.provider ? (
            <p role="alert" className="mt-1.5 font-ds ds-type-caption font-medium text-ds-danger">
              {errors.provider}
            </p>
          ) : null}

          {needsWorkspace ? (
            <Field
              label="工作空间 ID"
              error={errors.workspaceId}
              className="mt-4"
              htmlFor="add-connection-workspace"
            >
              <Input
                ref={workspaceRef}
                appearance="v321"
                id="add-connection-workspace"
                value={workspaceId}
                aria-label="工作空间 ID"
                invalid={errors.workspaceId !== undefined}
                onChange={(event) => {
                  setWorkspaceId(event.target.value);
                  clearError("workspaceId");
                }}
              />
            </Field>
          ) : null}

          {needsEndpoint ? (
            <>
              <Field
                label="端点 URL"
                error={errors.endpoint}
                className="mt-4"
                htmlFor="add-connection-endpoint"
              >
                <Input
                  ref={endpointRef}
                  appearance="v321"
                  id="add-connection-endpoint"
                  aria-label="端点 URL"
                  placeholder="https://api.example.com/v1"
                  value={compatEndpoint}
                  invalid={errors.endpoint !== undefined}
                  onChange={(event) => {
                    setCompatEndpoint(event.target.value);
                    clearError("endpoint");
                  }}
                  className="font-ds-mono text-[13px]"
                  autoComplete="off"
                  autoCapitalize="off"
                />
              </Field>
              <Field
                label="上下文窗口（K）"
                error={errors.window}
                className="mt-4"
                htmlFor="add-connection-window"
              >
                <Input
                  ref={windowRef}
                  appearance="v321"
                  id="add-connection-window"
                  aria-label="上下文窗口（K）"
                  inputMode="numeric"
                  value={compatWindowK}
                  invalid={errors.window !== undefined}
                  onChange={(event) => {
                    setCompatWindowK(event.target.value);
                    clearError("window");
                  }}
                />
              </Field>
            </>
          ) : null}

          <Field
            label="连接名称"
            description="用于区分同一提供方的不同凭据。"
            error={errors.label}
            className="mt-4"
            htmlFor="add-connection-name"
          >
            <Input
              ref={labelRef}
              appearance="v321"
              id="add-connection-name"
              aria-label="连接名称"
              value={label}
              invalid={errors.label !== undefined}
              onChange={(event) => {
                setLabel(event.target.value);
                clearError("label");
              }}
              autoComplete="off"
            />
          </Field>

          <Field
            label="API Key"
            description="保存后仅显示掩码；离开或取消时清空输入，不写入日志或草稿。"
            error={errors.apiKey}
            className="mt-4"
            htmlFor="add-connection-key"
          >
            <Input
              ref={apiKeyRef}
              appearance="v321"
              id="add-connection-key"
              aria-label="API Key"
              type="password"
              value={apiKey}
              invalid={errors.apiKey !== undefined}
              onChange={(event) => {
                setApiKey(event.target.value);
                clearError("apiKey");
              }}
              placeholder="粘贴新凭据"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="font-ds-mono text-[13px]"
            />
          </Field>

          <ManagementFormActions className="mt-5">
            <Button
              appearance="v321"
              type="submit"
              variant="primary"
              size="md"
              loading={busy}
              loadingLabel="正在保存…"
              className={MANAGEMENT_FORM_PRIMARY_CLASS}
              disabled={busy}
            >
              保存连接
            </Button>
            <Button
              appearance="v321"
              type="button"
              variant="text"
              size="md"
              className={MANAGEMENT_FORM_TEXT_CLASS}
              disabled={busy}
              onClick={cancel}
            >
              取消
            </Button>
          </ManagementFormActions>
        </form>
        <LeaveGuardDialog />
      </div>
    </div>
  );
}
