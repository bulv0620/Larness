import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WorkspaceRuntime } from "@/app/WorkspaceRuntime";
import { queryClient } from "@/lib/queries";
import { useWindowStore } from "@/stores/windowStore";
import { installAppShellFixture } from "@/test/appShellFixture";
import { createTerminalScreen, useTerminalScreens } from "./TerminalScreens";

vi.mock("@xterm/xterm", () => {
  class Terminal {
    disposed = false;
    options = { disableStdin: true, cursorBlink: false };
    cols = 80;
    rows = 24;
    element: HTMLElement | null = null;
    loadAddon() {}
    open() {}
    onData() {
      return { dispose() {} };
    }
    write(_text: string, callback?: () => void) {
      callback?.();
    }
    writeln() {}
    focus() {}
    blur() {}
    dispose() {
      this.disposed = true;
    }
  }
  return { Terminal };
});
vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit() {}
  },
}));

let captured: Map<string, ReturnType<typeof createTerminalScreen>> | null = null;
function Capture({ label }: { label: string }) {
  captured = useTerminalScreens();
  return <div data-testid={`capture-${label}`} />;
}

function openTerminal(resourceId: string, title: string) {
  useWindowStore.getState().open({
    kind: "terminal",
    resourceId,
    title,
    projectId: "prj_fixture",
    source: "project",
  });
}

function terminalDisposed(screen: ReturnType<typeof createTerminalScreen>): boolean {
  return (screen.terminal as unknown as { disposed: boolean }).disposed;
}

function runtimeTree(label: string) {
  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceRuntime>
        <Capture label={label} />
      </WorkspaceRuntime>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  installAppShellFixture();
  captured = null;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps terminal screens across hide, presentation switch and restore, then disposes only explicit closes", () => {
  openTerminal("term_a", "Shell A");
  openTerminal("term_b", "Shell B");
  const win = useWindowStore.getState().windows[0];
  const tabA = win?.tabs.find((tab) => tab.resourceId === "term_a");
  const tabB = win?.tabs.find((tab) => tab.resourceId === "term_b");
  if (!win || !tabA || !tabB) throw new Error("missing terminal tabs");

  const view = render(runtimeTree("one"));
  expect(screen.getByTestId("capture-one")).toBeInTheDocument();
  expect(captured).not.toBeNull();
  const screens = captured;
  if (!screens) throw new Error("missing screen map");
  const screenA = createTerminalScreen();
  const screenB = createTerminalScreen();
  act(() => {
    screens.set(tabA.id, screenA);
    screens.set(tabB.id, screenB);
  });

  act(() => useWindowStore.getState().hide(win.id));
  expect(useWindowStore.getState().windows[0]?.minimized).toBe(true);
  expect(screens.get(tabA.id)).toBe(screenA);
  expect(terminalDisposed(screenA)).toBe(false);

  view.rerender(runtimeTree("two"));
  expect(screen.getByTestId("capture-two")).toBeInTheDocument();
  expect(captured).toBe(screens);
  expect(screens.get(tabA.id)).toBe(screenA);
  expect(screens.get(tabB.id)).toBe(screenB);

  act(() => useWindowStore.getState().restore(win.id));
  expect(useWindowStore.getState().windows[0]?.minimized).toBe(false);
  expect(screens.get(tabA.id)).toBe(screenA);

  act(() => useWindowStore.getState().closeTab(win.id, tabA.id));
  expect(screens.has(tabA.id)).toBe(false);
  expect(terminalDisposed(screenA)).toBe(true);
  expect(terminalDisposed(screenB)).toBe(false);
  expect(screens.get(tabB.id)).toBe(screenB);

  act(() => useWindowStore.getState().closeTab(win.id, tabB.id));
  expect(screens.size).toBe(0);
  expect(terminalDisposed(screenB)).toBe(true);

  // A final screen is released when the authenticated runtime unmounts.
  openTerminal("term_c", "Shell C");
  const tabC = useWindowStore.getState().windows[0]?.tabs[0];
  if (!tabC) throw new Error("missing final tab");
  const screenC = createTerminalScreen();
  act(() => {
    screens.set(tabC.id, screenC);
  });
  view.unmount();
  expect(terminalDisposed(screenC)).toBe(true);
});
