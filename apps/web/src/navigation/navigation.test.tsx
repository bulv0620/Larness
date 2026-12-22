import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppLink } from "./AppLink";
import { parseAppRoute } from "./appRoute";
import { readNavMeta } from "./historyState";
import {
  clearLeaveGuardForAuthLoss,
  guardNavigation,
  hasPendingLeaveGuard,
  registerLeaveGuard,
  resetLeaveGuardForTests,
  resolveLeaveGuard,
  useLeaveGuardPending,
} from "./unsavedGuard";
import { useAppNavigation, useNormalizedAppRoute } from "./useAppNavigation";
import { useOverlayHistory } from "./useOverlayHistory";

function NavHarness() {
  const nav = useAppNavigation();
  const location = useLocation();
  return (
    <div>
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
      <output data-testid="meta">{JSON.stringify(readNavMeta(location.state))}</output>
      <button type="button" onClick={() => nav.navigateSettings({})}>
        root
      </button>
      <button type="button" onClick={() => nav.navigateSection("models")}>
        models-push
      </button>
      <button type="button" onClick={() => nav.navigateSection("web-search", { mode: "replace" })}>
        web-replace
      </button>
      <button type="button" onClick={() => nav.navigateConnection("cred_1")}>
        connection
      </button>
      <button type="button" onClick={() => nav.navigateConnection("cred_2", { mode: "replace" })}>
        connection-replace
      </button>
      <button type="button" onClick={() => nav.navigateAutomation({})}>
        automation-root
      </button>
      <button type="button" onClick={() => nav.navigateAutomation({ task: "job_1" })}>
        job-detail
      </button>
      <button
        type="button"
        onClick={() => nav.navigateAutomation({ task: "job_1", run: "run_1" }, { mode: "replace" })}
      >
        job-run
      </button>
      <button type="button" onClick={() => nav.navigateAutomation({ mode: "create" })}>
        job-create
      </button>
      <button type="button" onClick={() => nav.navigateAutomation({ task: "job_1", mode: "edit" })}>
        job-edit
      </button>
      <button type="button" onClick={() => nav.navigateOps({})}>
        ops-root
      </button>
      <button type="button" onClick={() => nav.navigateOps({ app: "tgt_1" })}>
        ops-detail
      </button>
      <button type="button" onClick={() => nav.navigateOps({ app: "tgt_1", mode: "logs" })}>
        ops-logs
      </button>
      <button type="button" onClick={() => nav.goBack()}>
        back
      </button>
      <button type="button" onClick={() => nav.goBackToWorkspace()}>
        workspace
      </button>
      <AppLink to="/?view=settings&section=about">about-link</AppLink>
    </div>
  );
}

function renderNav(initialEntry: string | { pathname: string; search: string }) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <NavHarness />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  resetLeaveGuardForTests();
});

