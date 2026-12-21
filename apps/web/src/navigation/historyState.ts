export type NavOrigin = "workspace";
export type NavOriginValue = NavOrigin | null;

export interface NavParent {
  to: string;
  label: string;
}

export interface NavMeta {
  origin: NavOriginValue;
  depth: number;
  parent?: NavParent;
}

export interface LarnessHistoryState extends Record<string, unknown> {
  __larnessNav?: NavMeta;
  __larnessOverlay?: true;
}

const INTERNAL_PATH = /^\/(?:\?[A-Za-z0-9%_.~:@!$&'()*+,;=/?:-]*)?$/;
const PARENT_LABEL_MAX = 32;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readParent(value: unknown): NavParent | undefined {
  if (!isPlainRecord(value)) return undefined;
  const to = value.to;
  const label = value.label;
  if (typeof to !== "string" || to.length === 0 || to.length > 2048 || !INTERNAL_PATH.test(to)) {
    return undefined;
  }
  if (typeof label !== "string" || label.length === 0 || label.length > PARENT_LABEL_MAX) {
    return undefined;
  }
  return { to, label };
}

/** Reads only validated, non-sensitive navigation metadata from history state. */
export function readNavMeta(state: unknown): NavMeta | null {
  if (!isPlainRecord(state)) return null;
  const raw = state.__larnessNav;
  if (!isPlainRecord(raw)) return null;
  const origin = raw.origin === "workspace" ? "workspace" : null;
  const depth =
    typeof raw.depth === "number" &&
    Number.isInteger(raw.depth) &&
    raw.depth >= 0 &&
    raw.depth < 1000
      ? raw.depth
      : 0;
  const parent = readParent(raw.parent);
  return parent === undefined ? { origin, depth } : { origin, depth, parent };
}

export function createWorkspaceEntryMeta(): NavMeta {
  return {
    origin: "workspace",
    depth: 0,
    parent: { to: "/", label: "工作空间" },
  };
}

export function createDirectMeta(): NavMeta {
  return { origin: null, depth: 0 };
}

export function pushNavMeta(meta: NavMeta | null, parent: NavParent): NavMeta {
  if (meta === null) {
    return { origin: null, depth: 1, parent };
  }
  return { origin: meta.origin, depth: meta.depth + 1, parent };
}

export function replaceNavMeta(meta: NavMeta | null): NavMeta {
  return meta ?? createDirectMeta();
}

export function workspaceReturnDelta(meta: NavMeta | null): number | null {
  if (meta === null || meta.origin !== "workspace") return null;
  return meta.depth + 1;
}

export function isOverlayState(state: unknown): boolean {
  return isPlainRecord(state) && state.__larnessOverlay === true;
}

export function withNavMeta(state: unknown, meta: NavMeta): LarnessHistoryState {
  const base: LarnessHistoryState = isPlainRecord(state) ? { ...state } : {};
  base.__larnessNav = meta;
  return base;
}

export function withOverlayMarker(state: unknown): LarnessHistoryState {
  const base: LarnessHistoryState = isPlainRecord(state) ? { ...state } : {};
  base.__larnessOverlay = true;
  return base;
}

export function withoutOverlayMarker(state: unknown): unknown {
  if (!isPlainRecord(state)) return state;
  const { __larnessOverlay: _discarded, ...rest } = state;
  return rest;
}
