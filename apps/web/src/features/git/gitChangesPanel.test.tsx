import type { GitActionView, GitStatusView } from "@larness/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GitChangesPanel } from "@/components/sections/GitChangesPanel";
import { useWindowStore } from "@/stores/windowStore";

const projectId = "prj_git";
function statusView(staged = false): GitStatusView {
  return {
    branch: "main",
    head: "a".repeat(40),
    upstream: "origin/main",
    ahead: 0,
    behind: 0,
    staged: staged ? [{ path: "a.txt", origPath: null, status: "modified" }] : [],
    unstaged: staged ? [] : [{ path: "a.txt", origPath: null, status: "modified" }],
    untracked: ["new.txt"],
    conflicts: [],
    snapshotVersion: "snap-1",
  };
}
function action(
  status: GitActionView["status"],
  kind: GitActionView["kind"] = "push",
): GitActionView {
  return {
    id: "act_1",
    projectId,
    kind,
    risk: "L2",
    status,
    params: { action: "push" },
    paramsHash: "hash",
    snapshotVersion: "snap-1",
    requestedBy: "client",
    decidedBy: null,
    expiresAt: Date.now() + 60_000,
    decidedAt: null,
    startedAt: null,
    endedAt: null,
    result: null,
    createdAt: Date.now(),
  };
}

function renderPanel({
  active = true,
  mode = "all",
  layout = "split",
}: {
  active?: boolean;
  mode?: "all" | "worktree" | "staged";
  layout?: "split" | "compact" | "narrow" | "mobile";
} = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <GitChangesPanel projectId={projectId} active={active} mode={mode} layout={layout} />
    </QueryClientProvider>,
  );
}

it("shows real Git status, stages explicit row paths and commits staged content", async () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
  let staged = false;
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.includes("/git/status"))
      return new Response(JSON.stringify(statusView(staged)), { status: 200 });
    if (url.includes("/git/branches"))
      return new Response(
        JSON.stringify({
          items: [{ name: "main", current: true, head: "a".repeat(40) }],
        }),
        { status: 200 },
      );
    if (url.includes("/git/actions")) {
      const body = JSON.parse(String(options?.body)) as { action: string };
      if (body.action === "add") staged = true;
      return new Response(
        JSON.stringify(action("PREPARED", body.action as GitActionView["kind"])),
        {
          status: 201,
        },
      );
    }
    if (url.includes("/execute"))
      return new Response(JSON.stringify(action("COMPLETED", "add")), { status: 200 });
    return new Response(JSON.stringify({}), { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  renderPanel();
  await waitFor(() => expect(screen.getAllByText("main").length).toBeGreaterThan(0));
  expect(screen.getByText("a.txt")).toBeVisible();
  expect(screen.getByRole("button", { name: /提交已暂存/ })).toBeDisabled();
  expect(screen.queryByLabelText("新分支名")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "管理分支" }));
  expect(screen.getByLabelText("切换分支")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "关闭分支管理" }));
  fireEvent.click(screen.getByRole("button", { name: "查看差异 a.txt" }));
  expect(useWindowStore.getState().windows[0]?.tabs[0]).toMatchObject({
    projectId,
    git: { path: "a.txt", staged: false },
  });
  fireEvent.click(screen.getByRole("button", { name: "暂存 a.txt" }));
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/git/actions"),
      expect.anything(),
    ),
  );
  await waitFor(() => expect(screen.getByText("已暂存")).toBeVisible());
  const stagedRequest = fetchMock.mock.calls.find(
    ([url, options]) =>
      url.includes("/git/actions") && JSON.parse(String(options?.body)).action === "add",
  );
  expect(JSON.parse(String(stagedRequest?.[1]?.body))).toEqual({ action: "add", paths: ["a.txt"] });
  fireEvent.change(screen.getByLabelText("提交信息"), { target: { value: "commit from ui" } });
  fireEvent.click(screen.getByRole("button", { name: /提交已暂存/ }));
  await waitFor(() => expect(screen.getByLabelText("提交信息")).toHaveValue(""));
  const commitRequest = fetchMock.mock.calls.find(
    ([url, options]) =>
      url.includes("/git/actions") && JSON.parse(String(options?.body)).action === "commit",
  );
  expect(JSON.parse(String(commitRequest?.[1]?.body))).toEqual({
    action: "commit",
    message: "commit from ui",
  });
});

