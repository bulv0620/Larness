import { useQuery } from "@tanstack/react-query";
import { readGitStatus } from "./api";

/**
 * Shared Git status read for the "changes" and "history" resource segments.
 *
 * Both segments mount at once and use the same query key, so the cache is
 * shared. Only the active segment enables the query: an inactive segment must
 * not start a second 3s poll or read Git before the user opens it.
 */
export function useGitStatus(projectId: string | null, active: boolean) {
  return useQuery({
    queryKey: ["git", "status", projectId],
    queryFn: () => readGitStatus(projectId ?? ""),
    enabled: projectId !== null && active,
    refetchInterval: 3000,
    retry: false,
  });
}
