import type { LiveTerminal } from "@larness/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/queries";
import type { ManagedWindow } from "@/lib/windowTypes";
import { readTerminal, terminalAction } from "./api";
import { LiveTerminalView, terminalOwnerStatus } from "./LiveTerminalView";
import { TerminalScreenProvider } from "./TerminalScreens";

const id = "term_00000000-0000-0000-0000-000000000001";
const tabId = "tab_a";
const connectionId = "00000000-0000-4000-8000-000000000001";

const xterm = vi.hoisted(() => ({
  terminals: [] as Array<{
    options: { disableStdin: boolean; cursorBlink: boolean };
    cols: number;
    rows: number;
    element: HTMLElement | null;
    loadAddon: () => void;
    open: (element: HTMLElement) => void;
    onData: (handler: (data: string) => void) => { dispose: () => void };
    write: (text: string, callback?: () => void) => void;
    writeln: (text: string) => void;
    focus: () => void;
    blur: () => void;
    dispose: () => void;
  }>,
  dims: { cols: 80, rows: 24 },
}));

vi.mock("@xterm/xterm", () => {
  class Terminal {
    options = { disableStdin: true, cursorBlink: false };
    cols = 80;
    rows = 24;
    element: HTMLElement | null = null;
    constructor() {
      xterm.terminals.push(this);
    }
    loadAddon() {}
    open(element: HTMLElement) {
      this.element = document.createElement("div");
      element.appendChild(this.element);
    }
    onData() {
      return { dispose() {} };
    }
    write(_text: string, callback?: () => void) {
      callback?.();
    }
    writeln() {}
    focus() {}
    blur() {}
    dispose() {
      this.element?.remove();
    }
  }
  return { Terminal };
});

vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit() {
      const terminal = xterm.terminals.at(-1);
      if (!terminal) return;
      terminal.cols = xterm.dims.cols;
      terminal.rows = xterm.dims.rows;
    }
  },
}));

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  apiFetch: vi.fn(async () => ({
    chunks: [],
    nextCursor: 0,
    oldestCursor: 0,
    truncated: false,
    resyncRequired: false,
  })),
}));

vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  readTerminal: vi.fn(),
  terminalAction: vi.fn(),
}));

class FakeSocket {
  static instances: FakeSocket[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = FakeSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  sent: string[] = [];
  closed = false;
  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.onopen?.();
  }
  send(data: string) {
    this.sent.push(data);
    const message = JSON.parse(data) as { type?: string };
    if (message.type !== "subscribe") return;
    queueMicrotask(() => {
      if (this.closed) return;
      this.onmessage?.({
        data: JSON.stringify({
          kind: "subscribed",
          connectionId,
          subscription: { topic: "terminal", resourceId: id },
        }),
      });
    });
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.readyState = FakeSocket.CLOSED;
    this.onclose?.();
  }
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly observed: Element[] = [];
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(element: Element) {
    this.observed.push(element);
  }
  unobserve() {}
  disconnect() {}
  trigger() {
    this.callback([], this as unknown as ResizeObserver);
  }
}

function lease(ownerType: "human" | "agent", ownerConnectionId: string | null, generation = 1) {
  return {
    ownerType,
    ownerClientSessionId: "client-other",
    ownerConnectionId,
    ownerTurnId: null,
    ownerExecutionId: null,
    generation,
    expiresAt: Date.now() + 60_000,
  };
}

function row(overrides: Partial<LiveTerminal> = {}): LiveTerminal {
  return {
    id,
    projectId: "prj_a",
    workspaceSessionId: null,
    sourceSessionId: "ses_a",
    cwd: "/tmp/project",
    shell: "/bin/sh",
    mode: "shell",
    role: null,
    title: "Shell",
    status: "RUNNING",
    exitCode: null,
    reasonCode: null,
    currentSequence: 1,
    lease: null,
    writeBlocked: false,
    ...overrides,
  };
}

const terminalWindow: ManagedWindow = {
  id: "win_a",
  tabs: [
    {
      id: tabId,
      kind: "terminal",
      resourceId: id,
      title: "Shell",
      projectId: "prj_a",
      sourceSessionId: null,
      originType: "project",
    },
  ],
  activeTabId: tabId,
  filter: { mode: "all" },
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  z: 0,
  minimized: false,
  maximized: false,
  pinned: false,
  restore: null,
};

function view(visible: boolean) {
  return (
    <QueryClientProvider client={queryClient}>
      <TerminalScreenProvider windows={[terminalWindow]}>
        <LiveTerminalView id={id} tabId={tabId} visible={visible} />
      </TerminalScreenProvider>
    </QueryClientProvider>
  );
}

async function openSocket() {
  await waitFor(() => expect(FakeSocket.instances).toHaveLength(1));
  act(() => FakeSocket.instances[0]?.open());
}

