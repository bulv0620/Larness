import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { type Transfer, useTransferStore } from "./store";
import { TransferStatusBar, TransferWindow } from "./TransferWindow";

function transfer(
  id: string,
  direction: Transfer["direction"],
  status: Transfer["status"],
): Transfer {
  return {
    id,
    direction,
    status,
    scope: { projectId: "p1" },
    path: `${id}.txt`,
    name: `${id}.txt`,
    size: 10,
    loaded: status === "done" ? 10 : 0,
    error: status === "failed" ? "上传失败" : null,
    currentVersion: null,
    startedAt: 0,
    finishedAt: null,
  };
}

beforeEach(() => {
  useTransferStore.setState({ transfers: [] });
});

it("shows every record in the total and only running uploads and downloads", () => {
  useTransferStore.setState({
    transfers: [
      transfer("a", "upload", "done"),
      transfer("b", "upload", "failed"),
      transfer("c", "download", "running"),
    ],
  });
  render(<TransferStatusBar />);

  const bar = screen.getByTestId("transfer-status");
  expect(screen.getByTestId("transfer-total-count")).toHaveTextContent("3");
  // Finished and failed records stay in the total but do not count as active.
  expect(screen.getByTestId("transfer-upload-count")).toHaveTextContent("0");
  expect(screen.getByTestId("transfer-download-count")).toHaveTextContent("1");
  expect(bar).toHaveAccessibleName("查看传输详情：共 3 项，上传 0，下载 1");
  // Progress and failures live in the window, not in the sidebar.
  expect(bar).not.toHaveTextContent(/%/);
  expect(bar).not.toHaveTextContent(/失败|待确认|进行中|详情/);
});

it("counts a queued upload as active", () => {
  useTransferStore.setState({
    transfers: [transfer("a", "upload", "queued"), transfer("b", "upload", "conflict")],
  });
  render(<TransferStatusBar />);
  expect(screen.getByTestId("transfer-total-count")).toHaveTextContent("2");
  expect(screen.getByTestId("transfer-upload-count")).toHaveTextContent("1");
  expect(screen.getByTestId("transfer-download-count")).toHaveTextContent("0");
});

it("marks a direction as active only while it still has work", () => {
  useTransferStore.setState({
    transfers: [transfer("a", "upload", "running"), transfer("b", "download", "done")],
  });
  render(<TransferStatusBar />);

  // The zero direction keeps its slot but drops emphasis, so the readout does
  // not shift when a transfer starts or finishes.
  expect(screen.getByTestId("transfer-upload-count-group")).toHaveAttribute("data-active", "true");
  expect(screen.getByTestId("transfer-download-count-group")).toHaveAttribute(
    "data-active",
    "false",
  );
});

it("counts failed and conflicting records that need action", () => {
  useTransferStore.setState({
    transfers: [
      transfer("a", "upload", "failed"),
      transfer("b", "upload", "conflict"),
      transfer("c", "download", "done"),
    ],
  });
  render(<TransferStatusBar />);

  expect(screen.getByTestId("transfer-issue-count")).toHaveTextContent("2");
  // The accessible name stays the counts only; E2E and the window read this.
  expect(screen.getByTestId("transfer-status")).toHaveAccessibleName(
    "查看传输详情：共 3 项，上传 0，下载 0",
  );
});

it("names the file in flight and falls back to an idle label", () => {
  useTransferStore.setState({ transfers: [transfer("a", "upload", "running")] });
  const view = render(<TransferStatusBar />);
  expect(screen.getByTestId("transfer-status")).toHaveTextContent("a.txt");

  useTransferStore.setState({ transfers: [transfer("b", "upload", "done")] });
  view.rerender(<TransferStatusBar />);
  expect(screen.getByTestId("transfer-status")).toHaveTextContent("队列已空闲");
});

it("draws the overall progress ring from loaded bytes", () => {
  useTransferStore.setState({
    transfers: [
      { ...transfer("a", "upload", "running"), loaded: 5 },
      { ...transfer("b", "download", "done"), loaded: 10 },
    ],
  });
  render(<TransferStatusBar />);

  // 15 of 20 bytes across both records; the ring repeats what the counts say.
  expect(screen.getByTestId("transfer-progress-ring")).toHaveAttribute("data-percent", "75");
});

it("hides the attention badge when nothing needs action", () => {
  useTransferStore.setState({ transfers: [transfer("a", "download", "done")] });
  render(<TransferStatusBar />);
  expect(screen.queryByTestId("transfer-issue-count")).toBeNull();
});