it.each([
  ["推送", "push"],
  ["拉取（仅快进）", "pull"],
])("executes %s once without an approval card", async (label, kind) => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
  let finish: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const fetchMock = vi.fn(async (url: string, _options?: RequestInit) => {
    if (url.includes("/git/status"))
      return new Response(JSON.stringify(statusView(false)), { status: 200 });
    if (url.includes("/git/branches"))
      return new Response(
        JSON.stringify({ items: [{ name: "main", current: true, head: "a".repeat(40) }] }),
        {
          status: 200,
        },
      );
    if (url.includes("/git/remote-actions")) {
      await gate;
      return new Response(JSON.stringify(action("COMPLETED")), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  renderPanel();
  const button = await screen.findByRole("button", { name: label });
  expect(screen.getByText("origin/main")).toBeVisible();
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
  expect(button).toBeDisabled();
  expect(screen.queryByRole("region", { name: "Git 操作审批" })).not.toBeInTheDocument();
  finish?.();
  await waitFor(() => expect(button).toBeEnabled());
  const writes = fetchMock.mock.calls.filter(([, options]) => options?.method === "POST");
  expect(writes).toHaveLength(1);
  expect(writes[0]?.[0]).toContain("/git/remote-actions");
  expect(JSON.parse(String(writes[0]?.[1]?.body))).toEqual({
    action: kind,
    expectedSnapshot: "snap-1",
    requestId: expect.any(String),
  });
});

it("keeps branch, sync and remote actions in one footer toolbar", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/status"))
        return new Response(JSON.stringify(statusView(false)), { status: 200 });
      if (url.includes("/git/branches"))
        return new Response(
          JSON.stringify({ items: [{ name: "main", current: true, head: "a".repeat(40) }] }),
          { status: 200 },
        );
      return new Response(JSON.stringify({}), { status: 404 });
    }),
  );
  renderPanel();

  const toolbar = await screen.findByRole("toolbar", { name: "Git 操作" });
  expect(within(toolbar).getByRole("button", { name: "管理分支" })).toHaveTextContent("main");
  expect(within(toolbar).getByText("↓0 ↑0")).toBeVisible();
  expect(within(toolbar).getByRole("button", { name: "推送" })).toBeVisible();
});

it("shows the missing upstream before enabling remote actions and explains credential failures", async () => {
  let upstream: string | null = null;
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/status"))
      return new Response(JSON.stringify({ ...statusView(), upstream }));
    if (url.includes("/git/branches")) return new Response(JSON.stringify({ items: [] }));
    return new Response(JSON.stringify({ error: { code: "GIT_AUTH_REQUIRED" } }), { status: 409 });
  });
  vi.stubGlobal("fetch", fetchMock);
  renderPanel();
  const push = await screen.findByRole("button", { name: "推送" });
  expect(screen.getByText("未设置上游")).toBeVisible();
  expect(push).toBeDisabled();
  expect(screen.getByRole("button", { name: "拉取（仅快进）" })).toBeDisabled();
  upstream = "origin/main";
  fireEvent.click(screen.getByRole("button", { name: "刷新 Git" }));
  await waitFor(() => expect(push).toBeEnabled());
  fireEvent.click(push);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "检查运行 Larness 的主机上的 Git 凭据",
  );
  await waitFor(() => expect(push).toBeEnabled());
});

it("shows unavailable Git as a failure state with retry without repository actions", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({ error: { code: "GIT_UNAVAILABLE", message: "unavailable" } }),
          { status: 503 },
        ),
    ),
  );
  renderPanel();
  expect(await screen.findByText("Git 暂不可用")).toBeVisible();
  expect(screen.getByRole("button", { name: "重试" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "推送" })).not.toBeInTheDocument();
});

it("keeps refresh feedback on the button without inserting a processing row", async () => {
  let reads = 0;
  let finish: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/status")) {
        if (++reads > 1) await gate;
        return new Response(JSON.stringify(statusView()), { status: 200 });
      }
      if (url.includes("/git/branches"))
        return new Response(
          JSON.stringify({ items: [{ name: "main", current: true, head: "a".repeat(40) }] }),
          { status: 200 },
        );
      return new Response("{}", { status: 404 });
    }),
  );
  renderPanel();
  const refresh = await screen.findByRole("button", { name: "刷新 Git" });
  fireEvent.click(refresh);
  await waitFor(() => expect(refresh).toBeDisabled());
  expect(refresh).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText("正在处理…")).not.toBeInTheDocument();
  expect(screen.getByText("a.txt")).toBeVisible();
  finish?.();
  await waitFor(() => expect(refresh).toBeEnabled());
  expect(refresh).toHaveAttribute("aria-busy", "false");
});

