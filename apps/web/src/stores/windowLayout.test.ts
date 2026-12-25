import { expect, it } from "vitest";
import type { GitTabTarget, ManagedWindow, WindowTab } from "@/lib/windowTypes";
import { migrateWindowLayout, useWindowStore } from "./windowStore";

function tab(
  partial: Partial<WindowTab> & Pick<WindowTab, "id" | "kind" | "resourceId">,
): WindowTab {
  return {
    title: partial.resourceId,
    projectId: "project-a",
    sourceSessionId: null,
    originType: "project",
    ...partial,
  };
}
function win(tabs: WindowTab[]): ManagedWindow {
  return {
    id: "win_1",
    tabs,
    activeTabId: tabs[0]?.id ?? null,
    filter: { mode: "all" },
    x: 0,
    y: 0,
    width: 800,
    height: 500,
    z: 10,
    minimized: false,
    maximized: false,
    pinned: false,
    restore: null,
  };
}

it("migrates layout identity and drops demo/service/browser tabs in real mode", () => {
  const migrated = migrateWindowLayout(
    {
      windows: [
        win([
          tab({
            id: "demo",
            kind: "files",
            resourceId: "apps/web/App.tsx",
            projectId: "prj_larness",
          }),
          tab({ id: "service", kind: "services", resourceId: "svc_web_dev" }),
          tab({ id: "browser", kind: "browser", resourceId: "browser_preview" }),
          tab({
            id: "terminal",
            kind: "terminal",
            resourceId: "term_00000000-0000-0000-0000-000000000001",
          }),
          tab({
            id: "file",
            kind: "files",
            resourceId: "/project/a.txt",
            file: { scope: { projectId: "project-a" }, path: "a.txt" },
          }),
        ]),
        win([tab({ id: "empty", kind: "services", resourceId: "svc_gone" })]),
      ],
      focusedId: "win_1",
      zCounter: 12,
      lastFilters: {},
    },
    2,
  ) as { windows: ManagedWindow[]; focusedId: string | null };
  expect(migrated.windows).toHaveLength(2);
  const tabs = migrated.windows.flatMap((item) => item.tabs);
  expect(tabs.map((item) => item.id)).toEqual(["terminal", "file"]);
  expect(tabs[0]?.viewKey).toBe("terminal:term_00000000-0000-0000-0000-000000000001");
  expect(tabs[1]?.viewKey).toBe("file:/project/a.txt");
  expect(tabs.every((item) => typeof item.createdAt === "number")).toBe(true);
  expect(migrated.windows[0]?.activeTabId).toBe("terminal");
  expect(migrated.focusedId).toBe("win_1");
});

it("deduplicates Git diffs by project and path and updates staged metadata in place", () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
  const base: {
    kind: "git-diff";
    resourceId: string;
    title: string;
    projectId: string;
    source: "project";
    git: GitTabTarget;
  } = {
    kind: "git-diff",
    resourceId: "diff:project-a:a.txt",
    title: "a.txt",
    projectId: "project-a",
    source: "project",
    git: { kind: "worktree", path: "a.txt", staged: false },
  };
  useWindowStore.getState().open(base);
  useWindowStore
    .getState()
    .open({ ...base, git: { kind: "worktree", path: "a.txt", staged: true } });
  let windows = useWindowStore.getState().windows;
  expect(windows[0]?.tabs).toHaveLength(1);
  expect(windows[0]?.tabs[0]?.git).toMatchObject({ kind: "worktree", staged: true });
  useWindowStore.getState().open({
    ...base,
    resourceId: "diff:project-b:a.txt",
    projectId: "project-b",
  });
  windows = useWindowStore.getState().windows;
  expect(windows).toHaveLength(2);
  expect(windows.map((item) => item.tabs[0]?.projectId)).toEqual(["project-a", "project-b"]);
});

it("preserves tabs of minimized windows across migration for every window kind", () => {
  const file = tab({
    id: "file",
    kind: "files",
    resourceId: "/a/a.txt",
    projectId: "a",
    file: { scope: { projectId: "a" }, path: "a.txt" },
  });
  const terminal = tab({
    id: "terminal",
    kind: "terminal",
    resourceId: "term_a",
    projectId: "a",
  });
  const browser = tab({
    id: "browser",
    kind: "browser",
    resourceId: "browser:svc:/",
    projectId: "a",
    browser: { serviceId: "svc", path: "/" },
  });
  const diff = tab({
    id: "diff",
    kind: "git-diff",
    resourceId: "diff:a:a.txt",
    projectId: "a",
    git: { kind: "worktree", path: "a.txt", staged: false },
  });
  const migrated = migrateWindowLayout(
    {
      windows: [file, terminal, browser, diff].map((entry, index) => ({
        ...win([entry]),
        id: `win_${index}`,
        minimized: true,
      })),
    },
    3,
  ) as { windows: ManagedWindow[] };
  expect(migrated.windows).toHaveLength(4);
  expect(migrated.windows.every((item) => item.minimized)).toBe(true);
  expect(migrated.windows.flatMap((item) => item.tabs.map((entry) => entry.id))).toEqual([
    "file",
    "terminal",
    "browser",
    "diff",
  ]);
});

