import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import * as api from "@/features/files/api";
import { useFileDraftStore } from "@/features/files/drafts";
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

function tree(projectId: string | null, onQuickOpen?: () => void, mobile = false) {
  return (
    <QueryClientProvider client={queryClient}>
      <div data-file-tree-scroll>
        <FileTreePanel projectId={projectId} onQuickOpen={onQuickOpen} mobile={mobile} />
      </div>
    </QueryClientProvider>
  );
}

it("opens the transfers view from the file toolbar and shows active count", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({ revision, items: [], nextCursor: null });
  const open = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <div data-file-tree-scroll>
        <FileTreePanel projectId="p1" onOpenTransfers={open} transferActive={2} />
      </div>
    </QueryClientProvider>,
  );
  const button = await screen.findByRole("button", { name: "文件传输，2 项进行中" });
  expect(button).toHaveTextContent("2");
  fireEvent.click(button);
  expect(open).toHaveBeenCalledTimes(1);
});

it("keeps the tree top to the toolbar without a scope or selected-path label", async () => {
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
  const toolbar = await screen.findByRole("toolbar", { name: "文件操作" });
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();
  expect(screen.queryByRole("navigation", { name: "当前路径" })).toBeNull();
  expect(screen.queryByText("alpha-project")).toBeNull();
  expect(toolbar).toBeVisible();

  fireEvent.click(await screen.findByRole("button", { name: "打开文件 FileTreePanel.tsx" }));
  expect(screen.queryByText("…/sections/FileTreePanel.tsx")).toBeNull();
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();
  expect(toolbar).toBeVisible();

  // The row menu still copies; the toolbar no longer duplicates it.
  expect(screen.queryByRole("button", { name: "复制相对路径" })).toBeNull();
});

