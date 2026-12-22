import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";

const api = vi.hoisted(() => ({
  createSession: vi.fn(async () => ({ id: "ses_new", projectId: "prj_a" })),
  updateSession: vi.fn(async () => ({ id: "ses_new", projectId: "prj_a" })),
  createTurn: vi.fn(
    async (_sessionId: string, _body: Record<string, unknown>, _idempotencyKey?: string) => ({
      turnId: "turn_1",
      status: "QUEUED",
      sessionId: "ses_a",
    }),
  ),
  uploadAttachments: vi.fn(async () => []),
  transcribeAttachment: vi.fn(async () => ({ id: "att_1", kind: "image", method: "ocr" })),
  archiveSession: vi.fn(async () => undefined),
}));

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  createSession: api.createSession,
  updateSession: api.updateSession,
  createTurn: api.createTurn,
  uploadAttachments: api.uploadAttachments,
  transcribeAttachment: api.transcribeAttachment,
  archiveSession: api.archiveSession,
}));

function setWorkspace(projects: string[]) {
  queryClient.setQueryData(["workspace"], {
    projects: projects.map((id) => ({ id, kind: "project", name: id })),
    sessions: [],
    models: [],
  });
}

function resetTarget() {
  useNavigationStore.setState({
    sessionId: "ses_a",
    projectId: "prj_a",
    draftSession: null,
    draftSessions: {},
    pinnedSessionId: null,
  });
  useComposerStore.setState({
    draft: "",
    drafts: {},
    trays: {},
    draftPolicies: {},
    transcribing: {},
    textRevisions: {},
    trayRevisions: {},
    pendingSubmissions: {},
    failedSubmissions: {},
  });
  useTimelineStore.setState({
    sessionId: "ses_a",
    items: [],
    loading: false,
    loadError: null,
    connection: "connected",
    turn: turnState(),
    lastSeq: 0,
    scrollToLatestNonce: 0,
    syncEvents: vi.fn().mockResolvedValue(undefined),
  });
  setWorkspace(["prj_a"]);
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient.clear();
  resetTarget();
});

describe("central send target guard", () => {
  it("refuses every blocked target before creating any Turn submission", async () => {
    const blockedCases: Array<() => void> = [
      () => setWorkspace(["prj_b"]),
      () => queryClient.removeQueries({ queryKey: ["workspace"] }),
      () => useTimelineStore.setState({ loadError: "服务暂时不可用，请稍后重试。" }),
      () => useTimelineStore.setState({ loading: true }),
      () => useTimelineStore.setState({ sessionId: "ses_b" }),
      () => useNavigationStore.setState({ sessionId: "ses_b" }),
      () => useNavigationStore.setState({ projectId: "prj_b" }),
    ];
    for (const apply of blockedCases) {
      resetTarget();
      queryClient.clear();
      resetTarget();
      apply();
      await useTimelineStore.getState().send("blocked");
      expect(api.createTurn).not.toHaveBeenCalled();
      expect(useComposerStore.getState().pendingSubmissions.ses_a).toBeUndefined();
    }

    resetTarget();
    queryClient.clear();
    await queryClient
      .prefetchQuery({
        queryKey: ["workspace"],
        queryFn: async () => {
          throw new Error("workspace failed");
        },
      })
      .catch(() => undefined);
    await useTimelineStore.getState().send("blocked");
    expect(api.createTurn).not.toHaveBeenCalled();
    expect(useComposerStore.getState().pendingSubmissions.ses_a).toBeUndefined();
  });

  it("sends once to the original target after recovery with the preserved idempotency key", async () => {
    setWorkspace(["prj_b"]);
    await useTimelineStore
      .getState()
      .send("lost", undefined, undefined, undefined, undefined, [], undefined, false, {
        idempotencyKey: "idem_recover",
        retryOfSubmissionId: "sub_old",
      });
    expect(api.createTurn).not.toHaveBeenCalled();

    setWorkspace(["prj_a"]);
    await useTimelineStore
      .getState()
      .send("recovered", undefined, undefined, undefined, undefined, [], undefined, false, {
        idempotencyKey: "idem_recover",
        retryOfSubmissionId: "sub_old",
      });
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    expect(api.createTurn.mock.calls[0]?.[0]).toBe("ses_a");
    expect(api.createTurn.mock.calls[0]?.[1]).toMatchObject({ input: "recovered" });
    expect(api.createTurn.mock.calls[0]?.[2]).toBe("idem_recover");
  });

  it("blocks draft creation while the target project is missing and recovers only once", async () => {
    useNavigationStore.getState().startDraft("prj_a");
    const draftId = useNavigationStore.getState().sessionId;
    useTimelineStore.setState({ sessionId: draftId, loading: false, loadError: null });
    setWorkspace(["prj_b"]);
    useComposerStore.setState({ draft: "草稿保留" });

    await useTimelineStore
      .getState()
      .send("draft blocked", undefined, undefined, undefined, undefined, []);
    expect(api.createSession).not.toHaveBeenCalled();
    expect(api.createTurn).not.toHaveBeenCalled();
    expect(useComposerStore.getState().draft).toBe("草稿保留");
    expect(useNavigationStore.getState().sessionId).toBe(draftId);
    expect(useComposerStore.getState().pendingSubmissions[draftId]).toBeUndefined();

    setWorkspace(["prj_a"]);
    await useTimelineStore
      .getState()
      .send("draft ready", undefined, undefined, undefined, undefined, []);
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    expect(useNavigationStore.getState().sessionId).toBe("ses_new");
  });

  it("keeps same-titled session switches on the loaded target without sending to the old id", async () => {
    queryClient.setQueryData(["workspace"], {
      projects: [{ id: "prj_a", kind: "project", name: "项目 A" }],
      sessions: [
        { id: "ses_a", projectId: "prj_a", title: "同名会话" },
        { id: "ses_b", projectId: "prj_a", title: "同名会话" },
      ],
      models: [],
    });
    await useTimelineStore.getState().send("to a");
    expect(api.createTurn).toHaveBeenCalledTimes(1);
    expect(api.createTurn.mock.calls[0]?.[0]).toBe("ses_a");

    // Navigation selected B but its timeline has not finished loading yet.
    useNavigationStore.setState({ sessionId: "ses_b" });
    await useTimelineStore.getState().send("to switched before load");
    expect(api.createTurn).toHaveBeenCalledTimes(1);

    useTimelineStore.setState({
      sessionId: "ses_b",
      loading: false,
      loadError: null,
      turn: turnState(),
    });
    await useTimelineStore.getState().send("to b");
    expect(api.createTurn).toHaveBeenCalledTimes(2);
    expect(api.createTurn.mock.calls[1]?.[0]).toBe("ses_b");
  });
});
