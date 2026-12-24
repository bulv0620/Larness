import { BottomSheet, cn, SelectorOption } from "@larness/ui";
import { ChevronLeft, ChevronRight, Globe, Paperclip, Plus } from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { ApiSession } from "@/lib/workspaceApi";
import { ApprovalPolicyMenu, approvalPolicyById } from "./PolicyControl";

type View = "root" | "policy";

interface OptionRow {
  disabled: boolean;
  description: string;
}

export interface ComposerOptionsProps {
  triggerRef?: RefObject<HTMLButtonElement | null>;
  disabled: boolean;
  disabledReason: string | null;
  upload: Pick<OptionRow, "disabled" | "description">;
  onUpload: () => void;
  webSearch: OptionRow & { checked: boolean; onToggle: () => void };
  policy: OptionRow & {
    value: ApiSession["approvalPolicyId"];
    onSelect: (value: ApiSession["approvalPolicyId"]) => void;
  };
}

function focusableButtons(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
}

function SwitchGlyph({ checked, disabled }: { checked: boolean; disabled: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex h-[23px] w-[38px] shrink-0 items-center rounded-full transition-colors duration-[var(--ds-duration-toggle)] motion-reduce:transition-none",
        disabled ? "bg-ds-control" : checked ? "bg-ds-accent" : "bg-ds-interactive",
      )}
    >
      <span
        className={cn(
          "absolute left-[2px] top-[2px] size-[19px] rounded-full bg-ds-content shadow-[0_1px_3px_rgba(0,0,0,0.22)] transition-transform duration-[var(--ds-duration-toggle)] motion-reduce:transition-none",
          checked && "translate-x-[15px]",
        )}
      />
    </span>
  );
}

/**
 * The composer's plus menu. It owns the upload entry, the web search switch
 * and the approval policy subview, and follows ModelControl's anchored
 * popover / mobile bottom-sheet behaviour so both menus feel like one system.
 */
