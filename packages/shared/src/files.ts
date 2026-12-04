import { z } from "zod";

export const WorkspaceKindSchema = z.enum(["project", "default", "session"]);

export const MAX_EDITABLE_FILE_BYTES = 512 * 1024;
const resourceId = z.string().min(1).max(128);
export const FileScopeSchema = z.union([
  z.object({ workspace: z.literal("default") }).strict(),
  z.object({ projectId: resourceId }).strict(),
  z.object({ sessionId: resourceId }).strict(),
]);
export type FileScope = z.infer<typeof FileScopeSchema>;
export const FilePathSchema = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => {
    const normalized = value.replaceAll("\\", "/");
    return (
      !normalized.startsWith("/") &&
      !normalized.includes("\0") &&
      normalized.split("/").every((part) => part !== ".." && !part.includes(":"))
    );
  }, "Expected a relative path inside the authorized root")
  .transform((value) => value.replaceAll("\\", "/"));
export const FileVersionSchema = z.string().regex(/^[a-f0-9]{64}$/);

/** Binary transfer limits. Editing keeps its own 512 KiB UTF-8 ceiling. */
export const MAX_UPLOAD_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_DOWNLOAD_FILE_BYTES = 64 * 1024 * 1024;
/** Text bodies at or below this size are scanned for saved credentials. */
export const MAX_CREDENTIAL_SCAN_BYTES = 1024 * 1024;

/**
 * Raw byte transfers take the same scope + relative path shape as reads, but
 * never negotiate an editor version in the query: overwrites carry it in
 * `If-Match` so a plain download URL stays idempotent.
 */
export const FileRawQuerySchema = z.union([
  z.object({ workspace: z.literal("default"), path: FilePathSchema }).strict(),
  z.object({ projectId: resourceId, path: FilePathSchema }).strict(),
  z.object({ sessionId: resourceId, path: FilePathSchema }).strict(),
]);
export const FileUploadResultSchema = z.object({
  path: FilePathSchema,
  realPath: z.string(),
  version: FileVersionSchema,
  size: z.number().int().nonnegative(),
  created: z.boolean(),
  previousVersion: FileVersionSchema.optional(),
});
export type FileUploadResult = z.infer<typeof FileUploadResultSchema>;

export const FileSaveSchema = z
  .object({
    scope: FileScopeSchema,
    path: FilePathSchema,
    content: z.string().max(1024 * 1024),
    expectedVersion: FileVersionSchema,
  })
  .strict();
export const FileReadQuerySchema = z.union([
  z
    .object({
      workspace: z.literal("default"),
      path: FilePathSchema,
      version: FileVersionSchema.optional(),
    })
    .strict(),
  z
    .object({ projectId: resourceId, path: FilePathSchema, version: FileVersionSchema.optional() })
    .strict(),
  z
    .object({ sessionId: resourceId, path: FilePathSchema, version: FileVersionSchema.optional() })
    .strict(),
]);
export const FileListQuerySchema = z
  .object({
    path: FilePathSchema.default("."),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    cursor: z.string().min(1).max(2048).optional(),
    /**
     * Web 文件树的「显示忽略项」开关。只影响目录枚举；Agent 工具与快速打开
     * 始终使用默认忽略（specs/140）。
     */
    showIgnored: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
  })
  .strict();
export const FileReadResultSchema = z.object({
  path: z.string(),
  realPath: z.string(),
  content: z.string(),
  version: FileVersionSchema,
  size: z.number().int().nonnegative(),
  encoding: z.literal("utf-8"),
});
export const FileSaveResultSchema = FileReadResultSchema.omit({
  content: true,
  encoding: true,
}).extend({ previousVersion: FileVersionSchema });
export type FileSaveResult = z.infer<typeof FileSaveResultSchema>;
export type FileReadResult = z.infer<typeof FileReadResultSchema>;
export const FileEntrySchema = z.object({
  path: z.string(),
  name: z.string(),
  type: z.enum(["file", "directory"]),
  size: z.number().int().nonnegative().optional(),
  entryVersion: FileVersionSchema.optional(),
});
export const FileListResultSchema = z.object({
  items: z.array(FileEntrySchema),
  nextCursor: z.string().nullable(),
  revision: FileVersionSchema,
});
export type FileListResult = z.infer<typeof FileListResultSchema>;

export const FileResultTargetSchema = z
  .object({
    kind: z.literal("file"),
    scope: FileScopeSchema,
    path: FilePathSchema,
    version: FileVersionSchema.optional(),
  })
  .strict();
export type FileResultTarget = z.infer<typeof FileResultTargetSchema>;

export const FileSearchQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(128),
  })
  .strict();
export const FileSearchResultSchema = z.object({
  items: z.array(FileEntrySchema.pick({ path: true, name: true })).max(60),
  partial: z.boolean(),
});
export type FileSearchResult = z.infer<typeof FileSearchResultSchema>;

const fileActionTarget = { scope: FileScopeSchema, path: FilePathSchema };
export const FileActionSchema = z.discriminatedUnion("action", [
  z.object({ ...fileActionTarget, action: z.literal("createFile") }).strict(),
  z.object({ ...fileActionTarget, action: z.literal("createDirectory") }).strict(),
  z
    .object({
      ...fileActionTarget,
      action: z.enum(["deleteFile", "deleteDirectory"]),
      confirmed: z.literal(true),
      expectedVersion: FileVersionSchema,
    })
    .strict(),
  z
    .object({
      ...fileActionTarget,
      action: z.enum(["move", "moveDirectory"]),
      destination: FilePathSchema,
      expectedVersion: FileVersionSchema,
    })
    .strict(),
]);
export type FileAction = z.infer<typeof FileActionSchema>;
export const FileActionResultSchema = z.object({
  path: FilePathSchema,
  realPath: z.string(),
  previousPath: FilePathSchema.optional(),
  previousRealPath: z.string().optional(),
});
export type FileActionResult = z.infer<typeof FileActionResultSchema>;
