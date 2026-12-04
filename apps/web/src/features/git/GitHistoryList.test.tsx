import type { GitCommitView, GitLogView } from "@larness/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GitHistoryList } from "@/features/git/GitHistoryList";

const projectId = "prj_history";
const head = "a".repeat(40);

function entry(overrides: Partial<GitLogView> & Pick<GitLogView, "hash" | "subject">): GitLogView {
  return {
    shortHash: overrides.hash.slice(0, 7),
    author: "Ada",
    email: "ada@example.com",
    timestamp: Date.now() - 2 * 60 * 60 * 1000,
    parents: ["b".repeat(40)],
    refs: [],
    ...overrides,
  };
}
function commit(overrides: Partial<GitCommitView> & Pick<GitCommitView, "hash">): GitCommitView {
  return {
    shortHash: overrides.hash.slice(0, 7),
    parents: ["b".repeat(40)],
    base: "b".repeat(40),
    author: "Ada",
    email: "ada@example.com",
    timestamp: Date.now() - 2 * 60 * 60 * 1000,
    subject: "subject",
    filesTruncated: false,
    files: [{ path: "a.ts", origPath: null, status: "modified" }],
    ...overrides,
  };
}

function renderList(options: { head?: string | null; onOpenFile?: () => void } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <GitHistoryList
        projectId={projectId}
        head={options.head === undefined ? head : options.head}
        onOpenFile={options.onOpenFile}
      />
    </QueryClientProvider>,
  );
}

it("lists commits with merge and ref badges, expands lazily and caches the detail", async () => {
  const mergeHash = "1".repeat(40);
  const normalHash = "2".repeat(40);
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/git/log")) {
      const items =
        new URL(url, "http://localhost").searchParams.get("cursor") === "0"
          ? [
              entry({
                hash: mergeHash,
                subject: "Merge branch 'feat'",
                parents: ["3".repeat(40), "4".repeat(40)],
                refs: ["HEAD -> main", "tag: v1"],
              }),
              entry({ hash: normalHash, subject: "ordinary commit" }),
            ]
          : [];
      return new Response(JSON.stringify({ items }), { status: 200 });
    }
    if (url.includes(`/git/commits/${mergeHash}`))
      return new Response(
        JSON.stringify(
          commit({
            hash: mergeHash,
            parents: ["3".repeat(40), "4".repeat(40)],
            files: [{ path: "src/a.ts", origPath: null, status: "added" }],
          }),
        ),
        { status: 200 },
      );
    return new Response(JSON.stringify({}), { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  renderList();
  expect(await screen.findByText("Merge branch 'feat'")).toBeVisible();
  expect(screen.getByTestId("commit-merge")).toHaveAttribute("title", "合并提交");
  expect(screen.getByText("HEAD -> main")).toBeVisible();
  // The second ref folds away: one chip keeps the subject readable.
  expect(screen.queryByText("tag: v1")).toBeNull();
  expect(screen.getByText("+1")).toHaveAttribute("title", "tag: v1");
  expect(screen.getByText(mergeHash.slice(0, 7))).toBeVisible();
  expect(screen.getAllByText("2 小时前")).toHaveLength(2);
  expect(screen.getByText("没有更多")).toBeVisible();
  expect(fetchMock).not.toHaveBeenCalledWith(
    expect.stringContaining(`/git/commits/${mergeHash}`),
    expect.anything(),
  );

  fireEvent.click(screen.getByRole("button", { name: /Merge branch/ }));
  expect(await screen.findByText("src/a.ts")).toBeVisible();
  expect(screen.getByText("新增")).toBeVisible();
  expect(screen.getByRole("button", { name: /src\/a\.ts/ })).toBeDisabled();
  const detailCalls = fetchMock.mock.calls.filter(([url]) =>
    String(url).includes(`/git/commits/${mergeHash}`),
  );
  expect(detailCalls).toHaveLength(1);

  fireEvent.click(screen.getByRole("button", { name: /Merge branch/ }));
  expect(screen.queryByText("src/a.ts")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Merge branch/ }));
  expect(await screen.findByText("src/a.ts")).toBeVisible();
  expect(
    fetchMock.mock.calls.filter(([url]) => String(url).includes(`/git/commits/${mergeHash}`)),
  ).toHaveLength(1);
});

