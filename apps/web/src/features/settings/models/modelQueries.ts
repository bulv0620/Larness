import { useQuery } from "@tanstack/react-query";
import { USE_MOCKS } from "@/lib/env";
import {
  type ApiCredential,
  type ApiModelCatalog,
  type ApiModelPreset,
  listCredentials,
  listModelCatalog,
  listModelPresets,
} from "@/lib/workspaceApi";

export const modelCredentialsKey = ["model-credentials"] as const;
export const modelCatalogKey = ["model-catalog"] as const;
export const modelPresetsKey = ["model-presets"] as const;

export function useCredentialsQuery() {
  return useQuery<ApiCredential[]>({
    queryKey: modelCredentialsKey,
    queryFn: listCredentials,
    enabled: !USE_MOCKS,
    staleTime: 0,
    retry: false,
  });
}

export function useModelCatalogQuery() {
  return useQuery<ApiModelCatalog>({
    queryKey: modelCatalogKey,
    queryFn: listModelCatalog,
    enabled: !USE_MOCKS,
    staleTime: 0,
    retry: false,
  });
}

export function useModelPresetsQuery() {
  return useQuery<ApiModelPreset[]>({
    queryKey: modelPresetsKey,
    queryFn: listModelPresets,
    enabled: !USE_MOCKS,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}
