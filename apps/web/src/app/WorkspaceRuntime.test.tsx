import type { ApprovalItem, ServerEvent } from "@larness/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pendingApprovals } from "@/lib/pendingApprovals";
import { queryClient } from "@/lib/queries";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";
import { useWindowStore } from "@/stores/windowStore";
import {
  apiError,
  authBootstrapData,
  callsTo,
  defaultFetchHandler,
  type FetchHandler,
  fixtureProject,
  fixtureSession,
  installAppShellFixture,
  jsonResponse,
  MockWebSocket,
  openAllSockets,
  sessionData,
  setFetchHandler,
} from "@/test/appShellFixture";
import { WorkspaceRuntime } from "./WorkspaceRuntime";

function agentEvent(
  sessionId: string,
  sequence: number,
  type: string,
  payload: Record<string, unknown>,
): ServerEvent {
  return {
    kind: "event",
    protocolVersion: 1,
    topic: "agent",
    streamId: sessionId,
    sessionId,
    eventId: `evt_${sessionId}_${sequence}`,
    sequence,
    timestamp: sequence,
    type,
    payload,
  };
}

function authorizedHandler(sessions: Record<string, ServerEvent[]>): FetchHandler {
  return (path, init, url) => {
    if (path === "/api/bootstrap") {
      return jsonResponse(authBootstrapData({ authenticated: true }));
    }
    if (path === "/api/auth/session") return jsonResponse(sessionData());
    const sessionMatch = path.match(/^\/api\/sessions\/([^/]+)(\/events|\/usage)?$/);
    if (sessionMatch) {
      const id = decodeURIComponent(sessionMatch[1] ?? "");
      if (sessionMatch[2] === "/events") {
        const after = Number(url.searchParams.get("after") ?? "0");
        const items = (sessions[id] ?? []).filter((event) => event.sequence > after);
        return jsonResponse({
          items,
          nextSeq: items.at(-1)?.sequence ?? after,
          hasMore: false,
        });
      }
      if (sessionMatch[2] === "/usage") {
        return jsonResponse({
          sessionId: id,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          cacheReadTokens: null,
          noCacheTokens: null,
          cache: {
            hitRate: null,
            readTokens: 0,
            missTokens: 0,
            knownRequests: 0,
            unknownRequests: 0,
          },
          turns: 0,
          missingTurns: 0,
          partial: false,
          updatedAt: null,
        });
      }
      return jsonResponse({
        ...fixtureSession(),
        id,
        title: id,
        activeTurn:
          id === "ses_a"
            ? {
                id: "t1",
                sessionId: id,
                status: "RUNNING",
                modelProfileId: null,
                provider: null,
                model: null,
                input: { text: "go" },
                usage: null,
                error: null,
                createdAt: 1,
                startedAt: 1,
                endedAt: null,
              }
            : null,
      });
    }
    if (path === "/api/sessions") {
      return jsonResponse({
        sessions: ["ses_a", "ses_b"].map((id) => ({ ...fixtureSession(), id, title: id })),
      });
    }
    if (path === "/api/projects") return jsonResponse({ projects: [fixtureProject()] });
    return defaultFetchHandler(path, init, url);
  };
}

function Probe({ label }: { label: string }) {
  const sessionId = useTimelineStore((state) => state.sessionId);
  const items = useTimelineStore((state) => state.items);
  const text = items
    .map((item) => {
      if (item.kind === "message") return `${item.role}:${item.text}`;
      if (item.kind === "approval") return `approval:${item.id}:${item.status}`;
      if (item.kind === "error") return `error:${item.message}`;
      return item.kind;
    })
    .join("|");
  return (
    <div data-testid={`probe-${label}`} data-session={sessionId}>
      {text}
    </div>
  );
}

function runtimeTree(probe: ReactNode) {
  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceRuntime>{probe}</WorkspaceRuntime>
    </QueryClientProvider>
  );
}

function agentSockets(sessionId?: string) {
  return MockWebSocket.instances.filter((socket) =>
    socket
      .subscriptions()
      .some(
        (item) =>
          item.topic === "agent" && (sessionId === undefined || item.resourceId === sessionId),
      ),
  );
}

