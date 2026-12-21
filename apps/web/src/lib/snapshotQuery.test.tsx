import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, it } from "vitest";
import { queryClient, useSnapshot } from "@/lib/queries";
import {
  fixtureProject,
  fixtureSession,
  installAppShellFixture,
  jsonResponse,
  setFetchHandler,
} from "@/test/appShellFixture";

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

function authorized(handler?: (path: string) => Response | Promise<Response | null> | null) {
  setFetchHandler(async (path) => {
    if (path === "/api/bootstrap") return jsonResponse({ auth: { authenticated: true } });
    if (path === "/api/auth/session") {
      return jsonResponse({
        clientSessionId: "bs_fixture",
        kind: "passkey",
        csrfToken: "csrf",
        expiresAt: Date.now() + 60_000,
        capabilities: ["workspace.read"],
      });
    }
    const custom = await handler?.(path);
    if (custom) return custom;
    if (path === "/api/projects") return jsonResponse({ projects: [fixtureProject()] });
    if (path === "/api/sessions") return jsonResponse({ sessions: [fixtureSession()] });
    if (path === "/api/models") return jsonResponse({ models: [] });
    if (path === "/api/models/catalog") return jsonResponse({ groups: [], models: [] });
    if (path === "/api/jobs/summary") {
      return jsonResponse({ total: 0, enabled: 0, running: 0, failedLast24h: 0 });
    }
    if (path === "/api/processes") return jsonResponse({ items: [] });
    if (path === "/api/system/host") {
      return jsonResponse({ hostname: "fixture-host", platform: "macos", arch: "arm64" });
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
    return jsonResponse({ error: { code: "NOT_FOUND", message: "fixture" } }, 404);
  });
}

beforeEach(() => {
  installAppShellFixture();
});

it("distinguishes loading, readiness, success-empty and failure for each workspace resource", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  authorized(async (path) => {
    if (path === "/api/sessions") {
      await gate;
      return jsonResponse({ sessions: [] });
    }
    return null;
  });
  const { result, unmount } = renderHook(() => useSnapshot(), { wrapper });
  expect(result.current.status).toBe("loading");
  expect(result.current.isPending).toBe(true);
  expect(result.current.data.projects).toEqual([]);
  await act(async () => {
    release();
  });
  await waitFor(() => expect(result.current.status).toBe("ready"));
  expect(result.current.isPending).toBe(false);
  expect(result.current.data.sessions).toEqual([]);
  unmount();
});

it.each([
  ["/api/projects", { error: { code: "INTERNAL", message: "MARKER_156" } }],
  ["/api/sessions", { error: { code: "INTERNAL", message: "MARKER_156" } }],
  ["/api/models", { error: { code: "INTERNAL", message: "MARKER_156" } }],
])("reports %s failure as error without presenting empty ownership", async (failedPath, body) => {
  authorized((path) => (path === failedPath ? jsonResponse(body, 500) : null));
  const { result, unmount } = renderHook(() => useSnapshot(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe("error"));
  expect(result.current.isError).toBe(true);
  expect(result.current.hasData).toBe(false);
  expect(result.current.isPending).toBe(false);
  unmount();
});

it("retains trusted cached data when a background refresh fails and recovers on retry", async () => {
  let fail = false;
  authorized((path) => {
    if (path === "/api/models" && fail) {
      return jsonResponse({ error: { code: "INTERNAL", message: "REFRESH_FAIL_156" } }, 500);
    }
    return null;
  });
  const { result, unmount } = renderHook(() => useSnapshot(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe("ready"));
  expect(result.current.data.projects[0]?.name).toBe("fixture-project");
  fail = true;
  await act(async () => {
    await result.current.refetch();
  });
  await waitFor(() => expect(result.current.isRefetchError).toBe(true));
  expect(result.current.status).toBe("ready");
  expect(result.current.hasData).toBe(true);
  expect(result.current.data.projects[0]?.name).toBe("fixture-project");
  fail = false;
  await act(async () => {
    await result.current.refetch();
  });
  await waitFor(() => expect(result.current.isRefetchError).toBe(false));
  expect(result.current.status).toBe("ready");
  unmount();
});
