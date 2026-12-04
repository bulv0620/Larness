import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import * as api from "@/features/files/api";
import { useTransferStore } from "@/features/transfers/store";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore } from "@/stores/windowStore";
import { FileTreePanel } from "./FileTreePanel";

vi.mock("@/features/files/useFileWatch", () => ({ useFileWatch: vi.fn() }));
vi.mock("@/lib/queries", async (original) => ({
  ...(await original<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: {
      projects: [{ id: "p1", name: "alpha-project" }],
      sessions: [{ id: "ses_1", title: "审批流", workspaceKind: "session" }],
    },
  }),
}));
vi.mock("@/features/files/api", { spy: true });

const revision = "a".repeat(64);
const file = { path: "folder/note.txt", name: "note.txt", type: "file" } as const;

beforeEach(() => {
  queryClient.clear();
  useWindowStore.setState({ windows: [], focusedId: null });
  useNavigationStore.setState({
    expandedFileDirectories: {},
    fileReveal: null,
    showIgnoredFiles: false,
  });
  vi.mocked(api.listDirectory).mockReset();
});

function tree(projectId: string | null, onQuickOpen?: () => void) {
  return (
    <QueryClientProvider client={queryClient}>
      <div data-file-tree-scroll>
        <FileTreePanel projectId={projectId} onQuickOpen={onQuickOpen} />
      </div>
    </QueryClientProvider>
  );
}

it("labels the toolbar with the scope and the selected path", async () => {
  const deep = {
    path: "apps/web/src/components/sections/FileTreePanel.tsx",
    name: "FileTreePanel.tsx",
    type: "file",
  } as const;
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [deep],
    nextCursor: null,
  });
  render(tree("p1"));
  const label = await screen.findByTestId("file-tree-scope");
  expect(label).toHaveTextContent("alpha-project");
  expect(label).toHaveAttribute("title", "alpha-project");

  fireEvent.click(await screen.findByRole("button", { name: "打开文件 FileTreePanel.tsx" }));
  expect(label).toHaveTextContent("…/sections/FileTreePanel.tsx");
  expect(label).toHaveAttribute("title", deep.path);
  // A label is not a control: it must stay out of the tab order.
  expect(label).not.toHaveAttribute("tabindex");

  // The row menu still copies; the toolbar no longer duplicates it.
  expect(screen.queryByRole("button", { name: "复制相对路径" })).toBeNull();
});

it("falls back to the session title for a session workspace", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({ revision, items: [], nextCursor: null });
  useNavigationStore.setState({ sessionId: "ses_1" });
  render(tree(null));
  expect(await screen.findByTestId("file-tree-scope")).toHaveTextContent("审批流");
  useNavigationStore.setState({ sessionId: "" });
});

