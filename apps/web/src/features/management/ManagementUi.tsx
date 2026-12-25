import {
  Button,
  ConfirmDialog,
  GroupedList,
  IconContainer,
  type IconContainerTone,
  ListRow,
} from "@larness/ui";
import {
  BookOpen,
  ChevronRight,
  Globe,
  Info,
  KeyRound,
  type LucideIcon,
  Server,
  Sun,
  UserRound,
  Workflow,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { useLogout } from "@/features/auth/useAuth";
import type { SettingsSection } from "@/navigation/appRoute";

export interface ManagementSectionDescriptor {
  section: SettingsSection;
  label: string;
  icon: LucideIcon;
  tone: IconContainerTone;
}

export const SETTINGS_SECTION_DESCRIPTORS: ManagementSectionDescriptor[] = [
  { section: "appearance", label: "外观", icon: Sun, tone: "amber" },
  { section: "models", label: "模型与凭据", icon: KeyRound, tone: "blue" },
  { section: "web-search", label: "联网搜索", icon: Globe, tone: "teal" },
  { section: "memory", label: "记忆与偏好", icon: BookOpen, tone: "violet" },
  { section: "login", label: "当前登录", icon: UserRound, tone: "slate" },
  { section: "about", label: "关于 Larness", icon: Info, tone: "gray" },
];

export const MANAGEMENT_SECTION_ICONS: Record<SettingsSection, LucideIcon> = {
  appearance: Sun,
  models: KeyRound,
  "web-search": Globe,
  memory: BookOpen,
  login: UserRound,
  about: Info,
};

export const MANAGEMENT_SECTION_TONES: Record<SettingsSection, IconContainerTone> = {
  appearance: "amber",
  models: "blue",
  "web-search": "teal",
  memory: "violet",
  login: "slate",
  about: "gray",
};

export const AUTOMATION_ICON = Workflow;
export const OPS_ICON = Server;

export function ManagementNavRow({
  icon: Icon,
  tone,
  title,
  meta,
  onClick,
  ariaLabel,
}: {
  icon: LucideIcon;
  tone: IconContainerTone;
  title: ReactNode;
  meta?: ReactNode;
  onClick: () => void;
  ariaLabel?: string;
}) {
  return (
    <ListRow
      className="min-[900px]:min-h-10"
      as="button"
      onClick={onClick}
      aria-label={ariaLabel}
      leading={
        <IconContainer tone={tone}>
          <Icon />
        </IconContainer>
      }
      title={title}
      meta={meta}
      trailing={<ChevronRight size={16} aria-hidden="true" className="text-ds-ink-3" />}
    />
  );
}

export function ManagementSectionLinks({ onOpen }: { onOpen: (section: SettingsSection) => void }) {
  return (
    <GroupedList aria-label="设置分区">
      {SETTINGS_SECTION_DESCRIPTORS.map((item) => (
        <ManagementNavRow
          key={item.section}
          icon={item.icon}
          tone={item.tone}
          title={item.label}
          onClick={() => onOpen(item.section)}
        />
      ))}
    </GroupedList>
  );
}

export function LogoutConfirmDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const logout = useLogout();
  const [pending, setPending] = useState(false);
  return (
    <ConfirmDialog
      open={open}
      appearance="v321"
      title="退出登录？"
      description="退出当前设备上的登录。主机上运行的服务、自动化和任务不会停止。"
      confirmLabel="退出登录"
      pendingLabel="正在退出…"
      danger
      pending={pending}
      onCancel={() => {
        if (!pending) onClose();
      }}
      onConfirm={() => {
        setPending(true);
        void logout();
      }}
    />
  );
}

export function ManagementEmptyAction({
  label,
  onClick,
  loading = false,
}: {
  label: string;
  onClick: () => void;
  loading?: boolean;
}) {
  return (
    <Button appearance="v321" variant="primary" size="sm" loading={loading} onClick={onClick}>
      {label}
    </Button>
  );
}
