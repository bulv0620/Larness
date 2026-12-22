import type { ResourceWorkspaceLayout } from "./ResourceWorkspace";

export function ResourceFilesPanel({
  layout: _layout,
  onQuickOpen: _onQuickOpen,
  treeVisible: _treeVisible,
  visible: _visible,
}: {
  layout: ResourceWorkspaceLayout;
  onQuickOpen?: () => void;
  treeVisible: boolean;
  visible: boolean;
}) {
  return <div className="res321-panel-empty">文件</div>;
}
