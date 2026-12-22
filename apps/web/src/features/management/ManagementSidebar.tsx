import { cn, IconContainer } from "@larness/ui";
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import type { AppRoute, SettingsSection } from "@/navigation/appRoute";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import {
  AUTOMATION_ICON,
  LogoutConfirmDialog,
  MANAGEMENT_SECTION_ICONS,
  MANAGEMENT_SECTION_TONES,
  OPS_ICON,
} from "./ManagementUi";

interface SidebarEntry {
  key: string;
  label: string;
  icon: typeof MANAGEMENT_SECTION_ICONS.appearance;
  tone: "amber" | "blue" | "teal" | "violet" | "slate" | "gray";
  active: boolean;
  onClick: () => void;
}

function activeSection(route: AppRoute): SettingsSection | "automation" | "ops" | null {
  if (route.view === "automation") return "automation";
  if (route.view === "ops") return "ops";
  if (route.view !== "settings") return null;
  return route.section;
}

export function ManagementSidebar({
  route,
  onOpenServiceOps,
}: {
  route: AppRoute;
  onOpenServiceOps: () => void;
}) {
  const nav = useAppNavigation();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const active = activeSection(route);

  const settingsEntry = (section: SettingsSection, label: string): SidebarEntry => ({
    key: section,
    label,
    icon: MANAGEMENT_SECTION_ICONS[section],
    tone: MANAGEMENT_SECTION_TONES[section],
    active: active === section,
    onClick: () => nav.navigateSection(section, { mode: "replace" }),
  });

  const groups: { label: string; entries: SidebarEntry[] }[] = [
    { label: "个性化", entries: [settingsEntry("appearance", "外观")] },
    {
      label: "AI 与工具",
      entries: [
        settingsEntry("models", "模型与凭据"),
        settingsEntry("web-search", "联网搜索"),
        settingsEntry("memory", "记忆与偏好"),
      ],
    },
    {
      label: "管理",
      entries: [
        {
          key: "automation",
          label: "自动化",
          icon: AUTOMATION_ICON,
          tone: "blue",
          active: active === "automation",
          onClick: () => nav.navigateAutomation({}, { mode: "replace" }),
        },
        {
          key: "ops",
          label: "运维",
          icon: OPS_ICON,
          tone: "teal",
          active: active === "ops",
          onClick: onOpenServiceOps,
        },
      ],
    },
    {
      label: "实例",
      entries: [settingsEntry("login", "当前登录"), settingsEntry("about", "关于 Larness")],
    },
  ];

  return (
    <aside
      data-testid="manage-side"
      aria-label="管理导航"
      className="hidden min-[900px]:flex w-[232px] shrink-0 flex-col overflow-y-auto border-r border-ds-divider bg-ds-content px-3 pb-3.5 pt-[18px] font-ds text-ds-ink"
    >
      <div className="px-1 pb-3.5">
        <button
          type="button"
          onClick={() => nav.goBackToWorkspace()}
          className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-ds-control px-1 font-ds text-[15.5px] leading-[22px] font-medium text-ds-brand transition-colors hover:bg-ds-selected ds-focus-ring"
        >
          <ChevronLeft size={22} aria-hidden="true" />
          <span>返回工作空间</span>
        </button>
        <div className="px-1 text-[16px] leading-[22px] font-semibold tracking-[-0.01em]">
          Larness
        </div>
      </div>

      <nav aria-label="管理导航项" className="flex min-h-0 flex-1 flex-col gap-4">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-1 font-ds ds-type-group-label text-ds-ink-2">{group.label}</p>
            <div className="flex flex-col gap-0.5">
              {group.entries.map((entry) => {
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    aria-current={entry.active ? "page" : undefined}
                    aria-haspopup={entry.key === "ops" ? "dialog" : undefined}
                    onClick={entry.onClick}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-3 rounded-ds-control px-2 py-1.5 text-left font-ds text-[15px] leading-[22px] font-medium transition-colors ds-focus-ring-inset",
                      entry.active
                        ? "bg-ds-selected text-ds-brand"
                        : "text-ds-ink hover:bg-ds-hover",
                    )}
                  >
                    <IconContainer tone={entry.tone}>
                      <Icon />
                    </IconContainer>
                    <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-4 border-t border-ds-divider px-1 pt-2">
        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="flex min-h-11 w-full items-center rounded-ds-control px-1 text-left font-ds text-[15px] leading-[22px] font-medium text-ds-danger transition-colors hover:bg-ds-danger-soft ds-focus-ring-inset"
        >
          退出登录
        </button>
      </div>
      <LogoutConfirmDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </aside>
  );
}
