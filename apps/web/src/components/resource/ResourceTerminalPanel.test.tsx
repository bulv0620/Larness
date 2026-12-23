import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  DEFAULT_RESOURCE_WORKSPACE_STATE,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
import { ResourceTerminalPanel } from "./ResourceTerminalPanel";

vi.mock("@/lib/queries", async (original) => ({
  ...(await original<typeof import("@/lib/queries")>()),
  useSnapshot: () => ({
    data: {
      projects: [{ id: "prj_a", name: "alpha", git: true }],
      sessions: [{ id: "ses_a", title: "资源会话", projectId: "prj_a" }],
      host: {
        cpuPercent: 0,
        memoryUsedBytes: 0,
        memoryTotalBytes: 0,
        diskUsedBytes: 0,
        diskTotalBytes: 0,
        sampledAt: 0,
      },
      services: [],
      terminals: [],
      gitChanges: [],
    },
    status: "ready",
  }),
}));
vi.mock("@/components/windows/WindowTabs", () => ({
  WindowTabs: ({ window }: { window: { tabs: Array<{ title: string }> } }) => (
    <div data-testid="fake-terminal-tabs">{window.tabs.map((tab) => tab.title).join(",")}</div>
  ),
}));
vi.mock("@/features/windows/TerminalWindow", () => ({
  TerminalWindow: ({ tab, visible }: { tab: { resourceId: string }; visible: boolean }) => (
    <div data-testid="fake-terminal-window" data-visible={String(visible)}>
      {tab.resourceId}
    </div>
  ),
}));

function renderPanel(visible = true, layout: "split" | "compact" | "narrow" | "mobile" = "split") {
  return render(
    <QueryClientProvider client={queryClient}>
      <section data-testid="resource-panel-terminal">
        <ResourceTerminalPanel layout={layout} visible={visible} />
      </section>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  queryClient.clear();
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE, initialized: true });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
});

describe("ResourceTerminalPanel", () => {
  it("opens a non-starting placeholder terminal picker when no terminal view exists", async () => {
    renderPanel();
    await waitFor(() => {
      const win = useWindowStore.getState().windows[0];
      expect(win?.tabs[0]).toMatchObject({
        kind: "terminal",
        resourceId: "terminal:empty",
      });
    });
    expect(screen.queryByTestId("fake-terminal-tabs")).toBeVisible();
    expect(screen.getByTestId("fake-terminal-window")).toHaveTextContent("terminal:empty");
  });

  it("renders terminal tabs and content inside the inset shell for desktop, full-bleed on mobile", () => {
    useWindowStore.getState().open({
      kind: "terminal",
      resourceId: "term_1",
      title: "Shell 1",
      projectId: "prj_a",
      source: "project",
    });
    const view = renderPanel(true, "split");
    const panel = screen
      .getByTestId("resource-panel-terminal")
      .querySelector(".res321-terminal-panel");
    const shell = panel?.querySelector(".res321-terminal-shell");
    expect(shell).not.toBeNull();
    expect(shell).toContainElement(screen.getByTestId("fake-terminal-tabs"));
    expect(shell).toContainElement(screen.getByTestId("fake-terminal-window"));

    view.rerender(
      <QueryClientProvider client={queryClient}>
        <section data-testid="resource-panel-terminal">
          <ResourceTerminalPanel layout="mobile" visible={true} />
        </section>
      </QueryClientProvider>,
    );
    expect(panel).toHaveAttribute("data-layout", "mobile");
    expect(panel?.querySelector(".res321-terminal-shell")).toContainElement(
      screen.getByTestId("fake-terminal-window"),
    );
  });

  it("renders existing terminal tabs and keeps the terminal mounted while hidden", () => {
    useWindowStore.getState().open({
      kind: "terminal",
      resourceId: "term_1",
      title: "Shell 1",
      projectId: "prj_a",
      source: "project",
    });
    const view = renderPanel(true);
    expect(screen.getByTestId("fake-terminal-tabs")).toHaveTextContent("Shell 1");
    expect(screen.getByTestId("fake-terminal-window")).toHaveAttribute("data-visible", "true");

    view.rerender(
      <QueryClientProvider client={queryClient}>
        <section data-testid="resource-panel-terminal">
          <ResourceTerminalPanel layout="split" visible={false} />
        </section>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("fake-terminal-window")).toBeInTheDocument();
    expect(screen.getByTestId("fake-terminal-window")).toHaveAttribute("data-visible", "false");
    expect(useWindowStore.getState().windows).toHaveLength(1);
  });
});
