import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { createTurn, uploadAttachment } from "@/lib/workspaceApi";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";

const snapshotState = vi.hoisted(() => ({
  snapshot: {
    data: {
      projects: [{ id: "prj_a", kind: "project", name: "项目 A" }],
      sessions: [],
      models: [],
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
    status: "ready" as "ready" | "loading" | "error",
    isPending: false,
    isError: false,
    isRefetchError: false,
    refetch: async () => undefined,
  },
}));

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  createTurn: vi.fn(),
  createSession: vi.fn(),
  updateSession: vi.fn(),
  uploadAttachment: vi.fn(),
  uploadAttachments: vi.fn(async () => []),
  transcribeAttachment: vi.fn(),
  archiveSession: vi.fn(async () => undefined),
}));

const group = {
  provider: "deepseek" as const,
  billing: "usage" as const,
  credentialProfileId: "cred_mock",
  credentialLabel: "DeepSeek Key",
  syncedAt: 1,
  stale: false,
  lastRefreshError: null,
  models: [
    {
      id: "deepseek-flash",
      label: "DeepSeek Flash",
      contextWindow: 128000,
      capabilities: { inputModalities: ["text"] },
      thinking: { supported: false, levels: [] },
      default: true,
    },
  ],
};

vi.mock("@/lib/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries")>()),
  useSnapshot: () => snapshotState.snapshot,
  useSessionDetail: vi.fn(() => ({
    id: "ses_a",
    model: "deepseek-flash",
    credentialProfileId: "cred_mock",
    thinking: "off",
    approvalPolicyId: "standard",
    agentProfile: "coding",
    webSearchEnabled: false,
    activeTurn: null,
  })),
  useModelCatalog: vi.fn(() => ({
    catalog: { ...group, groups: [group], models: [] },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  })),
  useWebSearchSettings: vi.fn(() => ({
    data: {
      activeConnectionId: null,
      maxResults: 5,
      maxSearchesPerTurn: 6,
      maxFetchesPerTurn: 4,
      connections: [],
    },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  })),
  useProjectDefaultApprovalPolicy: vi.fn(() => "standard"),
  useSessionUsage: vi.fn(() => null),
}));

function setWorkspaceProjects(ids: string[], status: "ready" | "error" | "loading" = "ready") {
  snapshotState.snapshot = {
    ...snapshotState.snapshot,
    status,
    data: {
      ...snapshotState.snapshot.data,
      projects: ids.map((id) => ({
        id,
        kind: id === "prj_default" ? "default" : "project",
        name: id,
      })),
    },
  };
  if (status === "ready") {
    queryClient.setQueryData(["workspace"], {
      projects: ids.map((id) => ({ id, kind: "project", name: id })),
      sessions: [],
      models: [],
    });
  } else {
    queryClient.removeQueries({ queryKey: ["workspace"] });
  }
}

function composerElement() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Composer />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function renderComposer() {
  const view = render(composerElement());
  return { view, rerender: () => view.rerender(composerElement()) };
}