it("reveals a file beyond the first page and keeps expansion scoped to the project", async () => {
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path, cursor) => ({
    revision,
    items:
      path === "."
        ? [{ path: "folder", name: "folder", type: "directory" }]
        : cursor
          ? [file]
          : [{ path: "folder/first.txt", name: "first.txt", type: "file" }],
    nextCursor: path === "folder" && !cursor ? "next" : null,
  }));
  const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  const view = render(tree("p1"));
  await screen.findByRole("button", { name: "目录 folder" });
  act(() => useNavigationStore.getState().revealFile("project:p1", file.path));
  const row = await screen.findByRole("button", { name: "打开文件 note.txt" });
  expect(row).toHaveFocus();
  expect(row).toHaveAttribute("aria-current", "true");
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
  expect(vi.mocked(api.listDirectory)).toHaveBeenCalledWith(
    { projectId: "p1" },
    "folder",
    "next",
    false,
  );

  fireEvent.keyDown(row, { key: "ArrowLeft" });
  expect(screen.getByRole("button", { name: "目录 folder" })).toHaveFocus();

  view.rerender(tree("p2"));
  expect(await screen.findByRole("button", { name: "目录 folder" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  view.rerender(tree("p1"));
  expect(await screen.findByRole("button", { name: "目录 folder" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
});

it("opens files only on double click", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [{ path: "note.txt", name: "note.txt", type: "file" }],
    nextCursor: null,
  });
  const read = vi.spyOn(api, "readFile").mockResolvedValue({
    path: "note.txt",
    realPath: "/p/note.txt",
    version: revision,
    content: "",
    size: 0,
    encoding: "utf-8",
  });
  render(tree("p"));
  const row = await screen.findByRole("button", { name: "打开文件 note.txt" });

  fireEvent.click(row);
  expect(row).toHaveAttribute("aria-current", "true");
  expect(read).not.toHaveBeenCalled();
  expect(useWindowStore.getState().windows).toHaveLength(0);

  await act(async () => fireEvent.doubleClick(row));
  expect(read).toHaveBeenCalledTimes(1);
  expect(useWindowStore.getState().windows[0]?.tabs.map((tab) => [tab.title, tab.preview])).toEqual(
    [["note.txt", false]],
  );
});

it("keeps the current directory and scroll position while refreshing after create", async () => {
  let calls = 0;
  let release = () => {};
  const refreshing = new Promise<void>((resolve) => {
    release = resolve;
  });
  const existing = { path: "existing.txt", name: "existing.txt", type: "file" } as const;
  const created = { path: "new.txt", name: "new.txt", type: "file" } as const;
  vi.mocked(api.listDirectory).mockImplementation(async () => {
    if (calls++ === 0) return { revision, items: [existing], nextCursor: null };
    await refreshing;
    return { revision, items: [existing, created], nextCursor: null };
  });
  vi.mocked(api.applyFileAction).mockResolvedValue({
    path: created.path,
    realPath: "/p/new.txt",
  });
  vi.spyOn(api, "readFile").mockResolvedValue({
    path: created.path,
    realPath: "/p/new.txt",
    version: revision,
    content: "",
    size: 0,
    encoding: "utf-8",
  });
  const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  const view = render(tree("p"));
  await screen.findByRole("button", { name: "打开文件 existing.txt" });
  const scroller = view.container.querySelector<HTMLElement>("[data-file-tree-scroll]");
  if (!scroller) throw new Error("missing scroll container");
  scroller.scrollTop = 120;

  const newFile = screen.getByRole("button", { name: "新建文件" });
  fireEvent.pointerDown(newFile);
  fireEvent.click(newFile);
  scroller.scrollTop = 0;
  const input = screen.getByRole("textbox", { name: "新文件名" });
  fireEvent.change(input, { target: { value: "new.txt" } });
  fireEvent.submit(input.closest("form") as HTMLFormElement);
  await act(async () => {});

  expect(screen.getByRole("button", { name: "打开文件 existing.txt" })).toBeVisible();
  expect(screen.queryByText("正在读取目录…")).toBeNull();
  expect(vi.mocked(api.listDirectory)).toHaveBeenCalledTimes(2);

  release();
  await act(async () => {});
  const row = await screen.findByRole("button", { name: "打开文件 new.txt" });
  expect(row).toHaveAttribute("aria-current", "true");
  expect(row).toHaveFocus();
  expect(scrollIntoView).not.toHaveBeenCalled();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(scroller.scrollTop).toBe(120);
});

it("creates files and folders from a directory context menu", async () => {
  const user = userEvent.setup();
  let created = false;
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items:
      path === "."
        ? [{ path: "folder", name: "folder", type: "directory", entryVersion: revision }]
        : created
          ? [{ path: "folder/new.txt", name: "new.txt", type: "file" }]
          : [],
    nextCursor: null,
  }));
  vi.mocked(api.applyFileAction).mockImplementation(async () => {
    created = true;
    return { path: "folder/new.txt", realPath: "/p/folder/new.txt" };
  });
  vi.spyOn(api, "readFile").mockResolvedValue({
    path: "folder/new.txt",
    realPath: "/p/folder/new.txt",
    version: revision,
    content: "",
    size: 0,
    encoding: "utf-8",
  });
  render(tree("p"));
  const folder = await screen.findByRole("button", { name: "目录 folder" });

  fireEvent.contextMenu(folder);
  const menu = await screen.findByRole("menu");
  expect(within(menu).getByRole("menuitem", { name: "新建文件" })).toBeVisible();
  expect(within(menu).getByRole("menuitem", { name: "新建文件夹" })).toBeVisible();

  await user.click(within(menu).getByRole("menuitem", { name: "新建文件" }));
  expect(folder).toHaveAttribute("aria-expanded", "true");
  const input = screen.getByRole("textbox", { name: "新文件名" });
  fireEvent.change(input, { target: { value: "new.txt" } });
  fireEvent.submit(input.closest("form") as HTMLFormElement);
  await act(async () => {});

  expect(vi.mocked(api.applyFileAction)).toHaveBeenCalledWith(
    { scope: { projectId: "p" }, action: "createFile", path: "folder/new.txt" },
    expect.any(String),
  );
  expect(await screen.findByRole("button", { name: "打开文件 new.txt" })).toBeVisible();
});