it("reopening a closed terminal restores the same tab without duplicating views", () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
  const input = {
    kind: "terminal" as const,
    resourceId: "term_restore",
    title: "terminal",
    projectId: "a",
    source: "project" as const,
  };
  useWindowStore.getState().open(input);
  const opened = useWindowStore.getState().windows[0];
  if (!opened) throw new Error("missing window");
  useWindowStore.getState().close(opened.id);
  expect(useWindowStore.getState().windows[0]).toMatchObject({ minimized: true });
  expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
  useWindowStore.getState().open(input);
  const restored = useWindowStore.getState().windows[0];
  expect(useWindowStore.getState().windows).toHaveLength(1);
  expect(restored?.minimized).toBe(false);
  expect(restored?.tabs.map((entry) => entry.id)).toEqual(opened.tabs.map((entry) => entry.id));
});

it("splits persisted mixed-project windows without losing tabs or their layout", () => {
  const migrated = migrateWindowLayout(
    {
      windows: [
        win([
          tab({ id: "a", kind: "terminal", resourceId: "term_a", projectId: "a" }),
          tab({ id: "b", kind: "terminal", resourceId: "term_b", projectId: "b" }),
        ]),
      ],
    },
    3,
  ) as { windows: ManagedWindow[] };
  expect(migrated.windows).toHaveLength(2);
  expect(new Set(migrated.windows.map((item) => item.id)).size).toBe(2);
  expect(migrated.windows.map((item) => item.tabs.map((t) => t.id))).toEqual([["a"], ["b"]]);
  expect(migrated.windows.every((item) => item.width === 800)).toBe(true);
});

it("replaces the single Git diff tab when another revision or worktree target opens", () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
  const first = "1".repeat(40);
  const second = "2".repeat(40);
  const base = {
    kind: "git-diff" as const,
    title: "a.ts",
    projectId: "project-a",
    source: "project" as const,
  };
  const commitTab = (commit: string) => ({
    ...base,
    resourceId: `diff:project-a:${commit}:a.ts`,
    git: { kind: "commit" as const, path: "a.ts", commit, base: null, origPath: null },
  });
  useWindowStore.getState().open(commitTab(first));
  useWindowStore.getState().open(commitTab(second));
  expect(useWindowStore.getState().windows.flatMap((item) => item.tabs)).toHaveLength(1);
  useWindowStore.getState().open({
    ...base,
    resourceId: "diff:project-a:a.ts",
    git: { kind: "worktree", path: "a.ts", staged: false },
  });
  useWindowStore.getState().open(commitTab(first));
  const tabs = useWindowStore.getState().windows.flatMap((item) => item.tabs);
  expect(tabs).toHaveLength(1);
  expect(tabs.map((item) => item.viewKey)).toEqual([`diff:project-a:${first}:a.ts`]);
});

