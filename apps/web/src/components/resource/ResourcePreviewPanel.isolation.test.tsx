import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  DEFAULT_RESOURCE_WORKSPACE_STATE,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useWindowStore } from "@/stores/windowStore";
import { ResourcePreviewPanel } from "./ResourcePreviewPanel";

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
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
vi.mock("@/features/processes/api", async (original) => ({
  ...(await original<typeof import("@/features/processes/api")>()),
  listProcesses: vi.fn(),
}));
vi.mock("@/features/services/api", async (original) => ({
  ...(await original<typeof import("@/features/services/api")>()),
  resolvePreview: vi.fn(),
}));
vi.mock("@/components/windows/WindowTabs", () => ({
  WindowTabs: ({ window }: { window: { tabs: Array<{ title: string }> } }) => (
    <div data-testid="fake-browser-tabs">{window.tabs.map((tab) => tab.title).join(",")}</div>
  ),
}));

const { listProcesses } = await import("@/features/processes/api");
const { resolvePreview } = await import("@/features/services/api");
const processId = "prc_00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  queryClient.clear();
  vi.mocked(listProcesses).mockReset();
  vi.mocked(resolvePreview).mockReset();
  useNavigationStore.setState({ projectId: "prj_a", sessionId: "ses_a" });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE, initialized: true });
  useWindowStore.setState({ windows: [], focusedId: null, closeRequest: null });
});

describe("ResourcePreviewPanel isolation", () => {
  it("signs a ticket only after clicking preview and never re-signs across hide/show", async () => {
    const submit = vi
      .spyOn(HTMLFormElement.prototype, "submit")
      .mockImplementation(() => undefined);
    vi.mocked(listProcesses).mockResolvedValue([
      {
        id: processId,
        projectId: "prj_a",
        sessionId: "ses_a",
        name: "web",
        status: "RUNNING",
        executable: "pnpm",
        cwd: "/tmp/project",
        pid: 4321,
        exitCode: null,
        reasonCode: null,
        startedAt: 1,
        endedAt: null,
        port: 5173,
        healthPath: "/",
        previewEligible: true,
        outputCursor: 1,
        truncated: false,
      } as never,
    ]);
    vi.mocked(resolvePreview).mockResolvedValue({
      origin: "http://abc123.preview.localhost:3211",
      bootstrapUrl: "http://abc123.preview.localhost:3211/__bootstrap",
      ticket: "ticket-isolation",
      expiresAt: Date.now() + 30_000,
      mode: "embedded",
    });

    const view = render(
      <QueryClientProvider client={queryClient}>
        <ResourcePreviewPanel layout="split" active visible />
      </QueryClientProvider>,
    );
    const row = await screen.findByRole("button", { name: /预览 web/ });
    expect(resolvePreview).not.toHaveBeenCalled();

    fireEvent.click(row);
    await waitFor(() =>
      expect(resolvePreview).toHaveBeenCalledWith(processId, "/", "embedded", "process", "prj_a"),
    );
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(view.container.querySelector('input[name="ticket"]')?.getAttribute("value")).toBe(
      "ticket-isolation",
    );

    view.rerender(
      <QueryClientProvider client={queryClient}>
        <ResourcePreviewPanel layout="split" active={false} visible={false} />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("preview-frame")).toBeInTheDocument();
    expect(view.container.querySelector<HTMLInputElement>('input[name="ticket"]')?.value).toBe("");
    expect(view.container.textContent).not.toContain("ticket-isolation");

    view.rerender(
      <QueryClientProvider client={queryClient}>
        <ResourcePreviewPanel layout="split" active visible />
      </QueryClientProvider>,
    );
    expect(resolvePreview).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledTimes(1);
    submit.mockRestore();
  });
});