export function ComposerOptions({
  triggerRef,
  disabled,
  disabledReason,
  upload,
  onUpload,
  webSearch,
  policy,
}: ComposerOptionsProps) {
  const panelId = useId();
  const mobile = useMediaQuery("(max-width: 899px)");
  const rootRef = useRef<HTMLDivElement>(null);
  const localTriggerRef = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? localTriggerRef;
  const panelRef = useRef<HTMLDivElement>(null);
  const uploadRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLButtonElement>(null);
  const policyRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const pendingTriggerFocusRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("root");
  const [focusRequest, setFocusRequest] = useState<"init" | "policyChoice" | "policyRow" | null>(
    null,
  );
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const isOpen = open && !disabled;

  const focusInitialRoot = useCallback(() => {
    const target =
      [uploadRef.current, searchRef.current, policyRef.current].find(
        (button) => button !== null && !button.disabled,
      ) ?? panelRef.current;
    target?.focus();
  }, []);

  const updatePosition = useCallback(() => {
    if (!isOpen || mobile) return;
    const anchor = trigger.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const triggerRect = anchor.getBoundingClientRect();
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
  }, [isOpen, mobile, trigger]);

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
    if (!isOpen || focusRequest === null) return;
    if (!mobile && position === null) return;
    let target: HTMLElement | null = null;
    if (focusRequest === "policyChoice" && view === "policy") {
      const options = Array.from(
        panelRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
      );
      target =
        options.find((button) => button.dataset.selected === "true") ??
        options[0] ??
        backRef.current;
    } else if (focusRequest === "policyRow" && view === "root") {
      target = policyRef.current;
    } else if (focusRequest === "init" && view === "root") {
      focusInitialRoot();
      setFocusRequest(null);
      return;
    }
    setFocusRequest(null);
    target?.focus();
  }, [isOpen, focusRequest, mobile, position, view, focusInitialRoot]);

  useEffect(() => {
    if (isOpen || !pendingTriggerFocusRef.current) return;
    pendingTriggerFocusRef.current = false;
    const frame = requestAnimationFrame(() => {
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, trigger]);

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
      setFocusRequest(null);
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
    setFocusRequest(null);
  }, [mobile]);

  const close = (restoreFocus = true) => {
    setOpen(false);
    setView("root");
    setPosition(null);
    setFocusRequest(null);
    if (mobile) {
      pendingTriggerFocusRef.current = restoreFocus;
    } else if (restoreFocus) {
      trigger.current?.focus({ preventScroll: true });
    }
  };

  const handleUpload = () => {
    close(true);
    onUpload();
  };

  const choosePolicy = (value: ApiSession["approvalPolicyId"]) => {
    // The autonomous confirmation owns focus while it is open; the Composer
    // returns focus to the plus trigger once that dialog closes.
    const opensConfirmation = value === "autonomous" && value !== policy.value;
    close(!opensConfirmation);
    if (value !== policy.value) policy.onSelect(value);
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

  const currentPolicy = approvalPolicyById(policy.value);
  const PolicyIcon = currentPolicy.icon;

  const backHeader = (
    <div className="mb-0.5 flex items-center gap-1">
      <button
        ref={backRef}
        type="button"
        aria-label="返回"
        onClick={() => {
          setFocusRequest("policyRow");
          setView("root");
        }}
        className="grid size-11 place-items-center rounded-ds-control text-ds-ink-2 outline-none transition-colors hover:bg-ds-hover hover:text-ds-ink ds-focus-ring min-[900px]:size-8"
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <span className="text-[12px] leading-4 font-semibold tracking-[.03em] text-ds-ink-2">
        审批策略
      </span>
    </div>
  );

  const uploadDescriptionId = `${panelId}-upload`;
  const searchDescriptionId = `${panelId}-search`;
  const policyDescriptionId = `${panelId}-policy`;

  const rootContent = (
    <div className="flex flex-col gap-0.5">
      <SelectorOption
        ref={uploadRef}
        variant={mobile ? "sheet" : "popover"}
        aria-label="上传文件"
        aria-describedby={uploadDescriptionId}
        disabled={upload.disabled}
        leading={<Paperclip size={16} aria-hidden="true" />}
        title="上传文件"
        description={<span id={uploadDescriptionId}>{upload.description}</span>}
        onClick={handleUpload}
      />
      <SelectorOption
        ref={searchRef}
        variant={mobile ? "sheet" : "popover"}
        role="switch"
        aria-checked={webSearch.checked}
        aria-label="联网搜索"
        aria-describedby={searchDescriptionId}
        selected={webSearch.checked}
        disabled={webSearch.disabled}
        leading={<Globe size={16} aria-hidden="true" />}
        title="联网搜索"
        description={<span id={searchDescriptionId}>{webSearch.description}</span>}
        trailing={<SwitchGlyph checked={webSearch.checked} disabled={webSearch.disabled} />}
        onClick={() => {
          if (!webSearch.disabled) webSearch.onToggle();
        }}
      />
      <SelectorOption
        ref={policyRef}
        variant={mobile ? "sheet" : "popover"}
        aria-label={`审批策略：${currentPolicy.label}`}
        aria-describedby={policyDescriptionId}
        disabled={policy.disabled}
        leading={<PolicyIcon size={16} aria-hidden="true" />}
        title="审批策略"
        description={<span id={policyDescriptionId}>{policy.description}</span>}
        trailing={<ChevronRight size={16} aria-hidden="true" />}
        onClick={() => {
          if (policy.disabled) return;
          setFocusRequest("policyChoice");
          setView("policy");
        }}
      />
    </div>
  );

  const viewContent =
    view === "policy" ? (
      <ApprovalPolicyMenu policy={policy.value} mobile={mobile} onSelect={choosePolicy} />
    ) : (
      rootContent
    );

  const desktopPanel =
    isOpen && !mobile ? (
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-label="消息选项"
        tabIndex={-1}
        style={position ? { left: position.left, top: position.top } : { left: -9999, top: -9999 }}
        onKeyDown={handlePanelKeyDown}
        className="fixed z-[200] flex max-h-[min(412px,calc(100dvh-16px))] w-[min(320px,calc(100vw-16px))] flex-col overflow-hidden rounded-[15px] border border-ds-divider bg-ds-content p-1 font-ds text-ds-ink shadow-ds-float outline-none"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          {view === "root" ? (
            <p className="px-2.5 pb-1 pt-2 text-[12px] leading-[17px] font-semibold tracking-[.04em] text-ds-ink-2">
              消息选项
            </p>
          ) : (
            backHeader
          )}
          {viewContent}
        </div>
      </div>
    ) : null;

  return (
    <div ref={rootRef} className="relative flex h-full min-w-0 flex-none items-center">
      <button
        ref={trigger}
        type="button"
        aria-label="消息选项"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        disabled={disabled}
        title={disabled ? (disabledReason ?? undefined) : "上传文件、联网搜索与审批策略"}
        onClick={() => {
          if (isOpen) {
            close(true);
            return;
          }
          pendingTriggerFocusRef.current = false;
          setPosition(null);
          setView("root");
          if (!mobile) setFocusRequest("init");
          setOpen(true);
        }}
        className="ws321-comp-btn ws321-comp-plus"
      >
        <Plus size={16} aria-hidden="true" />
      </button>
      {mobile ? (
        <BottomSheet
          open={isOpen}
          onOpenChange={(next) => {
            if (!next) close(true);
          }}
          title="消息选项"
          closeLabel="关闭"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            focusInitialRoot();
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
