import type { FileScope } from "@larness/shared";
import { beforeEach, expect, it, vi } from "vitest";
import * as api from "@/features/files/api";
import { ApiError } from "@/lib/api";
import { useTransferStore } from "./store";

vi.mock("@/features/files/api", async (original) => ({
  ...(await original<typeof import("@/features/files/api")>()),
  uploadFile: vi.fn(),
  downloadFile: vi.fn(),
}));

// Each case uses its own workspace so a deliberately slow upload cannot block it.
const scope = (id: string): FileScope => ({ projectId: id });
const upload = vi.mocked(api.uploadFile);
const download = vi.mocked(api.downloadFile);

const file = (name: string, body = "hello") => new File([body], name, { type: "text/plain" });

function reset() {
  useTransferStore.setState({ transfers: [] });
  upload.mockReset();
  download.mockReset();
}

beforeEach(() => {
  reset();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:mock"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
});

it("serializes uploads in one workspace and reports progress", async () => {
  let release: (() => void) | undefined;
  upload.mockImplementationOnce(
    (_scope, path, _body, options) =>
      new Promise((resolve) => {
        options.onProgress?.(2, 4);
        release = () =>
          resolve({
            path,
            realPath: `/root/${path}`,
            version: "b".repeat(64),
            size: 4,
            created: true,
          });
      }),
  );
  upload.mockResolvedValue({
    path: "docs/b.txt",
    realPath: "/root/docs/b.txt",
    version: "c".repeat(64),
    size: 5,
    created: true,
  });
  useTransferStore
    .getState()
    .enqueueUpload(scope("serial"), "docs", [file("a.txt"), file("b.txt")]);
  expect(useTransferStore.getState().transfers).toHaveLength(2);
  await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
  expect(useTransferStore.getState().transfers[0]).toMatchObject({
    path: "docs/a.txt",
    status: "running",
    loaded: 2,
  });
  // The second upload must wait for the first one to finish.
  expect(upload.mock.calls[1]).toBeUndefined();
  release?.();
  await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
  await vi.waitFor(() =>
    expect(useTransferStore.getState().transfers.every((item) => item.status === "done")).toBe(
      true,
    ),
  );
  expect(upload.mock.calls[1]?.[1]).toBe("docs/b.txt");
});

it("keeps an existing target until overwrite pins the server version", async () => {
  upload.mockRejectedValueOnce(
    new ApiError(409, "CONFLICT", "exists", { currentVersion: "a".repeat(64) }),
  );
  useTransferStore.getState().enqueueUpload(scope("conflict"), ".", [file("report.md")]);
  await vi.waitFor(() => expect(useTransferStore.getState().transfers[0]?.status).toBe("conflict"));
  const transfer = useTransferStore.getState().transfers[0];
  expect(transfer?.currentVersion).toBe("a".repeat(64));
  expect(transfer?.error).toBe("目标文件已存在。");

  upload.mockResolvedValueOnce({
    path: "report.md",
    realPath: "/root/report.md",
    version: "d".repeat(64),
    size: 5,
    created: false,
    previousVersion: "a".repeat(64),
  });
  useTransferStore.getState().overwrite(transfer?.id ?? "");
  await vi.waitFor(() => expect(useTransferStore.getState().transfers[0]?.status).toBe("done"));
  expect(upload.mock.calls[1]?.[3]).toMatchObject({ ifMatch: "a".repeat(64) });
});

it("fails an oversized upload with a readable message", async () => {
  upload.mockRejectedValueOnce(new ApiError(413, "PAYLOAD_TOO_LARGE", "too large"));
  useTransferStore.getState().enqueueUpload(scope("oversized"), "docs", [file("big.bin")]);
  await vi.waitFor(() => expect(useTransferStore.getState().transfers[0]?.status).toBe("failed"));
  expect(useTransferStore.getState().transfers[0]?.error).toBe(
    "文件超过传输上限（上传 25 MiB / 下载 64 MiB）。",
  );
});

it("rejects an unsafe file name without calling the server", () => {
  useTransferStore.getState().enqueueUpload(scope("unsafe"), "docs", [file("a:b.txt")]);
  expect(upload).not.toHaveBeenCalled();
  expect(useTransferStore.getState().transfers[0]).toMatchObject({
    status: "failed",
    error: "文件名无效，无法上传。",
  });
});

it("tracks a download and saves the blob", async () => {
  download.mockResolvedValueOnce(new Blob(["payload"]));
  useTransferStore.getState().enqueueDownload(scope("download"), "docs/logo.png");
  expect(useTransferStore.getState().transfers[0]).toMatchObject({
    direction: "download",
    path: "docs/logo.png",
    name: "logo.png",
    status: "running",
  });
  await vi.waitFor(() => expect(useTransferStore.getState().transfers[0]?.status).toBe("done"));
  expect(useTransferStore.getState().transfers[0]?.size).toBe(7);
});

it("clears finished records but keeps conflicts", async () => {
  upload.mockRejectedValueOnce(
    new ApiError(409, "CONFLICT", "exists", { currentVersion: "a".repeat(64) }),
  );
  useTransferStore.getState().enqueueUpload(scope("clear"), ".", [file("report.md")]);
  await vi.waitFor(() => expect(useTransferStore.getState().transfers[0]?.status).toBe("conflict"));
  download.mockResolvedValueOnce(new Blob(["ok"]));
  useTransferStore.getState().enqueueDownload(scope("clear"), "done.txt");
  await vi.waitFor(() =>
    expect(useTransferStore.getState().transfers.some((item) => item.status === "done")).toBe(true),
  );
  useTransferStore.getState().clearFinished();
  expect(useTransferStore.getState().transfers.map((item) => item.status)).toEqual(["conflict"]);
});
