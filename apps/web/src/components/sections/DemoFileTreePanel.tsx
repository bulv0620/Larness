import { cn } from "@larness/ui";
import { ChevronDown, ChevronRight, FileCode2, FileText, Folder } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useDeselectOnBlank } from "@/features/files/useDeselectOnBlank";
import { fileTree, projects as projectFixtures } from "@/mocks/fixtures";
import { useWindowStore } from "@/stores/windowStore";

function iconFor(path: string) {
  if (path.endsWith(".md")) return FileText;
  return FileCode2;
}

/** Same header the real tree uses, so the demo keeps the same rhythm. */
function DemoTreeHeader({ projectId }: { projectId: string | null }) {
  const name = projectFixtures.find((project) => project.id === projectId)?.name ?? "";
  return (
    <div
      data-testid="file-tree-header"
      className="file-tree-toolbar sticky top-0 isolate z-10 -mt-1.5 -mx-1.5 mb-1 flex min-h-8 items-center px-1.5"
    >
      <span
        data-testid="file-tree-scope"
        title={name}
        className="min-w-0 flex-1 truncate pl-1.5 text-[10.5px] text-ink-3"
      >
        {name}
      </span>
    </div>
  );
}

export function DemoFileTreePanel({ projectId }: { projectId: string | null }) {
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
      <div ref={panel} className="p-1.5 text-[11px] text-ink-2">
        <DemoTreeHeader projectId={projectId} />
        <p className="px-2 py-3 text-[10.5px] text-ink-3">当前项目暂无文件</p>
      </div>
    );
  }

  return (
    <div ref={panel} className="p-1.5 text-[11px] text-ink-2">
      <DemoTreeHeader projectId={projectId} />
      <div className="space-y-px">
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
              }}
              className={cn(
                "flex h-[26px] w-full items-center gap-1.5 rounded-md px-1.5 text-left text-[11.5px] transition-colors",
                node.type === "directory"
                  ? "text-ink-2 hover:bg-black/[.035] dark:hover:bg-white/[.05]"
                  : "text-ink-2 hover:bg-accent-soft hover:text-ink",
                selected === node.path && "bg-accent-soft text-accent",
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