it("uses the toolbar as the tree top for a session workspace without a title label", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({ revision, items: [], nextCursor: null });
  useNavigationStore.setState({ sessionId: "ses_1" });
  render(tree(null));
  expect(await screen.findByRole("toolbar", { name: "文件操作" })).toBeVisible();
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();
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
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();

  fireEvent.click(row);
  expect(row).toHaveAttribute("aria-current", "true");

  // The toolbar is not blank and must keep the selection.
  fireEvent.click(screen.getByTestId("file-tree-header"));
  expect(row).toHaveAttribute("aria-current", "true");

  const panel = view.container.querySelector<HTMLElement>("[data-file-tree-scroll]");
  if (!panel) throw new Error("missing scroll container");
  fireEvent.click(panel);
  expect(row).not.toHaveAttribute("aria-current");
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();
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
  expect(row).toHaveClass("res321-tree-row");
  expect(row).not.toHaveAttribute("data-selected");

  fireEvent.click(row);
  expect(row).toHaveAttribute("data-selected", "true");
  expect(row).toHaveClass("is-selected");
  expect(row).not.toHaveClass("text-accent");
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
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "隐藏忽略项" }));
  expect(await screen.findByRole("button", { name: "显示忽略项" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();
  expect(screen.queryByRole("button", { name: "目录 node_modules" })).toBeNull();
});

const folderEntry = {
  path: "folder",
  name: "folder",
  type: "directory",
  entryVersion: revision,
} as const;
const rootEntry = {
  path: "root.txt",
  name: "root.txt",
  type: "file",
  entryVersion: revision,
} as const;
const nestedEntry = {
  path: "folder/note.txt",
  name: "note.txt",
  type: "file",
  entryVersion: revision,
} as const;
const readmeEntry = {
  path: "readme.md",
  name: "readme.md",
  type: "file",
  entryVersion: revision,
} as const;

// Pointer drags: press the source row, move over the target, release there.
type DragTarget = Element | Document;
function press(row: HTMLElement) {
  fireEvent.pointerDown(row, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
}
function dragTo(target: DragTarget) {
  fireEvent.pointerMove(target, { pointerId: 1, clientX: 60, clientY: 60 });
}
function release(target: DragTarget) {
  fireEvent.pointerUp(target, { pointerId: 1, clientX: 60, clientY: 60 });
}

it("moves a file into the folder it is dropped on", async () => {
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items:
      path === "folder" ? [{ ...rootEntry, path: "folder/root.txt" }] : [rootEntry, folderEntry],
    nextCursor: null,
  }));
  vi.mocked(api.readFile).mockResolvedValue({
    path: "root.txt",
    realPath: "/p/root.txt",
    version: "content-v1",
    content: "",
    size: 0,
    encoding: "utf-8",
  });
  vi.mocked(api.applyFileAction).mockResolvedValue({
    path: "folder/root.txt",
    realPath: "/p/folder/root.txt",
    previousPath: "root.txt",
    previousRealPath: "/p/root.txt",
  });
  render(tree("p1"));
  const source = await screen.findByRole("button", { name: "打开文件 root.txt" });
  const target = await screen.findByRole("button", { name: "目录 folder" });

  press(source);
  dragTo(target);

  // Feedback: a floating preview under the pointer, the receiving folder
  // painted row-wide with its icon swapped, and the source lifted out.
  const ghost = document.querySelector("[data-file-drag-ghost]");
  expect(ghost).not.toBeNull();
  expect(ghost).toHaveTextContent("root.txt");
  expect(ghost).toHaveAttribute("aria-hidden", "true");
  // The card is icon + name only: the row's indent, chevron/alignment spacer and
  // fixed row height stay behind, so no dead space sits inside the card.
  const card = ghost?.firstElementChild as HTMLElement;
  expect(card.children).toHaveLength(2);
  expect(card.firstElementChild).toHaveAttribute("aria-hidden", "true");
  expect(card.lastElementChild).toHaveTextContent("root.txt");
  expect(target).toHaveAttribute("data-drag-target", "move");
  expect(target).toHaveAttribute("data-drop-target", "true");
  expect(target).toHaveAttribute("data-drag-state", "move");
  expect(target.querySelector("svg.lucide-folder-input")).not.toBeNull();
  expect(source).toHaveAttribute("data-drag-source", "true");
  expect(document.documentElement.dataset.fileDrag).toBe("move");
  expect(screen.getByTestId("file-drag-status")).toHaveTextContent("移动到 folder");

  await act(async () => release(target));
  expect(document.querySelector("[data-file-drag-ghost]")).toBeNull();
  expect(document.documentElement.dataset.fileDrag).toBeUndefined();
  expect(screen.getByRole("button", { name: "目录 folder" })).not.toHaveAttribute(
    "data-drag-target",
  );

  expect(vi.mocked(api.readFile)).toHaveBeenCalledWith({ projectId: "p1" }, "root.txt");
  expect(vi.mocked(api.applyFileAction)).toHaveBeenCalledWith(
    {
      scope: { projectId: "p1" },
      action: "move",
      path: "root.txt",
      destination: "folder/root.txt",
      expectedVersion: "content-v1",
    },
    expect.any(String),
  );
});

it("drops a file held over another file row into that file's folder", async () => {
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items: path === "folder" ? [nestedEntry] : [folderEntry, readmeEntry],
    nextCursor: null,
  }));
  vi.mocked(api.readFile).mockResolvedValue({
    path: "folder/note.txt",
    realPath: "/p/folder/note.txt",
    version: revision,
    content: "",
    size: 0,
    encoding: "utf-8",
  });
  vi.mocked(api.applyFileAction).mockResolvedValue({
    path: "note.txt",
    realPath: "/p/note.txt",
    previousPath: "folder/note.txt",
    previousRealPath: "/p/folder/note.txt",
  });
  render(tree("p1"));
  fireEvent.click(await screen.findByRole("button", { name: "目录 folder" }));
  const source = await screen.findByRole("button", { name: "打开文件 note.txt" });
  const target = screen.getByRole("button", { name: "打开文件 readme.md" });

  press(source);
  dragTo(target);

  // The row under the pointer is outlined; a file row means the workspace
  // root here, so the panel itself carries the dashed cue.
  expect(target).toHaveAttribute("data-drag-hover", "true");
  expect(document.querySelector("[data-file-tree-scroll]")).toHaveAttribute(
    "data-file-drop-root",
    "true",
  );
  expect(screen.getByTestId("file-drag-status")).toHaveTextContent("移动到 工作区根目录");

  await act(async () => release(target));

  expect(vi.mocked(api.applyFileAction)).toHaveBeenCalledWith(
    expect.objectContaining({
      action: "move",
      path: "folder/note.txt",
      destination: "note.txt",
    }),
    expect.any(String),
  );
});

