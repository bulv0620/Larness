import type { GitStatusView } from "@larness/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GitHistoryPanel } from "@/components/sections/GitHistoryPanel";
import { useWindowStore } from "@/stores/windowStore";

const projectId = "prj_history_panel";
const head = "f".repeat(40);
const commitHash = "e".repeat(40);

function statusView(headValue: string | null = head): GitStatusView {
  return {
    branch: "main",
    head: headValue,
    upstream: "origin/main",
    ahead: 0,
    behind: 0,
    staged: [],
    unstaged: [],
    untracked: [],
    conflicts: [],
    snapshotVersion: "snap-1",
  };
}

function renderPanel({ active = true }: { active?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <GitHistoryPanel projectId={projectId} active={active} />
    </QueryClientProvider>,
  );
}

it("opens a revision tab for the file picked in the history list", async () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/status"))
      return new Response(JSON.stringify(statusView()), { status: 200 });
    if (url.includes("/git/log"))
      return new Response(
        JSON.stringify({
          items: [
            {
              hash: commitHash,
              shortHash: commitHash.slice(0, 7),
              author: "Ada",
              email: "ada@example.com",
              timestamp: Date.now() - 60_000,
              subject: "rename commit",
              parents: [head],
              refs: [],
            },
          ],
        }),
        { status: 200 },
      );
    if (url.includes(`/git/commits/${commitHash}/diff`))
      return new Response(
        JSON.stringify({
          path: "new.txt",
          commit: commitHash,
          base: head,
          origPath: null,
          diff: "+new line\n",
          binary: false,
          truncated: false,
        }),
        { status: 200 },
      );
    if (url.includes(`/git/commits/${commitHash}`))
      return new Response(
        JSON.stringify({
          hash: commitHash,
          shortHash: commitHash.slice(0, 7),
          parents: [head],
          base: head,
          author: "Ada",
          email: "ada@example.com",
          timestamp: Date.now() - 60_000,
          subject: "rename commit",
          filesTruncated: false,
          files: [{ path: "new.txt", origPath: null, status: "added" }],
        }),
        { status: 200 },
      );
    return new Response(JSON.stringify({}), { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  renderPanel();
  fireEvent.click(await screen.findByRole("button", { name: /rename commit/ }));
  fireEvent.click(await screen.findByRole("button", { name: /new\.txt/ }));
  const tab = useWindowStore.getState().windows[0]?.tabs[0];
  expect(tab?.git).toEqual({
    kind: "commit",
    path: "new.txt",
    commit: commitHash,
    base: head,
    origPath: null,
  });
  expect(tab?.title).toBe(`new.txt @ ${commitHash.slice(0, 7)}`);
  expect(tab?.resourceId).toBe(`diff:${projectId}:${commitHash}:new.txt`);
});

it("treats an empty repository as no history and never calls the log endpoint", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/status"))
      return new Response(JSON.stringify(statusView(null)), { status: 200 });
    return new Response(JSON.stringify({}), { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  renderPanel();
  expect(await screen.findByText("还没有提交")).toBeVisible();
  expect(screen.getByText("还没有提交").closest("[data-empty-state]")).not.toBeNull();
  expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/git/log"))).toHaveLength(0);
});

it("does not read Git or history while the segment is not active", () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({}), { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);
  renderPanel({ active: false });
  expect(screen.getByText("读取 Git 状态…")).toBeVisible();
  expect(fetchMock).not.toHaveBeenCalled();
});
