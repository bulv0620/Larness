import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { type Transfer, useTransferStore } from "./store";
import { TransferStatusBar } from "./TransferWindow";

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

it("renders nothing outside the file segment", () => {
  useTransferStore.setState({ transfers: [transfer("a", "upload", "queued")] });
  render(<TransferStatusBar hidden />);
  expect(screen.queryByTestId("transfer-status")).toBeNull();
});
