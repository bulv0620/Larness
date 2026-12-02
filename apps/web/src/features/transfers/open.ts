import type { GatewaySnapshot } from "@larness/shared";
import { queryClient } from "@/lib/queries";
import { activeWindowScope } from "@/lib/workspaceScope";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore, windowScopeKey } from "@/stores/windowStore";

/**
 * One transfers window per workspace scope. Restoring an existing one keeps its
 * position and records; opening again never creates a second window.
 */
export function openTransferWindow(): void {
  const { projectId, sessionId } = useNavigationStore.getState();
  const sessions = queryClient.getQueryData<GatewaySnapshot>(["workspace"])?.sessions ?? [];
  const scope = activeWindowScope(projectId, sessionId, sessions);
  const store = useWindowStore.getState();
  const existing = store.windows.find(
    (win) => windowScopeKey(win) === scope && win.tabs[0]?.kind === "transfers",
  );
  if (existing) {
    store.restore(existing.id);
    return;
  }
  store.open({
    kind: "transfers",
    resourceId: "transfers",
    title: "传输",
    projectId,
    sessionId,
    source: projectId ? "project" : "session",
  });
}