it("ignores a slower open when the user clicks a different file", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [
      { path: "slow.txt", name: "slow.txt", type: "file" },
      { path: "fast.txt", name: "fast.txt", type: "file" },
    ],
    nextCursor: null,
  });
  type Document = Awaited<ReturnType<typeof api.readFile>>;
  let resolveSlow: (doc: Document) => void = () => {};
  const slow = new Promise<Document>((resolve) => {
    resolveSlow = resolve;
  });
  const document = {
    path: "fast.txt",
    realPath: "/p/fast.txt",
    version: revision,
    content: "",
    size: 0,
    encoding: "utf-8" as const,
  };
  vi.spyOn(api, "readFile").mockImplementation(async (_scope, path) =>
    path === "slow.txt" ? slow : document,
  );
  render(tree("p"));
  fireEvent.doubleClick(await screen.findByRole("button", { name: "打开文件 slow.txt" }));
  await act(async () =>
    fireEvent.doubleClick(screen.getByRole("button", { name: "打开文件 fast.txt" })),
  );
  await act(async () => resolveSlow({ ...document, path: "slow.txt", realPath: "/p/slow.txt" }));
  expect(useWindowStore.getState().windows[0]?.tabs.map((tab) => tab.title)).toEqual(["fast.txt"]);
});

it("clears the selection when the blank area of the file panel is clicked", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [{ path: "folder/note.txt", name: "note.txt", type: "file" }],
    nextCursor: null,
  });
  const view = render(tree("p1"));
  const row = await screen.findByRole("button", { name: "打开文件 note.txt" });
  const scope = screen.getByTestId("file-tree-scope");

  fireEvent.click(row);
  expect(row).toHaveAttribute("aria-current", "true");
  expect(scope).toHaveTextContent("folder/note.txt");

  // The toolbar names the selection; it is not blank and must keep it.
  fireEvent.click(screen.getByTestId("file-tree-header"));
  expect(row).toHaveAttribute("aria-current", "true");

  const panel = view.container.querySelector<HTMLElement>("[data-file-tree-scroll]");
  if (!panel) throw new Error("missing scroll container");
  fireEvent.click(panel);
  expect(row).not.toHaveAttribute("aria-current");
  expect(scope).toHaveTextContent("alpha-project");
  expect(scope).toHaveAttribute("title", "alpha-project");
});

it("offers uploads on folders and downloads on files", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [{ path: "folder", name: "folder", type: "directory", entryVersion: revision }, file],
    nextCursor: null,
  });
  const store = useTransferStore.getState();
  const upload = vi.spyOn(store, "enqueueUpload");
  const download = vi.spyOn(store, "enqueueDownload");
  render(tree("p1"));

  const folder = await screen.findByRole("button", { name: "目录 folder" });
  fireEvent.contextMenu(folder);
  const folderMenu = await screen.findByRole("menu");
  expect(within(folderMenu).getByRole("menuitem", { name: "上传文件…" })).toBeVisible();
  expect(within(folderMenu).queryByRole("menuitem", { name: "下载文件" })).toBeNull();
  fireEvent.click(within(folderMenu).getByRole("menuitem", { name: "上传文件…" }));
  const picker = screen.getByTestId("file-upload-input") as HTMLInputElement;
  const picked = new File(["logo"], "logo.png", { type: "image/png" });
  fireEvent.change(picker, { target: { files: [picked] } });
  expect(upload).toHaveBeenCalledWith({ projectId: "p1" }, "folder", [picked]);

  const note = await screen.findByRole("button", { name: "打开文件 note.txt" });
  fireEvent.contextMenu(note);
  const fileMenu = await screen.findByRole("menu");
  expect(within(fileMenu).getByRole("menuitem", { name: "下载文件" })).toBeVisible();
  expect(within(fileMenu).queryByRole("menuitem", { name: "上传文件…" })).toBeNull();
  fireEvent.click(within(fileMenu).getByRole("menuitem", { name: "下载文件" }));
  expect(download).toHaveBeenCalledWith({ projectId: "p1" }, "folder/note.txt");
});

