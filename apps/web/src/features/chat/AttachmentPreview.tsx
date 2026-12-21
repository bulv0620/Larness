import { isSourceViewMime } from "@larness/shared";
import { Loader2, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { isInteractionScopeActive } from "@/lib/interactionScope";
import { attachmentUrl, fetchAttachmentArtifact, fetchAttachmentSource } from "@/lib/workspaceApi";
import { MarkdownText } from "./MarkdownText";

const FileEditor = lazy(() => import("@/features/files/FileEditor"));
const SOURCE_PREVIEW_CHARS = 60_000;

export interface PreviewTarget {
  id: string;
  filename: string;
  kind: "document" | "image";
  mime: string;
}

export function AttachmentPreview({
  sessionId,
  target,
  onClose,
}: {
  sessionId: string;
  target: PreviewTarget;
  onClose: () => void;
}) {
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [failedImageId, setFailedImageId] = useState<string | null>(null);
  const imageFailed = failedImageId === target.id;
  const sourceCapable = target.kind === "document" && isSourceViewMime(target.mime);
  // Tagged with the target id so switching attachments starts on the parsed view.
  const [viewState, setViewState] = useState<{ id: string; view: "text" | "source" }>({
    id: target.id,
    view: "text",
  });
  const view = viewState.id === target.id ? viewState.view : "text";
  const setView = (next: "text" | "source") => setViewState({ id: target.id, view: next });
  const [source, setSource] = useState<{
    content: string;
    lineStart: number;
    lineEnd: number;
    totalLines: number;
    truncated: boolean;
  } | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (target.kind !== "document" || view !== "text") return;
    let active = true;
    setMarkdown(null);
    setError(null);
    void fetchAttachmentArtifact(sessionId, target.id)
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
  }, [sessionId, target.id, target.kind, view]);

  useEffect(() => {
    if (!sourceCapable || view !== "source") return;
    let active = true;
    setSource(null);
    setSourceError(null);
    void fetchAttachmentSource(sessionId, target.id, { maxChars: SOURCE_PREVIEW_CHARS })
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
  }, [sessionId, target.id, sourceCapable, view]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (!isInteractionScopeActive(overlayRef.current)) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={`附件预览：${target.filename}`}
      className="fixed inset-0 z-[340] flex items-center justify-center bg-ds-scrim p-4"
    >
      <div className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-[18px] border border-ds-divider bg-ds-content font-ds text-ds-ink shadow-ds-float">
        <div className="flex items-center gap-2 border-b border-ds-divider px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ds-ink">
            {target.filename}
          </span>
          {sourceCapable ? (
            <div
              role="tablist"
              aria-label="预览视图"
              className="flex items-center gap-0.5 rounded-full bg-ds-secondary p-0.5"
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
                  className={`rounded-full px-2.5 py-1 text-[12px] ${view === value ? "bg-ds-content text-ds-ink shadow-ds-soft" : "text-ds-ink-2 hover:text-ds-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          {target.kind === "document" ? (
            <a
              href={attachmentUrl(sessionId, target.id)}
              download={target.filename}
              className="inline-flex min-h-8 items-center rounded-ds-control px-1.5 text-[12px] text-ds-brand hover:underline ds-focus-ring"
            >
              下载
            </a>
          ) : null}
          <button
            type="button"
            aria-label="关闭预览"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-ds-control text-ds-ink-2 hover:bg-ds-hover hover:text-ds-ink ds-focus-ring"
          >
            <X size={14} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {target.kind === "image" ? (
            imageFailed ? (
              <p role="status" className="text-[12px] text-ds-danger">
                无法加载原图，文件可能已被删除。
              </p>
            ) : (
              <img
                src={attachmentUrl(sessionId, target.id)}
                alt={target.filename}
                className="mx-auto max-h-[70vh] max-w-full object-contain"
                onError={() => setFailedImageId(target.id)}
              />
            )
          ) : view === "source" ? (
            <SourceView
              identity={target.id}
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
      </div>
    </div>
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