it("drops the total once finished records are cleared", () => {
  useTransferStore.setState({ transfers: [transfer("a", "upload", "done")] });
  const view = render(<TransferStatusBar />);
  expect(screen.getByTestId("transfer-total-count")).toHaveTextContent("1");
  useTransferStore.setState({ transfers: [] });
  view.rerender(<TransferStatusBar />);
  expect(screen.queryByTestId("transfer-status")).toBeNull();
});

it("renders nothing without records", () => {
  render(<TransferStatusBar />);
  expect(screen.queryByTestId("transfer-status")).toBeNull();
});

it("renders mobile queue rows with direction labels, target, size and progress", () => {
  useTransferStore.setState({
    transfers: [
      {
        ...transfer("up", "upload", "running"),
        path: "docs/shot.png",
        name: "shot.png",
        size: 1200,
        loaded: 600,
      },
      {
        ...transfer("done", "upload", "done"),
        path: "src/theme.json",
        name: "theme.json",
        size: 18432,
        loaded: 18432,
      },
      {
        ...transfer("down", "download", "running"),
        path: "docs/report.pdf",
        name: "report.pdf",
        size: 430080,
        loaded: 163430,
      },
    ],
  });
  render(<TransferWindow mobile />);
  expect(document.querySelector(".res321-transfer-head")).toBeNull();
  const rows = screen.getAllByTestId("transfer-row");
  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent("上传中");
  expect(rows[0]).toHaveTextContent("上传至 docs");
  expect(rows[0]).toHaveTextContent("1.2 KB");
  expect(rows[0]).toHaveTextContent("50%");
  expect(rows[0]?.querySelector(".res321-transfer-progress-bar")).toHaveStyle({ width: "50%" });
  expect(rows[1]).toHaveTextContent("已完成");
  expect(rows[1]).toHaveTextContent("上传至 src");
  expect(rows[1]).toHaveTextContent("18 KB");
  expect(rows[1]).toHaveTextContent("100%");
  expect(rows[2]).toHaveTextContent("下载中");
  expect(rows[2]).toHaveTextContent("下载到浏览器");
  expect(rows[2]).toHaveTextContent("420 KB");
  expect(rows[2]).toHaveTextContent("38%");
});

it("keeps failure retry, overwrite, cancel and remove actions on mobile rows", async () => {
  useTransferStore.setState({
    transfers: [
      {
        ...transfer("failed", "upload", "failed"),
        path: "note.txt",
        name: "note.txt",
        error: "上传失败",
      },
      {
        ...transfer("conflict", "upload", "conflict"),
        path: "exists.txt",
        name: "exists.txt",
        error: "目标文件已存在。",
        currentVersion: "v1",
      },
      { ...transfer("queued", "download", "queued"), path: "queued.txt", name: "queued.txt" },
      { ...transfer("done", "download", "done"), path: "done.txt", name: "done.txt" },
    ],
  });
  render(<TransferWindow mobile />);
  const failedRow = screen.getAllByTestId("transfer-row")[0];
  expect(failedRow).toHaveTextContent("失败");
  expect(failedRow).toHaveTextContent("上传失败");
  fireEvent.click(screen.getByRole("button", { name: "重试 note.txt" }));
  await waitFor(() => expect(failedRow).toHaveTextContent("等待中"));

  const conflictRow = screen.getAllByTestId("transfer-row")[1];
  expect(conflictRow).toHaveTextContent("已存在");
  expect(conflictRow).toHaveTextContent("目标文件已存在。");
  fireEvent.click(screen.getByRole("button", { name: "覆盖" }));
  await waitFor(() => expect(conflictRow).toHaveTextContent("等待中"));

  fireEvent.click(screen.getByRole("button", { name: "取消 queued.txt" }));
  const cancelledRow = screen
    .getAllByTestId("transfer-row")
    .find((row) => row.textContent?.includes("queued.txt"));
  expect(cancelledRow).toHaveTextContent("已取消");
  expect(screen.getByRole("button", { name: "重试 queued.txt" })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "移除 done.txt" }));
  await waitFor(() => expect(screen.queryByText("done.txt")).toBeNull());
  expect(useTransferStore.getState().transfers.some((item) => item.name === "done.txt")).toBe(
    false,
  );
});

it("renders nothing outside the file segment", () => {
  useTransferStore.setState({ transfers: [transfer("a", "upload", "queued")] });
  render(<TransferStatusBar hidden />);
  expect(screen.queryByTestId("transfer-status")).toBeNull();
});
