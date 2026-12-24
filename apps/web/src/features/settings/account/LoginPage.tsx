import { DetailRow, GroupedList, PageHeader, SectionHeader } from "@larness/ui";
import { useState } from "react";
import { LogoutConfirmDialog } from "@/features/management/ManagementUi";
import { formatTimestamp, useCachedSession } from "@/features/settings/settingsHooks";
import { formatServerHost } from "@/lib/serverHost";
import { useServerHost } from "@/lib/useServerHost";
import { useAppNavigation } from "@/navigation/useAppNavigation";

export function LoginPage() {
  const nav = useAppNavigation();
  const session = useCachedSession();
  const host = formatServerHost(useServerHost());
  const [logoutOpen, setLogoutOpen] = useState(false);
  const missing = "—";

  const backupLabel = (() => {
    if (session === undefined || session === null) return missing;
    if (session.passkey === undefined) return missing;
    if (!session.passkey.backupEligible) return "不可备份";
    return session.passkey.backupState ? "已备份" : "未备份";
  })();

  return (
    <div
      data-testid="login-page"
      className="mx-auto w-full max-w-[800px] px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12"
    >
      <PageHeader
        title="当前登录"
        variant="responsive"
        back={{
          label: nav.meta?.parent?.label ?? "设置",
          onClick: () => nav.goBack(),
        }}
      />

      <div className="flex flex-col gap-5 min-[900px]:gap-4">
        <section>
          <SectionHeader title="当前会话" />
          <GroupedList aria-label="当前会话">
            <dl className="m-0 divide-y divide-ds-divider">
              <DetailRow
                label="当前来源"
                value={<span className="font-mono">{window.location.host}</span>}
              />
              <DetailRow
                label="登录方式"
                value={session?.kind === "passkey" ? "Passkey" : missing}
              />
              <DetailRow label="所属实例" value={host.name} />
              <DetailRow
                label="会话签发"
                value={session ? formatTimestamp(session.createdAt) : missing}
              />
              <DetailRow
                label="有效期至"
                value={session ? formatTimestamp(session.expiresAt) : missing}
              />
              <DetailRow label="Passkey 备份" value={backupLabel} />
            </dl>
          </GroupedList>
        </section>

        <section>
          <SectionHeader title="设备管理" />
          <p className="pl-1 font-ds ds-type-caption text-ds-ink-2">
            其他设备的批准与撤销需在本机 TUI 完成。
          </p>
        </section>
      </div>

      <button
        type="button"
        onClick={() => setLogoutOpen(true)}
        className="mt-5 flex min-h-[52px] w-full items-center justify-center rounded-[16px] bg-ds-content px-3.5 font-ds text-[16px] leading-[22px] font-medium text-ds-danger transition-colors hover:bg-ds-danger-soft ds-focus-ring"
      >
        退出登录
      </button>
      <LogoutConfirmDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}