it("explains a pure merge instead of rendering an empty file list", async () => {
  const hash = "5".repeat(40);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/log"))
        return new Response(
          JSON.stringify({
            items: [
              entry({ hash, subject: "Merge pull request", parents: [head, "6".repeat(40)] }),
            ],
          }),
          { status: 200 },
        );
      return new Response(
        JSON.stringify(commit({ hash, parents: [head, "6".repeat(40)], files: [] })),
        { status: 200 },
      );
    }),
  );
  renderList();
  fireEvent.click(await screen.findByRole("button", { name: /Merge pull request/ }));
  expect(await screen.findByText("该合并未引入额外文件改动")).toBeVisible();
  expect(screen.queryByRole("list", { name: /的文件/ })).toBeNull();
});

it("keeps loaded commits when loading more fails and retries", async () => {
  let failNext = true;
  const fetchMock = vi.fn(async (url: string) => {
    if (!url.includes("/git/log")) return new Response(JSON.stringify({}), { status: 404 });
    const cursor = new URL(url, "http://localhost").searchParams.get("cursor");
    if (cursor === "50") {
      if (failNext) {
        failNext = false;
        return new Response(JSON.stringify({ error: { code: "GIT_UNAVAILABLE" } }), {
          status: 503,
        });
      }
      return new Response(
        JSON.stringify({ items: [entry({ hash: "8".repeat(40), subject: "older commit" })] }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        items: Array.from({ length: 50 }, (_, index) =>
          entry({
            hash: `${String(index).padStart(2, "0")}${"9".repeat(38)}`,
            subject: `c${index}`,
          }),
        ),
      }),
      { status: 200 },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  renderList();
  expect(await screen.findByText("c0")).toBeVisible();
  expect(screen.queryByText("没有更多")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "加载更多" }));
  expect(await screen.findByText("加载更多失败，已保留已加载的提交。")).toBeVisible();
  expect(screen.getByText("c0")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(await screen.findByText("older commit")).toBeVisible();
});

it("shows an empty repository without calling Git and reports list failures", async () => {
  const fetchMock = vi.fn(
    async (_url: string) => new Response(JSON.stringify({}), { status: 404 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const empty = renderList({ head: null });
  expect(screen.getByText("还没有提交")).toBeVisible();
  expect(fetchMock).not.toHaveBeenCalled();
  empty.unmount();

  fetchMock.mockImplementation(
    async () =>
      new Response(JSON.stringify({ error: { code: "GIT_UNAVAILABLE" } }), { status: 503 }),
  );
  renderList();
  expect(await screen.findByText("历史读取失败，请重试。")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  await waitFor(() =>
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/git/log"))).toHaveLength(
      2,
    ),
  );
});

it("disables file rows until the window layer wires them and reports detail failures", async () => {
  const hash = "9".repeat(40);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/log"))
        return new Response(
          JSON.stringify({ items: [entry({ hash, subject: "broken detail" })] }),
          { status: 200 },
        );
      return new Response(JSON.stringify({ error: { code: "GIT_UNAVAILABLE", message: "gone" } }), {
        status: 503,
      });
    }),
  );
  renderList();
  fireEvent.click(await screen.findByRole("button", { name: /broken detail/ }));
  expect(await screen.findByText("该提交已不在本地仓库，请刷新历史。")).toBeVisible();
});

it("lists commits without a lane graph and keeps the row semantics untouched", async () => {
  const [mergeHash, mainHash, featureHash, baseHash] = ["1", "2", "3", "4"].map((c) =>
    c.repeat(40),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (!url.includes("/git/log")) return new Response(JSON.stringify({}), { status: 404 });
      return new Response(
        JSON.stringify({
          items: [
            entry({
              hash: mergeHash,
              subject: "Merge branch 'feat'",
              parents: [mainHash, featureHash],
            }),
            entry({ hash: mainHash, subject: "main advances", parents: [baseHash] }),
            entry({ hash: featureHash, subject: "feature work", parents: [baseHash] }),
            entry({ hash: baseHash, subject: "shared base", parents: [] }),
          ],
        }),
        { status: 200 },
      );
    }),
  );
  renderList();

  const rows = await screen.findAllByRole("button", {
    name: /Merge branch 'feat'|main advances|feature work|shared base/,
  });
  expect(rows).toHaveLength(4);
  // The decorative graph is gone: no cell, no dot and no lane rail.
  expect(screen.queryByTestId("git-graph")).toBeNull();
  expect(screen.queryByTestId("git-graph-rail")).toBeNull();
  expect(screen.getByRole("button", { name: /Merge branch 'feat'/ })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

it("renders no graph without history or after a read failure", async () => {
  const fetchMock = vi.fn(
    async (_url: string) => new Response(JSON.stringify({}), { status: 404 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const empty = renderList({ head: null });
  expect(screen.getByText("还没有提交")).toBeVisible();
  expect(screen.queryByTestId("git-graph")).toBeNull();
  empty.unmount();

  fetchMock.mockImplementation(
    async () =>
      new Response(JSON.stringify({ error: { code: "GIT_UNAVAILABLE" } }), { status: 503 }),
  );
  renderList();
  expect(await screen.findByText("历史读取失败，请重试。")).toBeVisible();
  expect(screen.queryByTestId("git-graph")).toBeNull();
});

it("hands the selected revision file to the window layer", async () => {
  const hash = "a".repeat(40);
  const onOpenFile = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/log"))
        return new Response(
          JSON.stringify({ items: [entry({ hash, subject: "rename commit" })] }),
          { status: 200 },
        );
      return new Response(
        JSON.stringify(
          commit({
            hash,
            files: [{ path: "new.ts", origPath: "old.ts", status: "renamed" }],
          }),
        ),
        { status: 200 },
      );
    }),
  );
  renderList({ onOpenFile });
  fireEvent.click(await screen.findByRole("button", { name: /rename commit/ }));
  fireEvent.click(await screen.findByRole("button", { name: /old\.ts → new\.ts/ }));
  expect(onOpenFile).toHaveBeenCalledWith({
    commit: hash,
    base: "b".repeat(40),
    path: "new.ts",
    origPath: "old.ts",
    status: "renamed",
  });
});

it("caps ref chips, drops remote aliases and keeps the subject intact", async () => {
  const hash = "b".repeat(40);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/log"))
        return new Response(
          JSON.stringify({
            items: [
              entry({
                hash,
                subject: "feat(web): draw a lane graph for the history list",
                refs: ["origin/main", "HEAD -> main", "origin/HEAD", "tag: v1"],
              }),
            ],
          }),
          { status: 200 },
        );
      return new Response(JSON.stringify({}), { status: 404 });
    }),
  );
  renderList();
  // A 340px sidebar must show the whole subject, not four badges.
  const subject = await screen.findByText("feat(web): draw a lane graph for the history list");
  expect(subject).toBeVisible();
  // Full text stays reachable through the tooltip when it has to truncate.
  expect(subject).toHaveAttribute("title", "feat(web): draw a lane graph for the history list");
  expect(screen.getByText("HEAD -> main")).toBeVisible();
  // Only the checked-out ref gets a chip; the rest folds into +N.
  expect(screen.queryByText("origin/main")).toBeNull();
  expect(screen.queryByText("origin/HEAD")).toBeNull();
  expect(screen.getByText("+2")).toHaveAttribute("title", "origin/main, tag: v1");
});

