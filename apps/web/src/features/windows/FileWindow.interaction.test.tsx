import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as api from "@/features/files/api";
import { useFileDraftStore } from "@/features/files/drafts";
import { queryClient } from "@/lib/queries";
import type { ManagedWindow, WindowTab } from "@/lib/windowTypes";
import { useWindowStore } from "@/stores/windowStore";
import { FileWindow } from "./FileWindow";

vi.mock("@/features/files/FileEditor", () => ({
  default: ({
    path,
    text,
    onChange,
  }: {
    path: string;
    text: string;
    onChange: (text: string) => void;
  }) => (
    <textarea
      aria-label={`editor ${path}`}
      value={text}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

function docFor(scope: { projectId: string }, path: string) {
  return {
    path,
    realPath: `/${scope.projectId}/${path}`,
    content: "initial",
    version: "a".repeat(64),
    size: 7,
    encoding: "utf-8" as const,
  };
}

function makeTab(id: string, projectId: string, path: string): WindowTab {
  return {
    id,
    kind: "files",
    resourceId: `/${projectId}/${path}`,
    title: path,
    projectId,
    sourceSessionId: null,
    originType: "project",
    file: { scope: { projectId }, path },
  };
}

function makeWindow(id: string, tabs: WindowTab[], minimized = false): ManagedWindow {
  return {
    id,
    tabs,
    activeTabId: tabs[0]?.id ?? null,
    filter: { mode: "all" },
    x: 0,
    y: 0,
    width: 800,
    height: 600,
    z: 10,
    minimized,
    maximized: false,
    pinned: false,
    restore: null,
  };
}

function setWindows(windows: ManagedWindow[], focusedId: string | null = windows[0]?.id ?? null) {
  useWindowStore.setState({
    windows,
    focusedId,
    zCounter: 10,
    lastFilters: {},
    closeRequest: null,
  });
}

function shell(
  children: React.ReactNode,
  attrs: { hidden?: boolean; inert?: boolean; ariaHidden?: boolean } = {},
) {
  return (
    <QueryClientProvider client={queryClient}>
      <div hidden={attrs.hidden} inert={attrs.inert} aria-hidden={attrs.ariaHidden || undefined}>
        {children}
      </div>
    </QueryClientProvider>
  );
}

async function makeDirty(path: string) {
  const editor = await screen.findByLabelText(`editor ${path}`);
  fireEvent.change(editor, { target: { value: `${path} draft` } });
  return editor;
}

function pressSave(init: KeyboardEventInit = { metaKey: true }) {
  fireEvent.keyDown(window, { key: "s", cancelable: true, ...init });
}

function dispatchPreventedSave() {
  const event = new KeyboardEvent("keydown", {
    key: "s",
    metaKey: true,
    bubbles: true,
    cancelable: true,
  });
  event.preventDefault();
  window.dispatchEvent(event);
}

beforeEach(() => {
  queryClient.clear();
  useFileDraftStore.setState({ drafts: {}, saving: {}, monitoring: {}, closeRequest: null });
  vi.spyOn(api, "readFile").mockImplementation(async (scope, path) =>
    docFor(scope as { projectId: string }, path),
  );
  vi.spyOn(api, "writeFile").mockImplementation(async (scope, path, content, expected) => ({
    path,
    realPath: `/${(scope as { projectId: string }).projectId}/${path}`,
    version: "b".repeat(64),
    size: content.length,
    previousVersion: expected,
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

it("saves the visible active editor once", async () => {
  const tab = makeTab("tab-a", "prj_a", "a.txt");
  setWindows([makeWindow("win-a", [tab])]);
  render(shell(<FileWindow tab={tab} />));
  await makeDirty("a.txt");
  pressSave();
  await waitFor(() => expect(api.writeFile).toHaveBeenCalledTimes(1));
  expect(api.writeFile).toHaveBeenCalledWith(
    { projectId: "prj_a" },
    "a.txt",
    "a.txt draft",
    "a".repeat(64),
  );
});

it.each([
  ["hidden", { hidden: true }],
  ["inert", { inert: true }],
  ["aria-hidden", { ariaHidden: true }],
] as const)("does not save from a %s editor", async (_label, attrs) => {
  const tab = makeTab("tab-a", "prj_a", "a.txt");
  setWindows([makeWindow("win-a", [tab])]);
  render(shell(<FileWindow tab={tab} />, attrs));
  await makeDirty("a.txt");
  pressSave();
  await act(async () => {
    await Promise.resolve();
  });
  expect(api.writeFile).not.toHaveBeenCalled();
});

it("does not save from a minimized window", async () => {
  const tab = makeTab("tab-a", "prj_a", "a.txt");
  setWindows([makeWindow("win-a", [tab], true)]);
  render(shell(<FileWindow tab={tab} />));
  await makeDirty("a.txt");
  pressSave();
  await act(async () => {
    await Promise.resolve();
  });
  expect(api.writeFile).not.toHaveBeenCalled();
});

it("does not save from a background window", async () => {
  const tabA = makeTab("tab-a", "prj_a", "a.txt");
  const tabB = makeTab("tab-b", "prj_a", "b.txt");
  setWindows([makeWindow("win-a", [tabA]), makeWindow("win-b", [tabB])], "win-b");
  render(shell(<FileWindow tab={tabA} />));
  await makeDirty("a.txt");
  pressSave();
  await act(async () => {
    await Promise.resolve();
  });
  expect(api.writeFile).not.toHaveBeenCalled();
});

it("does not save a background editor while a modal dialog is open", async () => {
  const tab = makeTab("tab-a", "prj_a", "a.txt");
  setWindows([makeWindow("win-a", [tab])]);
  render(shell(<FileWindow tab={tab} />));
  await makeDirty("a.txt");
  const modal = document.createElement("div");
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("data-state", "open");
  document.body.appendChild(modal);
  try {
    pressSave();
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.writeFile).not.toHaveBeenCalled();
  } finally {
    modal.remove();
  }
});

it("does not reprocess an already prevented event", async () => {
  const tab = makeTab("tab-a", "prj_a", "a.txt");
  setWindows([makeWindow("win-a", [tab])]);
  render(shell(<FileWindow tab={tab} />));
  await makeDirty("a.txt");
  await act(async () => {
    dispatchPreventedSave();
  });
  await act(async () => {
    await Promise.resolve();
  });
  expect(api.writeFile).not.toHaveBeenCalled();
});

it("saves only the focused editor when multiple file editors exist", async () => {
  const tabA = makeTab("tab-a", "prj_a", "a.txt");
  const tabB = makeTab("tab-b", "prj_a", "b.txt");
  setWindows([makeWindow("win-a", [tabA]), makeWindow("win-b", [tabB])], "win-b");
  render(
    shell(
      <>
        <FileWindow tab={tabA} />
        <FileWindow tab={tabB} />
      </>,
    ),
  );
  await makeDirty("a.txt");
  await makeDirty("b.txt");
  pressSave();
  await waitFor(() => expect(api.writeFile).toHaveBeenCalledTimes(1));
  expect(api.writeFile).toHaveBeenCalledWith(
    { projectId: "prj_a" },
    "b.txt",
    "b.txt draft",
    "a".repeat(64),
  );
});

it("restores save shortcuts after a hidden editor becomes visible again", async () => {
  const tab = makeTab("tab-a", "prj_a", "a.txt");
  setWindows([makeWindow("win-a", [tab])]);
  const view = render(shell(<FileWindow tab={tab} />, { hidden: true }));
  await makeDirty("a.txt");
  pressSave();
  await act(async () => {
    await Promise.resolve();
  });
  expect(api.writeFile).not.toHaveBeenCalled();

  view.rerender(shell(<FileWindow tab={tab} />, { hidden: false }));
  pressSave();
  await waitFor(() => expect(api.writeFile).toHaveBeenCalledTimes(1));
});

it("cleans up save listeners across repeated mount and unmount", async () => {
  const tab = makeTab("tab-a", "prj_a", "a.txt");
  setWindows([makeWindow("win-a", [tab])]);
  for (let index = 0; index < 3; index += 1) {
    const view = render(shell(<FileWindow tab={tab} />));
    await makeDirty("a.txt");
    view.unmount();
  }
  pressSave();
  await act(async () => {
    await Promise.resolve();
  });
  expect(api.writeFile).not.toHaveBeenCalled();

  render(shell(<FileWindow tab={tab} />));
  await screen.findByLabelText("editor a.txt");
  pressSave();
  await waitFor(() => expect(api.writeFile).toHaveBeenCalledTimes(1));
});
