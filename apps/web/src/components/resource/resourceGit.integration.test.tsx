import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import { DEFAULT_RESOURCE_LAYOUT, useResourceLayoutStore } from "@/stores/resourceLayoutStore";
import {
  DEFAULT_RESOURCE_WORKSPACE_STATE,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
import { ResourceWorkspace } from "./ResourceWorkspace";

vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({
    data: {
      projects: [{ id: "prj_tabs", name: "tabs", git: true }],
      sessions: [{ id: "ses_tabs", title: "Tabs", projectId: "prj_tabs" }],
      host: {
        cpuPercent: 0,
        memoryUsedBytes: 0,
        memoryTotalBytes: 0,
        diskUsedBytes: 0,
        diskTotalBytes: 0,
        sampledAt: 0,
      },
      services: [],
      terminals: [],
      gitChanges: [],
    },
    status: "ready",
  }),
}));
vi.mock("@/components/sections/FileTreePanel", () => ({
  FileTreePanel: () => <span>file body</span>,
}));

const projectId = "prj_tabs";
const head = "a".repeat(40);
const mergeHash = "b".repeat(40);

beforeEach(() => {
  localStorage.clear();
  useNavigationStore.setState({ projectId, sessionId: "ses_tabs", resourceTab: "files" });
  useResourceLayoutStore.setState({ ...DEFAULT_RESOURCE_LAYOUT });
  useResourceWorkspaceStore.setState({
    ...DEFAULT_RESOURCE_WORKSPACE_STATE,
    initialized: true,
  });
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function statusBody(overrides: Record<string, unknown> = {}) {
  return {
    branch: "main",
    head,
    upstream: "origin/main",
    ahead: 0,
    behind: 0,
    staged: [],
    unstaged: [{ path: "a.txt", origPath: null, status: "modified" }],
    untracked: [],
    conflicts: [],
    snapshotVersion: "snap-1",
    ...overrides,
  };
}

function renderWorkspace(layout: "split" | "compact" | "narrow" | "mobile" = "split") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <QueryClientProvider client={client}>
        <ResourceWorkspace layout={layout} visible />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function calls(fetchMock: ReturnType<typeof vi.fn>, path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes(path)).length;
}

function gitTab() {
  return screen.getByRole("tab", { name: "Git" });
}

function segmentTab(name: "更改" | "历史") {
  const panel = document.querySelector<HTMLElement>(".res321-git-panel");
  const root = panel?.closest<HTMLElement>("aside") ?? panel;
  if (!root) throw new Error("Missing git panel");
  return within(root).getByRole("tab", { name });
}

it("reads Git status only when the Git workspace segment is active and history only in history", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/presence")) return json({ available: true, repository: true });
    if (url.includes("/git/status")) return json(statusBody());
    if (url.includes("/git/branches")) return json({ items: [] });
    if (url.includes("/git/log"))
      return json({
        items: [
          {
            hash: mergeHash,
            shortHash: mergeHash.slice(0, 7),
            author: "Ada",
            email: "ada@example.com",
            timestamp: Date.now() - 60_000,
            subject: "history commit",
            parents: [head],
            refs: [],
          },
        ],
      });
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);

  renderWorkspace();
  expect(screen.getByText("file body")).toBeVisible();
  await waitFor(() => expect(gitTab()).toBeVisible());
  expect(calls(fetchMock, "/git/status")).toBe(0);
  expect(calls(fetchMock, "/git/log")).toBe(0);

  fireEvent.click(gitTab());
  await waitFor(() => expect(screen.getByText("a.txt")).toBeVisible());
  expect(calls(fetchMock, "/git/status")).toBe(1);
  expect(calls(fetchMock, "/git/log")).toBe(0);

  fireEvent.click(segmentTab("历史"));
  expect(await screen.findByText("history commit")).toBeVisible();
  expect(calls(fetchMock, "/git/log")).toBe(1);
});

