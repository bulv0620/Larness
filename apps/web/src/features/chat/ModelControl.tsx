import { BottomSheet, cn, SelectorOption } from "@larness/ui";
import {
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  SlidersHorizontal,
} from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { providerLabel } from "@/features/models/catalogView";
import { compactModelWindow } from "@/features/models/ModelCapabilities";
import { useMediaQuery } from "@/lib/useMediaQuery";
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

function modelDescription(group: ApiCatalogGroup, item: ApiCatalogModel): string {
  const window = compactModelWindow(item);
  return [window ? `${window} 上下文` : null, providerLabel(group.provider)]
    .filter(Boolean)
    .join(" · ");
}

function focusableButtons(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
}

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
  const mobile = useMediaQuery("(max-width: 899px)");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const rootModelRef = useRef<HTMLButtonElement>(null);
  const rootThinkingRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const returnFocusViewRef = useRef<"models" | "thinking" | null>(null);
  const pendingTriggerFocusRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("root");
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const isOpen = open && !disabled;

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
  const modelWindow = model ? compactModelWindow(model) : undefined;

  const focusCurrent = useCallback(() => {
    if (!isOpen) return;
    if (view === "root") {
      const target =
        returnFocusViewRef.current === "thinking" ? rootThinkingRef.current : rootModelRef.current;
      returnFocusViewRef.current = null;
      target?.focus();
      return;
    }
    const panel = panelRef.current;
    if (!panel) return;
    const options = focusableButtons(panel).filter(
      (button) =>
        button.getAttribute("aria-label") !== "返回" &&
        button.getAttribute("aria-label") !== "关闭",
    );
    const selected = options.find((button) => button.dataset.selected === "true");
    (selected ?? options[0] ?? backRef.current)?.focus();
  }, [isOpen, view]);

  const updatePosition = useCallback(() => {
    if (!isOpen || mobile) return;
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const triggerRect = trigger.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    const margin = 8;
    const gap = 8;
    let left = triggerRect.left;
    if (viewportWidth > 0) {
      left = Math.max(margin, Math.min(left, viewportWidth - panelRect.width - margin));
    }
    const below = triggerRect.bottom + gap;
    const above = triggerRect.top - panelRect.height - gap;
    let top = below;
    if (
      viewportHeight > 0 &&
      below + panelRect.height > viewportHeight - margin &&
      above >= margin
    ) {
      top = above;
    }
    if (viewportHeight > 0) {
      top = Math.max(margin, Math.min(top, viewportHeight - panelRect.height - margin));
    }
    const next = { left: Math.round(left), top: Math.round(top) };
    setPosition((previous) =>
      previous?.left === next.left && previous?.top === next.top ? previous : next,
    );
  }, [isOpen, mobile]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-anchor when the two-level view height changes.
  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, view]);

  useEffect(() => {
    if (!isOpen || mobile) return;
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, mobile, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    if (!mobile && position === null) return;
    focusCurrent();
  }, [isOpen, mobile, position, focusCurrent]);

  useEffect(() => {
    if (isOpen || !pendingTriggerFocusRef.current) return;
    pendingTriggerFocusRef.current = false;
    const frame = requestAnimationFrame(() => {
      if (triggerRef.current?.isConnected) triggerRef.current.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || mobile) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (rootRef.current?.contains(event.target) || panelRef.current?.contains(event.target)) {
        return;
      }
      setOpen(false);
      setView("root");
      setPosition(null);
      returnFocusViewRef.current = null;
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen, mobile]);

  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
      setView("root");
    }
  }, [disabled, open]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the picker when switching between popover and bottom sheet.
  useEffect(() => {
    setOpen(false);
    setView("root");
    setPosition(null);
  }, [mobile]);

  const close = (restoreFocus = true) => {
    setOpen(false);
    setView("root");
    setPosition(null);
    returnFocusViewRef.current = null;
    if (mobile) {
      pendingTriggerFocusRef.current = restoreFocus;
    } else if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  const showView = (next: View) => {
    if (next === "root") {
      if (view === "models" || view === "thinking") returnFocusViewRef.current = view;
    } else {
      returnFocusViewRef.current = null;
    }
    setView(next);
  };

  const chooseModel = (group: ApiCatalogGroup, item: ApiCatalogModel) => {
    close(true);
    onSelectModel(item.id, group.credentialProfileId);
  };

  const chooseThinking = (level: { id: string; label: string }) => {
    close(true);
    if (level.id !== thinking) onSelectThinking(level.id);
  };

  const handlePanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const panel = panelRef.current;
    if (!panel) return;
    const buttons = focusableButtons(panel);
    if (event.key === "Tab") {
      if (buttons.length === 0) {
        event.preventDefault();
        return;
      }
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (buttons.length === 0) return;
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (index === -1) return;
      event.preventDefault();
      const offset = event.key === "ArrowDown" ? 1 : -1;
      buttons[(index + offset + buttons.length) % buttons.length].focus();
    }
  };

  const triggerButton = (
    <button
      ref={triggerRef}
      type="button"
      aria-label={`模型与思考：${model?.label ?? "选择模型"}${thinkingLabel ? ` · ${thinkingLabel}` : ""}`}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-controls={isOpen ? panelId : undefined}
      disabled={disabled}
      onClick={() => {
        if (isOpen) {
          close(true);
          return;
        }
        returnFocusViewRef.current = null;
        pendingTriggerFocusRef.current = false;
        setPosition(null);
        setView("root");
        setOpen(true);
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
  );

  const backHeader = (
    <div className="mb-0.5 flex items-center gap-1">
      <button
        ref={backRef}
        type="button"
        aria-label="返回"
        onClick={() => showView("root")}
        className="grid size-11 place-items-center rounded-ds-control text-ds-ink-2 outline-none transition-colors hover:bg-ds-hover hover:text-ds-ink ds-focus-ring min-[900px]:size-7"
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <span className="text-[12px] leading-4 font-semibold tracking-[.03em] text-ds-ink-2">
        {view === "models" ? "模型" : "思考强度"}
      </span>
    </div>
  );

  const rootContent = (
    <>
      <div className="flex flex-col gap-0.5">
        <SelectorOption
          ref={rootModelRef}
          variant={mobile ? "sheet" : "popover"}
          aria-label={`模型：${model?.label ?? "选择模型"}`}
          leading={<Box size={17} aria-hidden="true" />}
          title="模型"
          description={
            model ? `${model.label}${modelWindow ? ` · ${modelWindow} 上下文` : ""}` : "选择模型"
          }
          trailing={<ChevronRight size={16} aria-hidden="true" />}
          onClick={() => showView("models")}
        />
        <SelectorOption
          ref={rootThinkingRef}
          variant={mobile ? "sheet" : "popover"}
          disabled={levels.length === 0}
          aria-label={`思考强度：${thinkingLabel ?? "不支持"}`}
          leading={<SlidersHorizontal size={17} aria-hidden="true" />}
          title="思考强度"
          description={thinkingLabel ?? "不支持"}
          trailing={levels.length > 0 ? <ChevronRight size={16} aria-hidden="true" /> : undefined}
          onClick={() => {
            if (levels.length > 0) showView("thinking");
          }}
        />
      </div>
      <p
        className={cn(
          "flex gap-[7px] rounded-[12px] bg-ds-secondary text-ds-ink-2",
          mobile
            ? "mx-1.5 mb-1 mt-2 px-[11px] py-[9px] text-[12.5px] leading-[18px]"
            : "mx-1 mb-0.5 mt-1.5 px-[9px] py-2 text-[11.5px] leading-[17px]",
        )}
      >
        <Info size={15} aria-hidden="true" className="mt-px shrink-0" />
        <span>切换仅对下一轮生效，当前轮次保持原配置。</span>
      </p>
    </>
  );

  const modelsContent = (
    <>
      {groups.length === 0 ? (
        <div className="px-2.5 py-2 text-[12.5px] leading-[18px] text-ds-ink-2">
          <p>{catalogError ? "目录暂不可用。" : "还没有模型连接。"}</p>
          <AppLink
            to={modelsSettingsUrl}
            onNavigate={() => close(false)}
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
            <p
              id={headingId}
              className={cn(
                "font-semibold text-ds-ink-2",
                mobile
                  ? "px-2 pb-1.5 pt-3 text-[12px] leading-4 tracking-[.03em]"
                  : "px-2.5 pb-0.5 pt-2 text-[11.5px] leading-4 tracking-[.04em]",
              )}
            >
              {group.credentialLabel}
            </p>
            <ul aria-labelledby={headingId} className="m-0 flex list-none flex-col gap-0.5 p-0">
              {group.models.length === 0 ? (
                <li className="px-2.5 py-2 text-[12.5px] leading-[18px] text-ds-ink-2">
                  <span>{group.lastRefreshError ? "目录读取失败。" : "此 Key 暂无可选模型"}</span>
                  <AppLink
                    to={modelsSettingsUrl}
                    onNavigate={() => close(false)}
                    className="ml-1 inline-flex min-h-11 items-center rounded px-0.5 font-medium text-ds-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ds-focus md:min-h-7"
                  >
                    打开模型与凭据
                  </AppLink>
                </li>
              ) : null}
              {group.models.map((item) => {
                const selected =
                  item.id === model?.id && group.credentialProfileId === credentialProfileId;
                return (
                  <li key={item.id}>
                    <SelectorOption
                      variant={mobile ? "sheet" : "popover"}
                      aria-label={item.label}
                      aria-pressed={selected}
                      selected={selected}
                      leading={<Box size={17} aria-hidden="true" />}
                      title={item.label}
                      description={modelDescription(group, item)}
                      trailing={
                        selected ? (
                          <Check size={17} aria-hidden="true" className="text-ds-accent" />
                        ) : undefined
                      }
                      onClick={() => chooseModel(group, item)}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );

  const thinkingContent = (
    <div className="flex flex-col gap-0.5">
      {levels.map((level) => {
        const selected = level.id === thinking;
        return (
          <SelectorOption
            key={level.id}
            variant={mobile ? "sheet" : "popover"}
            aria-pressed={selected}
            selected={selected}
            leading={<SlidersHorizontal size={17} aria-hidden="true" />}
            title={level.label}
            trailing={
              selected ? (
                <Check size={17} aria-hidden="true" className="text-ds-accent" />
              ) : undefined
            }
            onClick={() => chooseThinking(level)}
          />
        );
      })}
    </div>
  );

  const viewContent =
    view === "root" ? rootContent : view === "models" ? modelsContent : thinkingContent;

  const desktopPanel =
    isOpen && !mobile ? (
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-label="模型与思考"
        tabIndex={-1}
        style={position ? { left: position.left, top: position.top } : { left: -9999, top: -9999 }}
        onKeyDown={handlePanelKeyDown}
        className="fixed z-[200] flex max-h-[min(412px,calc(100dvh-16px))] w-[min(368px,calc(100vw-16px))] flex-col overflow-hidden rounded-[15px] border border-ds-divider bg-ds-content p-1.5 font-ds text-ds-ink shadow-ds-float outline-none"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          {view === "root" ? (
            <p className="px-2.5 pb-1 pt-2 text-[11.5px] leading-[17px] font-semibold tracking-[.04em] text-ds-ink-2">
              模型与思考
            </p>
          ) : (
            backHeader
          )}
          {viewContent}
        </div>
      </div>
    ) : null;

  return (
    <div ref={rootRef} className="ws321-comp-model-wrap relative min-w-0">
      {triggerButton}
      {mobile ? (
        <BottomSheet
          open={isOpen}
          onOpenChange={(next) => {
            if (!next) close(true);
          }}
          title="模型与思考"
          closeLabel="关闭"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            focusCurrent();
          }}
        >
          <div ref={panelRef} className="flex flex-col">
            {view !== "root" ? backHeader : null}
            {viewContent}
          </div>
        </BottomSheet>
      ) : desktopPanel ? (
        createPortal(desktopPanel, document.body)
      ) : null}
    </div>
  );
}
