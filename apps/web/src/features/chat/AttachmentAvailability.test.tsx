import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import {
  type ApiAttachment,
  transcribeAttachment,
  updateSession,
  uploadAttachment,
} from "@/lib/workspaceApi";
import { useAttachmentDropStore } from "@/stores/attachmentDropStore";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";

const state = vi.hoisted(() => ({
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
  uploadAttachment: vi.fn(),
  transcribeAttachment: vi.fn(),
  updateSession: vi.fn(),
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
  useSnapshot: () => state.snapshot,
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
  useSessionUsage: vi.fn(() => null),
  useProjectDefaultApprovalPolicy: vi.fn(() => "standard"),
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
  useModelCatalog: vi.fn(() => ({
    catalog: { ...group, groups: [group], models: [] },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  })),
}));

function uploadResult(filename: string): { attachment: ApiAttachment; deduplicated: boolean } {
  return {
    attachment: {
      id: `att_${filename}`,
      sessionId: "ses_a",
      filename,
      mime: "text/plain",
      kind: "document",
      sizeBytes: 5,
      status: "ready",
      method: "native",
      pageCount: null,
      tokenCount: 4,
      warnings: [],
      extractor: null,
      width: null,
      height: null,
      errorCode: null,
      createdAt: 1,
    },
    deduplicated: false,
  };
}

function addFile(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("missing file input");
  fireEvent.change(input, { target: { files: [file] } });
}

