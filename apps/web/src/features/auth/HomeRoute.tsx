import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { WorkspaceHome } from "@/features/workspace/WorkspaceHome";
import { useConnectionNoticeStore } from "@/stores/connectionNoticeStore";
import { AccessNotice, accessNoticeFor } from "./AccessNotice";
import { AuthErrorState } from "./AuthFrame";
import { AuthScreen } from "./AuthScreen";
import { useBootstrap, useSession } from "./useAuth";

const BACKGROUND_CONNECTION_MESSAGE = "无法连接本机服务，请检查网络连接后重试。";

interface FailureTracker {
  errors: number;
  failures: number;
}

function emptyTrackers(): Record<"session" | "bootstrap", FailureTracker> {
  return {
    session: { errors: 0, failures: 0 },
    bootstrap: { errors: 0, failures: 0 },
  };
}

/**
 * Q15: transient background failures stay quiet, two consecutive failures of
 * the same auth query show one deduped Toast, and recovery clears it.
 */
function useBackgroundConnectionNotice(
  active: boolean,
  sessionError: boolean,
  sessionErrorCount: number,
  bootstrapError: boolean,
  bootstrapErrorCount: number,
) {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const trackers = useRef(emptyTrackers());
  const initialized = useRef(false);

  useEffect(() => {
    if (active) return;
    initialized.current = false;
    trackers.current = emptyTrackers();
    setVisible(false);
    setDismissed(false);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const current = trackers.current;
    if (!initialized.current) {
      initialized.current = true;
      current.session = { errors: sessionErrorCount, failures: 0 };
      current.bootstrap = { errors: bootstrapErrorCount, failures: 0 };
    }
    const update = (tracker: FailureTracker, isError: boolean, errorCount: number): boolean => {
      if (!isError) {
        tracker.errors = errorCount;
        tracker.failures = 0;
        return false;
      }
      if (errorCount !== tracker.errors) {
        tracker.failures += Math.max(1, errorCount - tracker.errors);
        tracker.errors = errorCount;
      }
      return true;
    };
    const sessionFailed = update(current.session, sessionError, sessionErrorCount);
    const bootstrapFailed = update(current.bootstrap, bootstrapError, bootstrapErrorCount);
    if (!sessionFailed && !bootstrapFailed) {
      setVisible(false);
      setDismissed(false);
      return;
    }
    setVisible(current.session.failures >= 2 || current.bootstrap.failures >= 2);
  }, [active, sessionError, sessionErrorCount, bootstrapError, bootstrapErrorCount]);

  const dismiss = useCallback(() => setDismissed(true), []);

  return {
    message: visible && !dismissed ? BACKGROUND_CONNECTION_MESSAGE : null,
    dismiss,
  };
}

export function HomeRoute() {
  const queryClient = useQueryClient();
  const bootstrap = useBootstrap();
  const notice = accessNoticeFor(bootstrap.data);
  const bootstrapWasLoaded = useRef(false);
  if (bootstrap.data !== undefined) bootstrapWasLoaded.current = true;
  const session = useSession(
    notice === null && (bootstrap.data !== undefined || bootstrapWasLoaded.current),
  );
  const bootstrapEverFailed = useRef(false);
  const sessionEverFailed = useRef(false);

  const bootstrapMissing = bootstrap.data === undefined;
  const sessionMissing = !bootstrapMissing && notice === null && session.data === undefined;
  if (bootstrapMissing && bootstrap.isError) bootstrapEverFailed.current = true;
  if (sessionMissing && session.isError) sessionEverFailed.current = true;

  const backgroundNotice = useBackgroundConnectionNotice(
    Boolean(session.data),
    session.isError,
    session.errorUpdateCount,
    bootstrap.isError,
    bootstrap.errorUpdateCount,
  );

  const revalidateAuth = useCallback(() => {
    void queryClient.refetchQueries(
      { queryKey: ["bootstrap"], exact: true, type: "active" },
      { cancelRefetch: false },
    );
    void queryClient.refetchQueries(
      { queryKey: ["session"], exact: true, type: "active" },
      { cancelRefetch: false },
    );
  }, [queryClient]);

  const setAuthNotice = useConnectionNoticeStore((state) => state.setAuthNotice);
  const authNotice = useMemo(
    () =>
      backgroundNotice.message === null
        ? null
        : {
            message: backgroundNotice.message,
            retry: revalidateAuth,
            dismiss: backgroundNotice.dismiss,
          },
    [backgroundNotice.message, backgroundNotice.dismiss, revalidateAuth],
  );
  useEffect(() => {
    setAuthNotice(authNotice);
    return () => setAuthNotice(null);
  }, [authNotice, setAuthNotice]);

  const retryMissingAuth = useCallback(() => {
    void queryClient.refetchQueries(
      {
        predicate: (query) =>
          query.queryKey.length === 1 &&
          (query.queryKey[0] === "bootstrap" || query.queryKey[0] === "session") &&
          query.state.data === undefined,
        type: "active",
      },
      { cancelRefetch: false },
    );
  }, [queryClient]);

  useEffect(() => {
    const handleOnline = (): void => revalidateAuth();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [revalidateAuth]);

  if (bootstrap.data === undefined) {
    if (bootstrap.isError || bootstrapEverFailed.current) {
      return <AuthErrorState onRetry={retryMissingAuth} retrying={bootstrap.isFetching} />;
    }
    return null;
  }

  if (notice !== null) return <AccessNotice kind={notice} />;

  if (session.data === undefined) {
    if (session.isError || sessionEverFailed.current) {
      return <AuthErrorState onRetry={retryMissingAuth} retrying={session.isFetching} />;
    }
    return null;
  }

  if (session.data) {
    return <WorkspaceHome version={bootstrap.data.app?.version} />;
  }

  return <AuthScreen bootstrap={bootstrap.data} />;
}