it("keeps the commit draft and expanded commits while switching Git segments", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/presence")) return json({ available: true, repository: true });
    if (url.includes("/git/status")) return json(statusBody());
    if (url.includes("/git/branches")) return json({ items: [] });
    if (url.includes("/git/log"))
      return json({
        items: [
          {
            hash: mergeHash,
            shortHash: mergeHash.slice(0, 7),
            author: "Ada",
            email: "ada@example.com",
            timestamp: Date.now() - 60_000,
            subject: "expandable commit",
            parents: [head],
            refs: [],
          },
        ],
      });
    if (url.includes(`/git/commits/${mergeHash}`))
      return json({
        hash: mergeHash,
        shortHash: mergeHash.slice(0, 7),
        parents: [head],
        base: head,
        author: "Ada",
        email: "ada@example.com",
        timestamp: Date.now() - 60_000,
        subject: "expandable commit",
        filesTruncated: false,
        files: [{ path: "b.txt", origPath: null, status: "modified" }],
      });
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);

  renderWorkspace();
  await waitFor(() => expect(gitTab()).toBeVisible());
  fireEvent.click(gitTab());
  await waitFor(() => expect(screen.getByText("a.txt")).toBeVisible());
  const draft = await screen.findByLabelText("提交信息");
  fireEvent.change(draft, { target: { value: "half typed message" } });

  fireEvent.click(segmentTab("历史"));
  fireEvent.click(await screen.findByRole("button", { name: /expandable commit/ }));
  expect(await screen.findByText("b.txt")).toBeVisible();
  const detailCalls = calls(fetchMock, `/git/commits/${mergeHash}`);

  fireEvent.click(segmentTab("更改"));
  expect(screen.getByLabelText("提交信息")).toHaveValue("half typed message");

  fireEvent.click(segmentTab("历史"));
  expect(screen.getByText("b.txt")).toBeVisible();
  expect(calls(fetchMock, `/git/commits/${mergeHash}`)).toBe(detailCalls);
});

it("shows the same failure state with retry in both Git segments", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/presence")) return json({ available: true, repository: true });
    if (url.includes("/git/status")) return json({ error: { code: "GIT_UNAVAILABLE" } }, 503);
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);

  renderWorkspace();
  await waitFor(() => expect(gitTab()).toBeVisible());
  fireEvent.click(gitTab());
  const changesPanel = document.getElementById("git-segment-panel-changes");
  if (!changesPanel) throw new Error("Missing git-segment-panel-changes");
  expect(await within(changesPanel).findByText("Git 暂不可用")).toBeVisible();
  expect(within(changesPanel).getByRole("alert")).toBeVisible();
  expect(within(changesPanel).getByRole("button", { name: "重试" })).toBeVisible();
  expect(changesPanel.querySelector("[data-empty-state]")).toBeNull();

  fireEvent.click(segmentTab("历史"));
  const historyPanel = document.getElementById("git-segment-panel-history");
  if (!historyPanel) throw new Error("Missing git-segment-panel-history");
  expect(await within(historyPanel).findByText("Git 暂不可用")).toBeVisible();
  expect(within(historyPanel).getByRole("alert")).toBeVisible();
  expect(within(historyPanel).getByRole("button", { name: "重试" })).toBeVisible();
  expect(historyPanel.querySelector("[data-empty-state]")).toBeNull();
  expect(calls(fetchMock, "/git/log")).toBe(0);
});

