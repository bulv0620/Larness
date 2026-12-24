import type { FileAction, FileScope, GatewaySnapshot } from "@larness/shared";
import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorMessage,
} from "@larness/ui";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  ArrowUpFromLine,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  FilePlus2,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Funnel,
  FunnelX,
  MoreHorizontal,
  Search,
} from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { openFile, relocateOpenDirectory, relocateOpenFile } from "@/features/files/actions";
import {
  applyFileAction,
  fileError,
  fileKey,
  listDirectory,
  readFile,
  scopeId,
} from "@/features/files/api";
import { useFileDraftStore } from "@/features/files/drafts";
import {
  DeleteFileDialog,
  FileNameInput,
  FileRowActions,
  MoveFileDialog,
} from "@/features/files/FileTreeActions";
import { FileTypeIcon } from "@/features/files/FileTypeIcon";
import { shortenPath } from "@/features/files/pathLabel";
import { useDeselectOnBlank } from "@/features/files/useDeselectOnBlank";
import { type DragPhase, useFileDragMove } from "@/features/files/useFileDragMove";
import { useFileDrop, useFilePaste } from "@/features/files/useFileDrop";
import { useFileWatch } from "@/features/files/useFileWatch";
import { useTransferStore } from "@/features/transfers/store";
import { uploadDirectory } from "@/features/transfers/targets";
import { ApiError } from "@/lib/api";
import { copyText, randomUuid } from "@/lib/browser";
import { USE_MOCKS } from "@/lib/env";
import { queryClient, useSnapshot } from "@/lib/queries";
import { activeWorkspaceScope, unassignedWorkspaceLabel } from "@/lib/workspaceScope";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore } from "@/stores/windowStore";
import { DemoFileTreePanel } from "./DemoFileTreePanel";

const root = ["."];
type Edit =
  | {
      action: "createFile" | "createDirectory" | "rename" | "move";
      path: string;
      directoryVersion?: string;
    }
  | { action: "deleteFile" | "deleteDirectory"; path: string; expectedVersion: string };
const parentPath = (path: string) => path.split("/").slice(0, -1).join("/") || ".";
const childPath = (parent: string, name: string) => (parent === "." ? name : `${parent}/${name}`);

