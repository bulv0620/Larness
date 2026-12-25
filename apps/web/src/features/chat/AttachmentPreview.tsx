import {
  attachmentBasename,
  attachmentExtensionOf,
  isSourceViewMime,
  TEXT_ATTACHMENT_EXTENSIONS,
  TEXT_ATTACHMENT_FILENAMES,
} from "@larness/shared";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@larness/ui";
import { Loader2, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { attachmentUrl, fetchAttachmentArtifact, fetchAttachmentSource } from "@/lib/workspaceApi";
import { useOverlayHistory } from "@/navigation/useOverlayHistory";
import { MarkdownText } from "./MarkdownText";

const FileEditor = lazy(() => import("@/features/files/FileEditor"));
const SOURCE_PREVIEW_CHARS = 60_000;
const TEXT_EXTENSIONS = new Set<string>(TEXT_ATTACHMENT_EXTENSIONS);
const TEXT_FILENAMES = new Set<string>(TEXT_ATTACHMENT_FILENAMES);

/** Local drafts can be previewed only for formats whose bytes are safe to read in-browser. */
export function localAttachmentPreviewKind(file: {
  name: string;
  type: string;
}): "document" | "image" | null {
  if (file.type.startsWith("image/")) return "image";
  const extension = attachmentExtensionOf(file.name);
  const basename = attachmentBasename(file.name);
  if (
    TEXT_EXTENSIONS.has(extension) ||
    TEXT_FILENAMES.has(basename) ||
    file.type.startsWith("text/") ||
    /(?:json|xml|javascript|yaml|x-sh)/.test(file.type)
  ) {
    return "document";
  }
  return null;
}

export type PreviewTarget =
  | {
      id: string;
      filename: string;
      kind: "document" | "image";
      mime: string;
      localFile?: undefined;
    }
  | {
      id?: undefined;
      filename: string;
      kind: "document" | "image";
      mime: string;
      localFile: File;
    };

export function AttachmentPreview({
  sessionId,
  target,
  onClose,
  restoreFocusTo,
}: {
  sessionId: string;
  target: PreviewTarget;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
}) {
  const localFile = target.localFile;
  const serverId = target.id;
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [localText, setLocalText] = useState<{ text: string; truncated: boolean } | null>(null);
  const [localImageUrl, setLocalImageUrl] = useState<string | null>(null);
  const [failedImageId, setFailedImageId] = useState<string | null>(null);
  const imageKey = target.id ?? target.filename;
  const imageFailed = failedImageId === imageKey;
  const localImageFailed = localFile !== undefined && (imageFailed || localImageUrl === null);
  const sourceCapable =
    target.kind === "document" && isSourceViewMime(target.mime) && localFile === undefined;
  // Tagged with the target id so switching attachments starts on the parsed view.
  const [viewState, setViewState] = useState<{ id: string; view: "text" | "source" }>({
    id: imageKey,
    view: "text",
  });
  const view = viewState.id === imageKey ? viewState.view : "text";
  const setView = (next: "text" | "source") => setViewState({ id: imageKey, view: next });
  const [source, setSource] = useState<{
    content: string;
    lineStart: number;
    lineEnd: number;
    totalLines: number;
    truncated: boolean;
  } | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const dismiss = useOverlayHistory(true, onClose);

  useEffect(() => {
    previousFocusRef.current =
      restoreFocusTo ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const targets = Array.from(
      new Set(
        [
          document.getElementById("root"),
          document.querySelector<HTMLElement>('[data-testid="workspace-home"]'),
        ].filter((element): element is HTMLElement => element !== null),
      ),
    );
    const previous = targets.map((element) => ({
      element,
      inert: element.hasAttribute("inert"),
      ariaHidden: element.getAttribute("aria-hidden"),
    }));
    for (const element of targets) {
      element.setAttribute("inert", "");
      element.setAttribute("aria-hidden", "true");
    }
    return () => {
      for (const entry of previous) {
        if (entry.inert) entry.element.setAttribute("inert", "");
        else entry.element.removeAttribute("inert");
        if (entry.ariaHidden === null) entry.element.removeAttribute("aria-hidden");
        else entry.element.setAttribute("aria-hidden", entry.ariaHidden);
      }
      const focusTarget = previousFocusRef.current;
      if (focusTarget?.isConnected) focusTarget.focus({ preventScroll: true });
    };
  }, [restoreFocusTo]);

  useEffect(() => {
    if (
      target.kind !== "document" ||
      view !== "text" ||
      localFile !== undefined ||
      serverId === undefined
    )
      return;
    let active = true;
    setMarkdown(null);
    setError(null);
    void fetchAttachmentArtifact(sessionId, serverId)
      .then((result) => {
        if (!active) return;
        setMarkdown(result.markdown);
        setTruncated(result.truncated);
      })
      .catch(() => {
        if (active) setError("无法读取解析结果。");
      });
    return () => {
      active = false;
    };
  }, [sessionId, serverId, target.kind, view, localFile]);

  useEffect(() => {
    if (!sourceCapable || view !== "source" || serverId === undefined) return;
    let active = true;
    setSource(null);
    setSourceError(null);
    void fetchAttachmentSource(sessionId, serverId, { maxChars: SOURCE_PREVIEW_CHARS })
      .then((result) => {
        if (!active) return;
        setSource({
          content: result.content,
          lineStart: result.lineStart,
          lineEnd: result.lineEnd,
          totalLines: result.totalLines,
          truncated: result.truncated,
        });
      })
      .catch(() => {
        if (active) setSourceError("无法读取原始文件。");
      });
    return () => {
      active = false;
    };
  }, [sessionId, serverId, sourceCapable, view]);

  // Local draft text is read straight from the in-memory File; nothing is
  // uploaded, persisted or sent to the server before the user submits.
  useEffect(() => {
    if (localFile === undefined || target.kind !== "document") {
      setLocalText(null);
      setError(null);
      return;
    }
    let active = true;
    setLocalText(null);
    setError(null);
    const maxBytes = SOURCE_PREVIEW_CHARS * 4;
    void localFile
      .slice(0, maxBytes)
      .text()
      .then((content) => {
        if (!active) return;
        const truncated = content.length > SOURCE_PREVIEW_CHARS || localFile.size > maxBytes;
        setLocalText({ text: content.slice(0, SOURCE_PREVIEW_CHARS), truncated });
      })
      .catch(() => {
        if (active) setError("无法读取本地文件。");
      });
    return () => {
      active = false;
    };
  }, [localFile, target.kind]);

  // Object URLs for local image drafts are revoked on close, target change or
  // workspace unmount so previews never leak file handles/blobs.
  useEffect(() => {
    if (localFile === undefined || target.kind !== "image") {
      setLocalImageUrl(null);
      return;
    }
    if (typeof URL.createObjectURL !== "function") {
      setFailedImageId(target.filename);
      return;
    }
    const url = URL.createObjectURL(localFile);
    setFailedImageId(null);
    setLocalImageUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setLocalImageUrl(null);
    };
  }, [localFile, target.kind, target.filename]);

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
    >
      <DialogContent
        appearance="v321"
        aria-modal="true"
        aria-label={`附件预览：${target.filename}`}
        overlayClassName="z-[340] bg-ds-scrim backdrop-blur-[2px]"
        className="pointer-events-auto z-[341] flex max-h-[86vh] w-[min(896px,calc(100vw-32px))] flex-col overflow-hidden rounded-[18px] border border-ds-divider bg-ds-content p-0 font-ds text-ds-ink shadow-ds-float outline-none"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          closeRef.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
      >
        <DialogTitle className="sr-only">附件预览：{target.filename}</DialogTitle>
        <DialogDescription className="sr-only">查看附件内容</DialogDescription>
        <div className="flex items-center gap-2 border-b border-ds-divider px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ds-ink">
            {target.filename}
          </span>
          {sourceCapable ? (
            <div
              role="tablist"
              aria-label="预览视图"
              className="ws321-preview-tabs flex items-center gap-0.5 rounded-full bg-ds-secondary p-0.5"
            >
              {(
                [
                  ["text", "解析视图"],
                  ["source", "原文"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={view === value}
                  onClick={() => setView(value)}
                  className={`ws321-preview-tab rounded-full px-2.5 py-1 text-[12px] ${view === value ? "bg-ds-content text-ds-ink shadow-ds-soft" : "text-ds-ink-2 hover:text-ds-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          {target.kind === "document" && serverId !== undefined ? (
            <a
              href={attachmentUrl(sessionId, serverId)}
              download={target.filename}
              className="ws321-preview-download inline-flex min-h-11 min-w-11 items-center justify-center rounded-ds-control px-1.5 text-[12px] text-ds-brand hover:underline ds-focus-ring"
            >
              下载
            </a>
          ) : null}
          <button
            ref={closeRef}
            type="button"
            aria-label="关闭预览"
            onClick={onClose}
            className="ws321-preview-close grid size-11 place-items-center rounded-ds-control text-ds-ink-2 hover:bg-ds-hover hover:text-ds-ink ds-focus-ring"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {target.kind === "image" ? (
            localFile !== undefined ? (
              localImageFailed ? (
                <p role="status" className="text-[12px] text-ds-danger">
                  无法读取本地图片。
                </p>
              ) : (
                <img
                  src={localImageUrl ?? undefined}
                  alt={target.filename}
                  className="mx-auto max-h-[70vh] max-w-full object-contain"
                  onError={() => setFailedImageId(imageKey)}
                />
              )
            ) : imageFailed ? (
              <p role="status" className="text-[12px] text-ds-danger">
                无法加载原图，文件可能已被删除。
              </p>
            ) : (
              <img
                src={attachmentUrl(sessionId, serverId ?? "")}
                alt={target.filename}
                className="mx-auto max-h-[70vh] max-w-full object-contain"
                onError={() => setFailedImageId(imageKey)}
              />
            )
          ) : localFile !== undefined ? (
            error !== null ? (
              <p role="status" className="text-[12px] text-ds-danger">
                {error}
              </p>
            ) : localText === null ? (
              <p role="status" className="flex items-center gap-2 text-[12px] text-ds-ink-2">
                <Loader2 size={13} className="animate-spin motion-reduce:animate-none" />{" "}
                读取本地文件…
              </p>
            ) : localText.text.length === 0 ? (
              <p role="status" className="text-[12px] text-ds-ink-2">
                该附件没有可预览的文本。
              </p>
            ) : (
              <>
                <pre
                  data-testid="local-preview-text"
                  className="whitespace-pre-wrap break-words font-mono text-[12px] leading-5 text-ds-ink"
                >
                  {localText.text}
                </pre>
                {localText.truncated ? (
                  <p className="mt-3 text-[12px] text-ds-ink-2">
                    预览已截断，完整内容将在发送后由 Agent 读取。
                  </p>
                ) : null}
              </>
            )
          ) : view === "source" && serverId !== undefined ? (
            <SourceView
              identity={serverId}
              filename={target.filename}
              source={source}
              error={sourceError}
            />
          ) : error !== null ? (
            <p role="status" className="text-[12px] text-ds-danger">
              {error}
            </p>
          ) : markdown === null ? (
            <p role="status" className="flex items-center gap-2 text-[12px] text-ds-ink-2">
              <Loader2 size={13} className="animate-spin motion-reduce:animate-none" />{" "}
              读取解析结果…
            </p>
          ) : markdown.length === 0 ? (
            <p role="status" className="text-[12px] text-ds-ink-2">
              该附件没有可预览的文本。
            </p>
          ) : (
            <>
              <MarkdownText text={markdown} fileLinks={false} />
              {truncated ? (
                <p className="mt-3 text-[12px] text-ds-ink-2">
                  预览已截断，完整内容可由 Agent 分页读取。
                </p>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SourceView({
  identity,
  filename,
  source,
  error,
}: {
  identity: string;
  filename: string;
  source: {
    content: string;
    lineStart: number;
    lineEnd: number;
    totalLines: number;
    truncated: boolean;
  } | null;
  error: string | null;
}) {
  if (error !== null) {
    return (
      <p role="status" className="text-[12px] text-ds-danger">
        {error}
      </p>
    );
  }
  if (source === null) {
    return (
      <p role="status" className="flex items-center gap-2 text-[12px] text-ds-ink-2">
        <Loader2 size={13} className="animate-spin motion-reduce:animate-none" /> 读取原始文件…
      </p>
    );
  }
  return (
    <div className="flex h-[68vh] flex-col gap-2">
      <div className="min-h-0 flex-1 overflow-hidden rounded-[10px] border border-ds-divider">
        <Suspense fallback={<p className="p-3 text-[12px] text-ink-3">加载编辑器…</p>}>
          <FileEditor
            identity={`attachment:${identity}`}
            path={filename}
            text={source.content}
            readOnly
            onChange={() => undefined}
          />
        </Suspense>
      </div>
      <p className="text-[12px] text-ds-ink-2">
        第 {source.lineStart}–{source.lineEnd} 行 · 共 {source.totalLines} 行
        {source.truncated ? " · 预览已截断，完整内容可由 Agent 分页读取" : ""}
      </p>
    </div>
  );
}