it("moves a folder into another folder using its entry version", async () => {
  const targetEntry = {
    path: "target",
    name: "target",
    type: "directory",
    entryVersion: "target-version",
  } as const;
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [folderEntry, targetEntry],
    nextCursor: null,
  });
  vi.mocked(api.applyFileAction).mockResolvedValue({
    path: "target/folder",
    realPath: "/p/target/folder",
    previousPath: "folder",
    previousRealPath: "/p/folder",
  });
  render(tree("p1"));
  const source = await screen.findByRole("button", { name: "目录 folder" });
  const target = await screen.findByRole("button", { name: "目录 target" });

  press(source);
  dragTo(target);
  await act(async () => release(target));

  expect(vi.mocked(api.applyFileAction)).toHaveBeenCalledWith(
    {
      scope: { projectId: "p1" },
      action: "moveDirectory",
      path: "folder",
      destination: "target/folder",
      expectedVersion: revision,
    },
    expect.any(String),
  );
});

it("drops a dragged file on the blank tree area into the workspace root", async () => {
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items: path === "folder" ? [nestedEntry] : [folderEntry],
    nextCursor: null,
  }));
  vi.mocked(api.readFile).mockResolvedValue({
    path: "folder/note.txt",
    realPath: "/p/folder/note.txt",
    version: revision,
    content: "",
    size: 0,
    encoding: "utf-8",
  });
  vi.mocked(api.applyFileAction).mockResolvedValue({
    path: "note.txt",
    realPath: "/p/note.txt",
    previousPath: "folder/note.txt",
    previousRealPath: "/p/folder/note.txt",
  });
  const view = render(tree("p1"));
  fireEvent.click(await screen.findByRole("button", { name: "目录 folder" }));
  const source = await screen.findByRole("button", { name: "打开文件 note.txt" });
  const panel = view.container.querySelector<HTMLElement>("[data-file-tree-scroll]");
  if (!panel) throw new Error("missing scroll container");

  press(source);
  dragTo(panel);
  expect(panel).toHaveAttribute("data-file-drop-root", "true");
  expect(screen.getByTestId("file-drag-status")).toHaveTextContent("移动到 工作区根目录");
  await act(async () => release(panel));
  expect(panel).not.toHaveAttribute("data-file-drop-root");

  expect(vi.mocked(api.applyFileAction)).toHaveBeenCalledWith(
    expect.objectContaining({ action: "move", destination: "note.txt" }),
    expect.any(String),
  );
});

it("refuses to drop a folder into its own subtree and swallows the click", async () => {
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items: path === "folder" ? [nestedEntry] : [folderEntry],
    nextCursor: null,
  }));
  render(tree("p1"));
  const row = await screen.findByRole("button", { name: "目录 folder" });
  fireEvent.click(row);
  const child = await screen.findByRole("button", { name: "打开文件 note.txt" });
  expect(row).toHaveAttribute("aria-expanded", "true");

  press(row);
  dragTo(child);

  expect(row).toHaveAttribute("data-drag-target", "invalid");
  expect(row).toHaveAttribute("data-drag-state", "invalid");
  expect(document.documentElement.dataset.fileDrag).toBe("no-drop");
  expect(screen.getByTestId("file-drag-status")).toHaveTextContent("不能放在这里");

  release(row);
  fireEvent.click(row);

  expect(vi.mocked(api.applyFileAction)).not.toHaveBeenCalled();
  expect(row).toHaveAttribute("aria-expanded", "true");
  expect(document.documentElement.dataset.fileDrag).toBeUndefined();
});

