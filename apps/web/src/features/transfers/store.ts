import type { FileScope } from "@larness/shared";
import { create } from "zustand";
import { downloadFile, scopeId, transferError, uploadFile } from "@/features/files/api";
import { ApiError } from "@/lib/api";
import { randomUuid } from "@/lib/browser";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { parentPath, uploadPath } from "./targets";

export type TransferDirection = "upload" | "download";
export type TransferStatus = "queued" | "running" | "done" | "failed" | "conflict" | "cancelled";

export interface Transfer {
  id: string;
  direction: TransferDirection;
  scope: FileScope;
  path: string;
  name: string;
  size: number;
  loaded: number;
  status: TransferStatus;
  error: string | null;
  /** Server version of an existing target, kept only for explicit overwrite. */
  currentVersion: string | null;
  startedAt: number;
  finishedAt: number | null;
}

interface TransferState {
  transfers: Transfer[];
  enqueueUpload: (scope: FileScope, directory: string, files: File[]) => void;
  enqueueDownload: (scope: FileScope, path: string) => void;
  overwrite: (id: string) => void;
  retry: (id: string) => void;
  cancel: (id: string) => void;
  remove: (id: string) => void;
  clearFinished: () => void;
}

/** Uploads for one workspace run one at a time; the server allows one writer. */
const queues = new Map<string, Promise<void>>();
const controllers = new Map<string, AbortController>();
const sources = new Map<string, File>();
const MAX_TRANSFERS = 40;

const uid = () => `tr_${randomUuid()}`;

