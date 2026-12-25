import { cn } from "@larness/ui";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { FileTypeIcon } from "@/features/files/FileTypeIcon";
import { chipClass } from "./chip";

export interface AttachmentCardData {
  id?: string;
  filename: string;
  kind: "document" | "image";
  status: "pending" | "ready" | "failed" | "uploading";
  method?: "none" | "native" | "text-layer" | "ocr" | "vision";
  pageCount?: number | null;
  warningCount?: number;
  errorCode?: string | null;
}

const methodLabel: Record<string, string> = {
  none: "原图",
  native: "文本",
  "text-layer": "文本层",
  ocr: "OCR",
  vision: "视觉转写",
};

const errorLabel: Record<string, string> = {
  ATTACHMENT_TOO_LARGE: "文件过大",
  ATTACHMENT_UNSUPPORTED: "格式不支持",
  ATTACHMENT_LIMIT: "附件已满",
  ATTACHMENT_PARSE_FAILED: "无法解析",
  ATTACHMENT_PARSE_TIMEOUT: "解析超时",
  ATTACHMENT_ENCRYPTED: "文件已加密",
  ATTACHMENT_PDF_NO_TEXT: "PDF 无可提取文本",
  ATTACHMENT_VISION_UNAVAILABLE: "当前模型不支持图片",
  ATTACHMENT_NOT_READY: "仍在解析",
  ATTACHMENT_STORAGE_FAILED: "存储不可用",
};

/** Secondary facts live in the tooltip so a tag stays one line. */
export function attachmentDetail(item: AttachmentCardData): string {
  return [
    item.status === "uploading" || item.status === "pending" ? "解析中" : null,
    item.status === "failed"
      ? item.errorCode
        ? (errorLabel[item.errorCode] ?? "解析失败")
        : "解析失败"
      : null,
    item.pageCount ? `${item.pageCount} 页` : null,
    item.method && item.method !== "none" ? methodLabel[item.method] : null,
    item.warningCount ? `${item.warningCount} 条警告` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** One tag: a status icon plus the truncated file name. Width follows the name
 *  (capped), and the icon comes from the same Material set the file tree uses,
 *  so a file looks identical wherever it is listed. */
export function AttachmentCard({
  item,
  disabled = false,
  onRemove,
  onOpen,
  unavailableHint,
}: {
  item: AttachmentCardData;
  disabled?: boolean;
  onRemove?: () => void;
  onOpen?: () => void;
  unavailableHint?: string;
}) {
  const busy = item.status === "uploading" || item.status === "pending";
  const failed = item.status === "failed";
  const detail = attachmentDetail(item);

  return (
    <div
      className={cn(
        "ws321-attachment-chip",
        chipClass,
        "shrink-0 gap-1 pr-1.5 pl-2 text-left",
        failed
          ? "border-ds-danger-border bg-ds-danger-surface"
          : item.status === "ready" && onOpen
            ? "hover:border-ds-interactive hover:bg-ds-hover"
            : null,
      )}
      title={detail.length > 0 ? `${item.filename} · ${detail}` : item.filename}
      data-testid="attachment-chip"
    >
      {busy ? (
        <Loader2
          size={16}
          aria-hidden="true"
          className="shrink-0 animate-spin text-ds-ink-2 motion-reduce:animate-none"
        />
      ) : (
        <FileTypeIcon path={item.filename} size={16} />
      )}
      <button
        type="button"
        onClick={onOpen}
        disabled={item.status !== "ready" || onOpen === undefined}
        title={unavailableHint}
        className="min-w-0 max-w-[180px] truncate text-left text-[11px] text-ds-ink-2 enabled:hover:text-ds-ink disabled:cursor-default min-[900px]:text-[12px]"
      >
        {item.filename}
        {unavailableHint ? <span className="sr-only">（{unavailableHint}）</span> : null}
      </button>
      {failed ? (
        <AlertTriangle
          size={16}
          aria-hidden="true"
          className={cn("shrink-0 text-ds-danger", onRemove ? null : "mr-0.5")}
        />
      ) : null}
      {detail.length > 0 ? <span className="sr-only">{detail}</span> : null}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label={`移除 ${item.filename}`}
          className="shrink-0 rounded-full p-0.5 text-ds-ink-2 hover:bg-ds-hover hover:text-ds-ink disabled:opacity-40"
        >
          <X size={16} />
        </button>
      ) : null}
    </div>
  );
}
