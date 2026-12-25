import { cn } from "@larness/ui";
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

export function ManagementShell({ route, children }: { route: AppRoute; children: ReactNode }) {
  const [mainRef, containerWidth] = useContainerWidth<HTMLDivElement>();
  const isDesktop = useMediaQuery("(min-width: 900px)");
  const layout: ManagementLayoutValue = {
    containerWidth,
    isSplit: containerWidth >= 900,
    isDesktop,
  };
  // Automation and ops own their internal list/detail scroll areas and fill
  // the available height; every other management page keeps scrolling here.
  const fillsViewport = route.view === "automation" || route.view === "ops";

  return (
    <div
      data-testid="manage-shell"
      data-module={route.view === "settings" ? "settings" : route.view}
      className="flex h-full min-h-0 w-full overflow-hidden bg-ds-page font-ds text-ds-ink"
    >
      <ManagementSidebar route={route} />
      <div ref={mainRef} data-testid="manage-main" className="relative min-h-0 min-w-0 flex-1">
        <div
          data-testid="manage-scroll"
          className={cn(
            "h-full w-full min-h-0 pb-[calc(48px+var(--ds-safe-bottom))] pt-[calc(var(--ds-safe-top)+6px)] min-[900px]:pb-10 min-[900px]:pt-6",
            fillsViewport ? "flex flex-col overflow-hidden" : "overflow-y-auto overscroll-contain",
          )}
        >
          <ManagementLayoutContext.Provider value={layout}>
            {children}
          </ManagementLayoutContext.Provider>
        </div>
      </div>
    </div>
  );
}