it("still moves a file through the context menu dialog", async () => {
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items:
      path === "folder"
        ? [{ ...readmeEntry, path: "folder/readme.md" }]
        : [folderEntry, readmeEntry],
    nextCursor: null,
  }));
  vi.mocked(api.readFile).mockResolvedValue({
    path: "readme.md",
    realPath: "/p/readme.md",
    version: revision,
    content: "",
    size: 0,
    encoding: "utf-8",
  });
  vi.mocked(api.applyFileAction).mockResolvedValue({
    path: "folder/readme.md",
    realPath: "/p/folder/readme.md",
    previousPath: "readme.md",
    previousRealPath: "/p/readme.md",
  });
  render(tree("p1"));
  fireEvent.contextMenu(await screen.findByRole("button", { name: "打开文件 readme.md" }));
  const menu = await screen.findByRole("menu");
  fireEvent.click(within(menu).getByRole("menuitem", { name: "移动" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(await within(dialog).findByRole("button", { name: "folder" }));
  const confirm = within(dialog).getByRole("button", { name: "移到这里" });
  await waitFor(() => expect(confirm).not.toBeDisabled());
  fireEvent.click(confirm);
  await act(async () => {});

  expect(vi.mocked(api.applyFileAction)).toHaveBeenCalledWith(
    {
      scope: { projectId: "p1" },
      action: "move",
      path: "readme.md",
      destination: "folder/readme.md",
      expectedVersion: revision,
    },
    expect.any(String),
  );
});

it("cancels a drag on Escape and when the pointer leaves the panel", async () => {
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items: path === "folder" ? [nestedEntry] : [folderEntry, readmeEntry],
    nextCursor: null,
  }));
  vi.mocked(api.applyFileAction).mockResolvedValue({
    path: "folder/note.txt",
    realPath: "/p/folder/note.txt",
  });
  render(tree("p1"));
  fireEvent.click(await screen.findByRole("button", { name: "目录 folder" }));
  const source = await screen.findByRole("button", { name: "打开文件 note.txt" });
  const folder = screen.getByRole("button", { name: "目录 folder" });
  const readme = screen.getByRole("button", { name: "打开文件 readme.md" });

  press(source);
  dragTo(readme);
  fireEvent.keyDown(document, { key: "Escape" });
  await act(async () => release(readme));
  expect(document.querySelector("[data-file-drag-ghost]")).toBeNull();
  expect(document.documentElement.dataset.fileDrag).toBeUndefined();

  press(source);
  dragTo(readme);
  await act(async () => release(document.body));

  expect(vi.mocked(api.applyFileAction)).not.toHaveBeenCalled();
  expect(folder).toHaveAttribute("aria-expanded", "true");
});

it("renders the mobile toolbar, open-file strip slot and 52px-sized rows without a path row", async () => {
  const user = userEvent.setup();
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items:
      path === "."
        ? [
            { ...folderEntry, path: "src", name: "src" },
            { ...rootEntry, path: "note.txt", name: "note.txt" },
          ]
        : [{ ...nestedEntry, path: "src/note.txt", name: "note.txt" }],
    nextCursor: null,
  }));
  const quickOpen = vi.fn();
  const openTransfers = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <div data-file-tree-scroll>
        <FileTreePanel
          projectId="p1"
          mobile
          onQuickOpen={quickOpen}
          onOpenTransfers={openTransfers}
          transferActive={2}
        />
      </div>
    </QueryClientProvider>,
  );

  expect(screen.queryByRole("navigation", { name: "当前路径" })).toBeNull();
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();
  const toolbar = screen.getByRole("toolbar", { name: "文件操作" });
  expect(within(toolbar).getByRole("button", { name: "快速打开文件" })).toBeVisible();
  expect(within(toolbar).getByRole("button", { name: "文件传输，2 项进行中" })).toBeVisible();
  expect(within(toolbar).getAllByRole("button")).toHaveLength(3);
  expect(within(toolbar).queryByRole("button", { name: "新建文件" })).toBeNull();
  expect(within(toolbar).queryByRole("button", { name: "显示忽略项" })).toBeNull();

  fireEvent.click(within(toolbar).getByRole("button", { name: "快速打开文件" }));
  expect(quickOpen).toHaveBeenCalledTimes(1);
  fireEvent.click(within(toolbar).getByRole("button", { name: "文件传输，2 项进行中" }));
  expect(openTransfers).toHaveBeenCalledTimes(1);

  await user.click(within(toolbar).getByRole("button", { name: "更多文件操作" }));
  const menu = await screen.findByRole("menu");
  expect(within(menu).getByRole("menuitem", { name: "新建文件" })).toBeVisible();
  expect(within(menu).getByRole("menuitem", { name: "新建文件夹" })).toBeVisible();
  expect(within(menu).getByRole("menuitem", { name: "显示忽略项" })).toBeVisible();
  expect(within(menu).getByRole("menuitem", { name: "全部折叠" })).toBeVisible();
  await user.click(within(menu).getByRole("menuitem", { name: "显示忽略项" }));
  expect(useNavigationStore.getState().showIgnoredFiles).toBe(true);

  fireEvent.click(await screen.findByRole("button", { name: "目录 src" }));
  expect(screen.queryByTestId("file-tree-scope")).toBeNull();
  expect(await screen.findByRole("button", { name: "打开文件 note.txt" })).toBeVisible();

  await user.click(within(toolbar).getByRole("button", { name: "更多文件操作" }));
  const nextMenu = await screen.findByRole("menu");
  expect(within(nextMenu).getByRole("menuitem", { name: "隐藏忽略项" })).toBeVisible();
});

