import { type Query, type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ApiError, apiFetch, type BootstrapData, type SessionData, setCsrfToken } from "@/lib/api";
import { clearLeaveGuardForAuthLoss } from "@/navigation/unsavedGuard";

const authGenerationByClient = new WeakMap<QueryClient, number>();

class StaleAuthResultError extends Error {
  constructor() {
    super("Stale authentication result");
    this.name = "StaleAuthResultError";
  }
}

function authGeneration(client: QueryClient): number {
  return authGenerationByClient.get(client) ?? 0;
}

function bumpAuthGeneration(client: QueryClient): number {
  const next = authGeneration(client) + 1;
  authGenerationByClient.set(client, next);
  return next;
}

function assertCurrentGeneration(client: QueryClient, expected: number): void {
  if (authGeneration(client) !== expected) throw new StaleAuthResultError();
}

function isAuthQueryKey(key: readonly unknown[]): boolean {
  return key.length === 1 && (key[0] === "session" || key[0] === "bootstrap");
}

function clearPrivateQueryCache(client: QueryClient): void {
  const predicate = (query: Query) => !isAuthQueryKey(query.queryKey);
  void client.cancelQueries({ predicate });
  client.removeQueries({ predicate });
}

export function useBootstrap() {
  const client = useQueryClient();
  return useQuery({
    queryKey: ["bootstrap"],
    queryFn: async () => {
      const generation = authGeneration(client);
      const data = await apiFetch<BootstrapData>("/api/bootstrap");
      assertCurrentGeneration(client, generation);
      return data;
    },
    staleTime: 5_000,
    retry: false,
  });
}

export function useSession(enabled = true) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ["session"],
    enabled,
    queryFn: async () => {
      const generation = authGeneration(client);
      const previous = client.getQueryData<SessionData | null>(["session"]);
      try {
        const session = await apiFetch<SessionData>("/api/auth/session");
        assertCurrentGeneration(client, generation);
        setCsrfToken(session.csrfToken);
        return session;
      } catch (error) {
        if (error instanceof ApiError && error.code === "UNAUTHENTICATED") {
          assertCurrentGeneration(client, generation);
          setCsrfToken(null);
          clearLeaveGuardForAuthLoss();
          if (previous !== undefined && previous !== null) {
            bumpAuthGeneration(client);
            clearPrivateQueryCache(client);
            void client.resetQueries(
              { queryKey: ["bootstrap"], exact: true },
              { cancelRefetch: true },
            );
          }
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 0,
    refetchInterval: 30_000,
  });
}

export function useUnauthorizedRedirect(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const handler = (): void => {
      clearLeaveGuardForAuthLoss();
      const currentSession = queryClient.getQueryData<SessionData | null>(["session"]);
      if (currentSession === undefined || currentSession === null) return;
      bumpAuthGeneration(queryClient);
      setCsrfToken(null);
      clearPrivateQueryCache(queryClient);
      void queryClient.resetQueries(
        { predicate: (query) => isAuthQueryKey(query.queryKey) },
        { cancelRefetch: true },
      );
    };

    window.addEventListener("larness:unauthenticated", handler);
    return () => window.removeEventListener("larness:unauthenticated", handler);
  }, [queryClient]);
}

export function useLogout() {
  const queryClient = useQueryClient();

  return async (): Promise<void> => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST", csrf: true });
    } finally {
      bumpAuthGeneration(queryClient);
      setCsrfToken(null);
      clearLeaveGuardForAuthLoss();
      queryClient.clear();
      window.location.replace("/");
    }
  };
}
