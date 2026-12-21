import { GroupedList, PageHeader, SectionHeader } from "@larness/ui";
import { useState } from "react";
import { useTheme } from "@/app/ThemeProvider";
import {
  AUTOMATION_ICON,
  LogoutConfirmDialog,
  MANAGEMENT_SECTION_TONES,
  ManagementNavRow,
  OPS_ICON,
  SETTINGS_SECTION_DESCRIPTORS,
} from "@/features/management/ManagementUi";
import type { SettingsSection } from "@/navigation/appRoute";
import { useAppNavigation } from "@/navigation/useAppNavigation";

const THEME_LABEL = {
  light: "浅色",
  dark: "深色",
  system: "跟随系统",
} as const;

export function SettingsRoot({
  onOpenJobs,
  onOpenServiceOps,
}: {
  onOpenJobs: () => void;
  onOpenServiceOps: () => void;
}) {
  const nav = useAppNavigation();
  const { theme } = useTheme();
  const [logoutOpen, setLogoutOpen] = useState(false);

  const descriptor = (section: SettingsSection) => {
    const item = SETTINGS_SECTION_DESCRIPTORS.find((entry) => entry.section === section);
    if (item === undefined) throw new Error(`Unknown settings section ${section}`);
    return item;
  };
  const summary = (section: SettingsSection): string | undefined =>
    section === "appearance" ? THEME_LABEL[theme] : undefined;
  const row = (section: SettingsSection) => {
    const item = descriptor(section);
    return (
      <ManagementNavRow
        icon={item.icon}
        tone={item.tone}
        title={item.label}
        meta={summary(section)}
        onClick={() => nav.navigateSettings({ section })}
      />
    );
  };

  return (
    <div
      data-testid="settings-root"
      className="w-full max-w-[800px] px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12"
    >
      <PageHeader
        title="设置"
        variant="primary"
        back={{
          label: nav.meta?.parent?.label ?? "工作空间",
          onClick: () => nav.goBackToWorkspace(),
        }}
      />

      <div className="flex flex-col gap-6">
        <section>
          <SectionHeader title="个性化" />
          <GroupedList aria-label="个性化">{row("appearance")}</GroupedList>
        </section>

        <section>
          <SectionHeader title="AI 与工具" />
          <GroupedList aria-label="AI 与工具">
            {row("models")}
            {row("web-search")}
            {row("memory")}
          </GroupedList>
        </section>

        <section>
          <SectionHeader title="实例" />
          <GroupedList aria-label="实例">
            {row("login")}
            {row("about")}
          </GroupedList>
        </section>

        <section className="min-[900px]:hidden">
          <SectionHeader title="管理" />
          <GroupedList aria-label="管理">
            <ManagementNavRow
              icon={AUTOMATION_ICON}
              tone={MANAGEMENT_SECTION_TONES.models}
              title="自动化"
              onClick={onOpenJobs}
            />
            <ManagementNavRow
              icon={OPS_ICON}
              tone={MANAGEMENT_SECTION_TONES["web-search"]}
              title="运维"
              onClick={onOpenServiceOps}
            />
          </GroupedList>
        </section>
      </div>

      <button
        type="button"
        onClick={() => setLogoutOpen(true)}
        className="mt-6 flex min-h-[54px] w-full items-center justify-center rounded-ds-group bg-ds-content px-3.5 font-ds text-[16px] leading-[22px] font-medium text-ds-danger transition-colors hover:bg-ds-danger-soft ds-focus-ring min-[900px]:hidden"
      >
        退出登录
      </button>
      <LogoutConfirmDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}
