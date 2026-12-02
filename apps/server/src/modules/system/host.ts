import { arch as osArch, hostname as osHostname } from "node:os";

/** Platforms the Web client can label. `other` keeps the UI to a single line. */
export type ServerPlatform = "macos" | "windows" | "linux" | "other";

export interface ServerHostInfo {
  hostname: string;
  platform: ServerPlatform;
  arch: string;
}

export interface ServerHostInfoDeps {
  hostname?: () => string;
  platform?: NodeJS.Platform;
  arch?: () => string;
}

const HOSTNAME_MAX_LENGTH = 64;
const FALLBACK_HOSTNAME = "Larness";
const FALLBACK_ARCH = "unknown";

/** Strips control characters, collapses whitespace and caps the label at 64 characters. */
export function normalizeHostname(raw: string): string {
  const cleaned = Array.from(raw.replace(/[\t\n\r\v\f]/g, " "))
    // Control characters never belong in a label the sidebar renders, so drop
    // them instead of letting them reach the DOM.
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 0x20 && code !== 0x7f;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const capped = cleaned.slice(0, HOSTNAME_MAX_LENGTH).trim();
  return capped.length === 0 ? FALLBACK_HOSTNAME : capped;
}

function toServerPlatform(platform: NodeJS.Platform): ServerPlatform {
  switch (platform) {
    case "darwin":
      return "macos";
    case "win32":
      return "windows";
    case "linux":
      return "linux";
    default:
      return "other";
  }
}

function readHostname(read: () => string): string {
  try {
    return normalizeHostname(read());
  } catch {
    // A hostname we cannot read is a label problem, never a request failure.
    return FALLBACK_HOSTNAME;
  }
}

/** Identity of the machine running the Server, never the browser host. */
export function serverHostInfo(deps: ServerHostInfoDeps = {}): ServerHostInfo {
  const arch = (deps.arch?.() ?? osArch()).trim();

  return {
    hostname: readHostname(deps.hostname ?? osHostname),
    platform: toServerPlatform(deps.platform ?? process.platform),
    arch: arch.length === 0 ? FALLBACK_ARCH : arch,
  };
}
