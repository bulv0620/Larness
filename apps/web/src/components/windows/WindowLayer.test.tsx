import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore } from "@/stores/windowStore";
import { installAppShellFixture } from "@/test/appShellFixture";
import { WindowLayer } from "./WindowLayer";

vi.mock("@/components/windows/WindowFrame", () => ({
  WindowFrame: () => <div data-window-frame="fixture" />,
}));

beforeEach(() => {
  installAppShellFixture();
  useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_fixture" });
  useWindowStore.getState().open({
    kind: "terminal",
    resourceId: "term_layer",
    title: "Layer",
    projectId: "prj_fixture",
    source: "project",
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("does not hide workspace windows from clicks while the presentation is hidden", () => {
  const tree = (hidden: boolean) => (
    <QueryClientProvider client={queryClient}>
      <div hidden={hidden}>
        <WindowLayer />
      </div>
    </QueryClientProvider>
  );
  const view = render(tree(true));
  act(() => {
    fireEvent.pointerDown(document.body, { button: 0 });
  });
  expect(useWindowStore.getState().windows[0]?.minimized).toBe(false);

  view.rerender(tree(false));
  act(() => {
    fireEvent.pointerDown(document.body, { button: 0 });
  });
  expect(useWindowStore.getState().windows[0]?.minimized).toBe(true);
});
