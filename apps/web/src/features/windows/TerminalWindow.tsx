import type { TerminalInfo } from "@larness/shared";
import { LiveTerminalView } from "@/features/terminals/LiveTerminalView";
import { TerminalPicker } from "@/features/terminals/TerminalPicker";
import { TerminalView } from "@/features/windows/TerminalView";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import type { WindowTab } from "@/lib/windowTypes";

export function TerminalWindow({ tab, visible }: { tab: WindowTab; visible: boolean }) {
  if (!USE_MOCKS)
    return tab.resourceId === "terminal:empty" ? (
      <TerminalPicker
        projectId={tab.projectId}
        sessionId={tab.sourceSessionId ?? undefined}
        visible={visible}
      />
    ) : (
      <LiveTerminalView key={tab.id} id={tab.resourceId} tabId={tab.id} visible={visible} />
    );
  return <DemoTerminalWindow tab={tab} />;
}
function DemoTerminalWindow({ tab }: { tab: WindowTab }) {
  const { data } = useSnapshot();
  const terminal: TerminalInfo =
    data.terminals.find((item) => item.id === tab.resourceId) ?? data.terminals[0];

  return (
    <div className="res321-terminal-view">
      <div className="res321-term-meta-bar">
        <span className="truncate">{terminal?.cwd ?? "~"}</span>
        <span className="res321-term-running">
          <span className="res321-term-running-dot" aria-hidden="true" />
          running
        </span>
      </div>
      <div className="res321-term-demo-body">
        <TerminalView terminal={terminal} />
      </div>
    </div>
  );
}
