import type { ApiWebSearchProvider, ApiWebSearchRegion } from "@/lib/workspaceApi";

export const webSearchProviderOptions: readonly {
  value: ApiWebSearchProvider;
  label: string;
}[] = [
  { value: "deepseek", label: "DeepSeek" },
  { value: "glm", label: "GLM" },
];

export const webSearchRegionOptions: readonly {
  value: ApiWebSearchRegion;
  label: string;
}[] = [
  { value: "cn", label: "国内" },
  { value: "global", label: "国际" },
];

export function searchProviderLabel(provider: ApiWebSearchProvider): string {
  return provider === "deepseek" ? "DeepSeek" : "GLM";
}

export function searchRegionLabel(
  provider: ApiWebSearchProvider,
  region: ApiWebSearchRegion | null,
): string {
  if (provider === "deepseek") return "固定端点";
  return region === "global" ? "国际" : "国内";
}

export function webSearchResultOptions(current: number): { value: string; label: string }[] {
  const values = [3, 5, 8, 10];
  if (Number.isInteger(current) && current >= 1 && current <= 10 && !values.includes(current)) {
    values.push(current);
  }
  return values
    .sort((first, second) => first - second)
    .map((value) => ({
      value: String(value),
      label: `${value} 条`,
    }));
}

export function validateQuotaLimit(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return "请输入 0–50 的整数";
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 50) return "请输入 0–50 的整数";
  return null;
}
