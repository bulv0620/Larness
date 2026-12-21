import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { queryClient, useModelCatalog, useSessionDetail, useSessionUsage } from "@/lib/queries";
import { uploadAttachment } from "@/lib/workspaceApi";
import { useAttachmentDropStore } from "@/stores/attachmentDropStore";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { Composer } from "./Composer";
import { ConversationDropOverlay } from "./ConversationDropOverlay";
import { useConversationFileDrop } from "./useConversationFileDrop";

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  uploadAttachment: vi.fn(async (_sessionId: string, file: File) => ({
    attachment: {
      id: "att_drop",
      sessionId: "test",
      filename: file.name,
      mime: file.type,
      kind: "document" as const,
      sizeBytes: file.size,
      status: "ready" as const,
      method: "native" as const,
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
  })),
}));
vi.mock("@/lib/queries", async (importOriginal) => {
  const group = {
    provider: "deepseek",
    billing: "usage",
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
        thinking: { supported: false, levels: [] },
        default: true,
      },
    ],
  };
  return {
    ...(await importOriginal<typeof import("@/lib/queries")>()),
    useSnapshot: () => ({
      data: {
        projects: [
          { id: "prj_a", kind: "project", name: "项目 A" },
          { id: "prj_b", kind: "project", name: "项目 B" },
          { id: "prj_policy", kind: "project", name: "策略项目" },
          { id: "prj_default", kind: "default", name: "默认工作区" },
        ],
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
      status: "ready",
      isPending: false,
      isError: false,
      isRefetchError: false,
      refetch: async () => undefined,
    }),
    useSessionDetail: vi.fn(() => null),
    useSessionUsage: vi.fn(() => null),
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
      catalog: { ...group, groups: [group] },
      isPending: false,
      error: null,
      refetch: async () => undefined,
    })),
  };
});

function transfer(files: File[], types: string[] = ["Files"]): DataTransfer {
  return {
    types,
    files,
    items: files.map((file) => ({
      kind: "file",
      type: file.type,
      getAsFile: () => file,
    })),
    dropEffect: "none",
    effectAllowed: "all",
  } as unknown as DataTransfer;
}

/** happy-dom drops `relatedTarget` from DragEvent init, so attach it explicitly. */
function dragLeave(target: Element, related: Node | null): boolean {
  const event = new Event("dragleave", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "relatedTarget", { value: related });
  Object.defineProperty(event, "dataTransfer", { value: transfer([file]) });
  return fireEvent(target, event);
}

function DropHarness({
  enabled = true,
  onFiles,
}: {
  enabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const drop = useConversationFileDrop({ enabled, onFiles });
  return (
    <main data-testid="conversation" {...drop.handlers}>
      <p>会话时间线</p>
      <textarea aria-label="对话输入" />
      {drop.active ? <ConversationDropOverlay /> : null}
    </main>
  );
}

const file = new File(["hello"], "notes.txt", { type: "text/plain" });

beforeEach(() => {
  useAttachmentDropStore.setState({ pending: [] });
  useComposerStore.setState({
    draft: "",
    drafts: {},
    trays: {},
    draftPolicies: {},
    transcribing: {},
  });
  vi.mocked(useSessionUsage).mockReturnValue(null);
  vi.mocked(useSessionDetail).mockReturnValue({
    id: "test",
    model: "deepseek-flash",
    credentialProfileId: "cred_mock",
    thinking: "off",
    approvalPolicyId: "standard",
    agentProfile: "coding",
    webSearchEnabled: false,
  } as never);
  vi.mocked(useModelCatalog).mockReturnValue({
    catalog: {
      provider: "deepseek",
      credentialProfileId: "cred_mock",
      credentialLabel: "DeepSeek Key",
      billing: "usage",
      syncedAt: 1,
      stale: false,
      lastRefreshError: null,
      groups: [
        {
          provider: "deepseek",
          billing: "usage",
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
              thinking: { supported: false, levels: [] },
              default: true,
            },
          ],
        },
      ],
      models: [],
    },
    isPending: false,
    error: null,
    refetch: async () => undefined,
  } as never);
  vi.mocked(uploadAttachment).mockClear();
  useNavigationStore.setState({ sessionId: "test" });
  useTimelineStore.setState({
    items: [],
    sessionId: "test",
    loading: false,
    turn: turnState(),
    modelUsage: {},
  });
});

it("shows a non-blocking drop mask when files enter the conversation", () => {
  const onFiles = vi.fn();
  render(<DropHarness onFiles={onFiles} />);
  const surface = screen.getByTestId("conversation");

  expect(screen.queryByTestId("conversation-drop-overlay")).toBeNull();
  fireEvent.dragEnter(surface, { dataTransfer: transfer([file]) });

  const overlay = screen.getByTestId("conversation-drop-overlay");
  expect(overlay).toHaveClass("pointer-events-none");
  expect(screen.getByText("松开以添加附件")).toBeVisible();
  expect(onFiles).not.toHaveBeenCalled();
});