it("polls Git status from exactly one segment", async () => {
  vi.useFakeTimers();
  try {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/git/presence")) return json({ available: true, repository: true });
      if (url.includes("/git/status")) return json(statusBody());
      if (url.includes("/git/branches")) return json({ items: [] });
      if (url.includes("/git/log"))
        return json({
          items: [
            {
              hash: mergeHash,
              shortHash: mergeHash.slice(0, 7),
              author: "Ada",
              email: "ada@example.com",
              timestamp: Date.now() - 60_000,
              subject: "polling commit",
              parents: [head],
              refs: [],
            },
          ],
        });
      return json({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWorkspace();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    expect(calls(fetchMock, "/git/status")).toBe(0);

    fireEvent.click(gitTab());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(calls(fetchMock, "/git/status")).toBe(1);

    fireEvent.click(segmentTab("历史"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const afterSwitch = calls(fetchMock, "/git/status");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    expect(calls(fetchMock, "/git/status")).toBe(afterSwitch + 1);
  } finally {
    vi.useRealTimers();
  }
});

it("hides Git outside a Git repository and reads no Git state", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/presence")) return json({ available: true, repository: false });
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);

  renderWorkspace();
  await waitFor(() => expect(calls(fetchMock, "/git/presence")).toBe(1));
  expect(screen.queryByRole("tab", { name: "Git" })).toBeNull();
  expect(screen.getByText("file body")).toBeVisible();
  expect(calls(fetchMock, "/git/status")).toBe(0);
  expect(calls(fetchMock, "/git/log")).toBe(0);
});

it("adds the Git tab when the project becomes a repository", async () => {
  vi.useFakeTimers();
  try {
    let probes = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/git/presence")) {
        probes += 1;
        return json({ available: true, repository: probes > 1 });
      }
      if (url.includes("/git/status")) return json(statusBody());
      if (url.includes("/git/branches")) return json({ items: [] });
      return json({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWorkspace();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.queryByRole("tab", { name: "Git" })).toBeNull();
    expect(screen.getByText("file body")).toBeVisible();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_100);
    });
    expect(screen.getByRole("tab", { name: "Git" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "文件" })).toHaveAttribute("aria-selected", "true");
  } finally {
    vi.useRealTimers();
  }
});

it("drops Git and returns to files when the repository disappears", async () => {
  vi.useFakeTimers();
  try {
    let probes = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/git/presence")) {
        probes += 1;
        return json({ available: true, repository: probes === 1 });
      }
      if (url.includes("/git/status")) return json(statusBody());
      if (url.includes("/git/branches")) return json({ items: [] });
      return json({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWorkspace();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(gitTab());
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("git");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_100);
    });
    expect(screen.queryByRole("tab", { name: "Git" })).toBeNull();
    expect(useResourceWorkspaceStore.getState().activeTab).toBe("files");
    expect(screen.getByRole("tab", { name: "文件" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("file body")).toBeVisible();
  } finally {
    vi.useRealTimers();
  }
});

it("treats a failing presence probe as a non-repository", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/presence")) return json({ error: { code: "INTERNAL" } }, 500);
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);

  renderWorkspace();
  await waitFor(() => expect(calls(fetchMock, "/git/presence")).toBe(1));
  expect(screen.queryByRole("tab", { name: "Git" })).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("file body")).toBeVisible();
});

