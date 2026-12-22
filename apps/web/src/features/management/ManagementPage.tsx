import { useEffect, useRef, useState } from "react";
import { AutomationPage } from "@/features/jobs/AutomationPage";
import { ManagementShell } from "@/features/management/ManagementShell";
import { ServiceOpsDialog } from "@/features/serviceOps/ServiceOpsDialog";
import { AboutPage } from "@/features/settings/account/AboutPage";
import { LoginPage } from "@/features/settings/account/LoginPage";
import { AppearancePage, AppearanceSheet } from "@/features/settings/appearance/AppearancePage";
import { MemoryPage } from "@/features/settings/memory/MemoryPage";
import { ModelsPage } from "@/features/settings/models/ModelsPage";
import { SettingsRoot } from "@/features/settings/SettingsRoot";
import { WebSearchPage } from "@/features/settings/webSearch/WebSearchPage";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { AppRoute } from "@/navigation/appRoute";
import { useAppNavigation } from "@/navigation/useAppNavigation";

function focusAppearanceRow(): void {
  const root = document.querySelector<HTMLElement>('[data-testid="settings-root"]');
  const target = Array.from(root?.querySelectorAll<HTMLButtonElement>("button") ?? []).find(
    (button) => button.textContent?.trim().startsWith("外观") ?? false,
  );
  target?.focus({ preventScroll: true });
}

export function ManagementPage({ route, version }: { route: AppRoute; version?: string }) {
  const nav = useAppNavigation();
  const [serviceOpsOpen, setServiceOpsOpen] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 900px)");

  const section = route.view === "settings" ? route.section : null;
  const isMobileAppearance = section === "appearance" && !isDesktop;
  const showRoot = route.view === "settings" && (section === null || isMobileAppearance);
  const wasMobileAppearance = useRef(false);

  useEffect(() => {
    if (wasMobileAppearance.current && !isMobileAppearance) {
      requestAnimationFrame(focusAppearanceRow);
    }
    wasMobileAppearance.current = isMobileAppearance;
  }, [isMobileAppearance]);

  const closeAppearance = (): void => {
    nav.goBack();
  };

  return (
    <>
      <ManagementShell route={route} onOpenServiceOps={() => setServiceOpsOpen(true)}>
        {showRoot ? <SettingsRoot onOpenServiceOps={() => setServiceOpsOpen(true)} /> : null}
        {route.view === "settings" && section === "appearance" && !isDesktop ? (
          <AppearanceSheet onClose={closeAppearance} />
        ) : null}
        {route.view === "settings" && section === "appearance" && isDesktop ? (
          <AppearancePage />
        ) : null}
        {route.view === "settings" && section === "login" ? <LoginPage /> : null}
        {route.view === "settings" && section === "about" ? <AboutPage version={version} /> : null}
        {route.view === "settings" && section === "models" ? <ModelsPage /> : null}
        {route.view === "settings" && section === "web-search" ? <WebSearchPage /> : null}
        {route.view === "settings" && section === "memory" ? <MemoryPage /> : null}
        {route.view === "automation" ? <AutomationPage /> : null}
      </ManagementShell>
      <ServiceOpsDialog open={serviceOpsOpen} onOpenChange={setServiceOpsOpen} />
    </>
  );
}
