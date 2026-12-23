import type { FileDocument } from "@larness/shared";
import { Loader2 } from "lucide-react";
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

export function DemoFileWindow({ tab }: { tab: WindowTab }) {
  const doc = fileContents[tab.resourceId] ?? fallbackDocument(tab.resourceId);
  const headerSlot = useContext(FileHeaderSlotContext);
  return (
    <div className="res321-file-window">
      {headerSlot ? null : (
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
            <div className="flex h-full items-center justify-center gap-2 text-[11px] text-ink-3">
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
        {headerSlot ? <span>只读预览</span> : null}
        <span className={headerSlot ? "res321-file-foot-status" : undefined}>Ln 1, Col 1</span>
        <span className={headerSlot ? undefined : "ml-auto"}>UTF-8</span>
        <span>TypeScript</span>
      </div>
    </div>
  );
}