it("puts the merge icon beside the subject and aligns file rows under it", async () => {
  const mergeHash = "c".repeat(40);
  const parent = "d".repeat(40);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/log"))
        return new Response(
          JSON.stringify({
            items: [
              entry({
                hash: mergeHash,
                subject: "Merge branch 'feat'",
                parents: [parent, "e".repeat(40)],
              }),
            ],
          }),
          { status: 200 },
        );
      return new Response(
        JSON.stringify(
          commit({
            hash: mergeHash,
            parents: [parent, "e".repeat(40)],
            files: [{ path: "src/a.ts", origPath: null, status: "modified" }],
          }),
        ),
        { status: 200 },
      );
    }),
  );
  renderList();
  const meta = await screen.findByTestId("commit-meta");
  expect(within(meta).getByText(mergeHash.slice(0, 7))).toBeVisible();
  // The merge marker moved out of the metadata line and lost its label.
  expect(within(meta).queryByText("合并提交")).toBeNull();
  expect(screen.getByTestId("commit-merge")).toHaveAttribute("title", "合并提交");

  fireEvent.click(screen.getByRole("button", { name: /Merge branch 'feat'/ }));
  const fileRow = await screen.findByRole("button", { name: /src\/a\.ts/ });
  // 6px button padding + 4px gap + 10px chevron + 4px gap; no graph column.
  expect((fileRow as HTMLElement).style.paddingLeft).toBe("24px");
});

