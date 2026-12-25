import type { FileDocument } from "@larness/shared";
import { ChevronLeft, Loader2 } from "lucide-react";
import { lazy, Suspense, useContext } from "react";
import type { WindowTab } from "@/lib/windowTypes";
import { fileContents } from "@/mocks/fixtures";
import { FileHeaderSlotContext } from "./fileHeaderSlot";

const FileViewer = lazy(() => import("./FileViewer"));

function fallbackDocument(path: string): FileDocument {
  return {
    path,
    language: path.endsWith(".json") ? "json" : path.endsWith(".md") ? "markdown" : "typescript",
    content: `// ${path}\n// Mock 文件内容：S0 视觉 Demo 使用静态数据。\n\nexport const ready = true;\n`,
  };
}

export function DemoFileWindow({
  tab,
  mobile = false,
  onBack,
  onClose,
}: {
  tab: WindowTab;
  mobile?: boolean;
  onBack?: () => void;
  onClose?: () => void;
}) {
  const doc = fileContents[tab.resourceId] ?? fallbackDocument(tab.resourceId);
  const headerSlot = useContext(FileHeaderSlotContext);
  return (
    <div className="res321-file-window">
      {mobile ? (
        <>
          <div className="res321-file-head res321-file-head-mobile">
            {onBack ? (
              <button
                type="button"
                className="res321-back-inline res321-mobile-file-back"
                aria-label="返回文件"
                onClick={onBack}
              >
                <ChevronLeft size={18} aria-hidden="true" />
                <span>文件</span>
              </button>
            ) : null}
            <span className="res321-mobile-file-title" title={doc.path}>
              <strong className="res321-mobile-editor-name">{tab.title}</strong>
            </span>
            <div className="res321-mobile-file-actions">
              <span className="res321-mobile-readonly">只读预览</span>
            </div>
          </div>
          {doc.path !== tab.title ? (
            <div className="res321-file-mobile-path" title={doc.path}>
              {doc.path}
            </div>
          ) : null}
        </>
      ) : headerSlot ? null : (
        <div className="res321-file-head res321-file-head-compact">
          <span className="truncate">{doc.path}</span>
          <span className="res321-file-meta">{doc.language}</span>
          <span>·</span>
          <span>只读预览</span>
        </div>
      )}
      <div className="res321-file-body">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center gap-2 text-[12px] text-ds-ink-3">
              <Loader2 size={14} className="animate-spin" />
              正在加载编辑器…
            </div>
          }
        >
          <FileViewer doc={doc} />
        </Suspense>
      </div>
      <div className="res321-file-foot">
        {headerSlot ? <span className="res321-file-foot-path">{doc.path}</span> : null}
        {mobile ? (
          <span className="res321-file-foot-status">只读预览 · UTF-8</span>
        ) : (
          <>
            {headerSlot ? <span>只读预览</span> : null}
            <span className={headerSlot ? "res321-file-foot-status" : undefined}>Ln 1, Col 1</span>
            <span className={headerSlot ? undefined : "ml-auto"}>UTF-8</span>
            <span>{doc.language}</span>
          </>
        )}
        {mobile && onClose ? (
          <button type="button" className="res321-mobile-file-close" onClick={onClose}>
            关闭文件
          </button>
        ) : null}
      </div>
    </div>
  );
}
