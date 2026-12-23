import { beforeEach, expect, it } from "vitest";
import { useNavigationStore } from "./navigationStore";

beforeEach(() => {
  localStorage.clear();
  useNavigationStore.setState({
    projectId: null,
    sessionId: "",
    pinnedSessionId: null,
    draftSession: null,
    draftSessions: {},
    sidebarWidth: 272,
    resourceWidth: 340,
    sidebarCollapsed: false,
    resourceCollapsed: false,
    expandedProjects: {},
    expandedFileDirectories: {},
    showIgnoredFiles: false,
  });
});
it("retains a selected project draft across persistence and workspace reconciliation", async () => {
  useNavigationStore.getState().startDraft("project-a");
  const id = useNavigationStore.getState().sessionId;
  const persisted = localStorage.getItem("larness.nav.v1");
  expect(persisted).toContain('"draftSession"');
  useNavigationStore.setState({
    projectId: null,
    sessionId: "",
    pinnedSessionId: null,
    draftSession: null,
  });
  localStorage.setItem("larness.nav.v1", persisted ?? "");
  await useNavigationStore.persist.rehydrate();
  useNavigationStore
    .getState()
    .reconcileWorkspace(["project-a", "project-b"], [{ id: "other", projectId: "project-b" }]);
  expect(useNavigationStore.getState()).toMatchObject({
    projectId: "project-a",
    sessionId: id,
    draftSession: { id, projectId: "project-a" },
  });
});
it("keeps an explicitly pinned hidden session through workspace reconciliation", () => {
  useNavigationStore.getState().openPinnedSession("ses_job", null);
  useNavigationStore
    .getState()
    .reconcileWorkspace(["project-a"], [{ id: "other", projectId: "project-a" }]);
  expect(useNavigationStore.getState()).toMatchObject({
    projectId: null,
    sessionId: "ses_job",
    pinnedSessionId: "ses_job",
  });
  useNavigationStore.getState().selectSession("other", "project-a");
  expect(useNavigationStore.getState().pinnedSessionId).toBeNull();
});
it("recovers older persisted draft identities without choosing another project's session", () => {
  useNavigationStore.setState({
    projectId: "project-a",
    sessionId: "draft_legacy",
    draftSession: null,
  });
  useNavigationStore
    .getState()
    .reconcileWorkspace(["project-a"], [{ id: "other", projectId: null }]);
  expect(useNavigationStore.getState()).toMatchObject({
    projectId: "project-a",
    sessionId: "draft_legacy",
    draftSession: { id: "draft_legacy", projectId: "project-a" },
  });
});
it("replaces and restores the expanded project map", () => {
  useNavigationStore.setState({ expandedProjects: { "project-a": true, "project-b": false } });
  const previous = useNavigationStore.getState().expandedProjects;

  useNavigationStore.getState().setExpandedProjects({ "project-a": false, "project-b": false });
  expect(useNavigationStore.getState().expandedProjects).toEqual({
    "project-a": false,
    "project-b": false,
  });

  useNavigationStore.getState().setExpandedProjects(previous);
  expect(useNavigationStore.getState().expandedProjects).toEqual({
    "project-a": true,
    "project-b": false,
  });
});

it("starts a default draft without selecting a registered project and falls back safely after project removal", () => {
  useNavigationStore
    .getState()
    .reconcileWorkspace(["project-a"], [{ id: "other", projectId: "project-a" }]);
  expect(useNavigationStore.getState().projectId).toBeNull();
  expect(useNavigationStore.getState().draftSession?.projectId).toBeNull();
  useNavigationStore.getState().startDraft("gone");
  useNavigationStore.getState().reconcileWorkspace(["project-a"], []);
  expect(useNavigationStore.getState().projectId).toBeNull();
  expect(useNavigationStore.getState().sessionId).toMatch(/^draft_/);
});

