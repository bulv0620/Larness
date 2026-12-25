import type { TimelineItem, ToolItem } from "@larness/shared";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileLinkProvider } from "@/features/files/FileLinkProvider";
import { copyText } from "@/lib/browser";
import { type TimelineConnection, turnState, useTimelineStore } from "@/stores/timelineStore";
import { MarkdownText } from "./MarkdownText";
import { Timeline } from "./Timeline";

vi.mock("@/lib/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: { projects: [], sessions: [], models: [] },
    status: "ready",
    isPending: false,
    isError: false,
    isRefetchError: false,
    refetch: async () => undefined,
  }),
}));

vi.mock("@/lib/browser", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/browser")>()),
  copyText: vi.fn(async () => undefined),
}));

vi.mock("./CommandCard", () => ({
  CommandCard: ({ commandId }: { commandId: string }) => (
    <div role="log" aria-label="命令输出">
      {commandId}
    </div>
  ),
}));

const makeTool = (overrides: Partial<ToolItem> & { id: string }): ToolItem => ({
  kind: "tool",
  name: "read_file",
  summary: "读取文件",
  args: "",
  status: "done",
  createdAt: 2,
  turnId: "t1",
  ...overrides,
});

function seed(
  items: TimelineItem[],
  turn = turnState(),
  connection: TimelineConnection = "connected",
) {
  useTimelineStore.setState({ items, turn, connection });
}

