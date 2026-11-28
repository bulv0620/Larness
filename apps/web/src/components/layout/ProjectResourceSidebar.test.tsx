import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useNavigationStore } from "@/stores/navigationStore";
import { ProjectResourceSidebar } from "./ProjectResourceSidebar";

vi.mock("@/lib/queries", () => ({
  useSnapshot: () => ({ data: { projects: [], sessions: [], gitChanges: [] } }),
}));
vi.mock("@/components/sections/FileTreePanel", () => ({
  FileTreePanel: () => <span>file body</span>,
}));
vi.mock("@/components/sections/GitChangesPanel", () => ({
  GitChangesPanel: () => <span>changes body</span>,
}));
vi.mock("@/components/sections/GitHistoryPanel", () => ({
  GitHistoryPanel: () => <span>history body</span>,
}));
const presence = vi.hoisted(() => ({ repository: true }));
vi.mock("@/features/git/useGitPresence", () => ({
  useGitPresence: () => ({
    available: true,
    repository: presence.repository,
    confirmedAbsent: !presence.repository,
  }),
}));

beforeEach(() => {
  presence.repository = true;
  useNavigationStore.getState().setResourceTab("files");
});

function panel(id: "files" | "changes" | "history"): HTMLElement {
  const element = document.getElementById(`resource-${id}`);
  if (!element) throw new Error(`Missing resource-${id} panel`);
  return element;
}

it("renders one tablist with files, changes and history and no nested segment row", () => {
  render(<ProjectResourceSidebar />);
  expect(screen.queryByText("项目资源")).toBeNull();
  expect(screen.getAllByRole("tablist")).toHaveLength(1);
  const tabs = screen.getAllByRole("tab");
  expect(tabs.map((tab) => tab.textContent)).toEqual(["文件", "更改", "历史"]);
  expect(screen.getByRole("tab", { name: /^文件/ })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tab", { name: /^更改/ })).toHaveAttribute("aria-selected", "false");
  expect(screen.getByRole("tab", { name: /^历史/ })).toHaveAttribute("aria-selected", "false");
  expect(screen.queryByRole("button", { name: "更改" })).toBeNull();
  expect(panel("files")).toHaveAttribute("aria-labelledby", "resource-tab-files");
  expect(panel("changes")).not.toBeVisible();
  expect(panel("history")).not.toBeVisible();
  expect(screen.getByText("file body")).toBeVisible();
  expect(screen.getByText("changes body")).not.toBeVisible();
  expect(screen.getByText("history body")).not.toBeVisible();
});

it("switches the visible panel by tab and keeps all three mounted", () => {
  render(<ProjectResourceSidebar />);
  const files = screen.getByRole("tab", { name: /^文件/ });
  const changes = screen.getByRole("tab", { name: /^更改/ });
  const history = screen.getByRole("tab", { name: /^历史/ });

  fireEvent.mouseDown(changes);
  expect(changes).toHaveAttribute("aria-selected", "true");
  expect(files).toHaveAttribute("aria-selected", "false");
  expect(panel("changes")).toBeVisible();
  expect(panel("files")).not.toBeVisible();
  expect(panel("history")).not.toBeVisible();
  expect(screen.getByText("changes body")).toBeVisible();
  expect(screen.getByText("file body")).toBeInTheDocument();
  expect(screen.getByText("history body")).toBeInTheDocument();

  fireEvent.mouseDown(history);
  expect(history).toHaveAttribute("aria-selected", "true");
  expect(panel("history")).toBeVisible();
  expect(panel("changes")).not.toBeVisible();
  expect(screen.getByText("history body")).toBeVisible();

  fireEvent.mouseDown(files);
  expect(panel("files")).toBeVisible();
  expect(panel("history")).not.toBeVisible();
});

it("activates a tab with the keyboard", () => {
  render(<ProjectResourceSidebar />);
  fireEvent.keyDown(screen.getByRole("tab", { name: /^历史/ }), { key: " " });
  expect(screen.getByRole("tab", { name: /^历史/ })).toHaveAttribute("aria-selected", "true");
  expect(panel("history")).toBeVisible();
  expect(panel("files")).not.toBeVisible();
  expect(panel("changes")).not.toBeVisible();
});

it("keeps the navigation store in sync with the selected segment", () => {
  render(<ProjectResourceSidebar />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^更改/ }));
  expect(useNavigationStore.getState().resourceTab).toBe("changes");
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^历史/ }));
  expect(useNavigationStore.getState().resourceTab).toBe("history");
});

it("drops the segment row and shows only files outside a Git repository", () => {
  presence.repository = false;
  render(<ProjectResourceSidebar />);
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
  expect(document.getElementById("resource-changes")).toBeNull();
  expect(document.getElementById("resource-history")).toBeNull();
  expect(screen.queryByText("changes body")).toBeNull();
  expect(screen.getByText("file body")).toBeVisible();
});

it("returns to files when the project stops being a Git repository", () => {
  useNavigationStore.getState().setResourceTab("history");
  presence.repository = false;
  render(<ProjectResourceSidebar />);
  expect(useNavigationStore.getState().resourceTab).toBe("files");
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.getByText("file body")).toBeVisible();
});

it("keeps the segment row while the project is a Git repository", () => {
  render(<ProjectResourceSidebar />);
  expect(screen.getAllByRole("tablist")).toHaveLength(1);
  expect(screen.getAllByRole("tab")).toHaveLength(3);
});

it("shows only files when no project is selected", () => {
  presence.repository = false;
  useNavigationStore.setState({ projectId: null });
  try {
    render(<ProjectResourceSidebar />);
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("file body")).toBeVisible();
  } finally {
    useNavigationStore.setState({ projectId: "prj_tabs" });
  }
});
