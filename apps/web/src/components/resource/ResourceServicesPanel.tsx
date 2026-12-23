import { ServiceWindow } from "@/features/windows/ServiceWindow";
import { useNavigationStore } from "@/stores/navigationStore";
import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

export function ResourceServicesPanel({
  layout,
  active,
}: {
  layout: ResourceWorkspaceLayout;
  active: boolean;
}) {
  const projectId = useNavigationStore((state) => state.projectId);
  return (
    <div className="res321-services-panel" data-layout={layout}>
      <ServiceWindow
        active={active}
        layout={layout}
        tab={{
          id: "resource-services",
          kind: "services",
          resourceId: "services:empty",
          title: "服务",
          projectId,
          sourceSessionId: null,
          originType: "project",
        }}
      />
    </div>
  );
}
