import { DEFAULT_PROJECT_ID, type GatewaySnapshot } from "@larness/shared";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { USE_MOCKS } from "@/lib/env";
import {
  type ApiModelCatalog,
  type ApiSessionUsage,
  type ApiWebSearchSettings,
  getProject,
  getSession,
  getSessionUsage,
  getWebSearchSettings,
  listModelCatalog,
  listModels,
  listProjects,
  listSessions,
  toModelProfileView,
  toProjectView,
  toSessionView,
} from "@/lib/workspaceApi";
import { snapshot } from "@/mocks/fixtures";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Number.POSITIVE_INFINITY,
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

const EMPTY_SNAPSHOT: GatewaySnapshot = {
  projects: [],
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
};

async function loadWorkspace(): Promise<GatewaySnapshot> {
  const [projects, sessions, models] = await Promise.all([
    listProjects(),
    listSessions(),
    listModels(),
  ]);

  return {
    ...EMPTY_SNAPSHOT,
    projects: projects.map(toProjectView),
    sessions: sessions.map(toSessionView),
    models: models.map(toModelProfileView),
  };
}

export type SnapshotStatus = "loading" | "error" | "ready";

export function useSnapshot() {
  const query = useQuery<GatewaySnapshot>({
    queryKey: ["workspace"],
    queryFn: loadWorkspace,
    enabled: !USE_MOCKS,
    staleTime: 0,
    refetchInterval: 10_000,
  });

  if (USE_MOCKS) {
    return {
      ...query,
      data: snapshot,
      status: "ready" as SnapshotStatus,
      hasData: true,
      isPending: false,
      isError: false,
      isRefetchError: false,
      error: null,
    };
  }

  const hasData = query.data !== undefined;
  const status: SnapshotStatus = hasData ? "ready" : query.isError ? "error" : "loading";
  return {
    ...query,
    data: query.data ?? EMPTY_SNAPSHOT,
    status,
    hasData,
    isPending: !hasData && query.isPending,
    isError: !hasData && query.isError,
    isRefetchError: hasData && query.isRefetchError,
  };
}

export type SnapshotResult = ReturnType<typeof useSnapshot>;

/** Normalized view state for callers that may receive a partial test mock. */
export function snapshotView(snapshot: {
  status?: SnapshotStatus;
  isRefetchError?: boolean;
  refetch?: () => unknown;
}) {
  const status: SnapshotStatus = snapshot.status ?? "ready";
  return {
    status,
    loading: status === "loading",
    error: status === "error",
    ready: status === "ready",
    refreshError: status === "ready" && snapshot.isRefetchError === true,
    refetch: snapshot.refetch,
  };
}

const THINKING_LEVELS = [
  { id: "low", label: "低" },
  { id: "medium", label: "中" },
  { id: "high", label: "高" },
];

function mockCatalog(): ApiModelCatalog {
  const models = snapshot.models.map((model, index) => ({
    id: model.model,
    label: model.label,
    contextWindow: model.maxContextTokens ?? 128_000,
    thinking: { supported: true, levels: THINKING_LEVELS },
    default: index === 0,
  }));
  const group = {
    provider: "deepseek" as const,
    credentialProfileId: "cred_mock",
    credentialLabel: "DeepSeek Key",
    syncedAt: null,
    stale: false,
    lastRefreshError: null,
    models,
  };

  return { ...group, groups: [group], defaultSelection: null };
}

export interface ModelCatalogResult {
  catalog: ApiModelCatalog | undefined;
  isPending: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

export function useModelCatalog(): ModelCatalogResult {
  const query = useQuery({
    queryKey: ["model-catalog"],
    queryFn: listModelCatalog,
    enabled: !USE_MOCKS,
    staleTime: 0,
    retry: false,
  });

  if (USE_MOCKS) {
    return {
      catalog: mockCatalog(),
      isPending: false,
      error: null,
      refetch: async () => undefined,
    };
  }

  return {
    catalog: query.data,
    isPending: query.isPending,
    error: query.error,
    refetch: query.refetch,
  };
}

export const sessionDetailKey = (sessionId: string | null) => ["session-detail", sessionId];
export const sessionUsageKey = (sessionId: string | null) => ["session-usage", sessionId];
export const saveSessionSettingsKey = (sessionId: string) => ["save-session-settings", sessionId];
export const projectApprovalPolicyKeyPrefix = ["project-approval-policy"] as const;
export const projectApprovalPolicyKey = (projectId: string | null | undefined) => [
  ...projectApprovalPolicyKeyPrefix,
  projectId ?? DEFAULT_PROJECT_ID,
];

/**
 * Default approval policy for a project (or the shared default workspace).
 * Pass `undefined` outside a draft so the query stays disabled.
 */
export function useProjectDefaultApprovalPolicy(
  projectId: string | null | undefined,
): "standard" | "strict" | "readonly" | "autonomous" {
  const query = useQuery({
    queryKey: projectApprovalPolicyKey(projectId),
    queryFn: () => getProject(projectId ?? DEFAULT_PROJECT_ID),
    enabled: !USE_MOCKS && projectId !== undefined,
    staleTime: 0,
  });

  return query.data?.settings.defaultApprovalPolicyId ?? "standard";
}

export function useSessionUsage(sessionId: string | null): ApiSessionUsage | null {
  const query = useQuery({
    queryKey: sessionUsageKey(sessionId),
    queryFn: () => getSessionUsage(sessionId ?? ""),
    enabled: !USE_MOCKS && sessionId !== null,
    staleTime: 0,
    retry: 2,
    retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 5_000),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    // Transient failures must not leave the row on "loading" forever. While
    // the query has no data it retries on a slow interval; once data exists,
    // terminal-event invalidation is the only refetch trigger.
    refetchInterval: (query) => (query.state.data === undefined ? 5_000 : false),
  });

  return query.data ?? null;
}

export const webSearchSettingsKey = ["web-search-settings"] as const;

const EMPTY_WEB_SEARCH_SETTINGS: ApiWebSearchSettings = {
  activeConnectionId: null,
  maxResults: 5,
  maxSearchesPerTurn: 6,
  maxFetchesPerTurn: 4,
  connections: [],
};

export function useWebSearchSettings(): {
  data: ApiWebSearchSettings;
  isPending: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
} {
  const query = useQuery({
    queryKey: webSearchSettingsKey,
    queryFn: getWebSearchSettings,
    enabled: !USE_MOCKS,
    staleTime: 0,
    retry: false,
  });

  return {
    data: USE_MOCKS ? EMPTY_WEB_SEARCH_SETTINGS : (query.data ?? EMPTY_WEB_SEARCH_SETTINGS),
    isPending: USE_MOCKS ? false : query.isPending,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useSessionDetail(sessionId: string | null) {
  const query = useQuery({
    queryKey: sessionDetailKey(sessionId),
    queryFn: () => getSession(sessionId ?? ""),
    enabled: !USE_MOCKS && sessionId !== null,
    staleTime: 0,
    retry: 2,
    retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 5_000),
  });

  return query.data ?? null;
}
