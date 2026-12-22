import { TooltipProvider } from "@larness/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { vi } from "vitest";
import { ThemeProvider } from "@/app/ThemeProvider";
import { HomeRoute } from "@/features/auth/HomeRoute";
import { useUnauthorizedRedirect } from "@/features/auth/useAuth";
import type { BootstrapData, SessionData } from "@/lib/api";
import { queryClient } from "@/lib/queries";
import { useAttachmentDropStore } from "@/stores/attachmentDropStore";
import { useComposerStore } from "@/stores/composerStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { DEFAULT_RESOURCE_LAYOUT, useResourceLayoutStore } from "@/stores/resourceLayoutStore";
import {
  DEFAULT_RESOURCE_WORKSPACE_STATE,
  useResourceWorkspaceStore,
} from "@/stores/resourceWorkspaceStore";
import { useTimelineStore } from "@/stores/timelineStore";
import { useWindowStore } from "@/stores/windowStore";

export interface RecordedCall {
  path: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

export type FetchHandler = (
  path: string,
  init: { method: string; headers: Record<string, string>; body: unknown },
  url: URL,
) => Response | Promise<Response>;

export function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

export function apiError(code: string, status: number, details?: unknown): Response {
  return jsonResponse({ error: { code, message: code, details } }, status);
}

export function bootstrapData(overrides: Partial<Omit<BootstrapData, "auth">> = {}): BootstrapData {
  return {
    app: { name: "Larness", version: "0.9.0" },
    initialized: true,
    auth: {
      authenticated: false,
      pairingEnabled: true,
      passkeyEnabled: true,
      passkeyOrigin: window.location.origin,
      passkeyRegistered: true,
    },
    features: { preview: false },
    serverTime: 1,
    ...overrides,
  };
}

export function authBootstrapData(
  overrides: Partial<BootstrapData["auth"]> = {},
  rest: Partial<BootstrapData> = {},
): BootstrapData {
  const base = bootstrapData(rest);
  return { ...base, auth: { ...base.auth, ...overrides } };
}

export function sessionData(overrides: Partial<SessionData> = {}): SessionData {
  return {
    clientSessionId: "bs_fixture",
    deviceId: "dev_fixture",
    kind: "passkey",
    createdAt: 1,
    expiresAt: Date.now() + 60_000,
    csrfToken: "csrf_fixture",
    capabilities: ["workspace.read", "workspace.write"],
    ...overrides,
  };
}

const project = {
  kind: "project" as const,
  id: "prj_fixture",
  name: "fixture-project",
  rootPath: "/tmp/fixture-project",
  realPath: "/tmp/fixture-project",
  settings: {
    defaultModelProfileId: null,
    defaultApprovalPolicyId: "standard" as const,
    instructions: "",
    ignore: [],
    memory: { enabled: false, globalEnabled: false },
  },
  gitDetected: true,
  runningTerminals: 0,
  sortOrder: 0,
  createdAt: 1,
  updatedAt: 1,
};

const session = {
  workspaceKind: "project" as const,
  id: "ses_fixture",
  projectId: "prj_fixture",
  workspacePath: "/tmp/fixture-project",
  title: "fixture session",
  status: "active" as const,
  modelProfileId: null,
  approvalPolicyId: "standard" as const,
  createdAt: 1,
  updatedAt: 1,
  lastActivityAt: 1,
};

export function fixtureProject() {
  return structuredClone(project);
}

export function fixtureSession() {
  return structuredClone(session);
}

export function fixtureSessionDetail(overrides: Record<string, unknown> = {}) {
  return { ...fixtureSession(), activeTurn: null, ...overrides };
}

let currentHandler: FetchHandler = defaultFetchHandler;
export const recordedCalls: RecordedCall[] = [];

export function defaultFetchHandler(
  path: string,
  _init?: { method: string; headers: Record<string, string>; body: unknown },
  _url?: URL,
): Response {
  if (path === "/api/bootstrap") return jsonResponse(authBootstrapData());
  if (path === "/api/auth/session") return apiError("UNAUTHENTICATED", 401);
  if (path === "/api/projects") return jsonResponse({ projects: [fixtureProject()] });
  if (path === "/api/sessions") return jsonResponse({ sessions: [fixtureSession()] });
  if (path === "/api/models") return jsonResponse({ models: [] });
  if (path === "/api/models/catalog") return apiError("NOT_FOUND", 404);
  if (path === "/api/jobs/summary") {
    return jsonResponse({ total: 0, enabled: 0, running: 0, failedLast24h: 0 });
  }
  if (path === "/api/processes") return jsonResponse({ items: [] });
  if (path === "/api/system/host") {
    return jsonResponse({ hostname: "fixture-host", platform: "macos", arch: "arm64" });
  }
  if (path === "/api/sessions/ses_fixture") return jsonResponse(fixtureSessionDetail());
  if (path === "/api/sessions/ses_fixture/events") {
    return jsonResponse({ items: [], nextSeq: 0, hasMore: false });
  }
  if (path === "/api/sessions/ses_fixture/usage") {
    return jsonResponse({
      sessionId: "ses_fixture",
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
  if (path === "/api/web-search/settings") {
    return jsonResponse({
      activeConnectionId: null,
      maxResults: 5,
      maxSearchesPerTurn: 6,
      maxFetchesPerTurn: 4,
      connections: [],
    });
  }
  return apiError("NOT_FOUND", 404);
}

export function setFetchHandler(handler: FetchHandler): void {
  currentHandler = handler;
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input), "http://localhost");
  const rawHeaders = (init?.headers ?? {}) as Record<string, string>;
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) headers[key.toLowerCase()] = String(value);
  let body: unknown;
  if (typeof init?.body === "string") {
    try {
      body = JSON.parse(init.body);
    } catch {
      body = init.body;
    }
  }
  const parsed = { method: (init?.method ?? "GET").toUpperCase(), headers, body };
  recordedCalls.push({ path: url.pathname, ...parsed });
  return currentHandler(url.pathname, parsed, url);
});