function trim(list: Transfer[]): Transfer[] {
  if (list.length <= MAX_TRANSFERS) return list;
  const finished = list.filter(
    (item) => item.status === "done" || item.status === "failed" || item.status === "cancelled",
  );
  const excess = list.length - MAX_TRANSFERS;
  const drop = new Set(finished.slice(0, excess).map((item) => item.id));
  return list.filter((item) => !drop.has(item.id));
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function conflictVersion(error: ApiError): string | null {
  const details = error.details as { currentVersion?: unknown } | undefined;
  return typeof details?.currentVersion === "string" ? details.currentVersion : null;
}

function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const useTransferStore = create<TransferState>()((set, get) => {
  const patch = (id: string, next: Partial<Transfer>) =>
    set((state) => ({
      transfers: state.transfers.map((item) => (item.id === id ? { ...item, ...next } : item)),
    }));

  const invalidate = (scope: FileScope, path: string) => {
    void queryClient.invalidateQueries({
      queryKey: ["files", scopeId(scope), "directory", parentPath(path)],
    });
  };

  const runUpload = async (id: string): Promise<void> => {
    const transfer = get().transfers.find((item) => item.id === id);
    const file = sources.get(id);
    if (!transfer || !file || transfer.status !== "queued") return;
    const controller = new AbortController();
    controllers.set(id, controller);
    patch(id, { status: "running", loaded: 0, error: null });
    try {
      const result = await uploadFile(transfer.scope, transfer.path, file, {
        idempotencyKey: randomUuid(),
        // A conflict keeps the server version so overwrite can pin it.
        ...(transfer.currentVersion === null ? {} : { ifMatch: transfer.currentVersion }),
        signal: controller.signal,
        onProgress: (loaded) => patch(id, { loaded }),
      });
      patch(id, {
        status: "done",
        loaded: file.size,
        finishedAt: Date.now(),
        currentVersion: null,
      });
      invalidate(transfer.scope, transfer.path);
      useNavigationStore
        .getState()
        .revealFile(scopeId(transfer.scope), result.path, { scroll: "none" });
    } catch (error) {
      if (isAbort(error)) {
        patch(id, { status: "cancelled", finishedAt: Date.now() });
      } else if (
        error instanceof ApiError &&
        (error.code === "CONFLICT" || error.code === "VERSION_CONFLICT")
      ) {
        patch(id, {
          status: "conflict",
          error:
            error.code === "VERSION_CONFLICT"
              ? "磁盘文件已变化，请重新确认覆盖。"
              : "目标文件已存在。",
          currentVersion: conflictVersion(error),
          finishedAt: null,
        });
      } else {
        patch(id, { status: "failed", error: transferError(error), finishedAt: Date.now() });
      }
    } finally {
      controllers.delete(id);
    }
  };

  const enqueue = (id: string, scope: FileScope) => {
    const key = scopeId(scope);
    const previous = queues.get(key) ?? Promise.resolve();
    const next = previous.then(() => runUpload(id)).catch(() => undefined);
    queues.set(key, next);
  };

  const addUploads: TransferState["enqueueUpload"] = (scope, directory, files) => {
    const entries: Transfer[] = [];
    for (const file of files) {
      const path = uploadPath(directory, file.name);
      const entry: Transfer = {
        id: uid(),
        direction: "upload",
        scope,
        path: path ?? joinFallback(directory, file.name),
        name: file.name,
        size: file.size,
        loaded: 0,
        status: path === null ? "failed" : "queued",
        error: path === null ? "文件名无效，无法上传。" : null,
        currentVersion: null,
        startedAt: Date.now(),
        finishedAt: path === null ? Date.now() : null,
      };
      entries.push(entry);
      if (path === null) continue;
      sources.set(entry.id, file);
    }
    if (!entries.length) return;
    set((state) => ({ transfers: trim([...state.transfers, ...entries]) }));
    for (const entry of entries) {
      if (entry.status === "queued") enqueue(entry.id, scope);
    }
  };

  const addDownload: TransferState["enqueueDownload"] = (scope, path) => {
    const id = uid();
    const entry: Transfer = {
      id,
      direction: "download",
      scope,
      path,
      name: path.split("/").at(-1) ?? path,
      size: 0,
      loaded: 0,
      status: "running",
      error: null,
      currentVersion: null,
      startedAt: Date.now(),
      finishedAt: null,
    };
    set((state) => ({ transfers: trim([...state.transfers, entry]) }));
    const controller = new AbortController();
    controllers.set(id, controller);
    void downloadFile(scope, path, {
      signal: controller.signal,
      onProgress: (loaded, total) => patch(id, { loaded, size: total ?? loaded }),
    })
      .then((blob) => {
        saveBlob(blob, entry.name);
        patch(id, {
          status: "done",
          loaded: blob.size,
          size: blob.size,
          finishedAt: Date.now(),
        });
      })
      .catch((error: unknown) => {
        if (isAbort(error)) patch(id, { status: "cancelled", finishedAt: Date.now() });
        else patch(id, { status: "failed", error: transferError(error), finishedAt: Date.now() });
      })
      .finally(() => controllers.delete(id));
  };

  return {
    transfers: [],
    enqueueUpload: addUploads,
    enqueueDownload: addDownload,

    overwrite: (id) => {
      const transfer = get().transfers.find((item) => item.id === id);
      if (transfer?.status !== "conflict" || transfer.currentVersion === null) return;
      patch(id, { status: "queued", error: null, loaded: 0 });
      enqueue(id, transfer.scope);
    },

    retry: (id) => {
      const transfer = get().transfers.find((item) => item.id === id);
      if (!transfer || !["failed", "cancelled"].includes(transfer.status)) return;
      patch(id, { status: "queued", error: null, loaded: 0, finishedAt: null });
      enqueue(id, transfer.scope);
    },

    cancel: (id) => {
      const transfer = get().transfers.find((item) => item.id === id);
      if (!transfer) return;
      if (transfer.status === "queued") {
        patch(id, { status: "cancelled", finishedAt: Date.now() });
        return;
      }
      controllers.get(id)?.abort();
    },

    remove: (id) => {
      sources.delete(id);
      controllers.get(id)?.abort();
      set((state) => ({ transfers: state.transfers.filter((item) => item.id !== id) }));
    },

    clearFinished: () => {
      set((state) => ({
        transfers: state.transfers.filter(
          (item) =>
            item.status === "queued" || item.status === "running" || item.status === "conflict",
        ),
      }));
    },
  };
});

/** Keep an invalid name visible in the row without ever sending it. */
function joinFallback(directory: string, name: string): string {
  return directory === "." ? name : `${directory}/${name}`;
}

export function transferPercent(transfer: Transfer): number | null {
  if (!transfer.size) return null;
  return Math.min(100, Math.round((transfer.loaded / transfer.size) * 100));
}
