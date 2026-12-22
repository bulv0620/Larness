import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

export function ResourceServicesPanel({
  layout: _layout,
  active: _active,
}: {
  layout: ResourceWorkspaceLayout;
  active: boolean;
}) {
  return <div className="res321-panel-empty">服务</div>;
}
