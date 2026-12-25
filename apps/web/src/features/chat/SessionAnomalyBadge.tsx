import { BottomSheet, cn } from "@larness/ui";
import { CircleAlert, X } from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useSnapshot } from "@/lib/queries";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useConnectionNoticeStore } from "@/stores/connectionNoticeStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";

type AnomalyId = "realtime" | "session-load" | "workspace-load" | "workspace-refresh" | "auth";

interface SessionAnomaly {
  id: AnomalyId;
  title: string;
  state: string;
  impact: string;
  actionLabel: string;
  action: () => void;
}

function focusableButtons(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
}

function AnomalyGlyph() {
  return (
    <span aria-hidden="true" className="relative inline-flex size-4 items-center justify-center">
      <CircleAlert size={16} className="text-ds-danger" aria-hidden="true" />
    </span>
  );
}

/**
 * One persistent entry for session-level anomalies. Every independent source
 * (realtime channel, session load, workspace snapshot and its refresh, the
 * auth revalidation notice) is listed once, in its own row, with the latest
 * state, its impact and the matching recovery action. Same source faults never
 * stack a second banner or toast.
 */
export function SessionAnomalyBadge() {
  const mobile = useMediaQuery("(max-width: 899px)");
  const sessionId = useNavigationStore((state) => state.sessionId);
  const connection = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.connection : "connected",
  );
  const loadError = useTimelineStore((state) =>
    state.sessionId === sessionId ? state.loadError : null,
  );
  const retryConnection = useTimelineStore((state) => state.retryConnection);
  const load = useTimelineStore((state) => state.load);
  const snapshot = useSnapshot();
  const authNotice = useConnectionNoticeStore((state) => state.authNotice);
  const workspaceStatus = snapshot.status ?? "ready";
  const workspaceReady = workspaceStatus === "ready";
  const workspaceError = workspaceStatus === "error";
  const workspaceRefreshError = workspaceReady && snapshot.isRefetchError === true;
  const refetchWorkspace = snapshot.refetch;

  const panelId = useRef(`session-anomalies-${Math.random().toString(36).slice(2, 8)}`).current;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pendingTriggerFocusRef = useRef(false);
  const pendingInitialFocusRef = useRef(false);
  const restoreFocusAfterReconnect = useRef(false);
  const wasReconnecting = useRef(connection !== "connected");
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  // A fresh session load always handshakes through connecting/awaiting_subscribe;
  // that transient progress is normal and must not flash the anomaly badge.
  // Once a real fault has been surfaced, retrying keeps the entry visible until
  // the connection is actually confirmed connected again.
  const [realtimeAlert, setRealtimeAlert] = useState(false);
  const realtimeFault =
    connection === "reconnecting" ||
    connection === "sync_failed" ||
    (realtimeAlert && connection !== "connected");

  useEffect(() => {
    if (connection === "connected") setRealtimeAlert(false);
    else if (connection === "reconnecting" || connection === "sync_failed") setRealtimeAlert(true);
  }, [connection]);

  const reconnectText =
    connection === "connecting" || connection === "awaiting_subscribe"
      ? "正在连接实时通道…"
      : connection === "sync_failed"
        ? "同步失败，请重试。"
        : "连接已断开，正在同步最新进度…";

  const anomalies: SessionAnomaly[] = [];
  if (realtimeFault) {
    anomalies.push({
      id: "realtime",
      title: "实时通道",
      state: reconnectText,
      impact: "本轮进度可能无法实时更新，已加载的内容仍可查看。",
      actionLabel: "重试",
      action: () => {
        restoreFocusAfterReconnect.current = true;
        retryConnection();
      },
    });
  }
  if (loadError !== null) {
    anomalies.push({
      id: "session-load",
      title: "会话内容",
      state: loadError,
      impact: "当前会话的对话内容尚未加载，草稿仍会保留。",
      actionLabel: "重试加载",
      action: () => {
        if (sessionId) void load(sessionId);
      },
    });
  }
  if (workspaceError) {
    anomalies.push({
      id: "workspace-load",
      title: "工作区",
      state: "项目与会话加载失败，请稍后重试。",
      impact: "暂时无法选择项目或新建会话。",
      actionLabel: "重试加载",
      action: () => void refetchWorkspace?.(),
    });
  } else if (workspaceRefreshError) {
    anomalies.push({
      id: "workspace-refresh",
      title: "工作区",
      state: "工作区刷新失败，正在显示上次加载的数据。",
      impact: "项目与会话列表可能不是最新状态。",
      actionLabel: "重试刷新",
      action: () => void refetchWorkspace?.(),
    });
  }
  if (authNotice !== null) {
    anomalies.push({
      id: "auth",
      title: "本机服务",
      state: authNotice.message,
      impact: "登录状态可能未更新，写操作结果暂未确认。",
      actionLabel: "重试",
      action: authNotice.retry,
    });
  }

  const hasAnomalies = anomalies.length > 0;
  const isOpen = open && hasAnomalies;

  const updatePosition = useCallback(() => {
    if (!isOpen || mobile) return;
    const anchor = triggerRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const rect = anchor.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    const margin = 8;
    const gap = 6;
    let left = rect.left + rect.width / 2 - panelRect.width / 2;
    if (viewportWidth > 0) {
      left = Math.max(margin, Math.min(left, viewportWidth - panelRect.width - margin));
    }
    const below = rect.bottom + gap;
    const above = rect.top - panelRect.height - gap;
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-anchor when the list height changes.
  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, anomalies.length]);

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
    if (!pendingInitialFocusRef.current) return;
    pendingInitialFocusRef.current = false;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLButtonElement>("[data-anomaly-retry]") ?? panel;
    first?.focus();
  }, [isOpen, mobile, position]);

  // When one anomaly recovers while others remain, keep keyboard focus inside
  // the still-open list instead of dropping it onto the document body.
  useEffect(() => {
    if (!isOpen) return;
    if (document.activeElement !== document.body) return;
    if (!mobile && position === null) return;
    const first = panelRef.current?.querySelector<HTMLButtonElement>("[data-anomaly-retry]");
    first?.focus();
  });

  // Recovery empties the list: close the panel. The reconnect effect below can
  // still move focus to the pending action / composer after this.
  useEffect(() => {
    if (!open || hasAnomalies) return;
    setOpen(false);
    setPosition(null);
    pendingInitialFocusRef.current = false;
  }, [open, hasAnomalies]);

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
      setPosition(null);
      pendingInitialFocusRef.current = false;
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen, mobile]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the picker when switching between popover and bottom sheet.
  useEffect(() => {
    setOpen(false);
    setPosition(null);
  }, [mobile]);

  // A different session must never inherit an open fault panel from the
  // previous title; its own anomalies are recomputed from its own state.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only session switches reset the panel.
  useEffect(() => {
    setOpen(false);
    setPosition(null);
    pendingInitialFocusRef.current = false;
    restoreFocusAfterReconnect.current = false;
    setRealtimeAlert(false);
  }, [sessionId]);

  // A reconnect recovered by any client clears its badge; only restore focus
  // when the retry came from this page and the user is not editing elsewhere.
  useEffect(() => {
    if (
      wasReconnecting.current &&
      connection === "connected" &&
      restoreFocusAfterReconnect.current
    ) {
      restoreFocusAfterReconnect.current = false;
      const active = document.activeElement;
      if (active === null || active === document.body) {
        const pendingControl = document.querySelector<HTMLElement>(
          '[data-testid="pending-zone"] [data-pending-primary]',
        );
        if (
          pendingControl !== null &&
          !(pendingControl instanceof HTMLButtonElement && pendingControl.disabled)
        ) {
          pendingControl.focus({ preventScroll: true });
        } else {
          useNavigationStore.getState().focusComposer();
        }
      }
    }
    if (connection === "connected") restoreFocusAfterReconnect.current = false;
    wasReconnecting.current = connection !== "connected";
  }, [connection]);

  const close = (restoreFocus = true) => {
    setOpen(false);
    setPosition(null);
    pendingInitialFocusRef.current = false;
    if (mobile) {
      pendingTriggerFocusRef.current = restoreFocus;
    } else if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  const openPanel = () => {
    pendingInitialFocusRef.current = true;
    setPosition(null);
    setOpen(true);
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

  const list = (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
      {anomalies.map((anomaly) => (
        <li
          key={anomaly.id}
          data-testid="session-anomaly-item"
          data-anomaly-source={anomaly.id}
          className="flex flex-col gap-1 rounded-[13px] px-2 py-2"
        >
          <span className="flex items-center gap-2">
            <span className="inline-flex w-[22px] shrink-0 justify-center text-ds-danger">
              <CircleAlert size={16} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 text-[14px] leading-[20px] font-[550] text-ds-ink">
              {anomaly.title}
            </span>
          </span>
          <span className="pl-[30px] text-[13px] leading-[19px] text-ds-ink">{anomaly.state}</span>
          <span className="pl-[30px] text-[12px] leading-[18px] text-ds-ink-2">
            {anomaly.impact}
          </span>
          <span className="flex justify-end">
            <button
              type="button"
              data-anomaly-retry=""
              onClick={anomaly.action}
              className="inline-flex min-h-11 items-center rounded-[10px] px-3 text-[13px] font-medium text-ds-accent outline-none hover:bg-ds-hover ds-focus-ring md:min-h-8"
            >
              {anomaly.actionLabel}
            </button>
          </span>
        </li>
      ))}
    </ul>
  );

  const desktopPanel =
    isOpen && !mobile ? (
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-label="会话异常"
        tabIndex={-1}
        style={position ? { left: position.left, top: position.top } : { left: -9999, top: -9999 }}
        onKeyDown={handlePanelKeyDown}
        className="fixed z-[200] flex max-h-[min(480px,calc(100dvh-24px))] w-[min(340px,calc(100vw-16px))] flex-col overflow-hidden rounded-[15px] border border-ds-divider bg-ds-content p-1 font-ds text-ds-ink shadow-ds-float outline-none"
      >
        <div className="flex items-center justify-between gap-2 px-2.5 pb-1 pt-2">
          <p className="m-0 text-[12px] leading-[17px] font-semibold tracking-[.04em] text-ds-ink-2">
            会话异常
          </p>
          <button
            type="button"
            aria-label="关闭"
            onClick={() => close(true)}
            className="inline-flex size-8 items-center justify-center rounded-ds-control text-ds-ink-2 outline-none hover:bg-ds-hover hover:text-ds-ink ds-focus-ring"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          {list}
        </div>
      </div>
    ) : null;

  if (!hasAnomalies) return null;

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0 items-center">
      <button
        ref={triggerRef}
        type="button"
        data-testid="session-anomaly-trigger"
        aria-label={`会话异常，${anomalies.length} 项`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        title="查看会话异常"
        onClick={() => {
          if (isOpen) close(true);
          else openPanel();
        }}
        className="inline-flex size-7 items-center justify-center rounded-full outline-none transition-colors hover:bg-ds-danger-soft ds-focus-ring max-[767px]:size-11"
      >
        <AnomalyGlyph />
      </button>
      {mobile ? (
        <BottomSheet
          open={isOpen}
          onOpenChange={(next) => {
            if (!next) close(true);
          }}
          title="会话异常"
          closeLabel="关闭"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            const first =
              panelRef.current?.querySelector<HTMLButtonElement>("[data-anomaly-retry]");
            (first ?? panelRef.current)?.focus();
          }}
        >
          <div ref={panelRef} className={cn("flex flex-col")}>
            {list}
          </div>
        </BottomSheet>
      ) : desktopPanel ? (
        createPortal(desktopPanel, document.body)
      ) : null}
    </div>
  );
}
