import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import { ProjectControl } from "./ProjectControl";

const mocks = vi.hoisted(() => ({
  snapshot: {
    projects: [
      {
        id: "prj_default",
        kind: "default" as const,
        name: "默认工作区",
        rootPath: "/tmp/default",
        branch: null,
        git: false,
        accent: "#0A84FF",
      },
      {
        id: "prj_alpha",
        kind: "project" as const,
        name: "Alpha",
        rootPath: "/tmp/alpha",
        branch: null,
        git: true,
        accent: "#FF9F0A",
      },
      {
        id: "prj_beta",
        kind: "project" as const,
        name: "Beta",
        rootPath: "/tmp/beta",
        branch: null,
        git: false,
        accent: "#30D158",
      },
    ],
  },
}));

vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({ data: mocks.snapshot }),
}));

beforeEach(() => {
  useNavigationStore.setState({
    projectId: "prj_alpha",
    sessionId: "draft_a",
    draftSession: null,
    draftSessions: {},
    focusComposerNonce: 0,
  });
});

describe("ProjectControl", () => {
  it("shows the selected project and switches to the target draft without creating a session", async () => {
    const user = userEvent.setup();
    render(<ProjectControl />);
    expect(screen.getByRole("button", { name: "目标项目：Alpha" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "目标项目：Alpha" }));
    const menu = screen.getByRole("menu");
    expect(menu).toHaveTextContent("目标项目");
    await user.click(screen.getByRole("menuitem", { name: /Beta/ }));
    await waitFor(() => {
      const state = useNavigationStore.getState();
      expect(state.projectId).toBe("prj_beta");
      expect(state.sessionId).toMatch(/^draft_/);
      expect(state.focusComposerNonce).toBe(1);
    });
  });

  it("uses the default workspace option for a null project and keeps the current draft on re-select", async () => {
    const user = userEvent.setup();
    useNavigationStore.setState({ projectId: null, sessionId: "draft_default" });
    render(<ProjectControl variant="chip" />);
    const trigger = screen.getByRole("button", { name: "目标项目：默认工作区" });
    expect(trigger).toHaveClass("ws321-project-chip");
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: /默认工作区/ }));
    expect(useNavigationStore.getState().sessionId).toBe("draft_default");
    expect(useNavigationStore.getState().focusComposerNonce).toBe(1);
  });
});