beforeEach(() => {
  queryClient.clear();
  FakeSocket.instances = [];
  FakeResizeObserver.instances = [];
  xterm.terminals = [];
  xterm.dims.cols = 80;
  xterm.dims.rows = 24;
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.mocked(readTerminal).mockReset();
  vi.mocked(terminalAction).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("shows read-only ownership for another device lease without auto-acquiring input", async () => {
  vi.mocked(readTerminal).mockResolvedValue(row({ lease: lease("human", "other-conn") }));
  render(view(true));
  await openSocket();

  const owner = await screen.findByTestId("terminal-owner");
  expect(owner).toHaveTextContent("仅查看 · 输入控制权：其他设备");
  expect(owner.closest(".res321-term-footer")).toHaveClass("is-readonly");
  expect(screen.getByTestId("live-terminal")).toHaveAttribute("data-input-state", "inactive");
  expect(screen.getByRole("button", { name: "Esc" })).toBeDisabled();
  await waitFor(() => expect(screen.getByRole("button", { name: "复制" })).toBeEnabled());
  expect(terminalAction).not.toHaveBeenCalled();
});

it("maps agent, idle and ended ownership states", () => {
  expect(
    terminalOwnerStatus({
      status: "RUNNING",
      ended: false,
      ours: false,
      aiControlled: true,
      otherHumanControlled: false,
      queryError: false,
      disconnected: false,
    }),
  ).toEqual({ state: "agent", label: "仅查看 · 输入控制权：AI", readonly: true });
  expect(
    terminalOwnerStatus({
      status: "RUNNING",
      ended: false,
      ours: false,
      aiControlled: false,
      otherHumanControlled: false,
      queryError: false,
      disconnected: false,
    }),
  ).toEqual({ state: "idle", label: "输入控制权：未获取", readonly: false });
  expect(
    terminalOwnerStatus({
      status: "EXITED",
      ended: true,
      ours: false,
      aiControlled: false,
      otherHumanControlled: false,
      queryError: false,
      disconnected: false,
    }),
  ).toEqual({ state: "ended", label: "终端已退出", readonly: true });
  expect(
    terminalOwnerStatus({
      status: "RUNNING",
      ended: false,
      ours: false,
      aiControlled: false,
      otherHumanControlled: false,
      queryError: false,
      disconnected: true,
    }),
  ).toEqual({ state: "disconnected", label: "连接已断开", readonly: true });
});

it("keeps the terminal screen mounted, closes the connection and does not terminate when hidden", async () => {
  vi.mocked(readTerminal).mockResolvedValue(row({ lease: lease("human", "other-conn") }));
  const rendered = render(view(true));
  await openSocket();
  await waitFor(() => expect(screen.getByRole("button", { name: "复制" })).toBeEnabled());
  const screenElement = screen.getByTestId("live-terminal").querySelector(".res321-term-screen");
  expect(screenElement).not.toBeNull();
  const socket = FakeSocket.instances[0];

  rendered.rerender(view(false));
  await waitFor(() => expect(socket?.closed).toBe(true));
  expect(screen.getByTestId("live-terminal").querySelector(".res321-term-screen")).toBe(
    screenElement,
  );
  expect(screen.getByTestId("live-terminal")).toHaveAttribute("data-input-state", "inactive");
  expect(terminalAction).not.toHaveBeenCalledWith(id, "terminate", { confirmed: true });
});

it("fits and syncs grid dimensions when the terminal container resizes while holding input", async () => {
  const resizes: Array<{ cols: number; rows: number }> = [];
  const leased = row({ lease: lease("human", connectionId, 1) });
  vi.mocked(readTerminal).mockResolvedValue(row());
  vi.mocked(terminalAction).mockImplementation(async (_terminalId, action, body) => {
    if (action === "resize") {
      const { cols, rows } = body as { cols: number; rows: number };
      resizes.push({ cols, rows });
    }
    return leased;
  });

  render(view(true));
  await waitFor(() => {
    const element = screen.getByTestId("live-terminal").querySelector(".res321-term-screen");
    if (!element) throw new Error("terminal screen not mounted");
    Object.defineProperty(element, "clientWidth", { configurable: true, value: 800 });
    Object.defineProperty(element, "clientHeight", { configurable: true, value: 500 });
  });
  await openSocket();
  await waitFor(() =>
    expect(screen.getByTestId("live-terminal")).toHaveAttribute("data-input-state", "active"),
  );
  expect(terminalAction).toHaveBeenCalledWith(id, "lease", {
    action: "acquire",
    connectionId,
  });
  await waitFor(() => expect(resizes.length).toBeGreaterThan(0));

  xterm.dims.cols = 100;
  xterm.dims.rows = 30;
  act(() => {
    FakeResizeObserver.instances.find((observer) => observer.observed.length > 0)?.trigger();
  });
  await waitFor(() => expect(resizes).toContainEqual({ cols: 100, rows: 30 }));
  expect(resizes.at(-1)).toEqual({ cols: 100, rows: 30 });
  expect(terminalAction).toHaveBeenCalledWith(id, "resize", {
    connectionId,
    leaseGeneration: 1,
    cols: 100,
    rows: 30,
  });
});
