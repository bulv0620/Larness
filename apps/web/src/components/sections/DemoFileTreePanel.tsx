import { cn, EmptyState } from "@larness/ui";
import {
  ArrowUpFromLine,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
} from "lucide-react";
import { type ReactNode, useCallback, useRef, useState } from "react";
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
  mobile = false,
  openFiles,
}: {
  projectId: string | null;
  onQuickOpen?: () => void;
  onOpenTransfers?: () => void;
  transferActive?: number;
  onOpenFile?: (path: string) => void;
  mobile?: boolean;
  openFiles?: ReactNode;
}) {
  const open = useWindowStore((state) => state.open);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const clearSelection = useCallback(() => setSelected(null), []);
  useDeselectOnBlank(panel, clearSelection);
  const name = projectFixtures.find((project) => project.id === projectId)?.name ?? "";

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

  const crumbs = selected ? selected.split("/") : [];

  const mobileHeader = mobile ? (
    <div className="res321-tree-head">
      <nav className="res321-m-crumbs" aria-label="当前路径" title={selected ?? name}>
        <span className={cn("res321-m-crumb", crumbs.length === 0 && "is-current")}>{name}</span>
        {crumbs.map((segment, index) => (
          <span key={`${index}-${segment}`} className="res321-m-crumb-group">
            <span className="res321-m-crumb-sep" aria-hidden="true">
              /
            </span>
            <span className={cn("res321-m-crumb", index === crumbs.length - 1 && "is-current")}>
              {segment}
            </span>
          </span>
        ))}
      </nav>
      <div
        role="toolbar"
        aria-label="文件操作"
        data-testid="file-tree-header"
        className="res321-m-tool-row"
      >
        {onQuickOpen ? (
          <button
            type="button"
            aria-label="快速打开文件"
            title="快速打开文件"
            className="res321-m-tool"
            onClick={onQuickOpen}
          >
            <FileText size={18} aria-hidden="true" />
          </button>
        ) : null}
        {onOpenTransfers ? (
          <button
            type="button"
            aria-label={transferActive > 0 ? `文件传输，${transferActive} 项进行中` : "文件传输"}
            title="文件传输"
            className="res321-m-tool res321-m-transfer"
            onClick={onOpenTransfers}
          >
            <ArrowUpFromLine size={18} aria-hidden="true" />
            {transferActive > 0 ? (
              <span className="res321-m-badge" aria-hidden="true">
                {transferActive}
              </span>
            ) : null}
          </button>
        ) : null}
      </div>
    </div>
  ) : (
    <DemoTreeHeader
      projectId={projectId}
      onQuickOpen={onQuickOpen}
      onOpenTransfers={onOpenTransfers}
      transferActive={transferActive}
    />
  );

  if (projectId !== "prj_larness") {
    return (
      <div ref={panel} className="res321-tree-wrap">
        {mobileHeader}
        {mobile ? openFiles : null}
        <EmptyState
          size="compact"
          icon={<FolderOpen />}
          title="当前项目暂无文件"
          className="min-h-[200px] py-6"
        />
      </div>
    );
  }

  return (
    <div ref={panel} className="res321-tree-wrap">
      {mobileHeader}
      {mobile ? openFiles : null}
      <fieldset
        aria-label="文件树"
        className={cn("min-w-0", mobile && "res321-tree-list")}
        style={{ border: "0", margin: "0" }}
      >
        {visible.map((node) => {
          const Icon = node.type === "directory" ? Folder : iconFor(node.path);
          return (
            <div key={node.path} className={cn(mobile && "res321-mobile-row-wrap")}>
              <button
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
                style={{ paddingLeft: mobile ? 2 + node.depth * 14 : 6 + node.depth * 12 }}
              >
                {mobile ? (
                  <>
                    <span className="res321-mobile-row-icon">
                      <Icon size={20} strokeWidth={1.75} />
                    </span>
                    <span className="res321-mobile-file-main">
                      <span className="res321-mobile-file-name">
                        <span className="min-w-0 truncate">{node.name}</span>
                      </span>
                      {node.type === "directory" ? (
                        <span className="res321-mobile-file-meta">文件夹</span>
                      ) : null}
                    </span>
                    {node.type === "directory" && !collapsed.has(node.path) ? (
                      <ChevronDown
                        size={16}
                        className="res321-mobile-row-chevron"
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronRight
                        size={16}
                        className="res321-mobile-row-chevron"
                        aria-hidden="true"
                      />
                    )}
                  </>
                ) : node.type === "directory" ? (
                  <>
                    {collapsed.has(node.path) ? (
                      <ChevronRight size={11} className="shrink-0 text-ink-3" />
                    ) : (
                      <ChevronDown size={11} className="shrink-0 text-ink-3" />
                    )}
                    <Icon size={13} strokeWidth={1.75} className={cn("shrink-0", "text-warning")} />
                    <span className="truncate">{node.name}</span>
                  </>
                ) : (
                  <>
                    <span className="w-[11px] shrink-0" />
                    <Icon size={13} strokeWidth={1.75} className="shrink-0 text-ink-3" />
                    <span className="truncate">{node.name}</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </fieldset>
      {mobile ? (
        <p className="res321-mobile-files-note">
          点击文件夹展开目录；双击文件打开后可查看或编辑。草稿与未保存状态仅在当前页面会话内保留。
        </p>
      ) : null}
    </div>
  );
}
