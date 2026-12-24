import { DetailRow, GroupedList, PageHeader, SectionHeader, StatusIndicator } from "@larness/ui";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  formatAppVersion,
  formatTimestamp,
  useCachedBootstrap,
} from "@/features/settings/settingsHooks";
import { USE_MOCKS } from "@/lib/env";
import { formatBytesPair, usedPercent } from "@/lib/format";
import { useSnapshot } from "@/lib/queries";
import { formatServerHost } from "@/lib/serverHost";
import { fetchHostMetrics } from "@/lib/systemApi";
import { useServerHost } from "@/lib/useServerHost";
import { useAppNavigation } from "@/navigation/useAppNavigation";

const HIGH_USAGE_PERCENT = 90;

function usageValue(text: string, tone: "normal" | "danger" = "normal"): ReactNode {
  return <span className={tone === "danger" ? "text-ds-danger" : undefined}>{text}</span>;
}

export function AboutPage({ version }: { version?: string }) {
  const nav = useAppNavigation();
  const bootstrap = useCachedBootstrap();
  const serverHost = useServerHost();
  const hostView = formatServerHost(serverHost);
  const snapshot = useSnapshot();
  const metricsQuery = useQuery({
    queryKey: ["host-metrics"],
    queryFn: fetchHostMetrics,
    enabled: !USE_MOCKS,
    refetchInterval: 4_000,
    staleTime: 0,
    retry: false,
  });
  const metrics = USE_MOCKS ? snapshot.data.host : (metricsQuery.data ?? null);

  const versionValue = bootstrap
    ? formatAppVersion(bootstrap.app?.version)
    : version === undefined
      ? "—"
      : formatAppVersion(version);

  const serviceState = USE_MOCKS
    ? { tone: "ok" as const, label: "运行中" }
    : metricsQuery.isError
      ? { tone: "danger" as const, label: "不可用" }
      : metricsQuery.data !== undefined
        ? { tone: "ok" as const, label: "运行中" }
        : { tone: "idle" as const, label: "连接中" };

  const cpu = (() => {
    if (metrics === null) return "—";
    const percent = Math.min(100, Math.max(0, metrics.cpuPercent));
    return `${Math.round(percent)}%`;
  })();
  const cpuAlert = metrics !== null && Math.min(100, metrics.cpuPercent) > HIGH_USAGE_PERCENT;
  const memoryText =
    metrics === null ? "—" : formatBytesPair(metrics.memoryUsedBytes, metrics.memoryTotalBytes);
  const memoryAlert =
    metrics !== null &&
    usedPercent(metrics.memoryUsedBytes, metrics.memoryTotalBytes) > HIGH_USAGE_PERCENT;
  const diskText =
    metrics === null ? "—" : formatBytesPair(metrics.diskUsedBytes, metrics.diskTotalBytes);

  return (
    <div
      data-testid="about-page"
      className="mx-auto w-full max-w-[800px] px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12"
    >
      <PageHeader
        title="关于 Larness"
        variant="responsive"
        back={{
          label: nav.meta?.parent?.label ?? "设置",
          onClick: () => nav.goBack(),
        }}
      />

      <div className="flex flex-col gap-5 min-[900px]:gap-4">
        <section>
          <SectionHeader title="实例" />
          <GroupedList aria-label="实例信息">
            <dl className="m-0 divide-y divide-ds-divider">
              <DetailRow label="版本" value={versionValue} />
              <DetailRow
                label="主机"
                value={
                  serverHost === null ? (
                    "—"
                  ) : (
                    <span title={hostView.rawHostname ?? undefined}>{hostView.name}</span>
                  )
                }
              />
              <DetailRow
                label="系统"
                value={serverHost === null ? "—" : (hostView.detail ?? "—")}
              />
              <DetailRow
                label="当前来源"
                value={<span className="font-mono">{window.location.host}</span>}
              />
              <DetailRow
                label="初始化"
                value={
                  bootstrap === undefined ? "—" : bootstrap.initialized ? "已初始化" : "未初始化"
                }
              />
              <DetailRow
                label="服务状态"
                value={<StatusIndicator tone={serviceState.tone} label={serviceState.label} dot />}
              />
            </dl>
          </GroupedList>
        </section>

        <section>
          <SectionHeader title="资源占用" />
          <GroupedList aria-label="资源占用">
            <dl className="m-0 divide-y divide-ds-divider">
              <DetailRow label="CPU" value={usageValue(cpu, cpuAlert ? "danger" : "normal")} />
              <DetailRow
                label="内存"
                value={usageValue(memoryText, memoryAlert ? "danger" : "normal")}
              />
              <DetailRow label="磁盘" value={usageValue(diskText)} />
              <DetailRow
                label="采样时间"
                value={metrics === null ? "—" : formatTimestamp(metrics.sampledAt)}
              />
            </dl>
          </GroupedList>
        </section>
      </div>
    </div>
  );
}
