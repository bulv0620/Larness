import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { FileWindow } from "@/features/windows/FileWindow";
import { ApiError } from "@/lib/api";
import { queryClient } from "@/lib/queries";
import type { WindowTab } from "@/lib/windowTypes";
import * as api from "./api";
import { fileKey } from "./api";
import { useFileDraftStore } from "./drafts";

vi.mock("@/features/files/FileEditor", () => ({
  default: ({ text, onChange }: { text: string; onChange: (text: string) => void }) => (
    <textarea
      aria-label="test editor"
      value={text}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

it("keeps a dirty draft across a new server snapshot and unmount, and reloads only by explicit choice", async () => {
  queryClient.clear();
  useFileDraftStore.setState({ drafts: {}, saving: {} });
  const scope = { projectId: "p" };
  const doc = {
    path: "note",
    realPath: "/project/note",
    content: "initial",
    version: "a".repeat(64),
    size: 7,
    encoding: "utf-8" as const,
  };
  vi.spyOn(api, "readFile").mockResolvedValue(doc);
  const tab: WindowTab = {
    id: "tab",
    kind: "files",
    resourceId: doc.realPath,
    title: "note",
    projectId: "p",
    sourceSessionId: null,
    originType: "project",
    file: { scope, path: "note" },
  };
  const mount = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <FileWindow tab={tab} />
      </QueryClientProvider>,
    );
  const first = mount();
  const editor = await screen.findByLabelText("test editor");
  fireEvent.change(editor, { target: { value: "my draft" } });
  const changed = { ...doc, content: "external", version: "b".repeat(64) };
  vi.mocked(api.readFile).mockResolvedValue(changed);
  act(() => queryClient.setQueryData(fileKey(scope, "note"), changed));
  expect(await screen.findByText("磁盘文件已变化，草稿已保留。")).toBeVisible();
  expect(screen.getByLabelText("保存文件")).toBeDisabled();
  expect(editor).toHaveValue("my draft");
  first.unmount();
  mount();
  await waitFor(() => expect(screen.getByLabelText("test editor")).toHaveValue("my draft"));
  fireEvent.click(screen.getByText("重新加载磁盘"));
  expect(screen.getByLabelText("test editor")).toHaveValue("external");
  expect(useFileDraftStore.getState().drafts[doc.realPath]).toBeUndefined();
});

it("renders the mobile editor header with consolidated actions, full path and footer close", async () => {
  queryClient.clear();
  useFileDraftStore.setState({ drafts: {}, saving: {}, monitoring: {}, closeRequest: null });
  const scope = { projectId: "p" };
  const deep = "src/features/auth/LoginPage.tsx";
  const doc = {
    path: deep,
    realPath: `/project/${deep}`,
    content: "initial",
    version: "a".repeat(64),
    size: 7,
    encoding: "utf-8" as const,
  };
  vi.spyOn(api, "readFile").mockResolvedValue(doc);
  const tab: WindowTab = {
    id: "tab-mobile",
    kind: "files",
    resourceId: doc.realPath,
    title: "LoginPage.tsx",
    projectId: "p",
    sourceSessionId: null,
    originType: "project",
    file: { scope, path: deep },
  };
  const onBack = vi.fn();
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={queryClient}>
      <FileWindow tab={tab} mobile onBack={onBack} onClose={onClose} />
    </QueryClientProvider>,
  );
  await screen.findByLabelText("test editor");
  const head = document.querySelector(".res321-file-head");
  expect(head).toHaveClass("res321-file-head-mobile");
  expect(screen.getByRole("button", { name: "返回文件" })).toBeVisible();
  expect(head).toHaveTextContent("LoginPage.tsx");
  expect(document.querySelector(".res321-file-mobile-path")).toHaveTextContent(deep);
  expect(screen.getByRole("button", { name: "保存文件" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "在文件树中定位" })).toBeNull();
  expect(screen.queryByRole("button", { name: "刷新文件" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "更多文件操作" }));
  expect(await screen.findByRole("menuitem", { name: "在文件树中定位" })).toBeVisible();
  expect(screen.getByRole("menuitem", { name: "刷新文件" })).toBeVisible();
  await user.keyboard("{Escape}");

  fireEvent.click(screen.getByRole("button", { name: "返回文件" }));
  expect(onBack).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "关闭文件" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("omits the mobile path line when the path duplicates the file name", async () => {
  queryClient.clear();
  useFileDraftStore.setState({ drafts: {}, saving: {}, monitoring: {}, closeRequest: null });
  const scope = { projectId: "p" };
  const doc = {
    path: "note.txt",
    realPath: "/project/note.txt",
    content: "initial",
    version: "a".repeat(64),
    size: 7,
    encoding: "utf-8" as const,
  };
  vi.spyOn(api, "readFile").mockResolvedValue(doc);
  const tab: WindowTab = {
    id: "tab-root",
    kind: "files",
    resourceId: doc.realPath,
    title: "note.txt",
    projectId: "p",
    sourceSessionId: null,
    originType: "project",
    file: { scope, path: doc.path },
  };
  render(
    <QueryClientProvider client={queryClient}>
      <FileWindow tab={tab} mobile />
    </QueryClientProvider>,
  );
  await screen.findByLabelText("test editor");
  expect(document.querySelector(".res321-file-mobile-path")).toBeNull();
});

it("keeps the dirty draft after a mobile save failure and retries the save", async () => {
  queryClient.clear();
  useFileDraftStore.setState({ drafts: {}, saving: {}, monitoring: {}, closeRequest: null });
  const scope = { projectId: "p" };
  const doc = {
    path: "note.txt",
    realPath: "/project/note.txt",
    content: "initial",
    version: "a".repeat(64),
    size: 7,
    encoding: "utf-8" as const,
  };
  vi.spyOn(api, "readFile").mockResolvedValue(doc);
  vi.spyOn(api, "writeFile")
    .mockRejectedValueOnce(new ApiError(409, "VERSION_CONFLICT", "conflict"))
    .mockResolvedValueOnce({
      path: doc.path,
      realPath: doc.realPath,
      version: "b".repeat(64),
      size: 14,
      previousVersion: doc.version,
    });
  const tab: WindowTab = {
    id: "tab-save",
    kind: "files",
    resourceId: doc.realPath,
    title: "note.txt",
    projectId: "p",
    sourceSessionId: null,
    originType: "project",
    file: { scope, path: doc.path },
  };
  render(
    <QueryClientProvider client={queryClient}>
      <FileWindow tab={tab} mobile />
    </QueryClientProvider>,
  );
  const editor = await screen.findByLabelText("test editor");
  const save = screen.getByRole("button", { name: "保存文件" });
  expect(save).toBeDisabled();

  fireEvent.change(editor, { target: { value: "my draft" } });
  expect(document.querySelector(".res321-unsaved-badge")).toHaveTextContent("未保存");
  expect(save).toBeEnabled();
  fireEvent.click(save);
  expect(await screen.findByRole("alert")).toHaveTextContent("磁盘文件已变化，草稿已保留");
  expect(editor).toHaveValue("my draft");
  expect(useFileDraftStore.getState().drafts[tab.resourceId]?.text).toBe("my draft");
  expect(save).toBeEnabled();

  fireEvent.click(save);
  await waitFor(() => expect(useFileDraftStore.getState().drafts[tab.resourceId]).toBeUndefined());
  expect(api.writeFile).toHaveBeenCalledTimes(2);
  expect(document.querySelector(".res321-unsaved-badge")).toBeNull();
  expect(save).toBeDisabled();
});

it("keeps the draft and open file when saving returns a version conflict", async () => {
  queryClient.clear();
  useFileDraftStore.setState({ drafts: {}, saving: {} });
  const scope = { projectId: "p" };
  const doc = {
    path: "note",
    realPath: "/project/note",
    content: "initial",
    version: "a".repeat(64),
    size: 7,
    encoding: "utf-8" as const,
  };
  vi.spyOn(api, "readFile").mockResolvedValue(doc);
  vi.spyOn(api, "writeFile").mockRejectedValue(new ApiError(409, "VERSION_CONFLICT", "conflict"));
  const tab: WindowTab = {
    id: "tab",
    kind: "files",
    resourceId: doc.realPath,
    title: "note",
    projectId: "p",
    sourceSessionId: null,
    originType: "project",
    file: { scope, path: "note" },
  };
  render(
    <QueryClientProvider client={queryClient}>
      <FileWindow tab={tab} />
    </QueryClientProvider>,
  );
  const editor = await screen.findByLabelText("test editor");
  fireEvent.change(editor, { target: { value: "my draft" } });
  fireEvent.click(screen.getByRole("button", { name: "保存文件" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("磁盘文件已变化，草稿已保留");
  expect(screen.getByLabelText("test editor")).toHaveValue("my draft");
  expect(useFileDraftStore.getState().drafts[doc.realPath]?.text).toBe("my draft");
});