it("restores navigation and legacy layout fields on refresh without choosing another project's session", async () => {
  useNavigationStore.setState({
    projectId: null,
    sessionId: "",
    draftSession: null,
    draftSessions: {},
  });
  localStorage.setItem(
    "larness.nav.v1",
    JSON.stringify({
      state: {
        projectId: "project-a",
        sessionId: "draft_refresh",
        draftSession: { id: "draft_refresh", projectId: "project-a" },
        sidebarWidth: 300,
        resourceWidth: 411,
        sidebarCollapsed: true,
        resourceCollapsed: true,
        expandedProjects: { "project-a": true, "project-b": false },
        expandedFileDirectories: { "project:project-a": [".", "src"] },
        showIgnoredFiles: true,
      },
      version: 1,
    }),
  );
  await useNavigationStore.persist.rehydrate();
  expect(useNavigationStore.getState()).toMatchObject({
    projectId: "project-a",
    sessionId: "draft_refresh",
    draftSession: { id: "draft_refresh", projectId: "project-a" },
    sidebarWidth: 300,
    resourceWidth: 411,
    sidebarCollapsed: true,
    resourceCollapsed: true,
    expandedProjects: { "project-a": true, "project-b": false },
    expandedFileDirectories: { "project:project-a": [".", "src"] },
    showIgnoredFiles: true,
  });
  useNavigationStore
    .getState()
    .reconcileWorkspace(["project-a", "project-b"], [{ id: "other", projectId: "project-b" }]);
  expect(useNavigationStore.getState()).toMatchObject({
    projectId: "project-a",
    sessionId: "draft_refresh",
    draftSession: { id: "draft_refresh", projectId: "project-a" },
  });
  useNavigationStore.getState().selectSession("ses_real", "project-a");
  const persisted = JSON.parse(localStorage.getItem("larness.nav.v1") ?? "{}") as {
    state?: Record<string, unknown>;
    version?: number;
  };
  expect(persisted.version).toBe(1);
  expect(persisted.state).toMatchObject({
    projectId: "project-a",
    sessionId: "ses_real",
    sidebarWidth: 300,
    resourceWidth: 411,
    sidebarCollapsed: true,
    resourceCollapsed: true,
    expandedProjects: { "project-a": true, "project-b": false },
    expandedFileDirectories: { "project:project-a": [".", "src"] },
    showIgnoredFiles: true,
  });
});

it("falls back safely from malformed persisted navigation fields on refresh", async () => {
  useNavigationStore.setState({
    projectId: null,
    sessionId: "",
    draftSession: null,
    draftSessions: {},
    sidebarWidth: 272,
    resourceWidth: 340,
    sidebarCollapsed: false,
    resourceCollapsed: false,
    expandedProjects: {},
    expandedFileDirectories: {},
    showIgnoredFiles: false,
  });
  localStorage.setItem(
    "larness.nav.v1",
    JSON.stringify({
      state: {
        projectId: 42,
        sessionId: null,
        draftSession: { id: 5, projectId: [] },
        sidebarWidth: "wide",
        resourceWidth: -80,
        sidebarCollapsed: "no",
        resourceCollapsed: 1,
        expandedProjects: null,
        expandedFileDirectories: "broken",
        showIgnoredFiles: "yes",
      },
      version: 1,
    }),
  );
  await useNavigationStore.persist.rehydrate();
  expect(useNavigationStore.getState()).toMatchObject({
    projectId: null,
    sessionId: "",
    draftSession: null,
    sidebarWidth: 272,
    resourceWidth: 340,
    sidebarCollapsed: false,
    resourceCollapsed: false,
    expandedProjects: {},
    expandedFileDirectories: {},
    showIgnoredFiles: false,
  });
  expect(() => useNavigationStore.getState().reconcileWorkspace(["project-a"], [])).not.toThrow();
  expect(useNavigationStore.getState().projectId).toBeNull();

  const before = useNavigationStore.getState().projectId;
  localStorage.setItem("larness.nav.v1", "{not json");
  await expect(useNavigationStore.persist.rehydrate()).resolves.toBeUndefined();
  expect(useNavigationStore.getState().projectId).toBe(before);
});
