import { useCallback, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  type AppRoute,
  type AutomationTarget,
  buildAutomationUrl,
  buildOpsUrl,
  buildSettingsUrl,
  isManagementRoute,
  type OpsTarget,
  parseAppRoute,
  routeParentFallback,
  routeParentLabel,
  SETTINGS_ROOT_URL,
  type SettingsSection,
  type SettingsTarget,
  WORKSPACE_URL,
} from "./appRoute";
import {
  createDirectMeta,
  createWorkspaceEntryMeta,
  isOverlayState,
  type NavMeta,
  pushNavMeta,
  readNavMeta,
  replaceNavMeta,
  withNavMeta,
  withoutOverlayMarker,
  workspaceReturnDelta,
} from "./historyState";
import { guardNavigation, runHistoryTraversal } from "./unsavedGuard";

export { routeParentLabel };

export interface NavigationModeOptions {
  mode?: "push" | "replace";
}

export interface AppNavigation {
  route: AppRoute;
  meta: NavMeta | null;
  currentUrl: string;
  navigateSettings: (target?: SettingsTarget, options?: NavigationModeOptions) => void;
  navigateSection: (section: SettingsSection, options?: NavigationModeOptions) => void;
  navigateConnection: (connection: string | null, options?: NavigationModeOptions) => void;
  navigateAutomation: (target?: AutomationTarget, options?: NavigationModeOptions) => void;
  navigateJob: (id: string, options?: NavigationModeOptions & { run?: string | null }) => void;
  navigateJobCreate: (options?: NavigationModeOptions) => void;
  navigateJobEdit: (id: string, options?: NavigationModeOptions) => void;
  navigateOps: (target?: OpsTarget, options?: NavigationModeOptions) => void;
  navigateOpsLogs: (appId: string, options?: NavigationModeOptions) => void;
  replaceCurrentUrl: (target: SettingsTarget, options?: { keepState?: boolean }) => void;
  goBack: (fallbackUrl?: string) => void;
  goBackToWorkspace: () => void;
  openWorkspace: (replace?: boolean) => void;
}

