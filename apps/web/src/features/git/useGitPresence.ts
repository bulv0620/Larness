import type { GitPresenceView } from "@larness/shared";
import { useQuery } from "@tanstack/react-query";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { readGitPresence } from "./api";

/** Fallback poll for a `git init` the UI cannot observe; a no-op when hidden. */
export const GIT_PRESENCE_INTERVAL_MS = 15_000;

const ABSENT: GitPresenceView = { available: false, repository: false };

export interface GitPresence extends GitPresenceView {
  /**
   * True once a probe positively answered "no repository". A pending or failed
   * probe also hides the segments, but must not discard the segment the user
   * had selected before the sidebar remounted.
   */
  confirmedAbsent: boolean;
}

/**
 * Whether the project is a Git repository, used to decide if the resource
 * sidebar offers the "changes" / "history" segments at all.
 *
 * This is the only Git read that happens while the file segment fills the
 * sidebar, so it stays a single cheap probe. A project can become a repository
 * without any request the client sees (`git init` in a terminal or by the
 * agent), and the server has no Git change event, so the 15s poll is the
 * fallback; window focus and project switches refetch immediately.
 *
 * Loading and failure both read as "not a repository": the file panel stays
 * useful and the segments appear once a probe succeeds.
 */
export function useGitPresence(projectId: string | null): GitPresence {
  const snapshot = useSnapshot();
  const query = useQuery({
    queryKey: ["git", "presence", projectId],
    queryFn: () => readGitPresence(projectId ?? ""),
    enabled: projectId !== null && !USE_MOCKS,
    refetchInterval: GIT_PRESENCE_INTERVAL_MS,
    retry: false,
  });

  if (USE_MOCKS) {
    const project = snapshot.data.projects.find((item) => item.id === projectId);
    const repository = project?.git === true;
    return { available: true, repository, confirmedAbsent: !repository };
  }
  if (!query.data) return { ...ABSENT, confirmedAbsent: false };
  return { ...query.data, confirmedAbsent: query.isSuccess && !query.data.repository };
}
