import type { ApiAttachment } from "@/lib/workspaceApi";
import { AttachmentCard } from "./AttachmentCard";
import { localAttachmentPreviewKind } from "./AttachmentPreview";

export interface DraftAttachmentItem {
  key: string;
  file: File;
  status: "uploading" | "pending" | "ready" | "failed";
  attachment?: ApiAttachment;
  errorCode?: string | null;
}

export function AttachmentTray({
  items,
  disabled = false,
  retryDisabledReason,
  onRemove,
  onRetry,
  onPreview,
}: {
  items: DraftAttachmentItem[];
  disabled?: boolean;
  retryDisabledReason?: string | null;
  onRemove: (key: string) => void;
  onRetry?: (key: string) => void;
  onPreview?: (item: DraftAttachmentItem) => void;
}) {
  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5" data-testid="attachment-tray">
      {items.map((item) => {
        const previewKind =
          item.status === "ready" && item.attachment === undefined && onPreview !== undefined
            ? localAttachmentPreviewKind(item.file)
            : null;
        const canOpen =
          item.status === "ready" &&
          onPreview !== undefined &&
          (item.attachment !== undefined || previewKind !== null);
        const unavailableHint =
          item.status === "ready" &&
          onPreview !== undefined &&
          item.attachment === undefined &&
          previewKind === null
            ? "发送后可预览解析结果"
            : undefined;
        return (
          <div key={item.key} className="flex items-center gap-1.5">
            <AttachmentCard
              item={{
                id: item.attachment?.id,
                filename: item.file.name,
                kind:
                  item.attachment?.kind ??
                  (item.file.type.startsWith("image/") ? "image" : "document"),
                status: item.status,
                method: item.attachment?.method,
                pageCount: item.attachment?.pageCount,
                warningCount: item.attachment?.warnings.length,
                errorCode: item.errorCode ?? item.attachment?.errorCode,
              }}
              disabled={disabled}
              onRemove={() => onRemove(item.key)}
              onOpen={canOpen ? () => onPreview?.(item) : undefined}
              unavailableHint={unavailableHint}
            />
            {item.status === "failed" && onRetry ? (
              <button
                type="button"
                disabled={disabled}
                title={disabled ? (retryDisabledReason ?? undefined) : undefined}
                onClick={() => onRetry(item.key)}
                className="inline-flex min-h-8 items-center rounded-ds-control px-1.5 text-ds-brand text-[12px] enabled:hover:underline disabled:cursor-not-allowed disabled:opacity-45 ds-focus-ring max-[899px]:min-h-11"
              >
                重试
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