export function useAppNavigation(): AppNavigation {
  const location = useLocation();
  const navigate = useNavigate();
  const parsed = useMemo(() => parseAppRoute(location.search), [location.search]);
  const route = parsed.route;
  const meta = useMemo(() => readNavMeta(location.state), [location.state]);
  const currentUrl = parsed.canonicalUrl;

  const nextPushState = useCallback(
    (parentLabel?: string) => {
      if (route.view === "workspace") {
        const parent = { to: currentUrl, label: parentLabel ?? "工作空间" };
        return withNavMeta(location.state, {
          ...createWorkspaceEntryMeta(),
          parent,
        });
      }
      const parent = { to: currentUrl, label: parentLabel ?? routeParentLabel(route) };
      return withNavMeta(location.state, pushNavMeta(meta, parent));
    },
    [currentUrl, location.state, meta, route],
  );

  const nextReplaceState = useCallback(() => {
    if (isManagementRoute(route)) {
      return withNavMeta(location.state, replaceNavMeta(meta));
    }
    if (isOverlayState(location.state)) {
      // Replacing an overlay guard entry (for example a mobile drawer) with a
      // management page must drop the overlay marker and keep back-to-workspace.
      return withNavMeta(withoutOverlayMarker(location.state), {
        ...createWorkspaceEntryMeta(),
        parent: { to: currentUrl, label: "工作空间" },
      });
    }
    return withNavMeta(location.state, createDirectMeta());
  }, [currentUrl, location.state, meta, route]);

  const navigateManagementUrl = useCallback(
    (url: string, options: NavigationModeOptions = {}) => {
      const mode = options.mode ?? "push";
      guardNavigation(() => {
        if (mode === "replace") {
          navigate(url, { replace: true, state: nextReplaceState() });
        } else {
          navigate(url, { state: nextPushState() });
        }
      });
    },
    [navigate, nextPushState, nextReplaceState],
  );

  const navigateSettings = useCallback(
    (target: SettingsTarget = {}, options: NavigationModeOptions = {}) => {
      navigateManagementUrl(buildSettingsUrl(target), options);
    },
    [navigateManagementUrl],
  );

  const navigateSection = useCallback(
    (section: SettingsSection, options: NavigationModeOptions = {}) => {
      navigateSettings({ section }, options);
    },
    [navigateSettings],
  );

  const navigateConnection = useCallback(
    (connection: string | null, options: NavigationModeOptions = {}) => {
      const target: SettingsTarget = { section: "models" };
      if (connection !== null) target.connection = connection;
      navigateSettings(target, options);
    },
    [navigateSettings],
  );

  const navigateAutomation = useCallback(
    (target: AutomationTarget = {}, options: NavigationModeOptions = {}) => {
      navigateManagementUrl(buildAutomationUrl(target), options);
    },
    [navigateManagementUrl],
  );

  const navigateJob = useCallback(
    (id: string, options: NavigationModeOptions & { run?: string | null } = {}) => {
      navigateAutomation({ task: id, run: options.run ?? null }, options);
    },
    [navigateAutomation],
  );

  const navigateJobCreate = useCallback(
    (options: NavigationModeOptions = {}) => {
      navigateAutomation({ mode: "create" }, options);
    },
    [navigateAutomation],
  );

  const navigateJobEdit = useCallback(
    (id: string, options: NavigationModeOptions = {}) => {
      navigateAutomation({ task: id, mode: "edit" }, options);
    },
    [navigateAutomation],
  );

  const navigateOps = useCallback(
    (target: OpsTarget = {}, options: NavigationModeOptions = {}) => {
      navigateManagementUrl(buildOpsUrl(target), options);
    },
    [navigateManagementUrl],
  );

  const navigateOpsLogs = useCallback(
    (appId: string, options: NavigationModeOptions = {}) => {
      navigateManagementUrl(buildOpsUrl({ app: appId, mode: "logs" }), options);
    },
    [navigateManagementUrl],
  );

  const replaceCurrentUrl = useCallback(
    (target: SettingsTarget, options: { keepState?: boolean } = {}) => {
      const url = buildSettingsUrl(target);
      guardNavigation(() => {
        const state = options.keepState
          ? location.state
          : route.view === "settings"
            ? nextReplaceState()
            : nextPushState();
        navigate(url, { replace: true, state });
      });
    },
    [location.state, navigate, nextPushState, nextReplaceState, route.view],
  );

  const goBack = useCallback(
    (fallbackUrl?: string) => {
      guardNavigation(() => {
        if (meta?.parent !== undefined) {
          runHistoryTraversal(-1, () => navigate(-1));
          return;
        }
        const fallback = fallbackUrl ?? routeParentFallback(route);
        navigate(fallback, { replace: true });
      });
    },
    [meta, navigate, route],
  );

  const goBackToWorkspace = useCallback(() => {
    guardNavigation(() => {
      const delta = workspaceReturnDelta(meta);
      if (delta !== null) {
        runHistoryTraversal(-delta, () => navigate(-delta));
      } else {
        navigate(WORKSPACE_URL, { replace: true });
      }
    });
  }, [meta, navigate]);

  const openWorkspace = useCallback(
    (replace = false) => {
      guardNavigation(() => {
        navigate(WORKSPACE_URL, replace ? { replace: true } : undefined);
      });
    },
    [navigate],
  );

  return {
    route,
    meta,
    currentUrl,
    navigateSettings,
    navigateSection,
    navigateConnection,
    navigateAutomation,
    navigateJob,
    navigateJobCreate,
    navigateJobEdit,
    navigateOps,
    navigateOpsLogs,
    replaceCurrentUrl,
    goBack,
    goBackToWorkspace,
    openWorkspace,
  };
}

export function canonicalSettingsRoot(): string {
  return SETTINGS_ROOT_URL;
}

/**
 * Resolves the current route and replaces non-canonical/unknown query parameters.
 * Preservation of history metadata is deliberate; no page state is stored in URLs.
 */
export function useNormalizedAppRoute(): AppRoute {
  const location = useLocation();
  const navigate = useNavigate();
  const parsed = useMemo(() => parseAppRoute(location.search), [location.search]);

  useEffect(() => {
    if (!parsed.needsNormalize) return;
    if (`${location.pathname}${location.search}` === parsed.canonicalUrl) return;
    navigate(parsed.canonicalUrl, { replace: true, state: location.state });
  }, [location.pathname, location.search, location.state, navigate, parsed]);

  return parsed.route;
}