it("shows folder hints and unsaved metadata on mobile rows", async () => {
  vi.mocked(api.listDirectory).mockResolvedValue({
    revision,
    items: [
      { ...folderEntry, path: "docs", name: "docs" },
      { ...file, path: "note.txt", name: "note.txt" },
    ],
    nextCursor: null,
  });
  const tab = {
    id: "tab-note",
    kind: "files" as const,
    resourceId: "/p/note.txt",
    title: "note.txt",
    projectId: "p1",
    sourceSessionId: null,
    originType: "project" as const,
    file: { scope: { projectId: "p1" }, path: "note.txt" },
  };
  useWindowStore.setState({
    windows: [
      {
        id: "win-files",
        tabs: [tab],
        activeTabId: tab.id,
        filter: { mode: "all" },
        x: 0,
        y: 0,
        width: 400,
        height: 600,
        z: 10,
        minimized: false,
        maximized: false,
        pinned: false,
        restore: null,
      },
    ],
    focusedId: "win-files",
    zCounter: 10,
    lastFilters: {},
  });
  useFileDraftStore.setState({
    drafts: { "/p/note.txt": { text: "draft", baseVersion: revision } },
    saving: {},
    monitoring: {},
    closeRequest: null,
  });

  render(tree("p1", undefined, true));
  const folderRow = await screen.findByRole("button", { name: "目录 docs" });
  expect(folderRow).toHaveTextContent("文件夹");
  const fileRow = await screen.findByRole("button", { name: "打开文件 note.txt" });
  expect(fileRow).toHaveTextContent("未保存");
  expect(fileRow.querySelector(".res321-mobile-row-chevron")).not.toBeNull();
});

it("expands a collapsed folder after hovering it during a drag", async () => {
  vi.mocked(api.listDirectory).mockImplementation(async (_scope, path) => ({
    revision,
    items:
      path === "folder"
        ? [{ path: "folder/sub", name: "sub", type: "directory", entryVersion: revision }]
        : [rootEntry, folderEntry],
    nextCursor: null,
  }));
  vi.mocked(api.readFile).mockResolvedValue({
    path: "root.txt",
    realPath: "/p/root.txt",
    version: revision,
    content: "",
    size: 0,
    encoding: "utf-8",
  });
  vi.mocked(api.applyFileAction).mockResolvedValue({
    path: "folder/sub/root.txt",
    realPath: "/p/folder/sub/root.txt",
    previousPath: "root.txt",
    previousRealPath: "/p/root.txt",
  });
  render(tree("p1"));
  const source = await screen.findByRole("button", { name: "打开文件 root.txt" });
  const folder = await screen.findByRole("button", { name: "目录 folder" });
  expect(folder).toHaveAttribute("aria-expanded", "false");

  press(source);
  dragTo(folder);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 700));
  });
  expect(folder).toHaveAttribute("aria-expanded", "true");
  const sub = await screen.findByRole("button", { name: "目录 sub" });
  dragTo(sub);
  await act(async () => release(sub));

  expect(vi.mocked(api.applyFileAction)).toHaveBeenCalledWith(
    expect.objectContaining({ action: "move", destination: "folder/sub/root.txt" }),
    expect.any(String),
  );
});
