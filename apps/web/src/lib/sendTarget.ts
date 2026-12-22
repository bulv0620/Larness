/**
 * Shared target validation for every entry that can start or replay a Turn.
 * Composer submit, keyboard shortcuts, historical failure retries, failed
 * snapshot retries and the store itself must agree on the same trusted target:
 * current session, trusted workspace snapshot, selected project membership and
 * a successfully loaded session timeline.
 */

export type WorkspaceTrustStatus = "loading" | "error" | "ready";

export interface WorkspaceTrust {
  status: WorkspaceTrustStatus;
  projectIds: readonly string[];
}

export interface SnapshotTrustInput {
  status?: string | null;
  data?: {
    projects?: ReadonlyArray<{ id: string }>;
  } | null;
}

export interface QueryStateTrustInput {
  status?: string | null;
  data?: unknown;
}

export interface SendTargetContext {
  mock: boolean;
  /** Session selected by navigation / composer. */
  sessionId: string;
  /** Session whose timeline is currently loaded in the store. */
  timelineSessionId: string;
  timelineLoading: boolean;
  timelineLoadError: string | null;
  /** Project owning the active draft or existing session. */
  projectId: string | null;
  workspace: WorkspaceTrust;
}

export function workspaceTrustFromSnapshot(snapshot: SnapshotTrustInput): WorkspaceTrust {
  const status = snapshot.status ?? "ready";
  const projectIds = (snapshot.data?.projects ?? []).map((project) => project.id);
  if (status === "loading") return { status: "loading", projectIds };
  if (status === "error") return { status: "error", projectIds };
  return { status: "ready", projectIds };
}

/**
 * Mirrors `useSnapshot`: confirmed cached data stays trusted during a failed
 * background refresh, while absent data reports loading or error.
 */
function projectIdsFromData(data: unknown): string[] {
  if (data === null || typeof data !== "object") return [];
  const projects = (data as { projects?: unknown }).projects;
  if (!Array.isArray(projects)) return [];
  return projects.flatMap((project) => {
    if (project === null || typeof project !== "object") return [];
    const id = (project as { id?: unknown }).id;
    return typeof id === "string" ? [id] : [];
  });
}

export function workspaceTrustFromQueryState(
  state: QueryStateTrustInput | undefined,
): WorkspaceTrust {
  if (state === undefined) return { status: "loading", projectIds: [] };
  if (state.data !== undefined) {
    return { status: "ready", projectIds: projectIdsFromData(state.data) };
  }
  return { status: state.status === "error" ? "error" : "loading", projectIds: [] };
}

export function sendTargetIssue(context: SendTargetContext): string | null {
  if (!context.sessionId) return "当前没有可用会话。";
  if (context.mock) return null;
  if (context.workspace.status === "loading") return "正在加载工作区，请稍后发送。";
  if (context.workspace.status === "error") return "工作区加载失败，请稍后重试。";
  if (context.projectId !== null && !context.workspace.projectIds.includes(context.projectId)) {
    return "目标项目不可用，请重新选择项目。";
  }
  if (context.timelineSessionId !== context.sessionId) return "会话正在加载，请稍后发送。";
  if (context.timelineLoading) return "会话正在加载，请稍后发送。";
  if (context.timelineLoadError !== null) return "会话加载失败，请稍后重试。";
  return null;
}