function composerElement() {
  return (
    <MemoryRouter initialEntries={["/"]}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Composer />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

function renderComposer() {
  const view = render(composerElement());
  return { view, rerender: () => view.rerender(composerElement()) };
}

function resetReady() {
  state.snapshot = {
    ...state.snapshot,
    data: {
      ...state.snapshot.data,
      projects: [{ id: "prj_a", kind: "project", name: "项目 A" }],
    },
    status: "ready",
  };
}

beforeEach(() => {
  resetReady();
  queryClient.clear();
  vi.mocked(uploadAttachment).mockReset();
  vi.mocked(uploadAttachment).mockImplementation(async (_sessionId, file) =>
    uploadResult(file.name),
  );
  vi.mocked(transcribeAttachment).mockReset();
  vi.mocked(updateSession).mockReset();
  useNavigationStore.setState({
    projectId: "prj_a",
    sessionId: "ses_a",
    pinnedSessionId: null,
    draftSession: null,
    draftSessions: {},
    focusComposerNonce: 0,
  });
  useTimelineStore.setState({
    sessionId: "ses_a",
    items: [],
    loading: false,
    connection: "connected",
    loadError: null,
    turn: turnState(),
    contextTokens: 0,
    contextNotice: null,
    modelUsage: {},
    lastSeq: 0,
    scrollToLatestNonce: 0,
  });
  useComposerStore.setState({
    draft: "保留的草稿",
    drafts: {},
    trays: {
      ses_a: [
        {
          key: "existing:1",
          file: new File(["existing"], "existing.txt", { type: "text/plain" }),
          status: "ready",
        },
      ],
    },
    draftPolicies: {},
    transcribing: {},
    pendingSubmissions: {},
    failedSubmissions: {},
  });
  useAttachmentDropStore.setState({ pending: [] });
});

afterEach(() => {
  vi.restoreAllMocks();
  useAttachmentDropStore.setState({ pending: [] });
});

it("disables attachment entry points and reports why when workspace fails without dropping accepted attachments", async () => {
  state.snapshot = { ...state.snapshot, status: "error" };
  renderComposer();
  await screen.findByText("existing.txt");

  const button = screen.getByRole("button", { name: "添加附件" });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("title", expect.stringContaining("工作区加载失败"));

  addFile(new File(["new"], "via-picker.txt", { type: "text/plain" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("工作区加载失败");
  expect(vi.mocked(uploadAttachment)).not.toHaveBeenCalled();

  act(() => {
    useAttachmentDropStore
      .getState()
      .enqueue([new File(["drop"], "via-drop.txt", { type: "text/plain" })]);
  });
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("工作区加载失败"));
  expect(vi.mocked(uploadAttachment)).not.toHaveBeenCalled();

  fireEvent.paste(screen.getByLabelText("对话输入"), {
    clipboardData: { files: [new File(["paste"], "via-paste.txt", { type: "text/plain" })] },
  });
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("工作区加载失败"));
  expect(vi.mocked(uploadAttachment)).not.toHaveBeenCalled();

  expect(screen.getByLabelText("对话输入")).toHaveValue("保留的草稿");
  expect(screen.getByText("existing.txt")).toBeVisible();
  expect(useComposerStore.getState().trays.ses_a?.map((item) => item.file.name)).toEqual([
    "existing.txt",
  ]);
});

it("blocks loading, unknown ownership and failed session loads before uploading, then accepts after recovery", async () => {
  const buttons: Array<() => void> = [
    () => {
      state.snapshot = { ...state.snapshot, status: "loading" };
    },
    () => {
      state.snapshot = {
        ...state.snapshot,
        status: "ready",
        data: { ...state.snapshot.data, projects: [] },
      };
    },
    () => {
      resetReady();
      useTimelineStore.setState({ loadError: "服务暂时不可用，请稍后重试。" });
    },
  ];
  const { rerender } = renderComposer();
  for (const apply of buttons) {
    act(apply);
    rerender();
    expect(screen.getByRole("button", { name: "添加附件" })).toBeDisabled();
    addFile(new File(["blocked"], "blocked.txt", { type: "text/plain" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(vi.mocked(uploadAttachment)).not.toHaveBeenCalled();
  }

  act(() => {
    resetReady();
    useTimelineStore.setState({ loadError: null });
  });
  rerender();
  await waitFor(() => expect(screen.getByRole("button", { name: "添加附件" })).toBeEnabled());
  expect(screen.getByRole("button", { name: "添加附件" })).toHaveAttribute(
    "title",
    expect.stringContaining("添加 PDF"),
  );
  addFile(new File(["recovered"], "recovered.txt", { type: "text/plain" }));
  await waitFor(() => expect(vi.mocked(uploadAttachment)).toHaveBeenCalledTimes(1));
  expect(vi.mocked(uploadAttachment)).toHaveBeenCalledWith(
    "ses_a",
    expect.objectContaining({ name: "recovered.txt" }),
  );
  await waitFor(() => expect(screen.getByText("recovered.txt")).toBeVisible());
  expect(screen.getByText("existing.txt")).toBeVisible();
  expect(screen.getByLabelText("对话输入")).toHaveValue("保留的草稿");
});

it("blocks tray retry under every unavailable target, preserves the failed file and uploads once after recovery", async () => {
  useComposerStore.setState({
    draft: "保留的草稿",
    trays: {
      ses_a: [
        {
          key: "failed:retry.txt",
          file: new File(["retry"], "retry.txt", { type: "text/plain" }),
          status: "failed",
        },
      ],
    },
  });
  const cases: Array<{ reason: RegExp; apply: () => void }> = [
    {
      reason: /工作区加载失败/,
      apply: () => {
        state.snapshot = { ...state.snapshot, status: "error" };
      },
    },
    {
      reason: /目标项目不可用/,
      apply: () => {
        resetReady();
        state.snapshot = {
          ...state.snapshot,
          data: { ...state.snapshot.data, projects: [] },
        };
      },
    },
    {
      reason: /会话加载失败/,
      apply: () => {
        resetReady();
        useTimelineStore.setState({ loadError: "服务暂时不可用，请稍后重试。" });
      },
    },
    {
      reason: /会话正在加载/,
      apply: () => {
        resetReady();
        useTimelineStore.setState({ sessionId: "ses_b", loadError: null });
      },
    },
  ];
  const { rerender } = renderComposer();
  for (const entry of cases) {
    resetReady();
    useTimelineStore.setState({ sessionId: "ses_a", loadError: null, loading: false });
    act(entry.apply);
    rerender();
    const retry = screen.getByRole("button", { name: "重试" });
    expect(retry).toBeDisabled();
    expect(retry).toHaveAttribute("title", expect.stringMatching(entry.reason));
    retry.removeAttribute("disabled");
    fireEvent.click(retry);
    retry.setAttribute("disabled", "");
    expect(vi.mocked(uploadAttachment)).not.toHaveBeenCalled();
    expect(useComposerStore.getState().trays.ses_a?.[0]?.status).toBe("failed");
    expect(screen.getByLabelText("对话输入")).toHaveValue("保留的草稿");
  }

  resetReady();
  useTimelineStore.setState({ sessionId: "ses_a", loadError: null, loading: false });
  rerender();
  const recovered = screen.getByRole("button", { name: "重试" });
  expect(recovered).toBeEnabled();
  fireEvent.click(recovered);
  await waitFor(() => expect(vi.mocked(uploadAttachment)).toHaveBeenCalledTimes(1));
  expect(vi.mocked(uploadAttachment)).toHaveBeenCalledWith(
    "ses_a",
    expect.objectContaining({ name: "retry.txt" }),
  );
  await waitFor(() => expect(useComposerStore.getState().trays.ses_a?.[0]?.status).toBe("ready"));
  expect(screen.getByLabelText("对话输入")).toHaveValue("保留的草稿");
  await waitFor(() => expect(screen.getByText("retry.txt")).toBeVisible());
});