it("paints one quiet card instead of heavy window chrome", () => {
  render(<DropHarness onFiles={vi.fn()} />);
  fireEvent.dragEnter(screen.getByTestId("conversation"), { dataTransfer: transfer([file]) });

  const overlay = screen.getByTestId("conversation-drop-overlay");
  expect(overlay).toHaveClass("conversation-drop");
  // Restraint: no frosted veil, no target frame, no decorative badge.
  expect(overlay.querySelector(".conversation-drop-veil")).toBeNull();
  expect(overlay.querySelector(".conversation-drop-outline")).toBeNull();
  expect(overlay.querySelector(".conversation-drop-glyph")).toBeNull();

  const card = screen.getByTestId("conversation-drop-card");
  expect(card).toHaveClass("conversation-drop-card");
  expect(card.className).not.toContain("border-dashed");
  expect(card.querySelector("svg")).not.toBeNull();
  expect(screen.getByText("图片、文档或代码文件 · 单个最大 20 MiB")).toBeVisible();
});

it("keeps the mask while moving over children and hides it after leaving", async () => {
  const onFiles = vi.fn();
  render(<DropHarness onFiles={onFiles} />);
  const surface = screen.getByTestId("conversation");
  const input = screen.getByRole("textbox", { name: "对话输入" });

  fireEvent.dragEnter(surface, { dataTransfer: transfer([file]) });
  fireEvent.dragEnter(input, { dataTransfer: transfer([file]) });
  dragLeave(surface, input);
  await new Promise((resolve) => setTimeout(resolve, 120));
  expect(screen.getByTestId("conversation-drop-overlay")).toBeVisible();

  dragLeave(surface, document.body);
  await waitFor(() => expect(screen.queryByTestId("conversation-drop-overlay")).toBeNull());
});

it("hands the dropped files to the conversation once from any child", () => {
  const onFiles = vi.fn();
  render(<DropHarness onFiles={onFiles} />);
  const surface = screen.getByTestId("conversation");
  const input = screen.getByRole("textbox", { name: "对话输入" });

  fireEvent.dragEnter(input, { dataTransfer: transfer([file]) });
  fireEvent.drop(input, { dataTransfer: transfer([file]) });

  expect(onFiles).toHaveBeenCalledTimes(1);
  expect(onFiles.mock.calls[0]?.[0]).toEqual([file]);
  expect(screen.queryByTestId("conversation-drop-overlay")).toBeNull();

  // The dropped files stay out of the browser's default open-file handling.
  expect(fireEvent.dragOver(surface, { dataTransfer: transfer([file]) })).toBe(false);
  expect(fireEvent.drop(surface, { dataTransfer: transfer([file]) })).toBe(false);
});

it("ignores text drags and hides the mask when the drag ends outside", async () => {
  const onFiles = vi.fn();
  render(<DropHarness onFiles={onFiles} />);
  const surface = screen.getByTestId("conversation");

  expect(fireEvent.dragEnter(surface, { dataTransfer: transfer([file], ["text/plain"]) })).toBe(
    true,
  );
  expect(screen.queryByTestId("conversation-drop-overlay")).toBeNull();

  fireEvent.dragEnter(surface, { dataTransfer: transfer([file]) });
  expect(screen.getByTestId("conversation-drop-overlay")).toBeVisible();
  fireEvent.drop(window, { dataTransfer: transfer([file]) });
  await waitFor(() => expect(screen.queryByTestId("conversation-drop-overlay")).toBeNull());
  expect(onFiles).not.toHaveBeenCalled();
});

it("stays silent and blocks the browser when the drop is not enabled", () => {
  const onFiles = vi.fn();
  render(<DropHarness enabled={false} onFiles={onFiles} />);
  const surface = screen.getByTestId("conversation");

  fireEvent.dragEnter(surface, { dataTransfer: transfer([file]) });
  expect(screen.queryByTestId("conversation-drop-overlay")).toBeNull();
  expect(fireEvent.dragOver(surface, { dataTransfer: transfer([file]) })).toBe(false);
  expect(fireEvent.drop(surface, { dataTransfer: transfer([file]) })).toBe(false);
  expect(onFiles).not.toHaveBeenCalled();
});

it("drains a queued drop into the composer attachment tray exactly once", async () => {
  render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Composer />
      </TooltipProvider>
    </QueryClientProvider>,
  );

  act(() => useAttachmentDropStore.getState().enqueue([file]));

  expect(await screen.findByText("notes.txt")).toBeVisible();
  await waitFor(() => expect(uploadAttachment).toHaveBeenCalledTimes(1));
  expect(uploadAttachment).toHaveBeenCalledWith("test", file);
  expect(screen.getAllByText("notes.txt")).toHaveLength(1);
  expect(useAttachmentDropStore.getState().pending).toEqual([]);
});