type Listener = (event: Event) => void;

export class MockWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: MockWebSocket[] = [];

  readonly url: string;
  readyState = MockWebSocket.CONNECTING;
  readonly sent: string[] = [];
  closedByClient = false;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  private readonly listeners = new Map<string, Set<Listener>>();

  constructor(url: string | URL) {
    this.url = String(url);
    MockWebSocket.instances.push(this);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    if (!listener) return;
    const set = this.listeners.get(type) ?? new Set<Listener>();
    set.add(listener as Listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    if (!listener) return;
    this.listeners.get(type)?.delete(listener as Listener);
  }

  dispatchEvent(event: Event): boolean {
    const property =
      event.type === "open"
        ? this.onopen
        : event.type === "message"
          ? this.onmessage
          : event.type === "close"
            ? this.onclose
            : event.type === "error"
              ? this.onerror
              : null;
    property?.(event as never);
    for (const listener of this.listeners.get(event.type) ?? []) listener(event);
    return true;
  }

  send(data: string): void {
    if (this.readyState !== MockWebSocket.OPEN)
      throw new Error("MockWebSocket.send called before open");
    this.sent.push(String(data));
  }

  close(code = 1000, reason = ""): void {
    if (this.readyState === MockWebSocket.CLOSED) return;
    this.closedByClient = true;
    this.readyState = MockWebSocket.CLOSED;
    this.emitClose(code, reason);
  }

  serverOpen(): void {
    if (this.readyState !== MockWebSocket.CONNECTING) return;
    this.readyState = MockWebSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  serverMessage(data: unknown): void {
    if (this.readyState === MockWebSocket.CLOSED) return;
    const payload = typeof data === "string" ? data : JSON.stringify(data);
    this.dispatchEvent(new MessageEvent("message", { data: payload }));
  }

  serverClose(code = 1006, reason = ""): void {
    if (this.readyState === MockWebSocket.CLOSED) return;
    this.readyState = MockWebSocket.CLOSED;
    this.emitClose(code, reason);
  }

  private emitClose(code: number, reason: string): void {
    const event = new Event("close") as Event & { code: number; reason: string };
    event.code = code;
    event.reason = reason;
    this.dispatchEvent(event);
  }

  subscriptions(): Array<Record<string, unknown>> {
    return this.sent.flatMap((message) => {
      try {
        const parsed = JSON.parse(message) as {
          type?: string;
          subscriptions?: Array<Record<string, unknown>>;
        };
        return parsed.type === "subscribe" ? (parsed.subscriptions ?? []) : [];
      } catch {
        return [];
      }
    });
  }
}

export function openAllSockets(confirmSubscription = true): void {
  for (const socket of MockWebSocket.instances) {
    socket.serverOpen();
    if (confirmSubscription && socket.readyState === MockWebSocket.OPEN) {
      socket.serverMessage({ kind: "subscribed", currentSequence: 0 });
    }
  }
}

export function resetStores(): void {
  useTimelineStore.getState().disconnect();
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
    mobileSidebarOpen: false,
    expandedProjects: {},
    expandedFileDirectories: {},
    showIgnoredFiles: false,
    resourceTab: "files",
    fileReveal: null,
    focusComposerNonce: 0,
  });
  useWindowStore.setState({
    closeRequest: null,
    windows: [],
    focusedId: null,
    zCounter: 10,
    lastFilters: {},
  });
  useResourceLayoutStore.setState({ ...DEFAULT_RESOURCE_LAYOUT });
  useResourceWorkspaceStore.setState({ ...DEFAULT_RESOURCE_WORKSPACE_STATE });
  useComposerStore.setState({
    draft: "",
    drafts: {},
    trays: {},
    draftPolicies: {},
    transcribing: {},
  });
  useAttachmentDropStore.setState({ pending: [] });
  useTimelineStore.setState({
    sessionId: "",
    items: [],
    loading: false,
    connection: "connected",
    loadError: null,
    turn: { id: null, phase: "idle", startedAt: null },
    contextTokens: 0,
    contextNotice: null,
    modelUsage: {},
    lastSeq: 0,
    scrollToLatestNonce: 0,
  });
}

export function installAppShellFixture(): void {
  recordedCalls.length = 0;
  currentHandler = defaultFetchHandler;
  MockWebSocket.instances = [];
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("WebSocket", MockWebSocket);
  queryClient.clear();
  resetStores();
}

function FixtureAuthRoutes({ showLocationState = false }: { showLocationState?: boolean }) {
  useUnauthorizedRedirect();
  const location = useLocation();
  return (
    <>
      {showLocationState ? (
        <output data-testid="router-location-state" hidden>
          {JSON.stringify(location.state ?? null)}
        </output>
      ) : null}
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/pair" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export function renderAppShellFixture(
  initialPath = "/",
  wrap?: (children: ReactNode) => ReactNode,
  showLocationState = false,
) {
  const tree = (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <MemoryRouter initialEntries={[initialPath]}>
            <FixtureAuthRoutes showLocationState={showLocationState} />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
  return render(wrap ? wrap(tree) : tree);
}

export function callsTo(path: string): RecordedCall[] {
  return recordedCalls.filter((call) => call.path === path);
}
