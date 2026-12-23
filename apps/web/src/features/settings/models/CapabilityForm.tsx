import { Button, Field, FormSelect, Input } from "@larness/ui";
import { useRef, useState } from "react";
import {
  MANAGEMENT_FORM_PRIMARY_CLASS,
  MANAGEMENT_FORM_TEXT_CLASS,
  ManagementFormActions,
} from "@/features/management/ManagementPrimitives";
import { operationError } from "@/lib/api";
import {
  type ApiCatalogModel,
  type ModelCapabilityOverride,
  setCapabilityOverride,
} from "@/lib/workspaceApi";
import type { ModelNotify } from "./modelHelpers";

export interface CapabilityEditTarget {
  modelId: string;
  existing: boolean;
  original: ModelCapabilityOverride;
  window: string;
  tools: string;
  thinking?: ModelCapabilityOverride["thinking"];
  pictures: string;
}

export function capabilityEditForModel(model: ApiCatalogModel): CapabilityEditTarget {
  const original: ModelCapabilityOverride = {};
  if (model.sources?.maxInputTokens === "user")
    original.maxInputTokens = model.capabilities?.maxInputTokens;
  if (model.sources?.maxOutputTokens === "user")
    original.maxOutputTokens = model.capabilities?.maxOutputTokens;
  if (model.sources?.outputModalities === "user")
    original.outputModalities = model.capabilities?.outputModalities;
  if (model.sources?.streaming === "user") original.streaming = model.capabilities?.streaming;
  return {
    modelId: model.id,
    existing: true,
    original,
    thinking:
      model.sources?.thinking === "user" && model.thinking.mode !== "variants"
        ? model.thinking.supported
          ? (model.thinking.mode ?? "levels")
          : "off"
        : undefined,
    pictures:
      model.sources?.inputModalities === "user"
        ? model.capabilities?.inputModalities?.includes("image")
          ? "yes"
          : "no"
        : "",
    window: model.sources?.contextWindow === "user" ? String(model.contextWindow) : "",
    tools: model.sources?.tools === "user" ? (model.capabilities?.tools ? "yes" : "no") : "",
  };
}

export function emptyCapabilityEdit(): CapabilityEditTarget {
  return { modelId: "", existing: false, original: {}, window: "", tools: "", pictures: "" };
}

export function CapabilityForm({
  connectionId,
  target,
  notify,
  onSaved,
  onClose,
}: {
  connectionId: string;
  target: CapabilityEditTarget;
  notify: ModelNotify;
  onSaved: (removed: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(target);
  const [saving, setSaving] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [windowError, setWindowError] = useState<string | null>(null);
  const modelRef = useRef<HTMLInputElement>(null);
  const windowRef = useRef<HTMLInputElement>(null);

  const hasOverride =
    editing.window !== "" ||
    editing.tools !== "" ||
    editing.thinking !== undefined ||
    editing.pictures !== "" ||
    Object.keys(editing.original).length > 0;

  const save = async (remove: boolean): Promise<void> => {
    if (saving) return;
    const modelId = editing.modelId.trim();
    if (modelId.length === 0) {
      setModelError("请输入模型 ID");
      modelRef.current?.focus();
      return;
    }
    if (!remove && editing.window !== "" && !/^[1-9]\d*$/.test(editing.window.trim())) {
      setWindowError("请输入大于 0 的整数");
      windowRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await setCapabilityOverride(
        connectionId,
        modelId,
        remove
          ? null
          : {
              ...editing.original,
              ...(editing.thinking ? { thinking: editing.thinking } : {}),
              ...(editing.pictures
                ? { inputModalities: editing.pictures === "yes" ? ["text", "image"] : ["text"] }
                : {}),
              ...(editing.window ? { contextWindow: Number(editing.window) } : {}),
              ...(editing.tools ? { tools: editing.tools === "yes" } : {}),
            },
      );
      await onSaved(remove);
      onClose();
    } catch (cause) {
      notify({ tone: "error", message: operationError(cause, "保存模型能力失败") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save(false);
      }}
      className="space-y-4"
    >
      <Field label="模型 ID" htmlFor="capability-model-id" error={modelError}>
        <Input
          ref={modelRef}
          appearance="v321"
          id="capability-model-id"
          aria-label="模型 ID"
          readOnly={editing.existing}
          value={editing.modelId}
          invalid={modelError !== null}
          autoComplete="off"
          className="font-ds-mono text-[13px]"
          onChange={(event) => {
            setEditing({ ...editing, modelId: event.target.value });
            setModelError(null);
          }}
        />
      </Field>
      <Field label="上下文窗口（Token）" htmlFor="capability-window" error={windowError}>
        <Input
          ref={windowRef}
          appearance="v321"
          id="capability-window"
          aria-label="上下文窗口（Token）"
          type="number"
          min={1}
          value={editing.window}
          invalid={windowError !== null}
          onChange={(event) => {
            setEditing({ ...editing, window: event.target.value });
            setWindowError(null);
          }}
        />
      </Field>
      <FormSelect
        appearance="v321"
        label="工具调用"
        showLabel
        value={editing.tools}
        onValueChange={(tools) => setEditing({ ...editing, tools })}
        options={[
          { value: "", label: "按目录" },
          { value: "yes", label: "支持" },
          { value: "no", label: "不支持" },
        ]}
      />
      <FormSelect
        appearance="v321"
        label="截图输入"
        showLabel
        value={editing.pictures}
        onValueChange={(pictures) => setEditing({ ...editing, pictures })}
        options={[
          { value: "", label: "按目录" },
          { value: "yes", label: "支持截图" },
          { value: "no", label: "仅文本输入" },
        ]}
      />
      <FormSelect
        appearance="v321"
        label="思考模式"
        showLabel
        value={editing.thinking ?? ""}
        onValueChange={(thinking) =>
          setEditing({
            ...editing,
            thinking: (thinking || undefined) as CapabilityEditTarget["thinking"],
          })
        }
        options={[
          { value: "", label: "按目录" },
          { value: "off", label: "无档位" },
          { value: "toggle", label: "开 / 关" },
          { value: "levels", label: "可关闭的档位" },
          { value: "mandatory-levels", label: "必选档位" },
        ]}
      />
      <ManagementFormActions className="pt-1">
        <Button
          appearance="v321"
          type="submit"
          variant="primary"
          size="md"
          loading={saving}
          loadingLabel="正在保存…"
          disabled={saving || editing.modelId.trim().length === 0 || !hasOverride}
          className={MANAGEMENT_FORM_PRIMARY_CLASS}
        >
          保存能力
        </Button>
        <Button
          appearance="v321"
          type="button"
          variant="text"
          size="md"
          disabled={saving || editing.modelId.trim().length === 0}
          onClick={() => void save(true)}
          className={MANAGEMENT_FORM_TEXT_CLASS}
        >
          移除覆盖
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
