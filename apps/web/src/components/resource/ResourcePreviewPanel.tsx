import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

export function ResourcePreviewPanel({
  layout: _layout,
  active: _active,
  visible: _visible,
}: {
  layout: ResourceWorkspaceLayout;
  active: boolean;
  visible: boolean;
}) {
  return <div className="res321-panel-empty">预览</div>;
}