it("draws no lanes under an expanded commit", async () => {
  const hash = "d".repeat(40);
  const firstParent = "e".repeat(40);
  const secondParent = "f".repeat(40);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/log"))
        return new Response(
          JSON.stringify({
            items: [
              entry({
                hash,
                subject: "Merge branch 'feat'",
                parents: [firstParent, secondParent],
              }),
            ],
          }),
          { status: 200 },
        );
      return new Response(
        JSON.stringify(
          commit({
            hash,
            parents: [firstParent, secondParent],
            files: [{ path: "src/a.ts", origPath: null, status: "modified" }],
          }),
        ),
        { status: 200 },
      );
    }),
  );
  renderList();
  expect(screen.queryByTestId("git-graph")).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: /Merge branch 'feat'/ }));
  await screen.findByRole("button", { name: /src\/a\.ts/ });

  // Expanding draws no rail and no row graph; the file list keeps 24px indent.
  expect(screen.queryByTestId("git-graph")).toBeNull();
  expect(screen.queryByTestId("git-graph-rail")).toBeNull();
});

it("keeps the fixed file indent under a root commit", async () => {
  const hash = "7".repeat(40);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/log"))
        return new Response(
          JSON.stringify({ items: [entry({ hash, subject: "initial commit", parents: [] })] }),
          { status: 200 },
        );
      return new Response(
        JSON.stringify(
          commit({
            hash,
            parents: [],
            base: null,
            files: [{ path: "README.md", origPath: null, status: "added" }],
          }),
        ),
        { status: 200 },
      );
    }),
  );
  renderList();
  fireEvent.click(await screen.findByRole("button", { name: /initial commit/ }));
  const fileRow = await screen.findByRole("button", { name: /README\.md/ });

  expect(screen.queryByTestId("git-graph-rail")).toBeNull();
  // The file rows line up under the subject, with or without branches.
  expect((fileRow as HTMLElement).style.paddingLeft).toBe("24px");
});

it("mirrors the sidebar hover and open treatment on commit and file rows", async () => {
  const hash = "f".repeat(40);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/git/log"))
        return new Response(
          JSON.stringify({ items: [entry({ hash, subject: "align with the sidebar" })] }),
          { status: 200 },
        );
      return new Response(
        JSON.stringify(
          commit({ hash, files: [{ path: "src/a.ts", origPath: null, status: "added" }] }),
        ),
        { status: 200 },
      );
    }),
  );
  renderList();
  const row = await screen.findByRole("button", { name: /align with the sidebar/ });
  expect(row.className).toContain("hover:bg-black/[.035]");
  expect(row.className).toContain("rounded-md");
  expect(row.className).not.toContain("hover:bg-surface-2");

  fireEvent.click(row);
  expect(row.className).toContain("bg-accent-soft");
  expect(within(row).getByText("align with the sidebar").className).toContain("font-medium");
  // The open commit no longer paints a 2px accent rail in the gutter.
  expect(row.querySelector("span.absolute")).toBeNull();

  const fileRow = await screen.findByRole("button", { name: /src\/a\.ts/ });
  expect(fileRow.className).toContain("hover:bg-black/[.035]");
  expect(fileRow.className).not.toContain("hover:bg-surface-2");
});
