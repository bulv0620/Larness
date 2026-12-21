import { createContext, type ReactNode, useContext } from "react";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { AppRoute } from "@/navigation/appRoute";
import { ManagementSidebar } from "./ManagementSidebar";
import { useContainerWidth } from "./useContainerWidth";

export interface ManagementLayoutValue {
  containerWidth: number;
  isSplit: boolean;
  isDesktop: boolean;
}

const ManagementLayoutContext = createContext<ManagementLayoutValue>({
  containerWidth: 0,
  isSplit: false,
  isDesktop: false,
});

export function useManagementLayout(): ManagementLayoutValue {
  return useContext(ManagementLayoutContext);
}

export function ManagementShell({
  route,
  onOpenJobs,
  onOpenServiceOps,
  children,
}: {
  route: AppRoute;
  onOpenJobs: () => void;
  onOpenServiceOps: () => void;
  children: ReactNode;
}) {
  const [mainRef, containerWidth] = useContainerWidth<HTMLDivElement>();
  const isDesktop = useMediaQuery("(min-width: 900px)");
  const layout: ManagementLayoutValue = {
    containerWidth,
    isSplit: containerWidth >= 900,
    isDesktop,
  };

  return (
    <div
      data-testid="manage-shell"
      data-module="settings"
      className="flex h-full min-h-0 w-full overflow-hidden bg-ds-page font-ds text-ds-ink"
    >
      <ManagementSidebar
        route={route}
        onOpenJobs={onOpenJobs}
        onOpenServiceOps={onOpenServiceOps}
      />
      <div ref={mainRef} data-testid="manage-main" className="relative min-h-0 min-w-0 flex-1">
        <div
          data-testid="manage-scroll"
          className="h-full w-full overflow-y-auto overscroll-contain pb-[calc(48px+var(--ds-safe-bottom))] pt-[calc(var(--ds-safe-top)+6px)] min-[900px]:pb-14 min-[900px]:pt-7"
        >
          <ManagementLayoutContext.Provider value={layout}>
            {children}
          </ManagementLayoutContext.Provider>
        </div>
      </div>
    </div>
  );
}
