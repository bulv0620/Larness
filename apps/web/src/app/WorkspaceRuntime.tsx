import type { ReactNode } from "react";
import { useEffect } from "react";
import { useSessionEvents } from "@/features/chat/useSessionEvents";
import { FileLifecycle } from "@/features/files/FileLifecycle";
import { TerminalScreenProvider } from "@/features/terminals/TerminalScreens";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore } from "@/stores/windowStore";

/**
 * Stable authenticated workspace runtime. It owns the lifecycle that must
 * survive presentation switches: workspace reconciliation and the single
 * selected-session event subscription. Presentation subtrees are passed as
 * children and may be replaced without reconnecting.
 */
export function WorkspaceRuntime({ children }: { children: ReactNode }) {
  const { data, isPending, isError } = useSnapshot();
  const sessionId = useNavigationStore((state) => state.sessionId);
  const reconcileWorkspace = useNavigationStore((state) => state.reconcileWorkspace);
  const windows = useWindowStore((state) => state.windows);

  useSessionEvents(sessionId);

  useEffect(() => {
    if (USE_MOCKS || isPending || isError) return;
    reconcileWorkspace(
      data.projects.map((project) => project.id),
      data.sessions,
    );
  }, [data.projects, data.sessions, isPending, isError, reconcileWorkspace]);

  return (
    <TerminalScreenProvider windows={windows}>
      {children}
      {!USE_MOCKS ? <FileLifecycle /> : null}
    </TerminalScreenProvider>
  );
}
