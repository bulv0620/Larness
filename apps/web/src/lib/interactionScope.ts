const INACTIVE_SCOPE_SELECTOR = '[hidden], [inert], [aria-hidden="true"]';
const MODAL_SELECTOR =
  '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"], [role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

/** A mounted element only owns user interaction while its whole ancestor scope is active. */
export function isInteractionScopeActive(element: Element | null | undefined): boolean {
  if (!element?.isConnected) return false;
  return element.closest(INACTIVE_SCOPE_SELECTOR) === null;
}

/** True when a modal dialog/alert dialog is open (window frames are non-modal and ignored). */
export function hasOpenModalDialog(): boolean {
  return document.querySelector(MODAL_SELECTOR) !== null;
}

/**
 * Shared ordering for global/bubbled user-interaction listeners: hidden or
 * inert scopes, already-consumed events, and background surfaces under a modal
 * never handle the interaction.
 */
export function canHandleInteractionTarget(
  element: Element | null | undefined,
  event?: Event,
): boolean {
  if (!isInteractionScopeActive(element)) return false;
  if (event?.defaultPrevented) return false;
  if (hasOpenModalDialog() && !element?.closest(MODAL_SELECTOR)) return false;
  return true;
}
