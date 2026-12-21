import { cn } from "@larness/ui";
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { compactModelWindow } from "@/features/models/ModelCapabilities";
import type { ApiCatalogGroup, ApiCatalogModel } from "@/lib/workspaceApi";
import { AppLink } from "@/navigation/AppLink";
import { buildSettingsUrl } from "@/navigation/appRoute";

const modelsSettingsUrl = buildSettingsUrl({ section: "models" });

interface ModelControlProps {
  groups: ApiCatalogGroup[];
  model: ApiCatalogModel | undefined;
  credentialProfileId: string | null;
  thinking: string;
  catalogError: unknown;
  disabled: boolean;
  onSelectModel: (modelId: string, credentialProfileId: string) => void;
  onSelectThinking: (thinking: string) => void;
}

type View = "root" | "models" | "thinking";

const menuRow =
  "flex min-h-[38px] max-[899px]:min-h-11 w-full items-center gap-2 rounded-ds-control px-2.5 py-2 text-left font-ds text-[13px] leading-5 text-ds-ink-2 outline-none transition-colors hover:bg-ds-hover hover:text-ds-ink focus-visible:bg-ds-hover disabled:text-ds-disabled";

export function ModelControl({
  groups,
  model,
  credentialProfileId,
  thinking,
  catalogError,
  disabled,
  onSelectModel,
  onSelectThinking,
}: ModelControlProps) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("root");
  const mode = model?.thinking.mode;
  const levels = !model?.thinking.supported
    ? []
    : mode === "toggle"
      ? [
          { id: "off", label: "关闭" },
          { id: "on", label: "开启" },
        ]
      : [
          ...(mode === "mandatory-levels" || mode === "variants"
            ? []
            : [{ id: "off", label: "关闭" }]),
          ...model.thinking.levels,
        ];
  const thinkingLabel = levels.find((level) => level.id === thinking)?.label;

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const showView = (next: View) => {
    panelRef.current?.focus();
    setView(next);
  };

  return (
    <div ref={rootRef} className="ws321-comp-model-wrap relative min-w-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`模型与思考：${model?.label ?? "选择模型"}${thinkingLabel ? ` · ${thinkingLabel}` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open && !disabled}
        aria-controls={open && !disabled ? panelId : undefined}
        disabled={disabled}
        onClick={() => {
          setView("root");
          setOpen(!open);
        }}
        className="ws321-comp-btn ws321-comp-model"
      >
        <span className="ws321-model-name">{model?.label ?? "选择模型"}</span>
        {thinkingLabel ? (
          <span
            className={cn(
              "ws321-think-label",
              thinking !== "off" && thinking !== "effort:none" && "is-active",
            )}
          >
            {thinkingLabel}
          </span>
        ) : null}
        <ChevronDown size={14} aria-hidden="true" className="ws321-comp-chev" />
      </button>

      {open && !disabled ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="模型与思考"
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
          className="absolute bottom-[calc(100%+8px)] left-0 z-40 flex max-h-[min(380px,55dvh)] w-[min(260px,calc(100vw-68px))] flex-col overflow-hidden rounded-[16px] border border-ds-divider bg-ds-content p-1.5 font-ds text-ds-ink shadow-ds-float outline-none"
        >
          {view === "root" ? (
            <>
              <button
                type="button"
                aria-label={`模型：${model?.label ?? "选择模型"}`}
                onClick={() => showView("models")}
                className={menuRow}
              >
                <span className="w-14 shrink-0 text-[11px] text-ds-ink-2">模型</span>
                <span className="min-w-0 flex-1 truncate text-ds-ink">
                  {model?.label ?? "选择模型"}
                </span>
                <ChevronRight size={13} aria-hidden="true" className="text-ds-ink-2" />
              </button>
              <button
                type="button"
                aria-label={`思考强度：${thinkingLabel ?? "不支持"}`}
                disabled={levels.length === 0}
                onClick={() => showView("thinking")}
                className={menuRow}
              >
                <span className="w-14 shrink-0 text-[11px] text-ds-ink-2">思考强度</span>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate",
                    thinkingLabel &&
                      thinking !== "off" &&
                      thinking !== "effort:none" &&
                      "text-ds-accent",
                  )}
                >
                  {thinkingLabel ?? "不支持"}
                </span>
                {levels.length > 0 ? (
                  <ChevronRight size={13} aria-hidden="true" className="text-ds-ink-2" />
                ) : null}
              </button>
            </>
          ) : (
            <>
              <div className="flex shrink-0 items-center gap-1 px-1 pb-1 pt-0.5">
                <button
                  type="button"
                  aria-label="返回"
                  onClick={() => showView("root")}
                  className="grid size-7 place-items-center rounded-ds-control text-ds-ink-2 outline-none hover:bg-ds-hover hover:text-ds-ink focus-visible:ring-2 focus-visible:ring-ds-focus max-[899px]:size-11"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <span className="text-[12px] font-semibold text-ds-ink-2">
                  {view === "models" ? "模型" : "思考强度"}
                </span>
              </div>
              <div className="min-h-0 overflow-y-auto overscroll-contain">
                {view === "models" ? (
                  <>
                    {groups.length === 0 ? (
                      <div className="px-2.5 py-2 text-[12px] text-ds-ink-2">
                        <p>{catalogError ? "目录暂不可用。" : "还没有模型连接。"}</p>
                        <AppLink
                          to={modelsSettingsUrl}
                          onNavigate={() => setOpen(false)}
                          className="mt-1 inline-flex min-h-11 items-center rounded-ds-control px-1 font-medium text-ds-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ds-focus md:min-h-8"
                        >
                          打开模型与凭据
                        </AppLink>
                      </div>
                    ) : null}
                    {groups.map((group) => {
                      const headingId = `${panelId}-${group.credentialProfileId}`;
                      return (
                        <div key={group.credentialProfileId}>
                          <div
                            id={headingId}
                            className="truncate px-2.5 pb-0.5 pt-2 text-[11px] text-ds-ink-2"
                          >
                            {group.credentialLabel}
                          </div>
                          <ul aria-labelledby={headingId}>
                            {group.models.length === 0 ? (
                              <li className="px-2.5 py-2 text-[12px] text-ds-ink-2">
                                <span>
                                  {group.lastRefreshError
                                    ? "目录读取失败。"
                                    : "此 Key 暂无可选模型"}
                                </span>
                                <AppLink
                                  to={modelsSettingsUrl}
                                  onNavigate={() => setOpen(false)}
                                  className="ml-1 inline-flex min-h-11 items-center rounded px-0.5 font-medium text-ds-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ds-focus md:min-h-7"
                                >
                                  打开模型与凭据
                                </AppLink>
                              </li>
                            ) : null}
                            {group.models.map((item) => {
                              const selected =
                                item.id === model?.id &&
                                group.credentialProfileId === credentialProfileId;
                              return (
                                <li key={item.id}>
                                  <button
                                    type="button"
                                    aria-label={item.label}
                                    aria-pressed={selected}
                                    onClick={() => {
                                      close();
                                      onSelectModel(item.id, group.credentialProfileId);
                                    }}
                                    className={cn(
                                      menuRow,
                                      selected && "bg-ds-selected text-ds-ink",
                                    )}
                                  >
                                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                                    <span className="text-[11px] text-ds-ink-2">
                                      {compactModelWindow(item)}
                                    </span>
                                    {selected ? (
                                      <Check
                                        size={14}
                                        aria-hidden="true"
                                        className="shrink-0 text-ds-accent"
                                      />
                                    ) : null}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      );
                    })}
                  </>
                ) : (
                  levels.map((level) => (
                    <button
                      key={level.id}
                      type="button"
                      aria-pressed={level.id === thinking}
                      onClick={() => {
                        close();
                        if (level.id !== thinking) onSelectThinking(level.id);
                      }}
                      className={cn(menuRow, level.id === thinking && "bg-ds-selected text-ds-ink")}
                    >
                      <span className="flex-1">{level.label}</span>
                      {level.id === thinking ? (
                        <Check size={14} aria-hidden="true" className="shrink-0 text-ds-accent" />
                      ) : null}
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
