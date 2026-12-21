import { useQueryClient } from "@tanstack/react-query";
import type { BootstrapData, SessionData } from "@/lib/api";

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.]+)?$/;

export function formatAppVersion(version: unknown): string {
  if (typeof version !== "string" || version === "0.0.0" || !SEMVER_PATTERN.test(version)) {
    return "版本未知";
  }
  return version;
}

export function useCachedBootstrap(): BootstrapData | undefined {
  const queryClient = useQueryClient();
  return queryClient.getQueryData<BootstrapData>(["bootstrap"]);
}

export function useCachedSession(): SessionData | null | undefined {
  const queryClient = useQueryClient();
  return queryClient.getQueryData<SessionData | null>(["session"]);
}

export function formatTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
}
