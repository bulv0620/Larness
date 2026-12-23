import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import * as api from "@/features/files/api";
import { useFileDraftStore } from "@/features/files/drafts";
import { queryClient } from "@/lib/queries";
import type { WindowTab } from "@/lib/windowTypes";
import { FileWindow } from "./FileWindow";
import { FileHeaderSlotContext } from "./fileHeaderSlot";

vi.mock("@/features/files/FileEditor", () => ({
  default: ({ text, onChange }: { text: string; onChange: (text: string) => void }) => (
    <textarea
      aria-label="test editor"
      value={text}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const tab: WindowTab = {
  id: "tab-note",
  kind: "files",
  resourceId: "/project/note.txt",
  title: "note.txt",
  projectId: "p",
  sourceSessionId: null,
  originType: "project",
  file: { scope: { projectId: "p" }, path: "src/note.txt" },
};

function Host() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <>
      <header data-testid="workspace-header">
        <div ref={setSlot} />
      </header>
      <FileHeaderSlotContext.Provider value={slot}>
        <FileWindow tab={tab} active />
      </FileHeaderSlotContext.Provider>
    </>
  );
}

it("portals desktop file actions into the workspace header and keeps the path in the footer", async () => {
  queryClient.clear();
  useFileDraftStore.setState({ drafts: {}, saving: {}, monitoring: {}, closeRequest: null });
  vi.spyOn(api, "readFile").mockResolvedValue({
    path: "src/note.txt",
    realPath: "/project/src/note.txt",
    content: "initial",
    version: "a".repeat(64),
    size: 7,
    encoding: "utf-8",
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Host />
    </QueryClientProvider>,
  );
  await screen.findByLabelText("test editor");
  const header = screen.getByTestId("workspace-header");
  const save = within(header).getByRole("button", { name: "保存文件" });
  expect(save).toBeDisabled();
  expect(within(header).getByRole("button", { name: "在文件树中定位" })).toBeVisible();
  expect(within(header).getByRole("button", { name: "刷新文件" })).toBeVisible();
  const fileWindow = document.querySelector(".res321-file-window");
  expect(fileWindow).not.toBeNull();
  if (!fileWindow) throw new Error("missing file window");
  expect(within(fileWindow as HTMLElement).queryByRole("button", { name: "保存文件" })).toBeNull();
  expect((fileWindow as HTMLElement).querySelector(".res321-file-head")).toBeNull();
  expect((fileWindow as HTMLElement).querySelector(".res321-file-foot")).toHaveTextContent(
    "src/note.txt",
  );
});