beforeEach(() => {
  queryClient.clear();
  vi.mocked(createTurn).mockReset();
  vi.mocked(createTurn).mockResolvedValue({
    turnId: "turn_1",
    status: "QUEUED",
    sessionId: "ses_a",
  } as never);
  vi.mocked(uploadAttachment).mockReset();
  useNavigationStore.setState({
    projectId: "prj_a",
    sessionId: "ses_a",
    pinnedSessionId: null,
    draftSession: null,
    draftSessions: {},
  });
  useTimelineStore.setState({
    sessionId: "ses_a",
    items: [],
    loading: false,
    loadError: null,
    connection: "connected",
    turn: turnState(),
    lastSeq: 0,
    syncEvents: vi.fn().mockResolvedValue(undefined),
  });
  useComposerStore.setState({
    draft: "保留的新草稿",
    drafts: {},
    trays: {},
    draftPolicies: {},
    transcribing: {},
    textRevisions: {},
    trayRevisions: {},
    pendingSubmissions: {},
    failedSubmissions: {
      ses_a: {
        submissionId: "sub_failed",
        bucketId: "ses_a",
        idempotencyKey: "idem_failed",
        text: "旧失败消息",
        rawText: null,
        attachments: [],
        attachmentKeys: [],
        message: "发送失败",
        conflict: true,
        away: false,
        createdAt: 1,
        selection: { model: "deepseek-flash", credentialProfileId: "cred_mock", thinking: "off" },
        acceptsImages: false,
      },
    },
  });
  setWorkspaceProjects(["prj_a"]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("blocks submit, shortcut and failed snapshot retry with explicit reasons, then retries once", async () => {
  const { rerender } = renderComposer();
  const blockedCases: Array<{ reason: RegExp; apply: () => void }> = [
    {
      reason: /工作区加载失败/,
      apply: () => setWorkspaceProjects([], "error"),
    },
    {
      reason: /目标项目不可用/,
      apply: () => setWorkspaceProjects(["prj_b"]),
    },
    {
      reason: /会话加载失败/,
      apply: () => {
        setWorkspaceProjects(["prj_a"]);
        useTimelineStore.setState({ loadError: "服务暂时不可用，请稍后重试。" });
      },
    },
    {
      reason: /会话正在加载/,
      apply: () => {
        setWorkspaceProjects(["prj_a"]);
        useTimelineStore.setState({ loadError: null, sessionId: "ses_b" });
      },
    },
  ];

  for (const entry of blockedCases) {
    useTimelineStore.setState({ sessionId: "ses_a", loadError: null, loading: false });
    act(entry.apply);
    rerender();
    const input = screen.getByLabelText("对话输入");
    const send = screen.getByRole("button", { name: "发送消息" });
    expect(send).toBeDisabled();
    expect(send).toHaveAttribute("title", expect.stringMatching(entry.reason));
    expect(screen.getByTestId("composer-workspace-status")).toHaveTextContent(entry.reason);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(createTurn).not.toHaveBeenCalled();

    const status = screen.getByText(/上一条消息发送失败/);
    expect(status).toHaveTextContent(entry.reason);
    const retry = screen.getByRole("button", { name: "重试上一条" });
    expect(retry).toBeDisabled();
    expect(retry).toHaveAttribute("title", expect.stringMatching(entry.reason));
    (retry as HTMLButtonElement).disabled = false;
    fireEvent.click(retry);
    (retry as HTMLButtonElement).disabled = true;
    expect(createTurn).not.toHaveBeenCalled();
    expect(input).toHaveValue("保留的新草稿");
    expect(useComposerStore.getState().failedSubmissions.ses_a?.idempotencyKey).toBe("idem_failed");
    useComposerStore.setState({ draft: "保留的新草稿" });
  }

  setWorkspaceProjects(["prj_a"]);
  useTimelineStore.setState({ sessionId: "ses_a", loadError: null, loading: false });
  rerender();
  await waitFor(() => expect(screen.getByRole("button", { name: "重试上一条" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "重试上一条" }));
  await waitFor(() => expect(createTurn).toHaveBeenCalledTimes(1));
  expect(vi.mocked(createTurn).mock.calls[0]?.[0]).toBe("ses_a");
  expect(vi.mocked(createTurn).mock.calls[0]?.[1]).toMatchObject({ input: "旧失败消息" });
  expect(vi.mocked(createTurn).mock.calls[0]?.[2]).toBe("idem_failed");
  await waitFor(() => expect(useComposerStore.getState().pendingSubmissions.ses_a).toBeUndefined());
  expect(useComposerStore.getState().draft).toBe("保留的新草稿");
});

it("recovers a blocked normal send once without losing the draft", async () => {
  setWorkspaceProjects(["prj_b"]);
  const { rerender } = renderComposer();
  const input = screen.getByLabelText("对话输入");
  const send = screen.getByRole("button", { name: "发送消息" });
  expect(send).toBeDisabled();
  expect(screen.getByTestId("composer-workspace-status")).toHaveTextContent("目标项目不可用");
  fireEvent.change(input, { target: { value: "恢复后发送" } });
  expect(send).toBeDisabled();
  fireEvent.click(send);
  expect(createTurn).not.toHaveBeenCalled();
  expect(input).toHaveValue("恢复后发送");

  setWorkspaceProjects(["prj_a"]);
  rerender();
  await waitFor(() => expect(send).toBeEnabled());
  expect(input).toHaveValue("恢复后发送");
  fireEvent.click(send);
  await waitFor(() => expect(createTurn).toHaveBeenCalledTimes(1));
  expect(vi.mocked(createTurn).mock.calls[0]?.[0]).toBe("ses_a");
  expect(vi.mocked(createTurn).mock.calls[0]?.[1]).toMatchObject({ input: "恢复后发送" });
  await waitFor(() => expect(useComposerStore.getState().pendingSubmissions.ses_a).toBeUndefined());
});