beforeEach(() => {
  vi.mocked(copyText).mockReset();
  vi.mocked(copyText).mockResolvedValue(undefined);
  useTimelineStore.setState({
    items: [],
    loading: false,
    turn: turnState(),
    connection: "connected",
    scrollToLatestNonce: 0,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  useTimelineStore.setState({ connection: "connected" });
});

describe("165 message stream structure", () => {
  it("renders the prompt as a right-aligned compact bubble with a Larness signature", () => {
    seed([
      { id: "u", kind: "message", role: "user", text: "检查前端构建", createdAt: 1, turnId: "t1" },
      {
        id: "a",
        kind: "message",
        role: "assistant",
        text: "构建通过。",
        createdAt: 2,
        turnId: "t1",
        turnOutcome: "completed",
      },
    ]);

    const { container } = render(<Timeline />);
    const turn = container.querySelector(".ws321-msg-turn");
    expect(turn).toHaveClass("is-user");
    const band = container.querySelector(".ws321-msg-user");
    expect(band).not.toBeNull();
    expect(band?.querySelector("svg.lucide-message-square")).toBeNull();
    expect(band).toHaveTextContent("检查前端构建");
    const head = container.querySelector(".ws321-head");
    expect(head).toHaveTextContent("Larness");
    expect(head?.querySelector(".ws321-brand-mark")).not.toBeNull();
    // A plain answer with no records shows only the signature, not an empty toggle.
    expect(within(head as HTMLElement).queryByRole("button")).toBeNull();
  });

  it("shows completed calls and duration beside the signature and expands tool records", () => {
    seed([
      {
        id: "u",
        kind: "message",
        role: "user",
        text: "检查构建",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
        durationMs: 4_000,
      },
      makeTool({ id: "t1:1", summary: "读取 package.json", durationMs: 84 }),
      makeTool({
        id: "t1:2",
        name: "run_command",
        summary: "pnpm build",
        durationMs: 3_421,
      }),
      {
        id: "plan-1",
        kind: "plan",
        turnId: "t1",
        title: "构建计划",
        createdAt: 3,
        steps: [{ id: "step-1", title: "执行构建", status: "done" }],
      },
      {
        id: "a",
        kind: "message",
        role: "assistant",
        text: "构建通过。",
        createdAt: 4,
        turnId: "t1",
      },
    ]);

    render(<Timeline />);
    const summary = screen.getByRole("button", {
      name: "执行过程 · 已完成 · 2 次调用 · 4 秒，查看执行记录",
    });
    expect(summary).toHaveAttribute("data-tone", "answer");
    expect(summary.querySelector("svg.lucide-circle-check")).not.toBeNull();
    expect(summary).toHaveTextContent("已完成 · 2 次调用 · 4 秒");
    expect(summary).not.toHaveTextContent("步");

    fireEvent.click(summary);
    const record = screen.getByRole("region", { name: "执行过程详情" });
    expect(record.className).toContain("ws321-process-detail");
    // The expanded execution record sits directly above the plan card.
    const plan = screen.getByRole("list", { name: /计划 · 1\/1 · 构建计划/ });
    expect(record.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const first = within(record).getByRole("button", { name: /读取 package\.json/ });
    fireEvent.click(first);
    expect(within(record).getByText("read_file · 84 ms")).toBeVisible();
  });

  it("distinguishes unresolved failures from retried successes and keeps failed outcome wording", () => {
    seed([
      {
        id: "u",
        kind: "message",
        role: "user",
        text: "跑检查",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
        durationMs: 1_000,
      },
      makeTool({ id: "t1:retried", status: "error", retried: true, summary: "第一次" }),
      makeTool({ id: "t1:failed", status: "error", summary: "第二次" }),
      makeTool({ id: "t1:done", summary: "成功" }),
      {
        id: "a",
        kind: "message",
        role: "assistant",
        text: "检查完成。",
        createdAt: 5,
        turnId: "t1",
      },
    ]);

    const view = render(<Timeline />);
    const completed = screen.getByRole("button", { name: /执行过程 · 已完成/ });
    expect(completed).toHaveTextContent(
      "已完成 · 3 次调用 · 1 秒 · 1 次失败未解决 · 1 次已重试成功",
    );
    expect(completed).toHaveAttribute("data-tone", "answer");
    view.unmount();

    seed([
      {
        id: "u",
        kind: "message",
        role: "user",
        text: "构建失败",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "failed",
        durationMs: 3_500,
      },
      makeTool({ id: "t1:failed", status: "error", summary: "pnpm build" }),
      makeTool({ id: "t1:read", summary: "读取入口" }),
    ]);

    render(<Timeline />);
    const failed = screen.getByRole("button", { name: /执行过程 · 执行失败/ });
    expect(failed).toHaveTextContent("执行失败 · 1 次调用失败");
    expect(failed).toHaveAttribute("data-tone", "fail");
    expect(failed.querySelector("svg.lucide-circle-alert")).not.toBeNull();
  });

  it("shows same-turn waiting state first and reports missing state as syncing", () => {
    seed([
      {
        id: "u",
        kind: "message",
        role: "user",
        text: "部署",
        createdAt: 1,
        turnId: "t1",
      },
      {
        id: "approval",
        kind: "approval",
        turnId: "t1",
        summary: "部署 web-prod",
        status: "pending",
        createdAt: 2,
      },
    ]);

    const view = render(<Timeline />);
    const waitingHead = document.querySelector(".ws321-head");
    expect(waitingHead).toHaveTextContent("等待批准");
    // No tools/records yet: status is static, never an empty toggle button.
    expect(within(waitingHead as HTMLElement).queryByRole("button")).toBeNull();
    view.unmount();

    seed([{ id: "u", kind: "message", role: "user", text: "只有提问", createdAt: 1 }]);
    render(<Timeline />);
    expect(document.querySelector(".ws321-head")).toHaveTextContent("状态待同步");
  });

  it("does not borrow a pending approval from a finished turn", () => {
    seed([
      {
        id: "u1",
        kind: "message",
        role: "user",
        text: "第一轮",
        createdAt: 1,
        turnId: "t1",
        turnOutcome: "completed",
      },
      { id: "a1", kind: "message", role: "assistant", text: "完成", createdAt: 2, turnId: "t1" },
      {
        id: "approval",
        kind: "approval",
        turnId: "t1",
        summary: "旧审批",
        status: "pending",
        createdAt: 3,
      },
      { id: "u2", kind: "message", role: "user", text: "第二轮", createdAt: 4, turnId: "t2" },
    ]);

    render(<Timeline />);
    const heads = document.querySelectorAll(".ws321-head");
    expect(heads[1]).toHaveTextContent("状态待同步");
    expect(heads[1]).not.toHaveTextContent("等待批准");
  });

  it("reports a disconnected active turn as syncing and recovers with server facts", () => {
    const tool = makeTool({ id: "t1:run", status: "running", summary: "pnpm build" });
    seed(
      [{ id: "u", kind: "message", role: "user", text: "构建", createdAt: 1, turnId: "t1" }, tool],
      turnState("running", "t1", Date.now()),
      "reconnecting",
    );

    render(<Timeline />);
    const syncing = screen.getByRole("button", { name: /执行过程 · 状态待同步/ });
    expect(syncing).toHaveTextContent("状态待同步");
    expect(syncing).toHaveTextContent("最后已知：执行中");
    expect(screen.queryByText(/已完成/)).toBeNull();

    act(() => {
      useTimelineStore.setState({ connection: "connected" });
    });
    const running = screen.getByRole("button", { name: /执行过程 · 执行中/ });
    expect(running).toHaveTextContent("执行中");
    expect(running).toHaveAttribute("data-tone", "running");
    expect(running.querySelector("svg.lucide-loader-circle")).toHaveClass("animate-spin");
  });
});

describe("165 copy and markdown", () => {
  it("keeps the reply copy button icon-only with an accessible name and toast feedback", async () => {
    const timestamp = new Date("2026-12-25T07:07:00Z").getTime();
    seed([
      {
        id: "a",
        kind: "message",
        role: "assistant",
        text: "构建通过。",
        createdAt: timestamp,
        streaming: false,
      },
    ]);
    const view = render(<Timeline />);
    const copy = screen.getByRole("button", { name: "复制答复" });
    expect(copy.textContent?.trim()).toBe("");
    expect(copy.querySelector("svg")).not.toBeNull();
    expect(screen.queryByText("复制回复")).toBeNull();
    const time = copy.nextElementSibling;
    expect(time?.tagName).toBe("TIME");
    expect(time).toHaveTextContent(/\d{2}:\d{2}/);

    fireEvent.click(copy);
    expect(await screen.findByText("已复制")).toBeVisible();
    expect(copyText).toHaveBeenCalledWith("构建通过。");
    expect(copy.textContent?.trim()).toBe("");

    vi.mocked(copyText).mockRejectedValueOnce(new Error("denied"));
    fireEvent.click(copy);
    expect(await screen.findByText("复制失败，请手动选择文本")).toBeVisible();
    expect(copy.textContent?.trim()).toBe("");
    view.unmount();
  });

  it("renders a chat code block with declared language and copies only the code", async () => {
    const { container } = render(
      <MarkdownText variant="chat" text={"```bash\npnpm build\nline 2\n```"} />,
    );
    const block = container.querySelector(".ws-chat-code-block");
    expect(block).not.toBeNull();
    expect(block).toHaveTextContent("bash");
    const copy = screen.getByRole("button", { name: "复制代码" });
    expect(copy).toBeVisible();
    expect(copy).toHaveTextContent("复制代码");
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(copyText).toHaveBeenCalledWith("pnpm build\nline 2\n");

    const noLanguage = render(<MarkdownText variant="chat" text={"```\nplain\n```"} />);
    expect(noLanguage.container.querySelector(".ws-chat-code-language")).toBeNull();
    expect(noLanguage.container.querySelector(".ws-chat-code-block")).toHaveTextContent("plain");
  });

  it("keeps document markdown free of chat-only code toolbars", () => {
    render(<MarkdownText text={"```bash\npnpm build\n```"} />);
    expect(screen.queryByRole("button", { name: "复制代码" })).toBeNull();
  });

  it("keeps chat headings, tables and workspace file links semantic", () => {
    const open = vi.fn();
    render(
      <FileLinkProvider onOpen={open}>
        <MarkdownText
          variant="chat"
          text={
            "# 一级\n\n## 二级\n\n### 三级\n\n| 名称 | 状态 |\n| --- | --- |\n| 构建 | 通过 |\n\n见 [编辑器](./src/app.tsx:12)。"
          }
        />
      </FileLinkProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "一级" })).toBeVisible();
    expect(screen.getByRole("heading", { level: 2, name: "二级" })).toBeVisible();
    expect(screen.getByRole("heading", { level: 3, name: "三级" })).toBeVisible();
    expect(screen.getByRole("table").parentElement).toHaveClass("ws-chat-table-wrap");
    const link = screen.getByRole("link", { name: "编辑器" });
    fireEvent.click(link);
    expect(open).toHaveBeenCalledWith("src/app.tsx");
  });

  it("folds long prompts by actual overflow and toggles expand/collapse", () => {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains("ws321-msg-text") ? 300 : 0;
      },
    });
    try {
      seed([
        {
          id: "u",
          kind: "message",
          role: "user",
          text: Array.from({ length: 12 }, (_, index) => `第 ${index + 1} 行`).join("\n"),
          createdAt: 1,
          turnId: "t1",
        },
      ]);
      render(<Timeline />);
      const toggle = screen.getByRole("button", { name: "展开消息" });
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      const clip = document.querySelector(".ws321-msg-text-clip");
      expect(clip).toHaveClass("is-collapsed");
      fireEvent.click(toggle);
      expect(screen.getByRole("button", { name: "收起" })).toHaveAttribute("aria-expanded", "true");
      expect(document.querySelector(".ws321-msg-text-clip")).not.toHaveClass("is-collapsed");
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, "scrollHeight", original);
    }
  });
});
