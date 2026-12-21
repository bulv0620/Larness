import { useSyncExternalStore } from "react";

type DirtyCheck = () => boolean;
type LeaveAction = () => void;

let activeCheck: DirtyCheck | null = null;
let pendingAction: LeaveAction | null = null;
let bypassOnce = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): boolean {
  return pendingAction !== null;
}

/** Registers the single active settings form leave check; returns cleanup. */
export function registerLeaveGuard(check: DirtyCheck): () => void {
  activeCheck = check;
  return () => {
    if (activeCheck === check) activeCheck = null;
  };
}

export function hasPendingLeaveGuard(): boolean {
  return pendingAction !== null;
}

/**
 * Runs a navigation action unless the active form has unsaved changes. When dirty,
 * the action waits for the leave confirmation dialog.
 */
export function guardNavigation(action: LeaveAction): boolean {
  if (!bypassOnce && activeCheck?.()) {
    pendingAction = action;
    emit();
    return false;
  }
  action();
  return true;
}

export function resolveLeaveGuard(confirm: boolean): void {
  const action = pendingAction;
  pendingAction = null;
  emit();
  if (!confirm || action === null) return;
  bypassOnce = true;
  try {
    action();
  } finally {
    bypassOnce = false;
  }
}

export function useLeaveGuardPending(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Test-only cleanup; production unmount cleans up through registerLeaveGuard. */
export function resetLeaveGuardForTests(): void {
  activeCheck = null;
  pendingAction = null;
  bypassOnce = false;
  emit();
}
