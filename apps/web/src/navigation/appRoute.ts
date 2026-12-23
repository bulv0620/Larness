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
export type AutomationMode = "create" | "edit";

export interface SettingsRoute {
  view: "settings";
  section: SettingsSection | null;
  connection: string | null;
  scope: MemoryScope | null;
  project: string | null;
  memory: string | null;
}

export interface AutomationRoute {
  view: "automation";
  task: string | null;
  run: string | null;
  mode: AutomationMode | null;
}

export interface OpsRoute {
  view: "ops";
  app: string | null;
  mode: "logs" | null;
}

export interface WorkspaceRoute {
  view: "workspace";
}

export type ManagementRoute = SettingsRoute | AutomationRoute | OpsRoute;
export type AppRoute = WorkspaceRoute | ManagementRoute;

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

export interface AutomationTarget {
  task?: string | null;
  run?: string | null;
  mode?: AutomationMode | null;
}

export interface OpsTarget {
  app?: string | null;
  mode?: "logs" | null;
}

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const SETTINGS_SECTION_SET = new Set<string>(SETTINGS_SECTIONS);

const SETTINGS_SECTION_LABELS: Record<SettingsSection, string> = {
  appearance: "外观",
  models: "模型与凭据",
  "web-search": "联网搜索",
  memory: "记忆与偏好",
  login: "当前登录",
  about: "关于 Larness",
};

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

export function isAutomationMode(value: string | null): value is AutomationMode {
  return value === "create" || value === "edit";
}

export const SETTINGS_ROOT_URL = "/?view=settings";
export const AUTOMATION_ROOT_URL = "/?view=automation";
export const OPS_ROOT_URL = "/?view=ops";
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

export function buildAutomationUrl(target: AutomationTarget = {}): string {
  const mode = target.mode === "create" || target.mode === "edit" ? target.mode : null;
  const params = new URLSearchParams();
  params.set("view", "automation");

  if (mode === "create") {
    params.set("mode", "create");
    return `/?${params.toString()}`;
  }

  const task = isEntityId(target.task ?? null) ? (target.task ?? null) : null;
  if (task !== null) params.set("task", task);

  if (mode === "edit") {
    params.set("mode", "edit");
  } else if (task !== null && isEntityId(target.run ?? null)) {
    params.set("run", target.run ?? "");
  }

  return `/?${params.toString()}`;
}

export function buildOpsUrl(target: OpsTarget = {}): string {
  const app = isEntityId(target.app ?? null) ? (target.app ?? null) : null;
  const params = new URLSearchParams();
  params.set("view", "ops");
  if (app !== null) params.set("app", app);
  if (app !== null && target.mode === "logs") params.set("mode", "logs");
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

  if (viewParam === "automation") {
    const modeParam = params.get("mode");
    const mode = isAutomationMode(modeParam) ? modeParam : null;
    const task =
      mode === "create"
        ? null
        : isEntityId(params.get("task"))
          ? (params.get("task") ?? null)
          : null;
    const run =
      mode === null && task !== null && isEntityId(params.get("run"))
        ? (params.get("run") ?? null)
        : null;
    const route: AutomationRoute = { view: "automation", task, run, mode };
    return finishRoute(route, buildAutomationUrl(route), search);
  }

  if (viewParam === "ops") {
    const app = isEntityId(params.get("app")) ? (params.get("app") ?? null) : null;
    const mode = app !== null && params.get("mode") === "logs" ? "logs" : null;
    const route: OpsRoute = { view: "ops", app, mode };
    return finishRoute(route, buildOpsUrl(route), search);
  }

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

function finishRoute(
  route: AppRoute,
  canonicalUrl: string,
  incomingSearch: string,
): ParsedAppRoute {
  return {
    route,
    canonicalUrl,
    needsNormalize: canonicalUrl !== `/${stripLeadingQuestion(incomingSearch)}`,
  };
}

function finishSettingsRoute(
  route: SettingsRoute,
  canonicalUrl: string,
  incomingSearch: string,
): ParsedAppRoute {
  return finishRoute(route, canonicalUrl, incomingSearch);
}

function stripLeadingQuestion(search: string): string {
  return search.startsWith("?") ? search : search.length > 0 ? `?${search}` : "";
}

export function isSettingsRoute(route: AppRoute): route is SettingsRoute {
  return route.view === "settings";
}

export function isManagementRoute(route: AppRoute): route is ManagementRoute {
  return route.view !== "workspace";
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

export function routeParentFallback(route: AppRoute): string {
  if (route.view === "workspace") return WORKSPACE_URL;
  if (route.view === "settings") return settingsParentFallback(route);
  if (route.view === "automation") {
    if (route.mode === "create") return AUTOMATION_ROOT_URL;
    if (route.mode === "edit") {
      return route.task === null ? AUTOMATION_ROOT_URL : buildAutomationUrl({ task: route.task });
    }
    return route.task === null ? WORKSPACE_URL : AUTOMATION_ROOT_URL;
  }
  if (route.mode === "logs" && route.app !== null) {
    return buildOpsUrl({ app: route.app });
  }
  return route.app === null ? WORKSPACE_URL : OPS_ROOT_URL;
}

export function routeParentLabel(route: AppRoute): string {
  if (route.view === "workspace") return "工作空间";
  if (route.view === "settings") {
    if (route.section === null) return "设置";
    return SETTINGS_SECTION_LABELS[route.section];
  }
  if (route.view === "automation") {
    if (route.mode === "create") return "新建任务";
    if (route.mode === "edit") return "编辑任务";
    if (route.task !== null) return "任务详情";
    return "自动化";
  }
  if (route.mode === "logs") return "日志";
  if (route.app !== null) return "详情";
  return "运维";
}
