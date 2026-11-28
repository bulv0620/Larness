import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ProjectResourceSidebar } from "@/components/layout/ProjectResourceSidebar";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore } from "@/stores/windowStore";

vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({ data: { projects: [], sessions: [], gitChanges: [] } }),
}));
vi.mock("@/components/sections/FileTreePanel", () => ({
  FileTreePanel: () => <span>file body</span>,
}));

const projectId = "prj_tabs";
const head = "a".repeat(40);
const mergeHash = "b".repeat(40);

beforeEach(() => {
  useNavigationStore.setState({ projectId, resourceTab: "files" });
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

function renderSidebar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ProjectResourceSidebar />
    </QueryClientProvider>,
  );
}

function calls(fetchMock: ReturnType<typeof vi.fn>, path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes(path)).length;
}

it("reads Git status only when a Git segment is active and history only in history", async () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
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

  renderSidebar();
  expect(screen.getByText("file body")).toBeVisible();
  expect(calls(fetchMock, "/git/status")).toBe(0);
  expect(calls(fetchMock, "/git/log")).toBe(0);

  fireEvent.mouseDown(await screen.findByRole("tab", { name: /^更改/ }));
  await waitFor(() => expect(screen.getByText("a.txt")).toBeVisible());
  expect(calls(fetchMock, "/git/status")).toBe(1);
  expect(calls(fetchMock, "/git/log")).toBe(0);

  fireEvent.mouseDown(screen.getByRole("tab", { name: /^历史/ }));
  expect(await screen.findByText("history commit")).toBeVisible();
  expect(calls(fetchMock, "/git/log")).toBe(1);
});

it("keeps the commit draft and expanded commits while switching segments", async () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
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

  renderSidebar();
  fireEvent.mouseDown(await screen.findByRole("tab", { name: /^更改/ }));
  const draft = await screen.findByLabelText("提交信息");
  fireEvent.change(draft, { target: { value: "half typed message" } });

  fireEvent.mouseDown(screen.getByRole("tab", { name: /^历史/ }));
  fireEvent.click(await screen.findByRole("button", { name: /expandable commit/ }));
  expect(await screen.findByText("b.txt")).toBeVisible();
  const detailCalls = calls(fetchMock, `/git/commits/${mergeHash}`);

  fireEvent.mouseDown(screen.getByRole("tab", { name: /^更改/ }));
  expect(screen.getByLabelText("提交信息")).toHaveValue("half typed message");

  fireEvent.mouseDown(screen.getByRole("tab", { name: /^历史/ }));
  expect(screen.getByText("b.txt")).toBeVisible();
  expect(calls(fetchMock, `/git/commits/${mergeHash}`)).toBe(detailCalls);
});

it("shows the same quiet empty state in both Git segments", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/presence")) return json({ available: true, repository: true });
    if (url.includes("/git/status")) return json({ error: { code: "GIT_UNAVAILABLE" } }, 503);
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);

  renderSidebar();
  fireEvent.mouseDown(await screen.findByRole("tab", { name: /^更改/ }));
  const changesPanel = document.getElementById("resource-changes");
  if (!changesPanel) throw new Error("Missing resource-changes panel");
  expect(await within(changesPanel).findByText("Git 暂不可用")).toBeVisible();

  fireEvent.mouseDown(screen.getByRole("tab", { name: /^历史/ }));
  const historyPanel = document.getElementById("resource-history");
  if (!historyPanel) throw new Error("Missing resource-history panel");
  expect(await within(historyPanel).findByText("Git 暂不可用")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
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
    renderSidebar();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    expect(calls(fetchMock, "/git/status")).toBe(0);

    fireEvent.mouseDown(screen.getByRole("tab", { name: /^更改/ }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(calls(fetchMock, "/git/status")).toBe(1);

    fireEvent.mouseDown(screen.getByRole("tab", { name: /^历史/ }));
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

it("shows only files outside a Git repository and reads no Git state", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/presence")) return json({ available: true, repository: false });
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);

  renderSidebar();
  await waitFor(() => expect(calls(fetchMock, "/git/presence")).toBe(1));
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
  expect(document.getElementById("resource-changes")).toBeNull();
  expect(document.getElementById("resource-history")).toBeNull();
  expect(screen.getByText("file body")).toBeVisible();
  expect(calls(fetchMock, "/git/status")).toBe(0);
  expect(calls(fetchMock, "/git/log")).toBe(0);
});

it("adds the segments when the project becomes a Git repository", async () => {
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
    renderSidebar();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("file body")).toBeVisible();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_100);
    });
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByRole("tab", { name: /^文件/ })).toHaveAttribute("aria-selected", "true");
  } finally {
    vi.useRealTimers();
  }
});

it("drops the segments and returns to files when the repository disappears", async () => {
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
    useNavigationStore.setState({ resourceTab: "changes" });
    renderSidebar();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    expect(useNavigationStore.getState().resourceTab).toBe("changes");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_100);
    });
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(useNavigationStore.getState().resourceTab).toBe("files");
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

  renderSidebar();
  await waitFor(() => expect(calls(fetchMock, "/git/presence")).toBe(1));
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("file body")).toBeVisible();
});
