import {
  type FileAction,
  FileActionResultSchema,
  FileListResultSchema,
  FileReadResultSchema,
  FileSaveResultSchema,
  type FileScope,
  FileSearchResultSchema,
  FileUploadResultSchema,
} from "@larness/shared";
import { ApiError, apiDownload, apiFetch, apiUpload, type TransferProgress } from "@/lib/api";
import { randomUuid } from "@/lib/browser";
export function scopeId(scope: FileScope) {
  return "projectId" in scope
    ? `project:${scope.projectId}`
    : "sessionId" in scope
      ? `session:${scope.sessionId}`
      : "workspace:default";
}
export function fileKey(scope: FileScope, path: string) {
  return ["files", scopeId(scope), "content", path] as const;
}
export async function readFile(scope: FileScope, path: string) {
  return FileReadResultSchema.parse(
    await apiFetch(`/api/files?${new URLSearchParams({ ...scope, path })}`),
  );
}
export async function writeFile(
  scope: FileScope,
  path: string,
  content: string,
  expectedVersion: string,
) {
  return FileSaveResultSchema.parse(
    await apiFetch("/api/files", {
      method: "PUT",
      csrf: true,
      headers: { "Idempotency-Key": randomUuid() },
      body: { scope, path, content, expectedVersion },
    }),
  );
}
function directoryUrl(scope: FileScope) {
  const [kind, id] = scopeId(scope).split(":");
  const resource = kind === "project" ? "projects" : kind === "session" ? "sessions" : "workspaces";
  return `/api/${resource}/${encodeURIComponent(id)}/files`;
}
export async function listDirectory(
  scope: FileScope,
  path: string,
  cursor?: string,
  showIgnored = false,
) {
  const params = new URLSearchParams({ path, ...(cursor ? { cursor } : {}) });
  if (showIgnored) params.set("showIgnored", "true");
  return FileListResultSchema.parse(await apiFetch(`${directoryUrl(scope)}?${params}`));
}
export async function searchFiles(scope: FileScope, q: string, signal: AbortSignal) {
  return FileSearchResultSchema.parse(
    await apiFetch(`${directoryUrl(scope)}/search?${new URLSearchParams({ q })}`, { signal }),
  );
}
export async function applyFileAction(input: FileAction, idempotencyKey: string) {
  return FileActionResultSchema.parse(
    await apiFetch("/api/files/actions", {
      method: "POST",
      csrf: true,
      headers: { "Idempotency-Key": idempotencyKey },
      body: input,
    }),
  );
}
function rawQuery(scope: FileScope, path: string) {
  return new URLSearchParams({ ...scope, path });
}
/** Original bytes: the editor protocol above stays UTF-8 only. */
export async function downloadFile(scope: FileScope, path: string, options: TransferProgress = {}) {
  return apiDownload(`/api/files/raw?${rawQuery(scope, path)}`, options);
}
export async function uploadFile(
  scope: FileScope,
  path: string,
  body: Blob,
  options: TransferProgress & { idempotencyKey: string; ifMatch?: string },
) {
  return FileUploadResultSchema.parse(
    await apiUpload(`/api/files/raw?${rawQuery(scope, path)}`, { ...options, body }),
  );
}
export function transferError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "PAYLOAD_TOO_LARGE")
      return "文件超过传输上限（上传 25 MiB / 下载 64 MiB）。";
    if (error.code === "RESOURCE_LOCKED") return "项目正在写入，请稍后重试。";
    if (error.code === "NOT_FOUND") return "目标目录不存在或已不可用。";
    if (error.code === "FILE_NOT_EDITABLE") return "文件包含受保护凭据，已拒绝传输。";
    if (error.code === "VALIDATION_ERROR") return "文件名或路径无效。";
    if (error.code === "PATH_OUTSIDE_PROJECT" || error.code === "FORBIDDEN")
      return "文件不在可访问范围内。";
    if (error.code === "UNAUTHENTICATED") return "登录已过期，请重新登录。";
  }
  return "传输失败，请稍后重试。";
}
export function fileError(error: unknown): string {
  if (error instanceof ApiError) {
    if (["FILE_NOT_EDITABLE", "PAYLOAD_TOO_LARGE"].includes(error.code))
      return "不支持编辑：仅支持 512 KiB 以内的普通 UTF-8 文本。";
    if (error.code === "CONFLICT") return "名称已存在或路径已变化，请核对后重试。";
    if (error.code === "VALIDATION_ERROR") return "请使用有效的文件名和工作区内路径。";
    if (error.code === "VERSION_CONFLICT") return "磁盘文件已变化，草稿已保留。";
    if (error.code === "RESOURCE_LOCKED") return "项目正在写入，请稍后重试；草稿已保留。";
    if (["NOT_FOUND", "FORBIDDEN", "PATH_OUTSIDE_PROJECT"].includes(error.code))
      return "文件不可用或已失去访问权限；本地草稿已保留。";
  }
  return "文件操作失败，请刷新后重试；本地草稿已保留。";
}
