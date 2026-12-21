import { useSyncExternalStore } from "react";

type DirtyCheck = () => boolean;
type LeaveAction = () => void;

type PendingLeave = { kind: "action"; action: LeaveAction } | { kind: "history"; delta: number };

interface TraversalToken {
  delta: number;
  expiresAt: number;
}

interface GuardWindow extends Window {
  __larnessUnsavedGuardInstalled?: boolean;
}

const TRAVERSAL_TTL_MS = 1_000;

let activeCheck: DirtyCheck | null = null;
let pending: PendingLeave | null = null;
let bypassOnce = false;
let suppressBeforeUnload = false;
let currentIndex: number | null = null;
let currentUrl: string | null = null;
let restoringHistory = false;
let queuedConfirmedDelta: number | null = null;
let allowedTraversal: TraversalToken | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): boolean {
  return pending !== null;
}

function readHistoryIndex(state: unknown): number | null {
  if (typeof state !== "object" || state === null) return null;
  const idx = (state as { idx?: unknown }).idx;
  return typeof idx === "number" && Number.isInteger(idx) ? idx : null;
}

function syncFromWindow(): void {
  if (typeof window === "undefined") return;
  const idx = readHistoryIndex(window.history.state);
  if (idx !== null) currentIndex = idx;
  currentUrl = `${window.location.pathname}${window.location.search}`;
}

function performHistoryTraversal(delta: number): void {
  if (delta === 0) return;
  allowedTraversal = { delta, expiresAt: Date.now() + TRAVERSAL_TTL_MS };
  window.history.go(delta);
}

function handlePopState(event: PopStateEvent): void {
  const targetIndex = readHistoryIndex(event.state) ?? readHistoryIndex(window.history.state);
  const targetUrl = `${window.location.pathname}${window.location.search}`;
  const delta = targetIndex !== null && currentIndex !== null ? targetIndex - currentIndex : null;

  if (restoringHistory) {
    restoringHistory = false;
    event.stopImmediatePropagation();
    if (targetIndex !== null) currentIndex = targetIndex;
    currentUrl = targetUrl;
    if (queuedConfirmedDelta !== null) {
      const next = queuedConfirmedDelta;
      queuedConfirmedDelta = null;
      performHistoryTraversal(next);
    }
    return;
  }

  if (allowedTraversal !== null) {
    const token = allowedTraversal;
    allowedTraversal = null;
    if (Date.now() <= token.expiresAt && (delta === null || delta === token.delta)) {
      if (targetIndex !== null) currentIndex = targetIndex;
      currentUrl = targetUrl;
      return;
    }
  }

  if (activeCheck?.() === true && targetUrl !== currentUrl && delta !== null && delta !== 0) {
    event.stopImmediatePropagation();
    const hadPending = pending !== null;
    if (pending === null || pending.kind === "history") {
      pending = { kind: "history", delta };
    }
    restoringHistory = true;
    window.history.go(-delta);
    if (!hadPending) emit();
    return;
  }

  if (targetIndex !== null) currentIndex = targetIndex;
  currentUrl = targetUrl;
}

function handleBeforeUnload(event: BeforeUnloadEvent): void {
  if (suppressBeforeUnload) return;
  if (activeCheck?.() !== true) return;
  event.preventDefault();
  event.returnValue = "";
}

function installHistoryGuard(): void {
  if (typeof window === "undefined") return;
  const guardWindow = window as GuardWindow;
  if (guardWindow.__larnessUnsavedGuardInstalled === true) return;
  guardWindow.__larnessUnsavedGuardInstalled = true;

  const history = window.history;
  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);
  history.pushState = (...args: Parameters<History["pushState"]>) => {
    originalPushState(...args);
    syncFromWindow();
  };
  history.replaceState = (...args: Parameters<History["replaceState"]>) => {
    originalReplaceState(...args);
    syncFromWindow();
  };

  window.addEventListener("popstate", handlePopState);
  window.addEventListener("beforeunload", handleBeforeUnload);
  syncFromWindow();
}

installHistoryGuard();

/** Registers the single active settings form leave check; returns cleanup. */
export function registerLeaveGuard(check: DirtyCheck): () => void {
  activeCheck = check;
  suppressBeforeUnload = false;
  return () => {
    if (activeCheck === check) activeCheck = null;
  };
}

export function hasPendingLeaveGuard(): boolean {
  return pending !== null;
}

/**
 * Runs a navigation action unless the active form has unsaved changes. When dirty,
 * the action waits for the leave confirmation dialog.
 */
export function guardNavigation(action: LeaveAction): boolean {
  if (!bypassOnce && activeCheck?.() === true) {
    if (pending === null || pending.kind === "action") {
      pending = { kind: "action", action };
      emit();
    }
    return false;
  }
  action();
  return true;
}

/**
 * Marks an explicit history traversal initiated by the app (for example after
 * the leave dialog is confirmed) so the popstate guard does not ask again.
 */
export function runHistoryTraversal(delta: number, run: () => void): void {
  if (delta === 0) {
    run();
    return;
  }
  allowedTraversal = { delta, expiresAt: Date.now() + TRAVERSAL_TTL_MS };
  run();
}

export function resolveLeaveGuard(confirm: boolean): void {
  const item = pending;
  pending = null;
  emit();
  if (!confirm || item === null) return;
  if (item.kind === "action") {
    bypassOnce = true;
    try {
      item.action();
    } finally {
      bypassOnce = false;
    }
    return;
  }
  if (restoringHistory) {
    queuedConfirmedDelta = item.delta;
    return;
  }
  performHistoryTraversal(item.delta);
}

/**
 * Explicit authentication loss/logout always wins over unsaved protection. Pending
 * dialogs and browser history checks are cleared, and beforeunload is suppressed
 * until a new leave guard registers after re-authentication.
 */
export function clearLeaveGuardForAuthLoss(): void {
  activeCheck = null;
  pending = null;
  bypassOnce = false;
  queuedConfirmedDelta = null;
  allowedTraversal = null;
  suppressBeforeUnload = true;
  emit();
}

export function useLeaveGuardPending(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Test-only cleanup; production unmount cleans up through registerLeaveGuard. */
export function resetLeaveGuardForTests(): void {
  activeCheck = null;
  pending = null;
  bypassOnce = false;
  suppressBeforeUnload = false;
  currentIndex = null;
  currentUrl = null;
  restoringHistory = false;
  queuedConfirmedDelta = null;
  allowedTraversal = null;
  emit();
}
