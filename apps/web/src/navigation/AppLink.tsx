import type { ComponentPropsWithoutRef, MouseEvent, ReactNode } from "react";
import { useInRouterContext, useLocation, useNavigate } from "react-router";
import { parseAppRoute } from "./appRoute";
import {
  createWorkspaceEntryMeta,
  pushNavMeta,
  readNavMeta,
  replaceNavMeta,
  withNavMeta,
} from "./historyState";
import { guardNavigation } from "./unsavedGuard";
import { routeParentLabel } from "./useAppNavigation";

export interface AppLinkProps extends Omit<ComponentPropsWithoutRef<"a">, "href"> {
  to: string;
  state?: unknown;
  replace?: boolean;
  onNavigate?: () => void;
  children: ReactNode;
}

/**
 * Internal navigation link that stays usable in component tests without a Router.
 * When inside the app Router, it performs guarded SPA navigation.
 */
export function AppLink({
  to,
  state,
  replace = false,
  onNavigate,
  children,
  ...props
}: AppLinkProps) {
  const inRouter = useInRouterContext();
  if (!inRouter) {
    return (
      <a href={to} {...props}>
        {children}
      </a>
    );
  }
  return (
    <RouterAppLink to={to} state={state} replace={replace} onNavigate={onNavigate} {...props}>
      {children}
    </RouterAppLink>
  );
}

function RouterAppLink({
  to,
  state,
  replace,
  onNavigate,
  children,
  target,
  download,
  onClick,
  ...props
}: AppLinkProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      (target !== undefined && target !== "_self") ||
      download !== undefined
    ) {
      return;
    }
    event.preventDefault();
    guardNavigation(() => {
      navigate(to, {
        replace,
        state: state === undefined ? defaultLinkState(to, replace === true, location) : state,
      });
      onNavigate?.();
    });
  };
  return (
    <a href={to} target={target} download={download} {...props} onClick={handleClick}>
      {children}
    </a>
  );
}

function defaultLinkState(
  to: string,
  replace: boolean,
  location: { pathname: string; search: string; state: unknown },
): unknown {
  const current = parseAppRoute(location.search);
  const target = parseAppRoute(new URL(to, "http://larness.local").search);
  if (target.route.view === "settings") {
    if (current.route.view === "workspace") {
      return withNavMeta(location.state, {
        ...createWorkspaceEntryMeta(),
        parent: { to: current.canonicalUrl, label: "工作空间" },
      });
    }
    const meta = readNavMeta(location.state);
    if (replace) return withNavMeta(location.state, replaceNavMeta(meta));
    return withNavMeta(location.state, {
      ...pushNavMeta(meta, { to: current.canonicalUrl, label: routeParentLabel(current.route) }),
    });
  }
  return replace ? location.state : undefined;
}
