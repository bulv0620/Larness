import { useResourceWorkspaceStore } from "@/stores/resourceWorkspaceStore";

/**
 * Transfers are a non-persisted sub-view of the files workspace. Opening the
 * detail entry always lands on the files primary tab.
 */
export function openTransferWindow(): void {
  useResourceWorkspaceStore.getState().openTransfers();
}