it("migrates cross-project same-path files and revisions without mixing targets", () => {
  const commitA = "a".repeat(40);
  const commitB = "b".repeat(40);
  const migrated = migrateWindowLayout(
    {
      windows: [
        win([
          tab({
            id: "file-a",
            kind: "files",
            resourceId: "/shared/note.txt",
            projectId: "project-a",
            file: { scope: { projectId: "project-a" }, path: "note.txt" },
          }),
          tab({
            id: "file-b",
            kind: "files",
            resourceId: "/shared/note.txt",
            projectId: "project-b",
            file: { scope: { projectId: "project-b" }, path: "note.txt" },
          }),
          tab({
            id: "diff-a-worktree",
            kind: "git-diff",
            resourceId: "legacy-a",
            projectId: "project-a",
            git: { kind: "worktree", path: "note.txt", staged: false },
          }),
          tab({
            id: "diff-a-commit",
            kind: "git-diff",
            resourceId: "legacy-a-commit",
            projectId: "project-a",
            git: { kind: "commit", path: "note.txt", commit: commitA, base: null, origPath: null },
          }),
          tab({
            id: "diff-b-commit",
            kind: "git-diff",
            resourceId: "legacy-b-commit",
            projectId: "project-b",
            git: { kind: "commit", path: "note.txt", commit: commitB, base: null, origPath: null },
          }),
          tab({
            id: "stale-diff",
            kind: "git-diff",
            resourceId: "legacy-stale",
            projectId: "project-a",
            git: { kind: "sideways", path: "note.txt" } as unknown as WindowTab["git"],
          }),
          tab({
            id: "stale-file",
            kind: "files",
            resourceId: "/gone/note.txt",
            projectId: "project-b",
          }),
        ]),
      ],
    },
    4,
  ) as { windows: ManagedWindow[] };
  expect(migrated.windows).toHaveLength(4);
  const byScope = migrated.windows.map((item) => ({
    scope: item.tabs[0]?.projectId,
    kind: item.tabs[0]?.kind,
    tabs: item.tabs.map((entry) => ({
      id: entry.id,
      viewKey: entry.viewKey,
      projectId: entry.projectId,
    })),
  }));
  expect(byScope).toEqual(
    expect.arrayContaining([
      {
        scope: "project-a",
        kind: "files",
        tabs: [{ id: "file-a", viewKey: "file:/shared/note.txt", projectId: "project-a" }],
      },
      {
        scope: "project-b",
        kind: "files",
        tabs: [{ id: "file-b", viewKey: "file:/shared/note.txt", projectId: "project-b" }],
      },
      {
        scope: "project-a",
        kind: "git-diff",
        tabs: [
          {
            id: "diff-a-worktree",
            viewKey: "diff:project-a:worktree:note.txt",
            projectId: "project-a",
          },
        ],
      },
      {
        scope: "project-b",
        kind: "git-diff",
        tabs: [
          {
            id: "diff-b-commit",
            viewKey: `diff:project-b:${commitB}:note.txt`,
            projectId: "project-b",
          },
        ],
      },
    ]),
  );
  expect(migrated.windows.flatMap((item) => item.tabs.map((entry) => entry.id))).not.toContain(
    "stale-diff",
  );
  expect(migrated.windows.flatMap((item) => item.tabs.map((entry) => entry.id))).not.toContain(
    "stale-file",
  );
});

it("sanitizes malformed window and tab records during migration", () => {
  const migrated = migrateWindowLayout(
    {
      windows: [
        null,
        { id: "bad-tabs", tabs: null },
        {
          id: "mixed",
          tabs: [
            null,
            { id: "missing-fields" },
            tab({ id: "terminal", kind: "terminal", resourceId: "term_1", projectId: "project-a" }),
            tab({
              id: "file",
              kind: "files",
              resourceId: "/a/a.txt",
              projectId: "project-b",
              file: { scope: { projectId: "project-b" }, path: "a.txt" },
            }),
          ],
        },
      ],
      focusedId: "gone",
      zCounter: "bad",
      lastFilters: "bad",
    },
    4,
  ) as {
    windows: ManagedWindow[];
    focusedId: string | null;
    zCounter: number;
    lastFilters: unknown;
  };
  expect(migrated.windows.map((item) => item.id)).toEqual(["mixed", "mixed:scope:1"]);
  expect(migrated.windows.map((item) => item.tabs.map((entry) => entry.id))).toEqual([
    ["terminal"],
    ["file"],
  ]);
  expect(migrated.focusedId).toBe("mixed:scope:1");
  expect(migrated.zCounter).toBe(10);
  expect(migrated.lastFilters).toEqual({});
  expect(migrateWindowLayout({ windows: "broken" }, 4)).toEqual({
    windows: [],
    focusedId: null,
    zCounter: 10,
    lastFilters: {},
  });
  expect(migrateWindowLayout(null, 4)).toEqual({
    windows: [],
    focusedId: null,
    zCounter: 10,
    lastFilters: {},
  });
});

