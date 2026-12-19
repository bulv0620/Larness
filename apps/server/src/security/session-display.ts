const CONTROL_OR_FORMAT = /[\p{Cc}\p{Cf}]/gu;

/** Removes control/format characters from user-agent derived display metadata. */
export function sanitizeDisplayText(value: string, maxLength = 160): string {
  return Array.from(value.replace(CONTROL_OR_FORMAT, "")).slice(0, maxLength).join("").trim();
}

function browserSummary(userAgent: string): string | null {
  const patterns: Array<[RegExp, string]> = [
    [/Edg(?:e|A|iOS)?\/(\d+)/, "Edge"],
    [/OPR\/(\d+)/, "Opera"],
    [/(?:Chrome|CriOS)\/(\d+)/, "Chrome"],
    [/(?:Firefox|FxiOS)\/(\d+)/, "Firefox"],
    [/Version\/(\d+)[^ ]*.*Safari\//, "Safari"],
  ];
  for (const [pattern, name] of patterns) {
    const match = pattern.exec(userAgent);
    if (match?.[1] !== undefined) return `${name} ${match[1]}`;
  }
  return null;
}

function systemSummary(userAgent: string): string | null {
  const iphone = /(?:iPhone|iPad|iPod)/.test(userAgent);
  if (iphone) return "iOS";
  const android = /Android\s+([\d._]+)/.exec(userAgent);
  if (android?.[1] !== undefined) return `Android ${android[1].replace(/_/g, ".")}`;
  if (/Android/.test(userAgent)) return "Android";
  if (/CrOS/.test(userAgent)) return "ChromeOS";
  if (/Macintosh|Mac OS X/.test(userAgent)) return "macOS";
  if (/Windows NT/.test(userAgent)) return "Windows 10/11";
  if (/Linux/.test(userAgent)) return "Linux";
  return null;
}

export interface UserAgentSummary {
  browser: string | null;
  system: string | null;
}

export function summarizeUserAgent(userAgent: string | null | undefined): UserAgentSummary {
  if (userAgent === null || userAgent === undefined) {
    return { browser: null, system: null };
  }
  const cleaned = sanitizeDisplayText(userAgent);
  if (cleaned.length === 0) return { browser: null, system: null };
  return { browser: browserSummary(cleaned), system: systemSummary(cleaned) };
}
