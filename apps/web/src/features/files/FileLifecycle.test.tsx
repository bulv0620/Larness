import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useFileDraftStore } from "@/features/files/drafts";
import { queryClient } from "@/lib/queries";
import { useWindowStore } from "@/stores/windowStore";
import { installAppShellFixture, MockWebSocket, openAllSockets } from "@/test/appShellFixture";
import { saveDraft } from "./actions";
import { FileLifecycle } from "./FileLifecycle";

vi.mock("./actions", () => ({
  saveDraft: vi.fn(),
}));

function openProjectFile(projectId: string, path: string) {
  useWindowStore.getState().open({
    kind: "files",
    resourceId: `/${projectId}/${path}`,
    title: path,
    projectId,
    source: "project",
    file: { scope: { projectId }, path },
  });
}

beforeEach(() => {
  installAppShellFixture();
  vi.mocked(saveDraft).mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps the tab and dirty draft on save failure or cancellation", async () => {
  openProjectFile("prj_a", "note.txt");
  const win = useWindowStore.getState().windows[0];
  const tab = win?.tabs[0];
  if (!win || !tab) throw new Error("missing file tab");
  useFileDraftStore.setState({
    drafts: { [tab.resourceId]: { text: "local change", baseVersion: "v1" } },
    saving: {},
    monitoring: {},
    closeRequest: { windowId: win.id, tabId: tab.id },
  });
  vi.mocked(saveDraft).mockRejectedValue(new Error("VERSION_CONFLICT"));

  render(<FileLifecycle />);
  expect(await screen.findByText("未保存的文件")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "保存并关闭" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("本地草稿已保留");
  expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
  expect(useFileDraftStore.getState().drafts[tab.resourceId]?.text).toBe("local change");

  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  await waitFor(() => expect(useFileDraftStore.getState().closeRequest).toBeNull());
  expect(useWindowStore.getState().windows[0]?.tabs).toHaveLength(1);
  expect(useFileDraftStore.getState().drafts[tab.resourceId]?.text).toBe("local change");
});

it("watches the same filename independently in each project scope", async () => {
  openProjectFile("prj_a", "note.txt");
  openProjectFile("prj_b", "note.txt");
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  render(<FileLifecycle />);

  await waitFor(() => {
    openAllSockets();
    const fileSockets = MockWebSocket.instances.filter((socket) =>
      socket.subscriptions().some((item) => item.topic === "file"),
    );
    expect(fileSockets).toHaveLength(2);
  });
  const subscriptions = MockWebSocket.instances.flatMap((socket) => socket.subscriptions());
  expect(subscriptions).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        topic: "file",
        resourceId: "project:prj_a",
        paths: ["note.txt"],
      }),
      expect.objectContaining({
        topic: "file",
        resourceId: "project:prj_b",
        paths: ["note.txt"],
      }),
    ]),
  );

  const socketA = MockWebSocket.instances.find((socket) =>
    socket
      .subscriptions()
      .some((item) => item.topic === "file" && item.resourceId === "project:prj_a"),
  );
  if (!socketA) throw new Error("missing scope A watcher");
  socketA.serverMessage({
    kind: "event",
    protocolVersion: 1,
    topic: "file",
    eventId: "evt_file_1",
    streamId: "file:project:prj_a",
    sequence: 1,
    timestamp: 1,
    type: "file.changed",
    payload: { path: "note.txt", changeType: "modified" },
  });

  await waitFor(() =>
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["files", "project:prj_a"] }),
  );
  expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ["files", "project:prj_b"] });
  expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ["file-search", "project:prj_b"] });
});