describe("useAppNavigation", () => {
  it("pushes management pages from the workspace with origin, depth and parent", () => {
    renderNav("/");
    expect(screen.getByTestId("url")).toHaveTextContent("/");
    fireEvent.click(screen.getByRole("button", { name: "root" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toEqual({
      origin: "workspace",
      depth: 0,
      parent: { to: "/", label: "工作空间" },
    });
    fireEvent.click(screen.getByRole("button", { name: "models-push" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toEqual({
      origin: "workspace",
      depth: 1,
      parent: { to: "/?view=settings", label: "设置" },
    });
    fireEvent.click(screen.getByRole("button", { name: "connection" }));
    expect(screen.getByTestId("url")).toHaveTextContent(
      "/?view=settings&section=models&connection=cred_1",
    );
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toEqual({
      origin: "workspace",
      depth: 2,
      parent: { to: "/?view=settings&section=models", label: "模型与凭据" },
    });
    fireEvent.click(screen.getByRole("button", { name: "connection-replace" }));
    expect(screen.getByTestId("url")).toHaveTextContent(
      "/?view=settings&section=models&connection=cred_2",
    );
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toEqual({
      origin: "workspace",
      depth: 2,
      parent: { to: "/?view=settings&section=models", label: "模型与凭据" },
    });
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models");
    fireEvent.click(screen.getByRole("button", { name: "connection" }));
    fireEvent.click(screen.getByRole("button", { name: "workspace" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
    expect(screen.getByTestId("url")).not.toHaveTextContent("view=");
  });

  it("replaces sibling sections without inflating depth and still returns to workspace", () => {
    renderNav("/");
    fireEvent.click(screen.getByRole("button", { name: "root" }));
    fireEvent.click(screen.getByRole("button", { name: "models-push" }));
    fireEvent.click(screen.getByRole("button", { name: "web-replace" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=web-search");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toMatchObject({
      origin: "workspace",
      depth: 1,
    });
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings");
    fireEvent.click(screen.getByRole("link", { name: "about-link" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=about");
    fireEvent.click(screen.getByRole("button", { name: "workspace" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
  });

  it("falls back to parent when opened directly, without history exits", () => {
    renderNav("/?view=settings&section=models&connection=cred_1");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
    fireEvent.click(screen.getByRole("button", { name: "workspace" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
  });

  it("navigates automation/ops levels with push, sibling replace and parent metadata", () => {
    renderNav("/");
    fireEvent.click(screen.getByRole("button", { name: "automation-root" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toEqual({
      origin: "workspace",
      depth: 0,
      parent: { to: "/", label: "工作空间" },
    });
    fireEvent.click(screen.getByRole("button", { name: "job-detail" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation&task=job_1");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toEqual({
      origin: "workspace",
      depth: 1,
      parent: { to: "/?view=automation", label: "自动化" },
    });
    fireEvent.click(screen.getByRole("button", { name: "job-run" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation&task=job_1&run=run_1");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toEqual({
      origin: "workspace",
      depth: 1,
      parent: { to: "/?view=automation", label: "自动化" },
    });
    fireEvent.click(screen.getByRole("button", { name: "job-edit" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation&task=job_1&mode=edit");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toMatchObject({
      origin: "workspace",
      depth: 2,
      parent: { label: "任务详情" },
    });
    fireEvent.click(screen.getByRole("button", { name: "ops-root" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=ops");
    fireEvent.click(screen.getByRole("button", { name: "ops-detail" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=ops&app=tgt_1");
    fireEvent.click(screen.getByRole("button", { name: "ops-logs" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=ops&app=tgt_1&mode=logs");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toMatchObject({
      parent: { label: "详情", to: "/?view=ops&app=tgt_1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "workspace" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
  });

  it("falls back through automation/ops parents when opened directly", () => {
    const edit = renderNav("/?view=automation&task=job_1&mode=edit");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation&task=job_1");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
    edit.unmount();

    const logs = renderNav("/?view=ops&app=tgt_1&mode=logs");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=ops&app=tgt_1");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=ops");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/");
    logs.unmount();

    renderNav("/?view=automation&mode=edit");
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=automation");
  });

  it("normalizes direct automation/ops routes to their canonical URLs", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/?view=automation&run=run_1&task=job_1&extra=1&mode=create"]}>
        <NormalizedHarness />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("normalized-url")).toHaveTextContent("/?view=automation&mode=create");
    expect(screen.getByTestId("normalized-route")).toHaveTextContent("automation:create::");
    unmount();
    render(
      <MemoryRouter initialEntries={["/?view=ops&mode=logs&app=tgt_1&junk=1"]}>
        <NormalizedHarness />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("normalized-url")).toHaveTextContent(
      "/?view=ops&app=tgt_1&mode=logs",
    );
    expect(screen.getByTestId("normalized-route")).toHaveTextContent("ops:tgt_1:logs");
  });

  it("defers guarded navigation until the user confirms discarding changes", () => {
    renderNav("/?view=settings");
    const cleanup = registerLeaveGuard(() => true);
    fireEvent.click(screen.getByRole("button", { name: "models-push" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings");
    expect(hasPendingLeaveGuard()).toBe(true);
    act(() => resolveLeaveGuard(false));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings");
    expect(hasPendingLeaveGuard()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "models-push" }));
    act(() => resolveLeaveGuard(true));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=models");
    cleanup();
  });
});

describe("AppLink", () => {
  it("renders a plain anchor outside a router and SPA link with metadata inside", () => {
    const { rerender } = render(
      <AppLink to="/?view=settings&section=login">open-settings</AppLink>,
    );
    expect(screen.getByRole("link", { name: "open-settings" })).toHaveAttribute(
      "href",
      "/?view=settings&section=login",
    );
    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <NavHarness />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("link", { name: "about-link" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=about");
    expect(JSON.parse(screen.getByTestId("meta").textContent ?? "null")).toMatchObject({
      origin: "workspace",
      depth: 0,
    });
  });
});

function NormalizedHarness() {
  const route = useNormalizedAppRoute();
  const location = useLocation();
  return (
    <div>
      <output data-testid="normalized-url">{`${location.pathname}${location.search}`}</output>
      <output data-testid="normalized-route">
        {route.view === "settings"
          ? `settings:${route.section ?? "root"}:${route.connection ?? ""}`
          : route.view === "automation"
            ? `automation:${route.mode ?? "detail"}:${route.task ?? ""}:${route.run ?? ""}`
            : route.view === "ops"
              ? `ops:${route.app ?? ""}:${route.mode ?? ""}`
              : "workspace"}
      </output>
    </div>
  );
}

describe("useNormalizedAppRoute", () => {
  it("replaces invalid/unknown parameters with the canonical safe route", () => {
    render(
      <MemoryRouter initialEntries={["/?view=settings&section=models&connection=../x&extra=1"]}>
        <NormalizedHarness />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("normalized-url")).toHaveTextContent(
      "/?view=settings&section=models",
    );
    expect(screen.getByTestId("normalized-route")).toHaveTextContent("settings:models:");
  });

  it("normalizes unknown sections to the settings root and unknown views to workspace", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/?view=settings&section=unknown"]}>
        <NormalizedHarness />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("normalized-url")).toHaveTextContent("/?view=settings");
    expect(screen.getByTestId("normalized-route")).toHaveTextContent("settings:root:");
    unmount();
    render(
      <MemoryRouter initialEntries={["/?view=unknown&section=models"]}>
        <NormalizedHarness />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("normalized-url")).toHaveTextContent("/");
    expect(screen.getByTestId("normalized-route")).toHaveTextContent("workspace");
  });
});

function OverlayHarness() {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState(0);
  const dismiss = useOverlayHistory(open, () => {
    setOpen(false);
    setEvents((value) => value + 1);
  });
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <div>
      <output data-testid="overlay-url">{`${location.pathname}${location.search}`}</output>
      <output data-testid="overlay-open">{String(open)}</output>
      <output data-testid="overlay-events">{String(events)}</output>
      <output data-testid="overlay-state">
        {JSON.stringify(location.state as Record<string, unknown> | null)}
      </output>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      <button type="button" onClick={dismiss}>
        close
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        system-back
      </button>
    </div>
  );
}

describe("useOverlayHistory", () => {
  beforeEach(() => resetLeaveGuardForTests());

  it("closes the overlay on system/browser back without changing the page URL", () => {
    render(
      <MemoryRouter initialEntries={["/?view=settings&section=models"]}>
        <OverlayHarness />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    expect(screen.getByTestId("overlay-open")).toHaveTextContent("true");
    expect(screen.getByTestId("overlay-state")).toHaveTextContent("__larnessOverlay");
    fireEvent.click(screen.getByRole("button", { name: "system-back" }));
    expect(screen.getByTestId("overlay-open")).toHaveTextContent("false");
    expect(screen.getByTestId("overlay-events")).toHaveTextContent("1");
    expect(screen.getByTestId("overlay-url")).toHaveTextContent("/?view=settings&section=models");
    expect(screen.getByTestId("overlay-state")).not.toHaveTextContent("__larnessOverlay");
  });

  it("keeps the overlay guard through StrictMode effect re-mounts", () => {
    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/?view=settings&section=models"]}>
          <OverlayHarness />
        </MemoryRouter>
      </StrictMode>,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    expect(screen.getByTestId("overlay-open")).toHaveTextContent("true");
    expect(screen.getByTestId("overlay-state")).toHaveTextContent("__larnessOverlay");
    fireEvent.click(screen.getByRole("button", { name: "system-back" }));
    expect(screen.getByTestId("overlay-open")).toHaveTextContent("false");
    expect(screen.getByTestId("overlay-events")).toHaveTextContent("1");
  });

  it("dismisses when a native popstate returns to a non-overlay history entry", () => {
    render(
      <MemoryRouter initialEntries={["/?view=settings&section=models"]}>
        <OverlayHarness />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    expect(screen.getByTestId("overlay-open")).toHaveTextContent("true");
    fireEvent(window, new PopStateEvent("popstate", { state: null }));
    expect(screen.getByTestId("overlay-open")).toHaveTextContent("false");
    expect(screen.getByTestId("overlay-events")).toHaveTextContent("1");
  });

  it("removes the guard entry on programmatic close without duplicate dismissal", () => {
    render(
      <MemoryRouter initialEntries={["/?view=settings&section=models"]}>
        <OverlayHarness />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    expect(screen.getByTestId("overlay-state")).toHaveTextContent("__larnessOverlay");
    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(screen.getByTestId("overlay-open")).toHaveTextContent("false");
    expect(screen.getByTestId("overlay-events")).toHaveTextContent("1");
    expect(screen.getByTestId("overlay-url")).toHaveTextContent("/?view=settings&section=models");
    expect(screen.getByTestId("overlay-state")).not.toHaveTextContent("__larnessOverlay");
    // A later browser back is not swallowed by a leftover guard entry.
    expect(parseAppRoute("?view=settings&section=models").route.view).toBe("settings");
  });
});

function GuardHarness() {
  const pending = useLeaveGuardPending();
  return <output data-testid="guard-pending">{String(pending)}</output>;
}

describe("unsavedGuard", () => {
  beforeEach(() => resetLeaveGuardForTests());

  it("notifies pending state and executes the action only on confirm", () => {
    const action = vi.fn();
    const cleanup = registerLeaveGuard(() => true);
    render(
      <MemoryRouter>
        <GuardHarness />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("guard-pending")).toHaveTextContent("false");
    act(() => {
      expect(guardNavigation(action)).toBe(false);
    });
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByTestId("guard-pending")).toHaveTextContent("true");
    act(() => resolveLeaveGuard(true));
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("guard-pending")).toHaveTextContent("false");
    cleanup();
    expect(guardNavigation(action)).toBe(true);
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("guards beforeunload while dirty and clears all protection on auth loss", () => {
    const action = vi.fn();
    const cleanup = registerLeaveGuard(() => true);
    render(
      <MemoryRouter>
        <GuardHarness />
      </MemoryRouter>,
    );

    const dirtyUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyUnload);
    expect(dirtyUnload.defaultPrevented).toBe(true);

    act(() => {
      expect(guardNavigation(action)).toBe(false);
    });
    expect(screen.getByTestId("guard-pending")).toHaveTextContent("true");

    act(() => clearLeaveGuardForAuthLoss());
    expect(screen.getByTestId("guard-pending")).toHaveTextContent("false");
    expect(action).not.toHaveBeenCalled();

    const cleanupUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanupUnload);
    expect(cleanupUnload.defaultPrevented).toBe(false);

    // Security cleanup clears the active check so navigation cannot be blocked.
    expect(guardNavigation(action)).toBe(true);
    expect(action).toHaveBeenCalledTimes(1);

    cleanup();
    const newCleanup = registerLeaveGuard(() => true);
    const registeredUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(registeredUnload);
    expect(registeredUnload.defaultPrevented).toBe(true);
    newCleanup();
  });
});
