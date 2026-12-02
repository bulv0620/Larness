import { FilePathSchema } from "@larness/shared";
import { ApiError } from "@/lib/api";

/** Schemes, protocol-relative hosts, absolute paths, home paths and anchors. */
const NOT_A_FILE_LINK = /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|~|#)/i;
const LINE_SUFFIX = /:\d+(?:-\d+)?$/;

/**
 * Turns a Markdown href into a workspace-relative path, or `null` when the
 * link should keep its normal browser behavior. Only the current workspace
 * root is eligible: absolute paths, other schemes and `..` escapes never
 * become file links, so the server keeps deciding what the user may read.
 */
export function parseFileHref(href: string): string | null {
  const raw = href.trim();
  if (!raw || NOT_A_FILE_LINK.test(raw)) return null;

  const withoutFragment = raw.split("#", 1)[0] ?? "";
  const withoutQuery = withoutFragment.split("?", 1)[0] ?? "";
  let decoded: string;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    return null;
  }
  if (!decoded || Array.from(decoded).some((character) => character.charCodeAt(0) < 32))
    return null;

  const withoutLine = decoded.replace(LINE_SUFFIX, "");
  if (!withoutLine || withoutLine.endsWith("/")) return null;

  const parts = withoutLine
    .replaceAll("\\", "/")
    .split("/")
    .filter((part) => part !== ".");
  if (!parts.length || parts.some((part) => part === "")) return null;

  const parsed = FilePathSchema.safeParse(parts.join("/"));
  return parsed.success ? parsed.data : null;
}

/** User-facing copy for a link that could not be opened; never echoes the server text. */
export function fileLinkError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "NOT_FOUND" || error.code === "RESOURCE_UNAVAILABLE")
      return "链接的文件不存在或已被移动。";
    if (error.code === "FORBIDDEN" || error.code === "PATH_OUTSIDE_PROJECT")
      return "该文件不在当前工作区可访问范围内。";
    if (error.code === "FILE_NOT_EDITABLE") return "该文件不是可直接打开的 UTF-8 文本。";
    if (error.code === "PAYLOAD_TOO_LARGE") return "文件过大，无法在窗口中打开。";
    if (error.code === "UNAUTHENTICATED") return "登录已过期，请重新登录。";
  }
  return "无法打开链接的文件，请稍后重试。";
}
