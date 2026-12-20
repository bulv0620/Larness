import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WindowTabs } from "@/components/windows/WindowTabs";
import { queryClient } from "@/lib/queries";
import { useWindowStore } from "@/stores/windowStore";
import { installAppShellFixture } from "@/test/appShellFixture";
import { readTerminal, terminalAction } from "./api";

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  readTerminal: vi.fn(),
  terminalAction: vi.fn(),
}));

const idA = "term_00000000-0000-0000-0000-000000000001";
const idB = "term_00000000-0000-0000-0000-000000000002";

function row(id: string, status = "RUNNING") {
  return {
    id,
    projectId: "prj_fixture",
    workspaceSessionId: null,
    sourceSessionId: "ses_fixture",
    cwd: "/tmp/fixture-project",
    shell: "/bin/sh",
    mode: "dev",
    role: "frontend",
    title: null,
    status,
    exitCode: null,
    reasonCode: null,
    currentSequence: 1,
    lease: null,
    writeBlocked: false,
  };
}

function Harness() {
  const win = useWindowStore((state) => state.windows[0]);
  if (!win) return <div data-testid="no-window" />;
  return <WindowTabs window={win} />;
}

function renderTabs() {
  return render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  installAppShellFixture();
  vi.mocked(readTerminal).mockReset();
  vi.mocked(terminalAction).mockReset();
  useWindowStore.getState().open({
    kind: "terminal",
    resourceId: idA,
    title: "Shell A",
    projectId: "prj_fixture",
    source: "project",
  });
  useWindowStore.getState().open({
    kind: "terminal",
    resourceId: idB,
    title: "Shell B",
    projectId: "prj_fixture",
    source: "project",
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("A5: hiding and restoring sends no termination request; explicit close targets only one tab once", async () => {
  vi.mocked(readTerminal).mockResolvedValue(row(idA) as never);
  vi.mocked(terminalAction).mockResolvedValue(row(idA, "TERMINATED") as never);
  renderTabs();
  const win = useWindowStore.getState().windows[0];
  if (!win) throw new Error("missing window");

  act(() => useWindowStore.getState().hide(win.id));
  act(() => useWindowStore.getState().restore(win.id));
  expect(readTerminal).not.toHaveBeenCalled();
  expect(terminalAction).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "关闭 Shell A" }));
  await waitFor(() => expect(terminalAction).toHaveBeenCalledTimes(1));
  expect(readTerminal).toHaveBeenCalledTimes(1);
  expect(readTerminal).toHaveBeenCalledWith(idA);
  expect(terminalAction).toHaveBeenCalledWith(idA, "terminate", { confirmed: true });
  expect(useWindowStore.getState().windows[0]?.tabs.map((tab) => tab.resourceId)).toEqual([idB]);
  expect(screen.getByRole("tab", { name: /Shell B/ })).toBeInTheDocument();
});
