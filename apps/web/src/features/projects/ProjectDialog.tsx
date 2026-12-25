import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  ErrorMessage,
  IconButton,
  IconContainer,
  Input,
} from "@larness/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Folder,
  FolderPlus,
  HardDrive,
  Home,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useId, useState } from "react";
import { operationError } from "@/lib/api";
import { createProject, listDirectories } from "@/lib/workspaceApi";

export function ProjectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent appearance="v321" size="lg">
        <ProjectForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm({ onClose }: { onClose: () => void }) {
  const fieldId = useId();
  const queryClient = useQueryClient();
  const [directory, setDirectory] = useState<string>();
  const [manualPath, setManualPath] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    data: listing,
    error: browseError,
    isFetching: loadingListing,
    refetch,
  } = useQuery({
    queryKey: ["project-directories", directory],
    queryFn: () => listDirectories(directory),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const listingError = browseError ? operationError(browseError, "无法读取目录") : null;
  const roots = listing?.roots ?? [];
  const rootPath = manualPath ?? (directory && !listingError ? (listing?.path ?? "") : "");
  const canSubmit = Boolean(rootPath.trim()) && !busy && (manualPath !== null || !loadingListing);

  function browse(nextDirectory?: string): void {
    setManualPath(null);
    setError(null);
    if (nextDirectory === directory) {
      void refetch();
    } else {
      setDirectory(nextDirectory);
    }
  }

  const submit = async (): Promise<void> => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);

    try {
      await createProject({
        rootPath: rootPath.trim(),
        ...(name.trim() ? { name: name.trim() } : {}),
      });
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
      onClose();
    } catch (submitError) {
      setError(operationError(submitError, "添加项目失败"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex items-center gap-3">
        <IconContainer size="md" tone="blue">
          <FolderPlus />
        </IconContainer>
        <div className="min-w-0">
          <DialogTitle>添加项目</DialogTitle>
          <DialogDescription className="mt-0.5">选择项目目录，然后填写显示名称。</DialogDescription>
        </div>
      </div>

      <div className="mt-4 rounded-ds-group border border-ds-divider bg-ds-secondary">
        <div className="flex items-center gap-1 border-b border-ds-divider px-2 py-1.5">
          <IconButton
            appearance="v321"
            size="sm"
            label="上一级"
            disabled={!listing?.parent || loadingListing}
            onClick={() => listing?.parent && browse(listing.parent)}
          >
            <ChevronUp size={16} aria-hidden="true" />
          </IconButton>
          <IconButton
            appearance="v321"
            size="sm"
            label="主目录"
            disabled={loadingListing}
            onClick={() => browse(listing?.home)}
          >
            <Home size={16} aria-hidden="true" />
          </IconButton>
          <IconButton
            appearance="v321"
            size="sm"
            label="刷新目录"
            disabled={loadingListing}
            onClick={() => void refetch()}
          >
            <RefreshCw size={16} aria-hidden="true" />
          </IconButton>
          {roots.length > 0 && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button appearance="v321" variant="secondary" size="sm" disabled={loadingListing}>
                  <HardDrive size={16} aria-hidden="true" />
                  磁盘与卷
                  <ChevronDown size={16} aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                appearance="v321"
                align="start"
                className="z-[302] max-h-60 max-w-72 overflow-auto"
              >
                {roots.map((root) => (
                  <DropdownMenuItem key={root.path} onSelect={() => browse(root.path)}>
                    <HardDrive size={16} className="shrink-0" aria-hidden="true" />
                    <span className="truncate" title={root.path}>
                      {root.name}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <span className="min-w-0 flex-1 truncate px-1 font-ds-mono text-[12px] text-ds-ink-2">
            {listing?.path ?? (listingError ? "目录不可用" : "读取中…")}
          </span>
        </div>

        <div className="h-[230px] overflow-auto p-1.5">
          {loadingListing ? (
            <div className="flex h-full items-center justify-center gap-1.5 font-ds text-[12px] text-ds-ink-3">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" /> 正在读取目录…
            </div>
          ) : listingError ? null : listing?.entries.length === 0 ? (
            <EmptyState
              size="compact"
              icon={<Folder />}
              title="没有子目录"
              className="min-h-0 py-4"
            />
          ) : (
            listing?.entries.map((entry) => (
              <button
                key={entry.path}
                type="button"
                onClick={() => browse(entry.path)}
                className="flex min-h-9 w-full items-center gap-2 rounded-ds-control px-2 text-left font-ds text-[14px] text-ds-ink-2 hover:bg-ds-hover hover:text-ds-ink max-[899px]:min-h-11 max-[899px]:text-[15px]"
              >
                <Folder size={16} className="shrink-0 text-ds-ink-3" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{entry.name}</span>
              </button>
            ))
          )}
          {!loadingListing && !listingError && listing?.truncated ? (
            <p className="px-2 py-1 font-ds text-[12px] text-ds-warning">
              目录过多，仅显示前 500 项
            </p>
          ) : null}
        </div>
      </div>

      <label
        htmlFor={`${fieldId}-directory`}
        className="mt-3 block font-ds ds-type-group-label text-ds-ink-2"
      >
        项目目录（也可直接粘贴绝对路径）
        <Input
          appearance="v321"
          id={`${fieldId}-directory`}
          value={rootPath}
          onChange={(event) => setManualPath(event.target.value)}
          aria-label="项目目录"
          placeholder="粘贴目录的绝对路径"
          spellCheck={false}
          className="mt-1.5 font-ds-mono"
        />
      </label>

      <label
        htmlFor={`${fieldId}-name`}
        className="mt-2.5 block font-ds ds-type-group-label text-ds-ink-2"
      >
        显示名称（可选）
        <Input
          appearance="v321"
          id={`${fieldId}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="默认取目录名"
          className="mt-1.5"
        />
      </label>

      <ErrorMessage
        appearance="v321"
        message={error ?? listingError}
        onDismiss={error ? () => setError(null) : undefined}
      />

      <div className="mt-5 flex justify-end gap-2">
        <Button appearance="v321" variant="secondary" size="sm" onClick={onClose}>
          取消
        </Button>
        <Button appearance="v321" type="submit" variant="primary" size="sm" disabled={!canSubmit}>
          {busy ? "正在添加…" : "添加项目"}
        </Button>
      </div>
    </form>
  );
}