beforeEach(() => {
  installAppShellFixture();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("WorkspaceRuntime session subscription boundary", () => {
  it("A1: replaces the presentation subtree without reconnecting or losing a single delta", async () => {
    setFetchHandler(
      authorizedHandler({
        ses_a: [agentEvent("ses_a", 1, "turn.status", { turnId: "t1", status: "RUNNING" })],
      }),
    );
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_a" });

    const view = render(runtimeTree(<Probe label="one" />));
    await waitFor(() => {
      openAllSockets();
      expect(agentSockets("ses_a")).toHaveLength(1);
    });
    const socket = agentSockets("ses_a")[0];
    if (!socket) throw new Error("missing agent socket");
    expect(socket.subscriptions()).toEqual([{ topic: "agent", resourceId: "ses_a" }]);
    const eventLoads = callsTo("/api/sessions/ses_a/events").length;

    socket.serverMessage({
      kind: "assistant.delta",
      protocolVersion: 1,
      topic: "agent",
      streamId: "ses_a",
      sessionId: "ses_a",
      turnId: "t1",
      messageId: "msg_one",
      text: "只出现一次",
      timestamp: 10,
    });
    expect(await screen.findByText("assistant:只出现一次")).toBeInTheDocument();

    view.rerender(runtimeTree(<Probe label="two" />));
    expect(screen.getByTestId("probe-two")).toHaveAttribute("data-session", "ses_a");
    expect(screen.queryByTestId("probe-one")).not.toBeInTheDocument();
    expect(agentSockets()).toHaveLength(1);
    expect(socket.closedByClient).toBe(false);
    expect(callsTo("/api/sessions/ses_a/events")).toHaveLength(eventLoads);

    socket.serverMessage({
      kind: "assistant.delta",
      protocolVersion: 1,
      topic: "agent",
      streamId: "ses_a",
      sessionId: "ses_a",
      turnId: "t1",
      messageId: "msg_one",
      text: "，没有重连",
      timestamp: 11,
    });
    expect(await screen.findByText("assistant:只出现一次，没有重连")).toBeInTheDocument();
    expect(callsTo("/api/sessions/ses_a/events")).toHaveLength(eventLoads);

    view.rerender(runtimeTree(<Probe label="one" />));
    expect(screen.getByText("assistant:只出现一次，没有重连")).toBeInTheDocument();
    expect(socket.closedByClient).toBe(false);

    view.unmount();
    expect(socket.closedByClient).toBe(true);
  });

  it("survives StrictMode's initial effect re-mount with one active subscription", async () => {
    setFetchHandler(
      authorizedHandler({
        ses_a: [agentEvent("ses_a", 1, "turn.status", { turnId: "t1", status: "RUNNING" })],
      }),
    );
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_a" });

    const tree = runtimeTree(<Probe label="strict" />);
    const view = render(<StrictMode>{tree}</StrictMode>);
    await waitFor(() => {
      openAllSockets();
      const active = MockWebSocket.instances.filter(
        (socket) => !socket.closedByClient && socket.subscriptions().length > 0,
      );
      expect(active).toHaveLength(1);
    });
    const active = agentSockets("ses_a").filter((socket) => !socket.closedByClient);
    expect(active).toHaveLength(1);
    const socket = active[0];
    if (!socket) throw new Error("missing active socket");
    socket.serverMessage({
      kind: "assistant.delta",
      protocolVersion: 1,
      topic: "agent",
      streamId: "ses_a",
      sessionId: "ses_a",
      turnId: "t1",
      messageId: "msg_strict",
      text: "严格模式单次",
      timestamp: 10,
    });
    expect(await screen.findByText("assistant:严格模式单次")).toBeInTheDocument();
    expect(screen.getAllByText("assistant:严格模式单次")).toHaveLength(1);
    view.unmount();
  });

  it("A4: releases an in-flight session load when switching to B and drops A's late result", async () => {
    let releaseA: ((eventList: ServerEvent[]) => void) | undefined;
    const base = authorizedHandler({
      ses_b: [
        agentEvent("ses_b", 1, "assistant.message", {
          turnId: "tb",
          messageId: "mb",
          text: "B only",
        }),
      ],
    });
    setFetchHandler((path, init, url) => {
      if (path === "/api/sessions/ses_a/events") {
        return new Promise<Response>((resolve) => {
          releaseA = (events) =>
            resolve(
              jsonResponse({
                items: events,
                nextSeq: events.at(-1)?.sequence ?? 0,
                hasMore: false,
              }),
            );
        });
      }
      return base(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_a" });

    render(runtimeTree(<Probe label="switch" />));
    await waitFor(() => expect(callsTo("/api/sessions/ses_a/events")).toHaveLength(1));

    act(() => useNavigationStore.getState().selectSession("ses_b", "prj_fixture"));
    await waitFor(() => expect(callsTo("/api/sessions/ses_b/events")).toHaveLength(1));
    await waitFor(() => {
      openAllSockets();
      expect(agentSockets("ses_b")).toHaveLength(1);
    });
    await waitFor(() => expect(screen.getByTestId("probe-switch")).toHaveTextContent("B only"));

    act(() =>
      releaseA?.([
        agentEvent("ses_a", 1, "assistant.message", {
          turnId: "ta",
          messageId: "ma",
          text: "A late",
        }),
      ]),
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(useTimelineStore.getState().sessionId).toBe("ses_b");
    expect(screen.getByTestId("probe-switch")).toHaveTextContent("B only");
    expect(screen.getByTestId("probe-switch")).not.toHaveTextContent("A late");
    expect(agentSockets("ses_a")).toHaveLength(0);
    expect(MockWebSocket.instances.filter((socket) => socket.closedByClient)).toHaveLength(0);
  });

  it("releases the old subscription when switching between real session IDs", async () => {
    setFetchHandler(authorizedHandler({ ses_a: [], ses_b: [] }));
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_a" });

    render(runtimeTree(<Probe label="real-switch" />));
    await waitFor(() => {
      openAllSockets();
      expect(agentSockets("ses_a")).toHaveLength(1);
    });
    const socketA = agentSockets("ses_a")[0];

    act(() => useNavigationStore.getState().selectSession("ses_b", "prj_fixture"));
    await waitFor(() => {
      openAllSockets();
      expect(agentSockets("ses_b")).toHaveLength(1);
    });
    expect(socketA?.closedByClient).toBe(true);
    const socketB = agentSockets("ses_b")[0];
    expect(socketB?.subscriptions()).toEqual([{ topic: "agent", resourceId: "ses_b" }]);
    expect(socketB?.closedByClient).toBe(false);
  });

  it("A5 baseline: presentation switches keep the file watcher mounted and release it only on runtime unmount", async () => {
    setFetchHandler(authorizedHandler({ ses_a: [] }));
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_a" });
    useWindowStore.getState().open({
      kind: "files",
      resourceId: "/tmp/fixture-project/note.txt",
      title: "note.txt",
      projectId: "prj_fixture",
      source: "project",
      file: { scope: { projectId: "prj_fixture" }, path: "note.txt" },
    });

    const view = render(runtimeTree(<Probe label="files-one" />));
    await waitFor(() => {
      openAllSockets();
      expect(
        MockWebSocket.instances.some((socket) =>
          socket
            .subscriptions()
            .some((item) => item.topic === "file" && item.resourceId === "project:prj_fixture"),
        ),
      ).toBe(true);
    });
    const watchers = MockWebSocket.instances.filter((socket) =>
      socket.subscriptions().some((item) => item.topic === "file"),
    );
    expect(watchers).toHaveLength(1);
    const watcher = watchers[0];
    if (!watcher) throw new Error("missing file watcher");

    view.rerender(runtimeTree(<Probe label="files-two" />));
    expect(screen.getByTestId("probe-files-two")).toBeInTheDocument();
    expect(watcher.closedByClient).toBe(false);
    expect(
      MockWebSocket.instances.filter((socket) =>
        socket.subscriptions().some((item) => item.topic === "file"),
      ),
    ).toHaveLength(1);

    view.unmount();
    expect(watcher.closedByClient).toBe(true);
  });

  it("A3: recovers a gap and duplicate events through sync without re-enabling an approved item", async () => {
    const running = agentEvent("ses_a", 1, "turn.status", { turnId: "t1", status: "RUNNING" });
    const required = agentEvent("ses_a", 2, "tool.approval.required", {
      turnId: "t1",
      approvalId: "appr_1",
      toolName: "run_command",
      summary: "run tests",
    });
    const resolved = agentEvent("ses_a", 3, "tool.approval.resolved", {
      turnId: "t1",
      approvalId: "appr_1",
      decision: "approved",
    });
    const message = agentEvent("ses_a", 4, "assistant.message", {
      turnId: "t1",
      messageId: "msg_done",
      text: "completed elsewhere",
    });
    const base = authorizedHandler({});
    setFetchHandler((path, init, url) => {
      if (path === "/api/sessions/ses_a/events") {
        const after = Number(url.searchParams.get("after") ?? "0");
        const initial = after === 0 ? [running, required] : [resolved, message];
        return jsonResponse({
          items: initial.filter((event) => event.sequence > after),
          nextSeq: 4,
          hasMore: false,
        });
      }
      return base(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_a" });

    render(runtimeTree(<Probe label="gap" />));
    await waitFor(() => {
      openAllSockets();
      expect(agentSockets("ses_a")).toHaveLength(1);
    });
    const socket = agentSockets("ses_a")[0];
    if (!socket) throw new Error("missing socket");
    await waitFor(() =>
      expect(screen.getByTestId("probe-gap")).toHaveTextContent("approval:appr_1:pending"),
    );
    expect(pendingApprovals(useTimelineStore.getState().items)).toHaveLength(1);

    // Another client resolved the approval and pushed sequence 4 while 3 is
    // missing. The live gap triggers the existing sync path.
    socket.serverMessage(message);
    await waitFor(() =>
      expect(useTimelineStore.getState().items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "approval", id: "appr_1", status: "approved" }),
        ]),
      ),
    );
    // Duplicate and late lower-sequence pushes must be ignored.
    socket.serverMessage(message);
    socket.serverMessage(resolved);
    expect(useTimelineStore.getState().lastSeq).toBe(4);
    expect(pendingApprovals(useTimelineStore.getState().items)).toHaveLength(0);
    expect(screen.getByTestId("probe-gap")).toHaveTextContent("assistant:completed elsewhere");
    expect(screen.getAllByText(/completed elsewhere/)).toHaveLength(1);
    expect(useTimelineStore.getState().items.some((item) => item.kind === "error")).toBe(false);
  });

  it("A3: a failed gap backfill leaves the approval pending and surfaces an error", async () => {
    const running = agentEvent("ses_a", 1, "turn.status", { turnId: "t1", status: "RUNNING" });
    const required = agentEvent("ses_a", 2, "tool.approval.required", {
      turnId: "t1",
      approvalId: "appr_1",
      toolName: "run_command",
      summary: "run tests",
    });
    const base = authorizedHandler({});
    setFetchHandler((path, init, url) => {
      if (path === "/api/sessions/ses_a/events") {
        const after = Number(url.searchParams.get("after") ?? "0");
        if (after === 0) {
          return jsonResponse({ items: [running, required], nextSeq: 2, hasMore: false });
        }
        return apiError("INTERNAL", 500);
      }
      return base(path, init, url);
    });
    useNavigationStore.setState({ projectId: "prj_fixture", sessionId: "ses_a" });

    render(runtimeTree(<Probe label="gap-fail" />));
    await waitFor(() => {
      openAllSockets();
      expect(agentSockets("ses_a")).toHaveLength(1);
    });
    const socket = agentSockets("ses_a")[0];
    if (!socket) throw new Error("missing socket");
    await waitFor(() =>
      expect(screen.getByTestId("probe-gap-fail")).toHaveTextContent("approval:appr_1:pending"),
    );

    socket.serverMessage(
      agentEvent("ses_a", 4, "assistant.message", {
        turnId: "t1",
        messageId: "msg_gap",
        text: "must not fake success",
      }),
    );

    await waitFor(
      () =>
        expect(
          useTimelineStore
            .getState()
            .items.some((item) => item.kind === "error" && item.message.includes("事件补拉失败")),
        ).toBe(true),
      { timeout: 4_000 },
    );
    const approval = useTimelineStore
      .getState()
      .items.find((item): item is ApprovalItem => item.kind === "approval");
    expect(approval?.status).toBe("pending");
    expect(screen.getByTestId("probe-gap-fail")).not.toHaveTextContent("must not fake success");
  });
});
