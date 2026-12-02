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