it("restores persisted v5 tabs once, collapses Git diffs and reuses only the same-project target", async () => {
  const commitA = "a".repeat(40);
  const baseWindow = win([
    tab({
      id: "file-a",
      kind: "files",
      resourceId: "/shared/note.txt",
      projectId: "project-a",
      viewKey: "file:/shared/note.txt",
      file: { scope: { projectId: "project-a" }, path: "note.txt" },
    }),
  ]);
  const windowB = {
    ...win([
      tab({
        id: "file-b",
        kind: "files",
        resourceId: "/shared/note.txt",
        projectId: "project-b",
        viewKey: "file:/shared/note.txt",
        file: { scope: { projectId: "project-b" }, path: "note.txt" },
      }),
    ]),
    id: "win_b",
  };
  const diffWindow = {
    ...win([
      tab({
        id: "diff-worktree",
        kind: "git-diff",
        resourceId: "diff:project-a:worktree:note.txt",
        projectId: "project-a",
        viewKey: "diff:project-a:worktree:note.txt",
        git: { kind: "worktree", path: "note.txt", staged: false },
      }),
      tab({
        id: "diff-commit",
        kind: "git-diff",
        resourceId: `diff:project-a:${commitA}:note.txt`,
        projectId: "project-a",
        viewKey: `diff:project-a:${commitA}:note.txt`,
        git: { kind: "commit", path: "note.txt", commit: commitA, base: null, origPath: null },
      }),
    ]),
    id: "win_diff",
  };
  useWindowStore.setState({ windows: [], focusedId: null, zCounter: 10, lastFilters: {} });
  localStorage.setItem(
    "larness.windows.v2",
    JSON.stringify({
      state: {
        windows: [baseWindow, windowB, diffWindow],
        focusedId: "win_b",
        zCounter: 12,
        lastFilters: { files: { mode: "project", projectId: "project-b" } },
      },
      version: 5,
    }),
  );
  await useWindowStore.persist.rehydrate();
  expect(useWindowStore.getState().windows.map((item) => item.id)).toEqual([
    "win_1",
    "win_b",
    "win_diff",
  ]);
  expect(useWindowStore.getState().windows.flatMap((item) => item.tabs)).toHaveLength(3);

  useWindowStore.getState().open({
    kind: "files",
    resourceId: "/shared/note.txt",
    title: "note.txt",
    projectId: "project-a",
    source: "project",
    file: { scope: { projectId: "project-a" }, path: "note.txt" },
  });
  useWindowStore.getState().open({
    kind: "files",
    resourceId: "/shared/note.txt",
    title: "note.txt",
    projectId: "project-b",
    source: "project",
    file: { scope: { projectId: "project-b" }, path: "note.txt" },
  });
  useWindowStore.getState().open({
    kind: "git-diff",
    resourceId: `diff:project-a:${commitA}:note.txt`,
    title: "note.txt",
    projectId: "project-a",
    source: "project",
    git: { kind: "commit", path: "note.txt", commit: commitA, base: null, origPath: null },
  });
  useWindowStore.getState().open({
    kind: "git-diff",
    resourceId: "diff:project-a:worktree:note.txt",
    title: "note.txt",
    projectId: "project-a",
    source: "project",
    git: { kind: "worktree", path: "note.txt", staged: false },
  });
  expect(useWindowStore.getState().windows.map((item) => item.tabs.length)).toEqual([1, 1, 1]);
});

it("migrates v4 diff tabs to worktree identity and drops unknown kinds", () => {
  const commit = "c".repeat(40);
  const migrated = migrateWindowLayout(
    {
      windows: [
        win([
          tab({
            id: "legacy",
            kind: "git-diff",
            resourceId: "diff:project-a:a.txt",
            viewKey: "diff:project-a:a.txt",
            git: { path: "a.txt", staged: true } as unknown as WindowTab["git"],
          }),
          tab({
            id: "commit",
            kind: "git-diff",
            resourceId: "stale",
            viewKey: "legacy-key-with:colons:a.txt",
            git: {
              kind: "commit",
              path: "a.txt",
              commit,
              base: null,
              origPath: null,
            },
          }),
          tab({
            id: "unknown",
            kind: "git-diff",
            resourceId: "x",
            git: { kind: "sideways", path: "a.txt" } as unknown as WindowTab["git"],
          }),
          tab({ id: "terminal", kind: "terminal", resourceId: "term_1" }),
        ]),
      ],
    },
    4,
  ) as { windows: ManagedWindow[] };
  const tabs = migrated.windows.flatMap((item) => item.tabs);
  expect(tabs.map((item) => item.id)).toEqual(["legacy", "terminal"]);
  expect(tabs[0]?.git).toEqual({ kind: "worktree", path: "a.txt", staged: true });
  expect(tabs[0]?.viewKey).toBe("diff:project-a:worktree:a.txt");
  expect(tabs.every((item) => item.createdAt !== undefined)).toBe(true);
});

it("keeps the active diff when collapsing a persisted multi-tab Git diff window", () => {
  const commit = "d".repeat(40);
  const migrated = migrateWindowLayout(
    {
      windows: [
        {
          ...win([
            tab({
              id: "old",
              kind: "git-diff",
              resourceId: "diff:project-a:a.txt",
              git: { kind: "worktree", path: "a.txt", staged: false },
            }),
            tab({
              id: "active",
              kind: "git-diff",
              resourceId: `diff:project-a:${commit}:a.txt`,
              git: { kind: "commit", path: "a.txt", commit, base: null, origPath: null },
            }),
          ]),
          activeTabId: "active",
        },
      ],
    },
    5,
  ) as { windows: ManagedWindow[] };
  expect(migrated.windows).toHaveLength(1);
  expect(migrated.windows[0]?.tabs.map((item) => item.id)).toEqual(["active"]);
  expect(migrated.windows[0]?.activeTabId).toBe("active");
});
