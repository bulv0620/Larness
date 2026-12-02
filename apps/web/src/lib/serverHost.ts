import type { ServerHostData } from "./systemApi";

export const UNKNOWN_SERVER_HOST_LABEL = "Larness 主机";

const DISPLAY_NAME_MAX_LENGTH = 32;
const FALLBACK_INITIAL = "L";

const PLATFORM_LABELS: Record<Exclude<ServerHostData["platform"], "other">, string> = {
  macos: "macOS",
  windows: "Windows",
  linux: "Linux",
};

export interface ServerHostView {
  /** Prettified hostname, safe to render on one line. */
  name: string;
  /** Raw hostname for the tooltip; null when unavailable. */
  rawHostname: string | null;
  /** `macOS · arm64`; null when the platform has no label. */
  detail: string | null;
  /** Avatar letter derived from the raw hostname. */
  initial: string;
}

function displayName(raw: string): string {
  const base = raw
    .replace(/\.local$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (base.length === 0) return UNKNOWN_SERVER_HOST_LABEL;

  const characters = Array.from(base);
  return characters.length > DISPLAY_NAME_MAX_LENGTH
    ? `${characters.slice(0, DISPLAY_NAME_MAX_LENGTH - 1).join("")}…`
    : base;
}

function initialOf(raw: string): string {
  for (const character of raw) {
    if (/[\p{L}\p{N}]/u.test(character)) return character.toUpperCase();
  }

  return FALLBACK_INITIAL;
}

/** Pure view model for the sidebar identity block, never a source of truth. */
export function formatServerHost(host: ServerHostData | null): ServerHostView {
  if (host === null) {
    return {
      name: UNKNOWN_SERVER_HOST_LABEL,
      rawHostname: null,
      detail: null,
      initial: FALLBACK_INITIAL,
    };
  }

  const raw = host.hostname.trim();
  const platform = host.platform === "other" ? null : PLATFORM_LABELS[host.platform];
  const arch = host.arch.trim();

  return {
    name: displayName(raw),
    rawHostname: raw.length === 0 ? null : raw,
    detail: platform === null ? null : arch.length === 0 ? platform : `${platform} · ${arch}`,
    initial: initialOf(raw),
  };
}
