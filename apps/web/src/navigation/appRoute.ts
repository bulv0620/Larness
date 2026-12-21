export const SETTINGS_SECTIONS = [
  "appearance",
  "models",
  "web-search",
  "memory",
  "login",
  "about",
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];
export type MemoryScope = "global" | "project";

export interface SettingsRoute {
  view: "settings";
  section: SettingsSection | null;
  connection: string | null;
  scope: MemoryScope | null;
  project: string | null;
  memory: string | null;
}

export interface WorkspaceRoute {
  view: "workspace";
}

export type AppRoute = WorkspaceRoute | SettingsRoute;

export interface ParsedAppRoute {
  route: AppRoute;
  /** Canonical URL path+search for the parsed route. */
  canonicalUrl: string;
  /** True when the incoming query contains values outside the whitelist or non-canonical order. */
  needsNormalize: boolean;
}

export interface SettingsTarget {
  section?: SettingsSection | null;
  connection?: string | null;
  scope?: MemoryScope | null;
  project?: string | null;
  memory?: string | null;
}

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const SETTINGS_SECTION_SET = new Set<string>(SETTINGS_SECTIONS);

export function isSettingsSection(value: string | null): value is SettingsSection {
  return value !== null && SETTINGS_SECTION_SET.has(value);
}

export function isEntityId(value: string | null): value is string {
  return value !== null && ID_PATTERN.test(value);
}

export function isConnectionRef(value: string | null): value is string {
  return value === "new" || isEntityId(value);
}

export function isMemoryRef(value: string | null): value is string {
  return value === "new" || isEntityId(value);
}

export const SETTINGS_ROOT_URL = "/?view=settings";
export const WORKSPACE_URL = "/";

export function buildSettingsUrl(target: SettingsTarget = {}): string {
  const section = target.section ?? null;
  if (section === null) return SETTINGS_ROOT_URL;

  const params = new URLSearchParams();
  params.set("view", "settings");
  params.set("section", section);

  if (section === "models") {
    if (isConnectionRef(target.connection ?? null)) {
      params.set("connection", target.connection ?? "");
    }
  }

  if (section === "memory") {
    const scope = target.scope === "global" || target.scope === "project" ? target.scope : null;
    if (scope !== null) params.set("scope", scope);
    if (scope === "project" && isEntityId(target.project ?? null)) {
      params.set("project", target.project ?? "");
    }
    if (isMemoryRef(target.memory ?? null)) {
      params.set("memory", target.memory ?? "");
    }
  }

  return `/?${params.toString()}`;
}

export function buildWorkspaceUrl(): string {
  return WORKSPACE_URL;
}

/**
 * Parses only the documented query whitelist. Unknown or invalid input never throws:
 * it degrades to the safe parent route and `needsNormalize` tells the caller to replace.
 */
export function parseAppRoute(search: string): ParsedAppRoute {
  const params = new URLSearchParams(search);
  const viewParam = params.get("view");

  if (viewParam !== "settings") {
    const canonicalUrl = WORKSPACE_URL;
    return {
      route: { view: "workspace" },
      canonicalUrl,
      needsNormalize: canonicalUrl !== `/${stripLeadingQuestion(search)}`,
    };
  }

  const sectionParam = params.get("section");
  const section = isSettingsSection(sectionParam) ? sectionParam : null;

  if (section === null) {
    const canonicalUrl = SETTINGS_ROOT_URL;
    return finishSettingsRoute(
      {
        view: "settings",
        section: null,
        connection: null,
        scope: null,
        project: null,
        memory: null,
      },
      canonicalUrl,
      search,
    );
  }

  if (section === "models") {
    const connectionParam = params.get("connection");
    const route: SettingsRoute = {
      view: "settings",
      section,
      connection: isConnectionRef(connectionParam) ? connectionParam : null,
      scope: null,
      project: null,
      memory: null,
    };
    return finishSettingsRoute(route, buildSettingsUrl(route), search);
  }

  if (section === "memory") {
    const scopeParam = params.get("scope");
    const scope: MemoryScope | null =
      scopeParam === "global" || scopeParam === "project" ? scopeParam : null;
    const projectParam = params.get("project");
    const project = scope === "project" && isEntityId(projectParam) ? projectParam : null;
    const memoryParam = params.get("memory");
    const memory = isMemoryRef(memoryParam) ? memoryParam : null;
    const route: SettingsRoute = {
      view: "settings",
      section,
      connection: null,
      scope,
      project,
      memory,
    };
    return finishSettingsRoute(route, buildSettingsUrl(route), search);
  }

  const route: SettingsRoute = {
    view: "settings",
    section,
    connection: null,
    scope: null,
    project: null,
    memory: null,
  };
  return finishSettingsRoute(route, buildSettingsUrl(route), search);
}

function finishSettingsRoute(
  route: SettingsRoute,
  canonicalUrl: string,
  incomingSearch: string,
): ParsedAppRoute {
  return {
    route,
    canonicalUrl,
    needsNormalize: canonicalUrl !== `/${stripLeadingQuestion(incomingSearch)}`,
  };
}

function stripLeadingQuestion(search: string): string {
  return search.startsWith("?") ? search : search.length > 0 ? `?${search}` : "";
}

export function isSettingsRoute(route: AppRoute): route is SettingsRoute {
  return route.view === "settings";
}

export function settingsParentFallback(route: SettingsRoute): string {
  if (route.section === null) return WORKSPACE_URL;
  if (route.section === "models" && route.connection !== null) {
    return buildSettingsUrl({ section: "models" });
  }
  if (route.section === "memory" && route.memory !== null) {
    return buildSettingsUrl({
      section: "memory",
      scope: route.scope,
      project: route.project,
    });
  }
  return SETTINGS_ROOT_URL;
}
