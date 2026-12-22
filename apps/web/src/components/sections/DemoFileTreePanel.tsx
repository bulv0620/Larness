import { cn } from "@larness/ui";
import {
  ArrowUpFromLine,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
} from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useDeselectOnBlank } from "@/features/files/useDeselectOnBlank";
import { fileTree, projects as projectFixtures } from "@/mocks/fixtures";
import { useWindowStore } from "@/stores/windowStore";

function iconFor(path: string) {
  if (path.endsWith(".md")) return FileText;
  return FileCode2;
}

/** Same header the real tree uses, so the demo keeps the same rhythm. */
function DemoTreeHeader({
  projectId,
  onQuickOpen,
  onOpenTransfers,
  transferActive = 0,
}: {
  projectId: string | null;
  onQuickOpen?: () => void;
  onOpenTransfers?: () => void;
  transferActive?: number;
}) {
  const name = projectFixtures.find((project) => project.id === projectId)?.name ?? "";
  return (
    <div
      data-testid="file-tree-header"
      className="file-tree-toolbar sticky top-0 isolate z-10 -mt-1.5 -mx-1.5 mb-1 flex min-h-8 items-center px-1.5"
    >
      <span
        data-testid="file-tree-scope"
        title={name}
        className="res321-tree-scope min-w-0 flex-1 truncate pl-1.5"
      >
        {name}
      </span>
      <div className="flex shrink-0 items-center gap-0.5">
        {onOpenTransfers ? (
          <button
            type="button"
            aria-label={transferActive > 0 ? `文件传输，${transferActive} 项进行中` : "文件传输"}
            title="文件传输"
            className="res321-tree-tool res321-tree-transfer"
            onClick={onOpenTransfers}
          >
            <ArrowUpFromLine size={14} aria-hidden="true" />
            {transferActive > 0 ? (
              <span className="res321-tree-badge" aria-hidden="true">
                {transferActive}
              </span>
            ) : null}
          </button>
        ) : null}
        {onQuickOpen ? (
          <button
            type="button"
            aria-label="快速打开文件"
            title="快速打开文件"
            className="res321-tree-tool"
            onClick={onQuickOpen}
          >
            <FileText size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function DemoFileTreePanel({
  projectId,
  onQuickOpen,
  onOpenTransfers,
  transferActive = 0,
  onOpenFile,
}: {
  projectId: string | null;
  onQuickOpen?: () => void;
  onOpenTransfers?: () => void;
  transferActive?: number;
  onOpenFile?: (path: string) => void;
}) {
  const open = useWindowStore((state) => state.open);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const clearSelection = useCallback(() => setSelected(null), []);
  useDeselectOnBlank(panel, clearSelection);

  const toggleDirectory = (path: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const visible = fileTree.filter(
    (node) => ![...collapsed].some((directory) => node.path.startsWith(`${directory}/`)),
  );

  if (projectId !== "prj_larness") {
    return (
      <div ref={panel} className="res321-tree-wrap">
        <DemoTreeHeader
          projectId={projectId}
          onQuickOpen={onQuickOpen}
          onOpenTransfers={onOpenTransfers}
          transferActive={transferActive}
        />
        <p className="res321-tree-empty">当前项目暂无文件</p>
      </div>
    );
  }

  return (
    <div ref={panel} className="res321-tree-wrap">
      <DemoTreeHeader
        projectId={projectId}
        onQuickOpen={onQuickOpen}
        onOpenTransfers={onOpenTransfers}
        transferActive={transferActive}
      />
      <div>
        {visible.map((node) => {
          const Icon = node.type === "directory" ? Folder : iconFor(node.path);
          return (
            <button
              key={node.path}
              type="button"
              aria-current={selected === node.path ? true : undefined}
              onClick={() => {
                setSelected(node.path);
                if (node.type === "directory") toggleDirectory(node.path);
              }}
              onDoubleClick={() => {
                if (node.type !== "file") return;
                open({
                  kind: "files",
                  resourceId: node.path,
                  title: node.name,
                  projectId,
                  source: "project",
                });
                onOpenFile?.(node.path);
              }}
              className={cn(
                "res321-tree-row",
                selected === node.path && "is-selected",
                node.type === "directory" ? "is-directory" : "is-file",
              )}
              style={{ paddingLeft: 6 + node.depth * 12 }}
            >
              {node.type === "directory" ? (
                collapsed.has(node.path) ? (
                  <ChevronRight size={11} className="shrink-0 text-ink-3" />
                ) : (
                  <ChevronDown size={11} className="shrink-0 text-ink-3" />
                )
              ) : (
                <span className="w-[11px] shrink-0" />
              )}
              <Icon
                size={13}
                strokeWidth={1.75}
                className={cn(
                  "shrink-0",
                  node.type === "directory" ? "text-warning" : "text-ink-3",
                )}
              />
              <span className="truncate">{node.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
