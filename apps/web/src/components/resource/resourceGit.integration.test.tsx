import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

function renderWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <QueryClientProvider client={client}>
        <ResourceWorkspace layout="split" visible />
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
  return within(document.querySelector<HTMLElement>(".res321-git-panel") as HTMLElement).getByRole(
    "tab",
    { name },
  );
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

it("shows the same quiet empty state in both Git segments", async () => {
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

  fireEvent.click(segmentTab("历史"));
  const historyPanel = document.getElementById("git-segment-panel-history");
  if (!historyPanel) throw new Error("Missing git-segment-panel-history");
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