it("pastes into the root after clicking the blank panel without a selection", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [file],
    nextCursor: null,
  });
  const upload = vi.spyOn(useTransferStore.getState(), "enqueueUpload");
  const view = render(tree("p1"));
  await screen.findByRole("button", { name: "打开文件 note.txt" });
  const panel = view.container.querySelector<HTMLElement>("[data-file-tree-scroll]");
  if (!panel) throw new Error("missing scroll container");
  const pasted = new File(["pasted"], "pasted.txt", { type: "text/plain" });
  const paste = () => {
    const event = new Event("paste", { bubbles: true }) as Event & { clipboardData: unknown };
    Object.defineProperty(event, "clipboardData", { value: { files: [pasted] } });
    fireEvent(document, event);
  };

  // Nothing pressed the panel yet: the tree leaves the clipboard to the page.
  paste();
  expect(upload).not.toHaveBeenCalled();

  // A blank click clears the selection, but the press keeps ⌘V on the tree and
  // the missing selection means the workspace root.
  fireEvent.pointerDown(panel);
  fireEvent.click(panel);
  paste();
  expect(upload).toHaveBeenCalledWith({ projectId: "p1" }, ".", [pasted]);
});

it("mirrors the sidebar hover and selection treatment on tree rows", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [
      { path: "folder", name: "folder", type: "directory" },
      { path: "folder/note.txt", name: "note.txt", type: "file" },
    ],
    nextCursor: null,
  });
  render(tree("p1"));
  const row = await screen.findByRole("button", { name: "打开文件 note.txt" });
  expect(row.className).toContain("hover:bg-black/[.035]");
  expect(row.className).not.toContain("hover:bg-accent-soft");

  fireEvent.click(row);
  expect(row.className).toContain("bg-accent-soft");
  expect(row.className).toContain("font-medium");
  expect(row.className).not.toContain("text-accent");
});

it("shows default-ignored entries only while the toolbar toggle is on", async () => {
  const ignored = {
    path: "node_modules",
    name: "node_modules",
    type: "directory",
    entryVersion: revision,
  } as const;
  vi.mocked(api.listDirectory).mockImplementation(async (...args) => ({
    revision,
    items: args[3] === true ? [ignored, file] : [file],
    nextCursor: null,
  }));
  const quickOpen = vi.fn();
  render(tree("p1", quickOpen));
  await screen.findByRole("button", { name: "打开文件 note.txt" });

  const labels = within(screen.getByTestId("file-tree-header"))
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label"));
  expect(labels.indexOf("显示忽略项")).toBe(labels.indexOf("快速打开文件") + 1);
  expect(labels.indexOf("显示忽略项")).toBe(labels.indexOf("全部折叠") - 1);

  const toggle = screen.getByRole("button", { name: "显示忽略项" });
  expect(toggle).toHaveAttribute("aria-pressed", "false");
  // State is carried by the icon alone: the toggle keeps the same chrome as the
  // neighbouring icon buttons, with no persistent pressed background.
  expect(toggle.className).toBe(screen.getByRole("button", { name: "快速打开文件" }).className);
  expect(toggle.querySelector("svg")?.getAttribute("class")).toContain("lucide-funnel");
  expect(screen.queryByRole("button", { name: "目录 node_modules" })).toBeNull();

  fireEvent.click(toggle);
  expect(await screen.findByRole("button", { name: "目录 node_modules" })).toBeVisible();
  const pressed = screen.getByRole("button", { name: "隐藏忽略项" });
  expect(pressed.className).toBe(toggle.className);
  expect(pressed.className).not.toContain("bg-accent");
  expect(pressed.querySelector("svg")?.getAttribute("class")).toContain("lucide-funnel-x");
  expect(vi.mocked(api.listDirectory)).toHaveBeenLastCalledWith(
    { projectId: "p1" },
    ".",
    undefined,
    true,
  );
  expect(screen.getByRole("button", { name: "隐藏忽略项" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(useNavigationStore.getState().showIgnoredFiles).toBe(true);
});

it("clears a selection that belongs to hidden ignored entries", async () => {
  const ignored = {
    path: "node_modules",
    name: "node_modules",
    type: "directory",
    entryVersion: revision,
  } as const;
  vi.mocked(api.listDirectory).mockImplementation(async (...args) => ({
    revision,
    items: args[3] === true ? [ignored, file] : [file],
    nextCursor: null,
  }));
  useNavigationStore.setState({ showIgnoredFiles: true });
  render(tree("p1"));
  fireEvent.click(await screen.findByRole("button", { name: "目录 node_modules" }));
  expect(screen.getByTestId("file-tree-scope")).toHaveTextContent("node_modules");

  fireEvent.click(screen.getByRole("button", { name: "隐藏忽略项" }));
  expect(await screen.findByRole("button", { name: "显示忽略项" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(screen.getByTestId("file-tree-scope")).toHaveTextContent("alpha-project");
  expect(screen.queryByRole("button", { name: "目录 node_modules" })).toBeNull();
});
