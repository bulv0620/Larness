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

it("minimizing every window kind preserves its tabs and restores the same view", () => {
  useWindowStore.setState({ windows: [], focusedId: null, lastFilters: {} });
  for (const kind of ["files", "terminal", "browser", "git-diff"] as const) {
    useWindowStore
      .getState()
      .open({ kind, resourceId: kind, title: kind, projectId: "a", source: "project" });
  }
  const previous = useWindowStore.getState().windows;
  for (const item of previous) useWindowStore.getState().hide(item.id);
  expect(useWindowStore.getState().windows).toHaveLength(previous.length);
  expect(useWindowStore.getState().windows.every((item) => item.minimized)).toBe(true);
  for (const item of previous) {
    useWindowStore.getState().restore(item.id);
    expect(useWindowStore.getState().windows.find((win) => win.id === item.id)?.tabs).toEqual(
      item.tabs,
    );
  }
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

it("keeps one tab per revision and reuses only an identical revision", () => {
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
  useWindowStore.getState().open({
    ...base,
    resourceId: "diff:project-a:a.ts",
    git: { kind: "worktree", path: "a.ts", staged: false },
  });
  useWindowStore.getState().open(commitTab(first));
  const tabs = useWindowStore.getState().windows.flatMap((item) => item.tabs);
  expect(tabs).toHaveLength(3);
  expect(tabs.map((item) => item.viewKey)).toEqual([
    `diff:project-a:${first}:a.ts`,
    `diff:project-a:${second}:a.ts`,
    "diff:project-a:worktree:a.ts",
  ]);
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
  expect(tabs.map((item) => item.id)).toEqual(["legacy", "commit", "terminal"]);
  expect(tabs[0]?.git).toEqual({ kind: "worktree", path: "a.txt", staged: true });
  expect(tabs[0]?.viewKey).toBe("diff:project-a:worktree:a.txt");
  expect(tabs[1]?.viewKey).toBe(`diff:project-a:${commit}:a.txt`);
  expect(tabs.every((item) => item.createdAt !== undefined)).toBe(true);
});
