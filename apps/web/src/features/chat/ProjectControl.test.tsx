import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
      {
        id: "prj_long",
        kind: "project" as const,
        name: "超长项目名称用于验证手机选择面板完整可读",
        rootPath: "/tmp/long",
        branch: null,
        git: false,
        accent: "#BF5AF2",
      },
    ],
    sessions: [
      { id: "ses_a1", projectId: "prj_alpha", workspaceKind: "project", title: "A1" },
      { id: "ses_b1", projectId: "prj_beta", workspaceKind: "project", title: "B1" },
      { id: "ses_b2", projectId: "prj_beta", workspaceKind: "project", title: "B2" },
      { id: "ses_d1", projectId: null, workspaceKind: "default", title: "D1" },
      { id: "ses_d2", projectId: null, workspaceKind: "default", title: "D2" },
      { id: "ses_s1", projectId: null, workspaceKind: "session", title: "S1" },
    ],
  },
}));

vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({ data: mocks.snapshot }),
}));

const originalMatchMedia = window.matchMedia;

function mockMobileViewport(mobile: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: mobile && query.includes("max-width: 899px"),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

beforeEach(() => {
  mockMobileViewport(false);
  useNavigationStore.setState({
    projectId: "prj_alpha",
    sessionId: "draft_a",
    draftSession: null,
    draftSessions: {},
    focusComposerNonce: 0,
  });
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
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

  it("aligns the desktop popover width, selected row surface and real session summary", async () => {
    const user = userEvent.setup();
    render(<ProjectControl />);
    await user.click(screen.getByRole("button", { name: "目标项目：Alpha" }));
    const menu = screen.getByRole("menu");
    expect(menu.className).toContain("w-[224px]");
    expect(menu).toHaveAttribute("data-side", "top");
    const selected = screen.getByRole("menuitem", { name: "Alpha" });
    expect(selected).toHaveAttribute("data-selected", "true");
    expect(selected).toHaveAttribute("aria-current", "true");
    expect(selected).toHaveAttribute("aria-describedby");
    expect(screen.getByRole("menuitem", { name: "Alpha" }).querySelector("[id]")?.textContent).toBe(
      "1 个会话",
    );
    expect(selected.className).toContain("bg-ds-selected");
    expect(selected.className).toContain("min-h-[50px]");
    expect(selected.className).toContain("rounded-[13px]");
    expect(within(selected).getByText("Alpha").className).toContain("text-[15px]");
    expect(within(selected).getByText("1 个会话").className).toContain("text-[12.5px]");
    expect(screen.getByRole("menuitem", { name: "Beta" })).toBeVisible();
    expect(screen.getByRole("menuitem", { name: "Beta" }).querySelector("[id]")?.textContent).toBe(
      "2 个会话",
    );
    expect(screen.getByRole("menuitem", { name: "默认工作区" })).toBeVisible();
    expect(
      screen.getByRole("menuitem", { name: "默认工作区" }).querySelector("[id]")?.textContent,
    ).toBe("2 个会话");
    expect(
      screen.getByRole("menuitem", { name: "超长项目名称用于验证手机选择面板完整可读" })
        .textContent,
    ).toContain("超长项目名称用于验证手机选择面板完整可读");
  });

  it("uses a full-width bottom sheet on phones, keeps long names readable and returns focus", async () => {
    mockMobileViewport(true);
    const user = userEvent.setup();
    render(<ProjectControl />);
    const trigger = screen.getByRole("button", { name: "目标项目：Alpha" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "目标项目" });
    expect(dialog.className).toContain("bottom-0");
    expect(dialog.className).toContain("max-w-[520px]");
    expect(dialog.className).toContain("max-h-[86%]");
    expect(dialog.className).toContain("rounded-t-ds-sheet-mobile");
    expect(dialog.className).toContain("pb-[calc(var(--ds-safe-bottom)+16px)]");
    const menu = within(dialog).getByRole("menu");
    expect(menu).toHaveTextContent("目标项目");
    const selected = within(dialog).getByRole("menuitem", { name: "Alpha" });
    expect(selected).toHaveAttribute("aria-describedby");
    expect(within(selected).getByText("1 个会话")).toBeVisible();
    expect(selected.className).toContain("min-h-[52px]");
    expect(selected.className).toContain("rounded-[14px]");
    expect(selected.className).toContain("bg-ds-selected");
    expect(within(selected).getByText("Alpha").className).not.toContain("truncate");
    expect(within(selected).getByText("Alpha").className).toContain("ds-wrap-anywhere");
    const longName = within(dialog).getByText("超长项目名称用于验证手机选择面板完整可读");
    expect(longName.className).not.toContain("truncate");
    expect(longName.className).toContain("ds-wrap-anywhere");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "目标项目" })).toBeNull();
    await waitFor(() => expect(trigger).toHaveFocus());

    await user.click(trigger);
    await user.click(
      within(screen.getByRole("dialog", { name: "目标项目" })).getByRole("menuitem", {
        name: "Beta",
      }),
    );
    await waitFor(() => {
      const state = useNavigationStore.getState();
      expect(state.projectId).toBe("prj_beta");
      expect(state.sessionId).toMatch(/^draft_/);
      expect(state.focusComposerNonce).toBe(1);
    });
    expect(screen.queryByRole("dialog", { name: "目标项目" })).toBeNull();
  });
});
