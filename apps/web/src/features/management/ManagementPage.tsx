import { EmptyState, PageHeader } from "@larness/ui";
import { useState } from "react";
import { JobsDialog } from "@/features/jobs/JobsDialog";
import { ManagementShell } from "@/features/management/ManagementShell";
import { ServiceOpsDialog } from "@/features/serviceOps/ServiceOpsDialog";
import { SettingsRoot } from "@/features/settings/SettingsRoot";
import type { AppRoute } from "@/navigation/appRoute";
import { SETTINGS_SECTION_LABELS, useAppNavigation } from "@/navigation/useAppNavigation";

function PendingSection({ title }: { title: string }) {
  const nav = useAppNavigation();
  return (
    <div
      data-testid="settings-section-pending"
      className="w-full max-w-[800px] px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12"
    >
      <PageHeader
        title={title}
        variant="responsive"
        back={{
          label: nav.meta?.parent?.label ?? "设置",
          onClick: () => nav.goBack(),
        }}
      />
      <EmptyState title={`${title} 正在迁移`} />
    </div>
  );
}

export function ManagementPage({ route }: { route: AppRoute }) {
  const [jobsOpen, setJobsOpen] = useState(false);
  const [serviceOpsOpen, setServiceOpsOpen] = useState(false);

  const section = route.view === "settings" ? route.section : null;

  return (
    <>
      <ManagementShell
        route={route}
        onOpenJobs={() => setJobsOpen(true)}
        onOpenServiceOps={() => setServiceOpsOpen(true)}
      >
        {section === null ? (
          <SettingsRoot
            onOpenJobs={() => setJobsOpen(true)}
            onOpenServiceOps={() => setServiceOpsOpen(true)}
          />
        ) : (
          <PendingSection title={SETTINGS_SECTION_LABELS[section]} />
        )}
      </ManagementShell>
      <JobsDialog open={jobsOpen} onOpenChange={setJobsOpen} />
      <ServiceOpsDialog open={serviceOpsOpen} onOpenChange={setServiceOpsOpen} />
    </>
  );
}
