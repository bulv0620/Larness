import { useCallback, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  type AppRoute,
  buildSettingsUrl,
  parseAppRoute,
  SETTINGS_ROOT_URL,
  type SettingsRoute,
  type SettingsSection,
  type SettingsTarget,
  settingsParentFallback,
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

export const SETTINGS_SECTION_LABELS: Record<SettingsSection, string> = {
  appearance: "外观",
  models: "模型与凭据",
  "web-search": "联网搜索",
  memory: "记忆与偏好",
  login: "当前登录",
  about: "关于 Larness",
};

export function routeParentLabel(route: AppRoute): string {
  if (route.view === "workspace") return "工作空间";
  if (route.section === null) return "设置";
  return SETTINGS_SECTION_LABELS[route.section];
}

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
    if (route.view === "settings") {
      return withNavMeta(location.state, replaceNavMeta(meta));
    }
    if (isOverlayState(location.state)) {
      // Replacing an overlay guard entry (for example a mobile drawer) with a
      // settings page must drop the overlay marker and keep back-to-workspace.
      return withNavMeta(withoutOverlayMarker(location.state), {
        ...createWorkspaceEntryMeta(),
        parent: { to: currentUrl, label: "工作空间" },
      });
    }
    return withNavMeta(location.state, createDirectMeta());
  }, [currentUrl, location.state, meta, route.view]);

  const navigateSettings = useCallback(
    (target: SettingsTarget = {}, options: NavigationModeOptions = {}) => {
      const url = buildSettingsUrl(target);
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
        const fallback =
          fallbackUrl ??
          (route.view === "settings" ? settingsParentFallback(route as SettingsRoute) : "/");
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
