import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

export function ResourceTerminalPanel({
  layout: _layout,
  visible: _visible,
}: {
  layout: ResourceWorkspaceLayout;
  visible: boolean;
}) {
  return <div className="res321-panel-empty">终端</div>;
}