it("unstages exact paths and only discards an untracked file after confirmation", async () => {
  let staged = true,
    removed = false,
    kind: GitActionView["kind"] = "unstage";
  const mutations: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, options?: RequestInit) => {
      if (url.includes("/git/status"))
        return new Response(
          JSON.stringify({ ...statusView(staged), untracked: removed ? [] : ["new.txt"] }),
          { status: 200 },
        );
      if (url.includes("/git/branches"))
        return new Response(
          JSON.stringify({ items: [{ name: "main", current: true, head: "a".repeat(40) }] }),
          { status: 200 },
        );
      if (url.includes("/git/actions")) {
        const body = JSON.parse(String(options?.body));
        mutations.push(body);
        kind = body.action;
        return new Response(JSON.stringify(action("PREPARED", kind)), { status: 201 });
      }
      if (url.includes("/execute")) {
        if (kind === "unstage") staged = false;
        if (kind === "discard") removed = true;
        return new Response(JSON.stringify(action("COMPLETED", kind)), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }),
  );
  renderPanel();
  fireEvent.click(await screen.findByRole("button", { name: "取消暂存 a.txt" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "暂存 a.txt" })).toBeEnabled());
  expect(mutations).toEqual([{ action: "unstage", paths: ["a.txt"] }]);
  fireEvent.click(screen.getByRole("button", { name: "放弃更改 new.txt" }));
  const dialog = await screen.findByRole("alertdialog", { name: "放弃更改？" });
  expect(dialog).toHaveTextContent("无法通过 Git 恢复");
  expect(mutations).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  expect(mutations).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "放弃更改 new.txt" }));
  fireEvent.click(await screen.findByRole("button", { name: "确认放弃" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "放弃更改 new.txt" })).toBeNull(),
  );
  expect(mutations).toEqual([
    { action: "unstage", paths: ["a.txt"] },
    { action: "discard", path: "new.txt", confirmed: true },
  ]);
});

it("names the writer that holds the project lock instead of generic retry advice", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/status"))
        return new Response(JSON.stringify(statusView(false)), { status: 200 });
      if (url.includes("/git/branches")) return new Response(JSON.stringify({ items: [] }));
      if (url.includes("/git/actions"))
        return new Response(JSON.stringify(action("PREPARED", "add")), { status: 201 });
      if (url.includes("/execute"))
        return new Response(
          JSON.stringify({
            error: { code: "GIT_CONFLICT", message: "Project is locked by another writer" },
          }),
          { status: 409 },
        );
      return new Response(JSON.stringify({}), { status: 404 });
    }),
  );
  renderPanel();
  fireEvent.click(await screen.findByRole("button", { name: "暂存 a.txt" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "项目正被其他写入者占用（Agent 运行或终端命令），请等它结束后重试。",
  );
});

it("does not read Git while the segment is not active", async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({}), { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);
  renderPanel({ active: false });
  expect(screen.getByText("读取 Git 状态…")).toBeVisible();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("shows mobile empty states for worktree and staged views", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/status"))
        return new Response(
          JSON.stringify({
            ...statusView(false),
            unstaged: [],
            untracked: [],
          }),
          { status: 200 },
        );
      if (url.includes("/git/branches")) return new Response(JSON.stringify({ items: [] }));
      return new Response(JSON.stringify({}), { status: 404 });
    }),
  );
  const worktree = renderPanel({ mode: "worktree", layout: "mobile" });
  const emptyWorktree = await screen.findByText("工作区干净");
  expect(emptyWorktree).toBeVisible();
  expect(emptyWorktree.closest("[data-empty-state]")).not.toBeNull();
  expect(screen.queryByText("工作区没有未暂存更改")).toBeNull();
  expect(screen.queryByText("新的修改会出现在这里。")).toBeNull();
  worktree.unmount();
  const staged = renderPanel({ mode: "staged", layout: "mobile" });
  const emptyStaged = await screen.findByText("暂存区为空");
  expect(emptyStaged).toBeVisible();
  expect(emptyStaged.closest("[data-empty-state]")).not.toBeNull();
  expect(screen.queryByText("先在「更改」中暂存要提交的文件。")).toBeNull();
  expect(screen.getByLabelText("提交信息")).toBeVisible();
  expect(staged.container.querySelector(".res321-git-commit")).not.toBeNull();
});

