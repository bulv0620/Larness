import { useQuery } from "@tanstack/react-query";
import { serverHost as mockServerHost } from "@/mocks/fixtures";
import { USE_MOCKS } from "./env";
import { fetchServerHost, type ServerHostData } from "./systemApi";

/**
 * Reads the identity of the machine running the Server once: hostnames do not
 * change while the page is open, and the sidebar must not poll for them.
 */
export function useServerHost(): ServerHostData | null {
  const query = useQuery({
    queryKey: ["server-host"],
    queryFn: fetchServerHost,
    enabled: !USE_MOCKS,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

  if (USE_MOCKS) return mockServerHost;

  return query.data ?? null;
}
