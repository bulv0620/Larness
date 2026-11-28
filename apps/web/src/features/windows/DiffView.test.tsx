import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DiffView } from "@/features/windows/DiffView";
import type { WindowTab } from "@/lib/windowTypes";

function renderDiff(tab: Partial<WindowTab> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const value: WindowTab = {
    id: "tab",
    kind: "git-diff",
    resourceId: "new file.txt",
    title: "new file.txt",
    projectId: "prj_1",
    sourceSessionId: null,
    originType: "project",
    git: { kind: "worktree", path: "new file.txt", staged: false },
    ...tab,
  };
  return render(
    <QueryClientProvider client={client}>
      <DiffView tab={value} />
    </QueryClientProvider>,
  );
}

it("explains an empty diff instead of rendering a blank panel", async () => {
  const fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          path: "new file.txt",
          staged: false,
          diff: "",
          binary: false,
          truncated: false,
        }),
        { status: 200 },
      ),
  );
  vi.stubGlobal("fetch", fetchMock);
  renderDiff();
  expect(await screen.findByText("工作区没有未暂存的文本差异。")).toBeVisible();
  expect(screen.getByText(/未跟踪文件、仅权限或行尾变化/)).toBeVisible();
  expect(screen.queryByText("Diff 超过 1 MiB，已截断；不自动写入或覆盖文件。")).toBeNull();
});

it("reads a commit revision and labels the view with the short hash", async () => {
  const hash = "c".repeat(40);
  const fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          path: "gone.ts",
          commit: hash,
          base: null,
          origPath: null,
          diff: "-removed line\n",
          binary: false,
          truncated: false,
        }),
        { status: 200 },
      ),
  );
  vi.stubGlobal("fetch", fetchMock);
  renderDiff({
    resourceId: `diff:prj_1:${hash}:gone.ts`,
    title: `gone.ts @ ${hash.slice(0, 7)}`,
    git: { kind: "commit", path: "gone.ts", commit: hash, base: null, origPath: null },
  });
  expect(await screen.findByText(`@ ${hash.slice(0, 7)}`)).toBeVisible();
  expect(screen.getByText("-removed line")).toBeVisible();
  expect(screen.queryByRole("button", { name: "打开工作区文件" })).toBeNull();
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining(`/git/commits/${hash}/diff?path=gone.ts`),
    expect.anything(),
  );
});
