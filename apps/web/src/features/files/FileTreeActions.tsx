import type { FileScope } from "@larness/shared";
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ErrorMessage,
  Input,
} from "@larness/ui";
import { useInfiniteQuery } from "@tanstack/react-query";
import { FilePlus2, Folder } from "lucide-react";
import { type ComponentPropsWithoutRef, cloneElement, type ReactElement, useState } from "react";
import { fileError, listDirectory, scopeId } from "./api";

export function FileRowActions({
  children,
  rename,
  copy,
  chat,
  move,
  remove,
  createFile,
  createDirectory,
  upload,
  download,
}: {
  children: ReactElement<ComponentPropsWithoutRef<"button">>;
  rename?: () => void;
  copy: () => void;
  chat: () => void;
  move?: () => void;
  remove?: () => void;
  createFile?: () => void;
  createDirectory?: () => void;
  upload?: () => void;
  download?: () => void;
}) {
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  const show = (x: number, y: number) => {
    setAnchor({ x, y });
    setOpen(true);
  };

  return (
    <>
      {cloneElement(children, {
        onContextMenu: (event) => {
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          show(event.clientX, event.clientY);
        },
        onKeyDown: (event) => {
          if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
          const rect = event.currentTarget.getBoundingClientRect();
          event.preventDefault();
          show(rect.left, rect.bottom);
        },
      })}
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <span
            aria-hidden="true"
            className="pointer-events-none fixed size-px"
            style={{ left: anchor?.x, top: anchor?.y }}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          appearance="v321"
          align="start"
          sideOffset={0}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <DropdownMenuItem onSelect={copy}>复制相对路径</DropdownMenuItem>
          <DropdownMenuItem onSelect={chat}>发送到聊天框</DropdownMenuItem>
          {upload ? <DropdownMenuItem onSelect={upload}>上传文件…</DropdownMenuItem> : null}
          {download ? <DropdownMenuItem onSelect={download}>下载文件</DropdownMenuItem> : null}
          <DropdownMenuSeparator />
          {createFile ? <DropdownMenuItem onSelect={createFile}>新建文件</DropdownMenuItem> : null}
          {createDirectory ? (
            <DropdownMenuItem onSelect={createDirectory}>新建文件夹</DropdownMenuItem>
          ) : null}
          {createFile || createDirectory ? <DropdownMenuSeparator /> : null}
          {rename ? <DropdownMenuItem onSelect={rename}>重命名</DropdownMenuItem> : null}
          {move ? <DropdownMenuItem onSelect={move}>移动</DropdownMenuItem> : null}
          {remove ? (
            <DropdownMenuItem onSelect={remove} danger>
              删除…
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

export function FileNameInput({
  label,
  initial,
  kind,
  busy,
  submit,
  cancel,
}: {
  label: string;
  initial: string;
  kind: "file" | "directory";
  busy: boolean;
  submit: (name: string) => void;
  cancel: () => void;
}) {
  const [name, setName] = useState(initial);
  const Icon = kind === "directory" ? Folder : FilePlus2;
  const finish = () => {
    if (busy) return;
    const value = name.trim();
    if (!value || name === initial) cancel();
    else submit(value);
  };
  return (
    <form
      className="flex min-w-0 items-center gap-1.5 pr-1"
      onSubmit={(event) => {
        event.preventDefault();
        finish();
      }}
    >
      <span className="w-[11px]" />
      <Icon size={16} className="shrink-0 text-ds-ink-3" />
      <Input
        appearance="v321"
        ref={(node) => {
          if (node) node.focus();
        }}
        className="min-w-0 flex-1 px-2 py-1"
        aria-label={label}
        placeholder={label}
        value={name}
        maxLength={255}
        readOnly={busy}
        onChange={(event) => setName(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !busy) {
            event.stopPropagation();
            cancel();
          }
        }}
      />
    </form>
  );
}

export function MoveFileDialog({
  scope,
  source,
  directorySource = false,
  busy,
  error,
  move,
  close,
}: {
  scope: FileScope;
  source: string;
  directorySource?: boolean;
  busy: boolean;
  error: string | null;
  move: (directory: string) => void;
  close: () => void;
}) {
  const [directory, setDirectory] = useState(".");
  const query = useInfiniteQuery({
    queryKey: ["files", scopeId(scope), "directory", directory],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listDirectory(scope, directory, pageParam),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent appearance="v321" size="md" className="space-y-3">
        <DialogTitle>{directorySource ? "移动目录" : "移动文件"}</DialogTitle>
        <DialogDescription className="break-all">{source}</DialogDescription>
        <div className="flex items-center justify-between gap-2 font-ds text-[12px] text-ds-ink-2">
          <span className="truncate">{directory === "." ? "工作区根目录" : directory}</span>
          {directory !== "." ? (
            <Button
              appearance="v321"
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => setDirectory(directory.split("/").slice(0, -1).join("/") || ".")}
            >
              返回上级
            </Button>
          ) : null}
        </div>
        <div className="max-h-[40vh] overflow-auto">
          {query.data?.pages
            .flatMap((page) => page.items)
            .filter(
              (item) => item.type === "directory" && (!directorySource || item.path !== source),
            )
            .map((item) => (
              <button
                key={item.path}
                type="button"
                disabled={busy}
                onClick={() => setDirectory(item.path)}
                className="flex min-h-9 w-full items-center gap-2 rounded-ds-control p-2 text-left font-ds text-[14px] text-ds-ink hover:bg-ds-hover max-[899px]:min-h-11"
              >
                <Folder size={16} className="shrink-0 text-ds-warning" aria-hidden="true" />
                {item.name}
              </button>
            ))}
          {query.hasNextPage ? (
            <button
              type="button"
              disabled={busy || query.isFetchingNextPage}
              className="min-h-9 p-2 font-ds text-[12px] text-ds-brand max-[899px]:min-h-11"
              onClick={() => void query.fetchNextPage()}
            >
              加载更多
            </button>
          ) : null}
        </div>
        {query.isPending ? (
          <p role="status" className="font-ds text-[12px] text-ds-ink-2">
            正在读取目录…
          </p>
        ) : null}
        <ErrorMessage
          appearance="v321"
          message={error ?? (query.isError ? fileError(query.error) : null)}
          retry={query.isError ? { label: "重试", run: () => void query.refetch() } : undefined}
        />
        <div className="flex justify-end gap-2">
          <Button
            appearance="v321"
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={close}
          >
            取消
          </Button>
          <Button
            appearance="v321"
            type="button"
            size="sm"
            disabled={
              busy ||
              !query.isSuccess ||
              source.split("/").slice(0, -1).join("/") === (directory === "." ? "" : directory)
            }
            onClick={() => move(directory)}
          >
            {busy ? "正在移动…" : "移到这里"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteFileDialog({
  path,
  directory,
  busy,
  error,
  stale,
  remove,
  close,
}: {
  path: string;
  directory: boolean;
  busy: boolean;
  error: string | null;
  stale: boolean;
  remove: () => void;
  close: () => void;
}) {
  return (
    <ConfirmDialog
      appearance="v321"
      open
      title={directory ? "删除目录" : "删除文件"}
      description={
        <>
          将永久删除 <span className="break-all font-ds-mono text-ds-ink">{path}</span>
          {directory ? " 及其下的所有文件和子目录，包括隐藏文件和忽略项。" : "。"}
        </>
      }
      confirmLabel="确认删除"
      pendingLabel="正在删除…"
      danger
      pending={busy}
      confirmDisabled={stale}
      error={error}
      onConfirm={remove}
      onCancel={close}
    />
  );
}
