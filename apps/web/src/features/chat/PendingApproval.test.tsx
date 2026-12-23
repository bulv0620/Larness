import type { ApprovalItem } from "@larness/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";
import { PendingApproval } from "./PendingApproval";

vi.mock("@/lib/env", () => ({ USE_MOCKS: true }));
vi.mock("@/lib/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: {
      projects: [{ id: "prj_a", kind: "project", name: "项目 A" }],
      sessions: [],
      models: [],
    },
    status: "ready",
    isPending: false,
    isError: false,
    isRefetchError: false,
    refetch: async () => undefined,
  }),
}));

const now = Date.now();
const commandApproval: ApprovalItem = {
  id: "apv_cmd",
  kind: "approval",
  status: "pending",
  createdAt: now,
  toolName: "run_command",
  risk: "L2",
  summary:
    '运行命令（以本机账户权限运行，可访问项目外文件）\n{"executable":"pnpm","args":["test","--","auth"],"cwd":"."}',
  expiresAt: now + 120_000,
};
const patchApproval: ApprovalItem = {
  id: "apv_patch",
  kind: "approval",
  status: "pending",
  createdAt: now,
  toolName: "apply_patch",
  risk: "L1",
  summary: "patch note.txt",
};

function resolveRemoving(status: "approved" | "rejected") {
  return vi.fn(async (id: string) => {
    useTimelineStore.setState((state) => ({
      items: state.items.map((item) =>
        item.kind === "approval" && item.id === id ? { ...item, status } : item,
      ),
    }));
  });
}

beforeEach(() => {
  useNavigationStore.setState({
    sessionId: "ses_1",
    projectId: "prj_a",
    focusComposerNonce: 0,
  });
  useTimelineStore.setState({
    sessionId: "ses_1",
    connection: "connected",
    items: [{ ...commandApproval }],
    resolveApproval: resolveRemoving("approved"),
  });
});

it("shows command approvals with parsed command, risk summary and primary-first actions", () => {
  render(<PendingApproval />);

  const panel = screen.getByRole("region", { name: "待处理审批" });
  expect(within(panel).getByText("需要你批准")).toBeVisible();
  expect(within(panel).getByRole("heading", { name: "允许运行本机命令？" })).toBeVisible();
  expect(within(panel).getByText("pnpm test -- auth")).toBeVisible();
  const facts = panel.querySelector(".ws321-approval-facts");
  expect(facts).not.toBeNull();
  if (facts === null) return;
  expect(within(facts as HTMLElement).getByText("项目 A")).toBeVisible();
  expect(within(facts as HTMLElement).getByText("高权限 · 逐次批准")).toBeVisible();
  expect(within(facts as HTMLElement).getByText("项目根目录")).toBeVisible();
  expect(within(panel).getByText("授权范围：仅本次操作 · 审批仅对本次执行生效")).toBeVisible();

  const primary = within(panel).getByRole("button", { name: "批准执行" });
  const reject = within(panel).getByRole("button", { name: "拒绝" });
  expect(primary.compareDocumentPosition(reject) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("uses a file-change title and risk summary for patch approvals", () => {
  useTimelineStore.setState({ items: [{ ...patchApproval }] });
  render(<PendingApproval />);

  expect(screen.getByRole("heading", { name: "允许修改项目文件？" })).toBeVisible();
  expect(screen.getByText("patch note.txt")).toBeVisible();
  expect(screen.getByText("项目内修改 · 需本次批准")).toBeVisible();
});

it("keeps focus on the replacement panel across approvals and returns it to the composer at the end", async () => {
  useTimelineStore.setState({
    items: [{ ...commandApproval }, { ...patchApproval }],
    resolveApproval: resolveRemoving("approved"),
  });
  render(<PendingApproval />);

  const next = screen.getByRole("button", { name: "下一项审批" });
  next.focus();
  fireEvent.click(next);
  expect(screen.getByRole("heading", { name: "允许修改项目文件？" })).toBeVisible();
  expect(screen.getByRole("button", { name: "批准执行" })).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "批准执行" }));
  await waitFor(() => {
    expect(screen.getByRole("heading", { name: "允许运行本机命令？" })).toBeVisible();
  });
  expect(screen.getByRole("button", { name: "批准执行" })).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "批准执行" }));
  await waitFor(() => {
    expect(screen.queryByRole("region", { name: "待处理审批" })).toBeNull();
  });
  await waitFor(() => {
    expect(useNavigationStore.getState().focusComposerNonce).toBe(1);
  });
});
