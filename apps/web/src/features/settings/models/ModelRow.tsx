import { Button, cn, LoadingIndicator, Switch } from "@larness/ui";
import { Info, Play, Star } from "lucide-react";
import { useId, useState } from "react";
import { ModelCapabilities } from "@/features/models/ModelCapabilities";
import type { ApiCatalogModel } from "@/lib/workspaceApi";

export function ModelRow({
  model,
  isDefault,
  busy,
  verification,
  makeDefault,
  edit,
  verify,
  toggleVisibility,
}: {
  model: ApiCatalogModel;
  isDefault: boolean;
  busy: boolean;
  verification?: "testing" | "passed";
  makeDefault: () => void;
  edit: () => void;
  verify: () => void;
  toggleVisibility: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const defaultId = useId();
  const actionsId = useId();
  const visible = model.visible !== false;
  const selectable = model.agentSelectable ?? model.contextWindow !== null;
  const unavailableReason = !selectable
    ? model.capabilities?.tools === false
      ? "不支持工具"
      : model.capabilities?.streaming === false
        ? "不支持流式"
        : model.contextWindow === null && model.capabilities?.maxInputTokens === undefined
          ? "待补上下文"
          : "暂不可选"
    : null;

  return (
    <li className={cn("ds-list-row px-3.5 py-2", !visible && "bg-ds-secondary/50 text-ds-ink-3")}>
      <div className="flex min-h-[38px] items-center gap-2.5">
        <button
          type="button"
          aria-label={model.label}
          aria-describedby={isDefault ? defaultId : undefined}
          aria-expanded={expanded}
          aria-controls={expanded ? actionsId : undefined}
          onClick={() => setExpanded((value) => !value)}
          onContextMenu={(event) => {
            event.preventDefault();
            setExpanded(true);
          }}
          className="flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-ds-control text-left ds-focus-ring"
        >
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="min-w-0 break-words font-ds ds-type-list text-current">
              {model.label}
            </span>
            {isDefault ? (
              <span
                id={defaultId}
                role="img"
                aria-label="新会话默认模型"
                className="shrink-0 text-ds-brand"
              >
                <Star size={13} fill="currentColor" aria-hidden="true" />
              </span>
            ) : null}
            {unavailableReason ? (
              <span className="shrink-0 font-ds ds-type-caption font-medium text-ds-warning">
                {unavailableReason}
              </span>
            ) : null}
          </span>
          {verification === "testing" ? (
            <span
              role="status"
              className="inline-flex items-center gap-1 font-ds ds-type-caption text-ds-ink-2"
            >
              <LoadingIndicator size="sm" tone="current" aria-hidden />
              测试中…
            </span>
          ) : verification === "passed" ? (
            <span role="status" className="sr-only">
              {model.label} 测试通过
            </span>
          ) : null}
        </button>
        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          <ModelCapabilities model={model} />
          <Switch
            checked={visible}
            disabled={busy}
            aria-label={`${model.label} 在会话中显示`}
            onCheckedChange={() => toggleVisibility()}
          />
        </div>
      </div>

      {expanded ? (
        <fieldset
          id={actionsId}
          aria-label={`${model.label} 操作`}
          className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5"
        >
          <Button
            appearance="v321"
            size="sm"
            variant="ghost"
            disabled={busy || !visible || !selectable || isDefault}
            leading={<Star size={13} aria-hidden="true" />}
            onClick={makeDefault}
          >
            设为默认
          </Button>
          <Button
            appearance="v321"
            size="sm"
            variant="ghost"
            disabled={busy}
            leading={<Info size={13} aria-hidden="true" />}
            onClick={edit}
          >
            详情
          </Button>
          <Button
            appearance="v321"
            size="sm"
            variant="ghost"
            disabled={busy || !selectable}
            leading={<Play size={13} aria-hidden="true" />}
            onClick={verify}
          >
            测试调用
            {verification === "passed" ? (
              <span className="font-ds ds-type-caption text-ds-ink-3">已验证</span>
            ) : null}
          </Button>
        </fieldset>
      ) : null}
    </li>
  );
}