export function FileTreePanel({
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
  const sessionId = useNavigationStore((state) => state.sessionId);
  const { data } = useSnapshot();
  if (USE_MOCKS)
    return (
      <DemoFileTreePanel
        projectId={projectId}
        onQuickOpen={onQuickOpen}
        onOpenTransfers={onOpenTransfers}
        transferActive={transferActive}
        onOpenFile={onOpenFile}
        mobile={mobile}
        openFiles={openFiles}
      />
    );
  const scope = activeWorkspaceScope(projectId, sessionId, data.sessions);
  return (
    <RealFileTree
      key={scopeId(scope)}
      scope={scope}
      label={scopeLabel(scope, sessionId, data)}
      onQuickOpen={onQuickOpen}
      onOpenTransfers={onOpenTransfers}
      transferActive={transferActive}
      onOpenFile={onOpenFile}
      mobile={mobile}
      openFiles={openFiles}
    />
  );
}

/**
 * Name the workspace the tree is scoped to. The toolbar shows it while no row is
 * selected, which used to be the emptiest spot of the resource sidebar.
 */
function scopeLabel(scope: FileScope, sessionId: string, snapshot: GatewaySnapshot) {
  if ("projectId" in scope)
    return snapshot.projects.find((project) => project.id === scope.projectId)?.name ?? "";
  if ("sessionId" in scope)
    return snapshot.sessions.find((session) => session.id === scope.sessionId)?.title ?? "";
  return unassignedWorkspaceLabel(sessionId, snapshot.sessions);
}

function RealFileTree({
  scope,
  label,
  onQuickOpen,
  onOpenTransfers,
  transferActive = 0,
  onOpenFile,
  mobile = false,
  openFiles,
}: {
  scope: FileScope;
  label: string;
  onQuickOpen?: () => void;
  onOpenTransfers?: () => void;
  transferActive?: number;
  onOpenFile?: (path: string) => void;
  mobile?: boolean;
  openFiles?: ReactNode;
}) {
  const id = scopeId(scope);
  const treeWidth = useNavigationStore((state) => state.resourceWidth);
  const expanded = useNavigationStore((state) => state.expandedFileDirectories[id] ?? root);
  const showIgnored = useNavigationStore((state) => state.showIgnoredFiles);
  const reveal = useNavigationStore((state) =>
    state.fileReveal?.scope === id ? state.fileReveal : null,
  );
  const windows = useWindowStore((state) => (mobile ? state.windows : null));
  const drafts = useFileDraftStore((state) => (mobile ? state.drafts : null));
  const dirtyPaths = new Set<string>();
  if (mobile && windows && drafts) {
    for (const win of windows) {
      for (const tab of win.tabs) {
        if (!tab.file || !drafts[tab.resourceId]) continue;
        if (scopeId(tab.file.scope) === id) dirtyPaths.add(tab.file.path);
      }
    }
  }
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [staleDelete, setStaleDelete] = useState(false);
  const mutation = useRef(false);
  const request = useRef<{ value: string; input: FileAction; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tree = useRef<HTMLFieldSetElement>(null);
  const pendingOpen = useRef<AbortController | null>(null);
  const scrollAnchor = useRef<{ element: HTMLElement; top: number } | null>(null);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pendingOpen.current?.abort();
    };
  }, []);
  useFileWatch(scope, expanded);
  const clearSelection = useCallback(() => setSelected(null), []);
  useDeselectOnBlank(tree, clearSelection);
  const uploadInput = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef(".");
  const pickUpload = useCallback((directory: string) => {
    uploadTarget.current = directory;
    uploadInput.current?.click();
  }, []);
  const enqueueFiles = useCallback(
    (directory: string, files: File[]) => {
      if (files.length) useTransferStore.getState().enqueueUpload(scope, directory, files);
    },
    [scope],
  );
  const download = useCallback(
    (path: string) => useTransferStore.getState().enqueueDownload(scope, path),
    [scope],
  );
  const dropTarget = useFileDrop(tree, enqueueFiles);
  // Paste follows the selection: a folder takes it, a file's folder takes it.
  const pasteDirectory = () => {
    if (!selected) return ".";
    const row = [
      ...(tree.current?.querySelectorAll<HTMLButtonElement>("[data-file-path]") ?? []),
    ].find((node) => node.dataset.filePath === selected);
    return uploadDirectory(selected, row?.hasAttribute("aria-expanded") ?? false);
  };
  useFilePaste(tree, pasteDirectory, enqueueFiles);

  /**
   * Move one entry into a folder. Shared by the "移动…" dialog and by dropping a
   * row on a folder, so both read the same versions and finish the same way.
   */
  const moveEntry = async (
    source: { path: string; directory: boolean; version?: string },
    destination: string,
    retryValue?: string,
  ) => {
    if (mutation.current) return;
    mutation.current = true;
    setBusy(true);
    setError(null);
    try {
      let input: FileAction;
      if (source.directory) {
        if (!source.version) return;
        input = {
          scope,
          action: "moveDirectory",
          path: source.path,
          destination,
          expectedVersion: source.version,
        };
      } else {
        const file = await readFile(scope, source.path);
        const drafts = useFileDraftStore.getState();
        if (drafts.saving[file.realPath]) {
          setError("正在保存该文件，请稍后重试。");
          return;
        }
        const portablePath = file.realPath.replaceAll("\\", "/");
        const target = `${portablePath.slice(0, -file.path.length)}${destination}`;
        if (Object.keys(drafts.drafts).some((key) => key.replaceAll("\\", "/") === target)) {
          setError("目标路径有未保存的草稿，请先处理该草稿。");
          return;
        }
        input = {
          scope,
          action: "move",
          path: source.path,
          destination,
          expectedVersion: drafts.drafts[file.realPath]?.baseVersion ?? file.version,
        };
      }
      const key =
        retryValue !== undefined && request.current?.value === retryValue
          ? request.current.key
          : randomUuid();
      request.current = { value: retryValue ?? destination, input, key };
      const result = await applyFileAction(input, key);
      if (input.action === "move") relocateOpenFile(scope, result);
      else {
        relocateOpenDirectory(scope, result);
        void queryClient.invalidateQueries({ queryKey: ["files", id, "content"] });
      }
      // Close the dialog before refreshing, so a pending refetch never re-renders
      // a dialog that is on its way out.
      if (mounted.current) setEdit(null);
      await queryClient.resetQueries({ queryKey: ["files", id, "directory"] });
      void queryClient.invalidateQueries({ queryKey: ["file-search", id] });
      if (!mounted.current) return;
      const navigation = useNavigationStore.getState();
      if (input.action === "moveDirectory" && result.previousPath) {
        const previous = result.previousPath;
        const paths = navigation.expandedFileDirectories[id] ?? root;
        navigation.setExpandedFileDirectories(
          id,
          paths.map((path) =>
            path === previous || path.startsWith(`${previous}/`)
              ? result.path + path.slice(previous.length)
              : path,
          ),
        );
      }
      navigation.revealFile(id, result.path);
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) request.current = null;
      if (mounted.current) setError(fileError(error));
    } finally {
      mutation.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const drag = useFileDragMove(tree, {
    enabled: () => !mutation.current,
    isExpanded: (path) => expanded.includes(path),
    expand: (path) =>
      useNavigationStore
        .getState()
        .setExpandedFileDirectories(id, [...new Set([...expanded, path])]),
    move: (source, path) => void moveEntry(source, path),
  });

  const open = (path: string) => {
    pendingOpen.current?.abort();
    pendingOpen.current = new AbortController();
    const { signal } = pendingOpen.current;
    setError(null);
    void openFile(
      scope,
      path,
      "projectId" in scope ? "project" : "workspace" in scope ? "global" : "session",
      { signal, treeWidth },
    )
      .then(() => onOpenFile?.(path))
      .catch((error: unknown) => {
        if (!signal.aborted) setError(fileError(error));
      });
  };

  const rememberScroll = () => {
    const element = tree.current?.closest<HTMLElement>("[data-file-tree-scroll]");
    scrollAnchor.current = element ? { element, top: element.scrollTop } : null;
  };

  const begin = (next: Edit) => {
    if (mutation.current) return;
    setError(null);
    request.current = null;
    setStaleDelete(false);
    if (next.action === "createFile" || next.action === "createDirectory") {
      if (!scrollAnchor.current) rememberScroll();
    } else scrollAnchor.current = null;
    setEdit(next);
  };

  const beginCreate = (action: "createFile" | "createDirectory", path: string) => {
    useNavigationStore.getState().setExpandedFileDirectories(id, [...new Set([...expanded, path])]);
    begin({ action, path });
  };

  const startCreate = (action: "createFile" | "createDirectory") => {
    const selectedRow = [
      ...(tree.current?.querySelectorAll<HTMLButtonElement>("[data-file-path]") ?? []),
    ].find((row) => row.dataset.filePath === selected);
    const path =
      selected && selectedRow
        ? selectedRow.hasAttribute("aria-expanded")
          ? selected
          : parentPath(selected)
        : ".";
    beginCreate(action, path);
  };

  const submit = async (value: string) => {
    if (!edit || mutation.current) return;
    if (
      edit.action === "createFile" ||
      edit.action === "createDirectory" ||
      edit.action === "rename"
    )
      setEdit(null);
    const deleting = edit.action === "deleteFile" || edit.action === "deleteDirectory";
    const creating = edit.action === "createFile" || edit.action === "createDirectory";
    if (edit.action === "move") {
      const destination = childPath(value, edit.path.split("/").at(-1) ?? edit.path);
      if (destination === edit.path) {
        setEdit(null);
        return;
      }
      await moveEntry(
        {
          path: edit.path,
          directory: edit.directoryVersion !== undefined,
          version: edit.directoryVersion,
        },
        destination,
        value,
      );
      return;
    }
    if (!deleting && (!value || /[\\/:]/.test(value) || value === "." || value === "..")) {
      setError("请输入一个有效的名称。");
      return;
    }
    mutation.current = true;
    setBusy(true);
    setError(null);
    const action = edit.action;
    try {
      let input: FileAction;
      if (request.current?.value === value) input = request.current.input;
      else if ("expectedVersion" in edit) {
        input = {
          scope,
          action: edit.action,
          path: edit.path,
          confirmed: true,
          expectedVersion: edit.expectedVersion,
        };
      } else if (edit.action === "rename") {
        const destination = childPath(parentPath(edit.path), value);
        if (destination === edit.path) {
          setEdit(null);
          return;
        }
        if (edit.directoryVersion) {
          input = {
            scope,
            action: "moveDirectory",
            path: edit.path,
            destination,
            expectedVersion: edit.directoryVersion,
          };
        } else {
          const file = await readFile(scope, edit.path);
          const drafts = useFileDraftStore.getState();
          if (drafts.saving[file.realPath]) {
            setError("正在保存该文件，请稍后重试。");
            return;
          }
          const portablePath = file.realPath.replaceAll("\\", "/");
          const target = `${portablePath.slice(0, -file.path.length)}${destination}`;
          if (Object.keys(drafts.drafts).some((key) => key.replaceAll("\\", "/") === target)) {
            setError("目标路径有未保存的草稿，请先处理该草稿。");
            return;
          }
          input = {
            scope,
            action: "move",
            path: edit.path,
            destination,
            expectedVersion: drafts.drafts[file.realPath]?.baseVersion ?? file.version,
          };
        }
      } else input = { scope, action: edit.action, path: childPath(edit.path, value) };
      if (request.current?.value !== value) request.current = { value, input, key: randomUuid() };
      const result = await applyFileAction(input, request.current.key);
      if (input.action === "move") relocateOpenFile(scope, result);
      if (input.action === "moveDirectory") {
        relocateOpenDirectory(scope, result);
        void queryClient.invalidateQueries({ queryKey: ["files", id, "content"] });
      }
      if (deleting) {
        void queryClient.invalidateQueries({
          queryKey:
            action === "deleteDirectory" ? ["files", id, "content"] : fileKey(scope, result.path),
        });
      }
      if (creating) await queryClient.invalidateQueries({ queryKey: ["files", id, "directory"] });
      else await queryClient.resetQueries({ queryKey: ["files", id, "directory"] });
      void queryClient.invalidateQueries({ queryKey: ["file-search", id] });
      if (!mounted.current) return;
      setEdit(null);
      if (deleting) {
        if (selected === result.path || selected?.startsWith(`${result.path}/`)) setSelected(null);
        if (action === "deleteDirectory") {
          const navigation = useNavigationStore.getState();
          const paths = navigation.expandedFileDirectories[id] ?? root;
          navigation.setExpandedFileDirectories(
            id,
            paths.filter((path) => path !== result.path && !path.startsWith(`${result.path}/`)),
          );
        }
        return;
      }
      const navigation = useNavigationStore.getState();
      if (input.action === "moveDirectory" && result.previousPath) {
        const previous = result.previousPath;
        const paths = navigation.expandedFileDirectories[id] ?? root;
        navigation.setExpandedFileDirectories(
          id,
          paths.map((path) =>
            path === previous || path.startsWith(`${previous}/`)
              ? result.path + path.slice(previous.length)
              : path,
          ),
        );
      }
      navigation.revealFile(
        id,
        result.path,
        action === "createFile" || action === "createDirectory" ? { scroll: "none" } : undefined,
      );
      if (creating && scrollAnchor.current) {
        const { element, top } = scrollAnchor.current;
        scrollAnchor.current = null;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (mounted.current) element.scrollTop = top;
          });
        });
      }
      if (action === "createFile") open(result.path);
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) request.current = null;
      if (
        mounted.current &&
        deleting &&
        error instanceof ApiError &&
        ["VERSION_CONFLICT", "NOT_FOUND", "PATH_OUTSIDE_PROJECT"].includes(error.code)
      ) {
        setStaleDelete(true);
        setError("文件已变化或不存在，请刷新后重新发起删除。");
        void queryClient.resetQueries({ queryKey: ["files", id, "directory"] });
      } else if (mounted.current) {
        setError(fileError(error));
        if (action === "deleteDirectory") {
          void queryClient.invalidateQueries({ queryKey: ["files", id] });
          void queryClient.invalidateQueries({ queryKey: ["file-search", id] });
        }
      }
    } finally {
      mutation.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const toggle = (path: string) => {
    const closing = expanded.includes(path);
    if (closing && selected?.startsWith(`${path}/`)) setSelected(path);
    useNavigationStore
      .getState()
      .setExpandedFileDirectories(
        id,
        closing
          ? expanded.filter((item) => item !== path && !item.startsWith(`${path}/`))
          : [...expanded, path],
      );
  };

  const finishReveal = (path: string | null) => {
    if (useNavigationStore.getState().fileReveal !== reveal) return;
    useNavigationStore.setState({ fileReveal: null });
    if (path === null) {
      setError("无法在文件树中定位该文件。");
      return;
    }
    const row = [
      ...(tree.current?.querySelectorAll<HTMLButtonElement>("[data-file-path]") ?? []),
    ].find((node) => node.dataset.filePath === path);
    setError(null);
    setSelected(path);
    row?.focus({ preventScroll: true });
    if (reveal?.scroll !== "none") row?.scrollIntoView?.({ block: reveal?.scroll ?? "center" });
  };

  const handleKeys = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    const row = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-file-path]");
    if (!row) return;
    const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-file-path]")];
    const index = rows.indexOf(row);
    const path = row.dataset.filePath;
    if (!path) return;
    const isFolder = row.hasAttribute("aria-expanded");
    const isExpanded = expanded.includes(path);
    let next: HTMLButtonElement | undefined;
    switch (event.key) {
      case "ArrowDown":
        next = rows[index + 1];
        break;
      case "ArrowUp":
        next = rows[index - 1];
        break;
      case "ArrowLeft":
        if (isFolder && isExpanded) toggle(path);
        else next = rows.find((candidate) => candidate.dataset.filePath === row.dataset.parentPath);
        break;
      case "ArrowRight":
        if (isFolder && !isExpanded) toggle(path);
        else if (rows[index + 1]?.dataset.parentPath === path) next = rows[index + 1];
        break;
      case "Enter":
        if (isFolder) return;
        open(path);
        break;
      default:
        return;
    }
    event.preventDefault();
    next?.focus({ preventScroll: true });
    next?.scrollIntoView?.({ block: "nearest" });
  };

  const copyPath = async (path: string) => {
    try {
      await copyText(path);
    } catch {
      setError("无法复制路径，请检查浏览器的剪贴板权限。");
    }
  };

  // A selected row names itself; otherwise the toolbar names the workspace.
  const selectedPath = selected && selected !== "." ? selected : null;
  const scopeTitle = selectedPath ?? label;
  const crumbs = selectedPath ? selectedPath.split("/") : [];
  const toggleIgnored = () => {
    if (showIgnored && selected) setSelected(null);
    useNavigationStore.getState().toggleIgnoredFiles();
  };
  const collapseAll = () => {
    if (selected?.includes("/")) setSelected(null);
    useNavigationStore.getState().setExpandedFileDirectories(id, root);
  };

  return (
    <div className="res321-tree-wrap">
      <div className="res321-tree-head">
        {mobile ? (
          <>
            <nav className="res321-m-crumbs" aria-label="当前路径" title={scopeTitle}>
              <span className={cn("res321-m-crumb", crumbs.length === 0 && "is-current")}>
                {label}
              </span>
              {crumbs.map((segment, index) => (
                <span key={`${index}-${segment}`} className="res321-m-crumb-group">
                  <span className="res321-m-crumb-sep" aria-hidden="true">
                    /
                  </span>
                  <span
                    className={cn("res321-m-crumb", index === crumbs.length - 1 && "is-current")}
                  >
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
                  aria-keyshortcuts="Meta+P Control+P"
                  title="快速打开文件"
                  className="res321-m-tool"
                  onClick={onQuickOpen}
                >
                  <Search size={18} aria-hidden="true" />
                </button>
              ) : null}
              {onOpenTransfers ? (
                <button
                  type="button"
                  aria-label={
                    transferActive > 0 ? `文件传输，${transferActive} 项进行中` : "文件传输"
                  }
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
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="更多文件操作"
                    title="更多文件操作"
                    className="res321-m-tool"
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent appearance="v321" align="start" className="min-w-[180px]">
                  <DropdownMenuItem disabled={busy} onSelect={() => startCreate("createFile")}>
                    新建文件
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={busy} onSelect={() => startCreate("createDirectory")}>
                    新建文件夹
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={toggleIgnored}>
                    {showIgnored ? "隐藏忽略项" : "显示忽略项"}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={expanded.length === 1} onSelect={collapseAll}>
                    全部折叠
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </>
        ) : (
          <>
            <div className="res321-tree-scope-row">
              <span
                data-testid="file-tree-scope"
                title={scopeTitle}
                className="res321-tree-scope min-w-0 flex-1 truncate pl-1.5"
              >
                {selectedPath ? shortenPath(selectedPath) : label}
              </span>
            </div>
            <div
              role="toolbar"
              aria-label="文件操作"
              data-testid="file-tree-header"
              className="file-tree-toolbar res321-tree-toolbar sticky top-0 isolate z-10 mb-1 flex min-h-8 items-center gap-1 px-1.5"
            >
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  aria-label="新建文件"
                  title="新建文件"
                  disabled={busy}
                  className="res321-tree-tool"
                  onPointerDown={rememberScroll}
                  onClick={() => startCreate("createFile")}
                >
                  <FilePlus2 size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="新建目录"
                  title="新建目录"
                  disabled={busy}
                  className="res321-tree-tool"
                  onPointerDown={rememberScroll}
                  onClick={() => startCreate("createDirectory")}
                >
                  <FolderPlus size={16} aria-hidden="true" />
                </button>
                {onOpenTransfers ? (
                  <button
                    type="button"
                    aria-label={
                      transferActive > 0 ? `文件传输，${transferActive} 项进行中` : "文件传输"
                    }
                    title="文件传输"
                    className="res321-tree-tool res321-tree-transfer"
                    onClick={onOpenTransfers}
                  >
                    <ArrowUpFromLine size={16} aria-hidden="true" />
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
                    aria-keyshortcuts="Meta+P Control+P"
                    title="快速打开文件（⌘P / Ctrl+P）"
                    className="res321-tree-tool"
                    onClick={onQuickOpen}
                  >
                    <Search size={16} aria-hidden="true" />
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label={showIgnored ? "隐藏忽略项" : "显示忽略项"}
                  aria-pressed={showIgnored}
                  title={
                    showIgnored
                      ? "隐藏默认忽略的目录与文件"
                      : "显示默认忽略的目录与文件（.git、node_modules、dist 等）"
                  }
                  className="res321-tree-tool"
                  onClick={toggleIgnored}
                >
                  {showIgnored ? <FunnelX size={16} /> : <Funnel size={16} />}
                </button>
                <button
                  type="button"
                  aria-label="全部折叠"
                  title="全部折叠"
                  disabled={expanded.length === 1}
                  className="res321-tree-tool disabled:opacity-40"
                  onClick={collapseAll}
                >
                  <ChevronsDownUp size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
      {mobile ? openFiles : null}
      <ErrorMessage
        message={
          edit?.action === "move" ||
          edit?.action === "deleteFile" ||
          edit?.action === "deleteDirectory"
            ? null
            : error
        }
        onDismiss={() => setError(null)}
      />
      {edit?.action === "move" ? (
        <MoveFileDialog
          scope={scope}
          source={edit.path}
          directorySource={!!edit.directoryVersion}
          busy={busy}
          error={error}
          move={(path) => void submit(path)}
          close={() => setEdit(null)}
        />
      ) : null}
      {edit?.action === "deleteFile" || edit?.action === "deleteDirectory" ? (
        <DeleteFileDialog
          path={edit.path}
          directory={edit.action === "deleteDirectory"}
          busy={busy}
          error={error}
          stale={staleDelete}
          remove={() => void submit("")}
          close={() => setEdit(null)}
        />
      ) : null}
      <p className="sr-only" role="status" data-testid="file-drag-status">
        {drag?.hint ?? ""}
      </p>
      <fieldset
        ref={tree}
        aria-label="文件树"
        className={cn("min-w-0", mobile && "res321-tree-list")}
        onKeyDown={handleKeys}
      >
        <input
          ref={uploadInput}
          type="file"
          multiple
          hidden
          data-testid="file-upload-input"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            enqueueFiles(uploadTarget.current, files);
          }}
        />
        <Directory
          scope={scope}
          path="."
          depth={0}
          mobile={mobile}
          dirtyPaths={dirtyPaths}
          showIgnored={showIgnored}
          expanded={expanded}
          toggle={toggle}
          selected={selected}
          select={setSelected}
          copy={(path) => void copyPath(path)}
          upload={pickUpload}
          download={download}
          dropTarget={dropTarget}
          dragSource={drag?.source ?? null}
          dragPhase={drag?.phase ?? null}
          dragTarget={drag?.target ?? null}
          dragHover={drag?.hover ?? null}
          chat={(path) => {
            const { draft, setDraft } = useComposerStore.getState();
            setDraft(`${draft}${draft && !/\s$/.test(draft) ? " " : ""}${path} `);
            useNavigationStore.getState().focusComposer();
          }}
          open={open}
          reveal={reveal?.path ?? null}
          finishReveal={finishReveal}
          edit={edit}
          busy={busy}
          begin={begin}
          beginCreate={beginCreate}
          submit={(value) => void submit(value)}
          cancel={() => {
            scrollAnchor.current = null;
            setEdit(null);
          }}
        />
      </fieldset>
      {mobile ? (
        <p className="res321-mobile-files-note">
          点击文件夹展开目录；双击文件打开后可查看或编辑。草稿与未保存状态仅在当前页面会话内保留。
        </p>
      ) : null}
    </div>
  );
}

interface DirectoryProps {
  scope: FileScope;
  path: string;
  depth: number;
  mobile?: boolean;
  dirtyPaths?: Set<string>;
  showIgnored: boolean;
  expanded: string[];
  toggle: (path: string) => void;
  selected: string | null;
  select: (path: string) => void;
  copy: (path: string) => void;
  upload: (directory: string) => void;
  download: (path: string) => void;
  dropTarget: string | null;
  dragSource: string | null;
  dragPhase: DragPhase | null;
  dragTarget: string | null;
  dragHover: string | null;
  chat: (path: string) => void;
  open: (path: string) => void;
  reveal: string | null;
  finishReveal: (path: string | null) => void;
  edit: Edit | null;
  busy: boolean;
  begin: (edit: Edit) => void;
  beginCreate: (action: "createFile" | "createDirectory", path: string) => void;
  submit: (name: string) => void;
  cancel: () => void;
}

function Directory(props: DirectoryProps) {
  const {
    scope,
    path,
    depth,
    mobile = false,
    dirtyPaths,
    showIgnored,
    expanded,
    toggle,
    selected,
    select,
    copy,
    upload,
    download,
    dropTarget,
    dragSource,
    dragPhase,
    dragTarget,
    dragHover,
    chat,
    open,
    reveal,
    finishReveal,
    edit,
    busy,
    begin,
    beginCreate,
    submit,
    cancel,
  } = props;
  const queryKey = ["files", scopeId(scope), "directory", path, showIgnored];
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listDirectory(scope, path, pageParam, showIgnored),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: 0,
  });
  const entries = query.data?.pages.flatMap((page) => page.items) ?? [];
  const relative =
    path === "." ? reveal : reveal?.startsWith(`${path}/`) && reveal.slice(path.length + 1);
  const nextName = relative ? relative.split("/")[0] : null;
  const match = nextName ? entries.find((entry) => entry.name === nextName) : undefined;
  useLayoutEffect(() => {
    if (!nextName) return;
    if (query.isError) finishReveal(null);
    else if (match) {
      if (match.path === reveal) finishReveal(match.path);
      else if (match.type !== "directory") finishReveal(null);
    } else if (!query.isFetching && query.isSuccess) {
      if (query.hasNextPage) void query.fetchNextPage();
      else finishReveal(null);
    }
  }, [nextName, match, reveal, finishReveal, query]);

  return (
    <>
      {query.isPending ? <p className="p-2 text-ink-3">正在读取目录…</p> : null}
      <ErrorMessage
        message={query.isError ? fileError(query.error) : null}
        retry={{
          label: "重新加载目录",
          run: () => void queryClient.resetQueries({ queryKey }),
        }}
      />
      {edit?.path === path &&
      (edit.action === "createFile" || edit.action === "createDirectory") ? (
        <div style={{ paddingLeft: mobile ? 2 + depth * 14 : 6 + depth * 8 }}>
          <FileNameInput
            key={edit.action}
            label={edit.action === "createFile" ? "新文件名" : "新目录名"}
            initial=""
            kind={edit.action === "createFile" ? "file" : "directory"}
            busy={busy}
            submit={submit}
            cancel={cancel}
          />
        </div>
      ) : null}
      {entries.map((entry) => {
        const directory = entry.type === "directory";
        const isExpanded = directory && expanded.includes(entry.path);
        const entryVersion = entry.entryVersion;
        const row = (
          <button
            type="button"
            data-file-path={entry.path}
            data-parent-path={path}
            data-entry-version={entryVersion}
            data-drag-target={directory && dragTarget === entry.path ? dragPhase : undefined}
            data-drag-hover={
              !directory && dragHover === entry.path && dragPhase === "move" ? "true" : undefined
            }
            draggable={false}
            title={entry.path}
            aria-label={directory ? `目录 ${entry.name}` : `打开文件 ${entry.name}`}
            aria-expanded={directory ? isExpanded : undefined}
            aria-current={selected === entry.path ? true : undefined}
            data-selected={selected === entry.path ? "true" : undefined}
            data-drag-source={
              dragSource === entry.path ||
              (dragSource !== null && entry.path.startsWith(`${dragSource}/`))
                ? "true"
                : undefined
            }
            data-drop-target={
              directory && (dropTarget === entry.path || dragTarget === entry.path)
                ? "true"
                : undefined
            }
            data-drag-state={
              directory && dragTarget === entry.path && dragPhase === "move"
                ? "move"
                : directory && dragTarget === entry.path && dragPhase === "invalid"
                  ? "invalid"
                  : !directory && dragHover === entry.path && dragPhase === "move"
                    ? "hover"
                    : undefined
            }
            className={cn(
              "res321-tree-row",
              selected === entry.path && "is-selected",
              directory ? "is-directory" : "is-file",
            )}
            style={{ paddingLeft: mobile ? 2 + depth * 14 : 6 + depth * 8 }}
            onFocus={() => select(entry.path)}
            onClick={() => {
              select(entry.path);
              if (directory) toggle(entry.path);
            }}
            onDoubleClick={directory ? undefined : () => open(entry.path)}
          >
            {mobile ? (
              <>
                <span className="res321-mobile-row-icon">
                  {directory ? (
                    dragTarget === entry.path && dragPhase === "move" ? (
                      <FolderInput size={20} className="text-accent" />
                    ) : (
                      <Folder size={20} />
                    )
                  ) : (
                    <FileTypeIcon path={entry.path} size={20} />
                  )}
                </span>
                <span className="res321-mobile-file-main">
                  <span className="res321-mobile-file-name">
                    <span className="min-w-0 truncate">{entry.name}</span>
                    {dirtyPaths?.has(entry.path) ? (
                      <span className="res321-open-file-dirty" aria-hidden="true" />
                    ) : null}
                  </span>
                  {directory ? (
                    <span className="res321-mobile-file-meta">文件夹</span>
                  ) : dirtyPaths?.has(entry.path) ? (
                    <span className="res321-mobile-file-meta">未保存</span>
                  ) : null}
                </span>
                {directory && isExpanded ? (
                  <ChevronDown size={16} className="res321-mobile-row-chevron" aria-hidden="true" />
                ) : (
                  <ChevronRight
                    size={16}
                    className="res321-mobile-row-chevron"
                    aria-hidden="true"
                  />
                )}
              </>
            ) : directory ? (
              <>
                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                {dragTarget === entry.path && dragPhase === "move" ? (
                  <FolderInput size={16} className="text-accent" />
                ) : (
                  <Folder size={16} className="text-ds-ink-2" />
                )}
              </>
            ) : (
              <>
                <span className="w-[11px]" />
                <FileTypeIcon path={entry.path} size={16} />
              </>
            )}
            {mobile ? null : <span className="truncate">{entry.name}</span>}
          </button>
        );
        return (
          <div key={entry.path} className={cn(mobile && "res321-mobile-row-wrap")}>
            {edit?.action === "rename" && edit.path === entry.path ? (
              <div
                className="min-w-0"
                style={{ paddingLeft: mobile ? 2 + depth * 14 : 6 + depth * 8 }}
              >
                <FileNameInput
                  label="新名称"
                  initial={entry.name}
                  kind={entry.type}
                  busy={busy}
                  submit={submit}
                  cancel={cancel}
                />
              </div>
            ) : directory && !entryVersion ? (
              row
            ) : (
              <FileRowActions
                copy={() => copy(entry.path)}
                chat={() => chat(entry.path)}
                upload={directory ? () => upload(entry.path) : undefined}
                download={directory ? undefined : () => download(entry.path)}
                createFile={directory ? () => beginCreate("createFile", entry.path) : undefined}
                createDirectory={
                  directory ? () => beginCreate("createDirectory", entry.path) : undefined
                }
                rename={() =>
                  begin({
                    action: "rename",
                    path: entry.path,
                    directoryVersion: directory ? entryVersion : undefined,
                  })
                }
                move={() =>
                  begin({
                    action: "move",
                    path: entry.path,
                    directoryVersion: directory ? entryVersion : undefined,
                  })
                }
                remove={
                  entryVersion
                    ? () =>
                        begin({
                          action: directory ? "deleteDirectory" : "deleteFile",
                          path: entry.path,
                          expectedVersion: entryVersion,
                        })
                    : undefined
                }
              >
                {row}
              </FileRowActions>
            )}
            {isExpanded ? <Directory {...props} path={entry.path} depth={depth + 1} /> : null}
          </div>
        );
      })}
      {path === "." && query.isSuccess && !entries.length ? (
        <EmptyState
          size="compact"
          icon={<FolderOpen />}
          title="当前工作区暂无文件"
          className="min-h-[160px] flex-1 py-6"
        />
      ) : null}
      {query.hasNextPage ? (
        <button
          type="button"
          className="res321-mobile-load-more px-3 py-2 text-accent"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          加载更多文件
        </button>
      ) : null}
    </>
  );
}
