import type { HostMetrics } from "@larness/shared";
import { apiFetch } from "./api";

export async function fetchHostMetrics(): Promise<HostMetrics> {
  return apiFetch<HostMetrics>("/api/system/metrics");
}

/** Mirrors `ServerHostInfo` on the server (`modules/system/host.ts`). */
export interface ServerHostData {
  hostname: string;
  platform: "macos" | "windows" | "linux" | "other";
  arch: string;
}

export async function fetchServerHost(): Promise<ServerHostData> {
  return apiFetch<ServerHostData>("/api/system/host");
}
