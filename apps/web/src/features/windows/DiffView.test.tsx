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
  expect(
    screen.getByText("工作区没有未暂存的文本差异。").closest("[data-empty-state]"),
  ).not.toBeNull();
  expect(screen.queryByText(/未跟踪文件、仅权限或行尾变化/)).toBeNull();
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
  const view = renderDiff({
    resourceId: `diff:prj_1:${hash}:gone.ts`,
    title: `gone.ts @ ${hash.slice(0, 7)}`,
    git: { kind: "commit", path: "gone.ts", commit: hash, base: null, origPath: null },
  });
  expect(await screen.findByText(`@ ${hash.slice(0, 7)}`)).toBeVisible();
  const removed = view.container.querySelector(".res321-diff-line.is-del");
  expect(removed).not.toBeNull();
  expect(removed).toHaveTextContent("removed line");
  expect(removed).toHaveTextContent("1");
  expect(view.container.querySelector(".res321-diff-stats")).toHaveTextContent("+0");
  expect(view.container.querySelector(".res321-diff-stats")).toHaveTextContent("−1");
  expect(screen.queryByRole("button", { name: "打开工作区文件" })).toBeNull();
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining(`/git/commits/${hash}/diff?path=gone.ts`),
    expect.anything(),
  );
});

it("renders unified diff hunks with line numbers and file summary stats", async () => {
  const fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          path: "src/features/a.ts",
          staged: false,
          diff: [
            "diff --git a/src/features/a.ts b/src/features/a.ts",
            "index 111..222 100644",
            "--- a/src/features/a.ts",
            "+++ b/src/features/a.ts",
            "@@ -1,3 +1,4 @@",
            " context",
            "-old",
            "+new",
            "+more",
            " tail",
          ].join("\n"),
          binary: false,
          truncated: false,
        }),
        { status: 200 },
      ),
  );
  vi.stubGlobal("fetch", fetchMock);
  const view = renderDiff({
    git: { kind: "worktree", path: "src/features/a.ts", staged: false },
    title: "a.ts",
  });
  expect(await screen.findByText("a.ts")).toBeVisible();
  expect(screen.getByText("src/features")).toBeVisible();
  expect(view.container.querySelector(".res321-diff-stats")).toHaveTextContent("+2");
  expect(view.container.querySelector(".res321-diff-stats")).toHaveTextContent("−1");
  expect(view.container.querySelector(".res321-diff-line.is-hunk")).toHaveTextContent(
    "@@ -1,3 +1,4 @@",
  );
  expect(view.container.querySelectorAll(".res321-diff-line.is-add")).toHaveLength(2);
  expect(view.container.querySelector(".res321-diff-line.is-add")).toHaveTextContent("2");
  expect(view.container.querySelector(".res321-diff-line.is-del")).toHaveTextContent("2");
  expect(view.container.textContent).not.toContain("diff --git");
  expect(view.container.textContent).not.toContain("index 111");
});