it("shows the repository boundary without reading Git when no project is selected", () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({}), { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GitChangesPanel projectId={null} active />
    </QueryClientProvider>,
  );
  expect(screen.getByText("暂无 Git 仓库")).toBeVisible();
  expect(screen.getByText("暂无 Git 仓库").closest("[data-empty-state]")).not.toBeNull();
  expect(screen.queryByLabelText("提交信息")).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("splits worktree and staged views and keeps the commit composer out of the change list", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/status"))
        return new Response(JSON.stringify(statusView(true)), { status: 200 });
      if (url.includes("/git/branches"))
        return new Response(
          JSON.stringify({ items: [{ name: "main", current: true, head: "a".repeat(40) }] }),
          { status: 200 },
        );
      return new Response(JSON.stringify({}), { status: 404 });
    }),
  );

  const worktree = renderPanel({ mode: "worktree" });
  expect(await screen.findByText("new.txt")).toBeVisible();
  expect(screen.queryByText("a.txt")).toBeNull();
  expect(worktree.container.querySelector(".res321-git-commit")).toBeNull();
  worktree.unmount();

  const staged = renderPanel({ mode: "staged" });
  expect(await screen.findByText("a.txt")).toBeVisible();
  expect(screen.queryByText("new.txt")).toBeNull();
  const commit = staged.container.querySelector(".res321-git-commit");
  const scroll = staged.container.querySelector(".res321-git-scroll");
  expect(commit).not.toBeNull();
  expect(scroll).not.toBeNull();
  if (commit && scroll) {
    expect(scroll.compareDocumentPosition(commit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
});

it("shows staged and unstaged groups for the same path and a single-line composer that grows for a multiline draft", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/status"))
        return new Response(
          JSON.stringify({
            ...statusView(false),
            staged: [{ path: "a.txt", origPath: null, status: "modified" }],
            unstaged: [{ path: "a.txt", origPath: null, status: "modified" }],
          }),
          { status: 200 },
        );
      if (url.includes("/git/branches"))
        return new Response(
          JSON.stringify({ items: [{ name: "main", current: true, head: "a".repeat(40) }] }),
          { status: 200 },
        );
      return new Response(JSON.stringify({}), { status: 404 });
    }),
  );

  const view = renderPanel({ mode: "all" });
  await screen.findAllByText("a.txt");
  const stagedSummary = screen.getByText("已暂存", { exact: true });
  const unstagedSummary = screen.getByText("未暂存", { exact: true });
  const stagedGroup = stagedSummary.closest("details");
  const unstagedGroup = unstagedSummary.closest("details");
  expect(stagedGroup).not.toBeNull();
  expect(unstagedGroup).not.toBeNull();
  if (!stagedGroup || !unstagedGroup) throw new Error("missing change groups");
  expect(
    stagedGroup.compareDocumentPosition(unstagedGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    within(stagedGroup).getByRole("button", { name: "查看差异 a.txt（已暂存）" }),
  ).toBeVisible();
  expect(within(unstagedGroup).getByRole("button", { name: "查看差异 a.txt" })).toBeVisible();

  const scroll = view.container.querySelector(".res321-git-scroll");
  const commit = view.container.querySelector(".res321-git-commit");
  expect(scroll).not.toBeNull();
  expect(commit).not.toBeNull();
  if (scroll && commit) {
    expect(scroll.compareDocumentPosition(commit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  const input = screen.getByLabelText("提交信息");
  expect(input).toHaveAttribute("rows", "1");
  expect(input).not.toHaveClass("is-multiline");
  fireEvent.change(input, { target: { value: "line one\nline two\nline three" } });
  expect(input).toHaveValue("line one\nline two\nline three");
  expect(input).toHaveAttribute("rows", "3");
  expect(input).toHaveClass("is-multiline");
  fireEvent.change(input, { target: { value: "single again" } });
  expect(input).toHaveAttribute("rows", "1");
  expect(input).not.toHaveClass("is-multiline");

  // Staging is never implied: both rows stay visible for the same path and the
  // commit button reports only the staged count.
  expect(screen.getByRole("button", { name: "提交已暂存 (1)" })).toBeEnabled();
  fireEvent.change(input, { target: { value: "" } });
  expect(screen.getByRole("button", { name: "提交已暂存 (1)" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "暂存 a.txt" })).toBeVisible();
  expect(screen.getByRole("button", { name: "取消暂存 a.txt" })).toBeVisible();
});

it("uses flat mobile rows with visible stage and discard actions and selected state", async () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/status"))
        return new Response(JSON.stringify(statusView(false)), { status: 200 });
      if (url.includes("/git/branches"))
        return new Response(
          JSON.stringify({ items: [{ name: "main", current: true, head: "a".repeat(40) }] }),
          { status: 200 },
        );
      return new Response(JSON.stringify({}), { status: 404 });
    }),
  );
  const view = renderPanel({
    mode: "worktree",
    layout: "mobile",
  });
  const row = await screen.findByRole("button", { name: "查看差异 a.txt" });
  expect(row.closest(".res321-git-mobile-row")).not.toBeNull();
  const stage = view.container.querySelector<HTMLButtonElement>(".res321-git-mobile-row");
  expect(stage?.querySelector(".res321-git-mobile-op")).not.toBeNull();
  expect(screen.getByRole("button", { name: "暂存 a.txt" })).toHaveTextContent("暂存");
  expect(screen.getByRole("button", { name: "放弃更改 new.txt" })).toBeVisible();
  expect(view.container.querySelector(".res321-git-toolbar")).toBeNull();
  expect(screen.queryByLabelText("提交信息")).toBeNull();
});