it("aligns mobile branch stats and keeps diff return selection and scroll", async () => {
  useNavigationStore.setState({ projectId, sessionId: "ses_tabs" });
  useResourceWorkspaceStore.setState({
    ...DEFAULT_RESOURCE_WORKSPACE_STATE,
    initialized: true,
    activeTab: "git",
  });
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/presence")) return json({ available: true, repository: true });
    if (url.includes("/git/status"))
      return json(
        statusBody({
          branch: "feat/git-align",
          upstream: "origin/feat/git-align",
          ahead: 2,
          behind: 1,
          staged: [{ path: "staged.txt", origPath: null, status: "modified" }],
          unstaged: [{ path: "src/note.txt", origPath: null, status: "modified" }],
          untracked: ["new.txt"],
        }),
      );
    if (url.includes("/git/branches"))
      return json({ items: [{ name: "feat/git-align", current: true, head }] });
    if (url.includes("/git/diff")) {
      return json({
        path: new URL(url, "http://localhost").searchParams.get("path") ?? "src/note.txt",
        staged: new URL(url, "http://localhost").searchParams.get("staged") === "true",
        diff: [
          "diff --git a/src/note.txt b/src/note.txt",
          "index 111..222 100644",
          "--- a/src/note.txt",
          "+++ b/src/note.txt",
          "@@ -1 +1,2 @@",
          " one",
          "+two",
        ].join("\n"),
        binary: false,
        truncated: false,
      });
    }
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);

  const view = renderWorkspace("mobile");
  const panel = document.querySelector<HTMLElement>(".res321-git-panel");
  if (!panel) throw new Error("Missing git panel");
  const branch = await within(panel).findByRole("button", { name: "管理分支" });
  expect(branch).toHaveTextContent("feat/git-align");
  const tabs = within(panel).getByRole("tablist", { name: "Git 视图" });
  expect(branch.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(
    within(panel)
      .getAllByRole("tab")
      .map((tab) => tab.getAttribute("aria-label")),
  ).toEqual(["更改", "历史"]);
  await waitFor(() => expect(within(panel).getByText("staged.txt")).toBeVisible());
  const summaries = within(panel).getAllByText(/^(已暂存|未暂存)$/);
  expect(summaries.map((node) => node.textContent)).toEqual(["已暂存", "未暂存"]);
  expect(within(panel).getByText("已暂存").closest("details")).toHaveTextContent("已暂存1");
  expect(within(panel).getByText("未暂存").closest("details")).toHaveTextContent("未暂存2");
  expect(within(panel).getByText("↓1 ↑2")).toBeVisible();
  fireEvent.click(branch);
  expect(await within(panel).findByRole("region", { name: "分支管理" })).toBeVisible();
  fireEvent.click(within(panel).getByRole("button", { name: "关闭分支管理" }));
  const user = userEvent.setup();
  await user.click(within(panel).getByRole("button", { name: "更多 Git 操作" }));
  expect(await screen.findByRole("menuitem", { name: "刷新 Git" })).toBeVisible();
  expect(screen.getByRole("menuitem", { name: "推送" })).toBeEnabled();
  expect(screen.getByRole("menuitem", { name: "拉取（仅快进）" })).toBeEnabled();
  await user.keyboard("{Escape}");
  const worktreeRow = await within(panel).findByRole("button", {
    name: "查看差异 src/note.txt",
  });
  expect(
    within(panel).getByRole("button", { name: "查看差异 staged.txt（已暂存）" }),
  ).toBeVisible();
  const scroll = panel.querySelector<HTMLElement>(".res321-git-scroll");
  if (!scroll) throw new Error("Missing git scroll");
  scroll.scrollTop = 240;
  fireEvent.scroll(scroll);

  fireEvent.click(worktreeRow);
  expect(await within(panel).findByRole("heading", { name: "文件差异" })).toBeVisible();
  expect(within(panel).getByRole("button", { name: "返回更改" })).toBeVisible();
  expect(
    within(panel).queryByRole("tablist", { name: "Git 视图", hidden: true }),
  ).not.toBeVisible();
  expect(within(panel).queryByRole("tablist", { name: "窗口 Tab", hidden: true })).toBeNull();
  await waitFor(() => {
    const view = panel.querySelector<HTMLElement>(".res321-diff-view");
    expect(view?.querySelector(".res321-diff-name")).toHaveTextContent("note.txt");
  });
  const diffView = panel.querySelector<HTMLElement>(".res321-diff-view");
  if (!diffView) throw new Error("Missing diff view");
  expect(diffView.querySelector(".res321-diff-dir")).toHaveTextContent("src");
  expect(diffView.querySelector(".res321-diff-stats")).toHaveTextContent("+1");
  expect(diffView.querySelector(".res321-diff-stats")).toHaveTextContent("−0");

  fireEvent.click(within(panel).getByRole("button", { name: "返回更改" }));
  expect(useResourceWorkspaceStore.getState().gitView).toBe("list");
  expect(panel.querySelector<HTMLElement>(".res321-git-scroll")?.scrollTop).toBe(240);
  const restored = within(panel).getByRole("button", { name: "查看差异 src/note.txt" });
  expect(restored).toHaveAttribute("aria-current", "true");
  expect(restored.closest(".res321-git-mobile-row")).toHaveClass("is-selected");

  const stagedRow = within(panel).getByRole("button", {
    name: "查看差异 staged.txt（已暂存）",
  });
  expect(within(panel).getByLabelText("提交信息")).toBeVisible();
  fireEvent.click(stagedRow);
  expect(await within(panel).findByRole("button", { name: "返回更改" })).toBeVisible();
  fireEvent.click(within(panel).getByRole("button", { name: "返回更改" }));
  expect(within(panel).getByLabelText("提交信息")).toBeVisible();
  view.unmount();
});
