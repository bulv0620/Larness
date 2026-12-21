import { ConfirmDialog } from "@larness/ui";
import { resolveLeaveGuard, useLeaveGuardPending } from "@/navigation/unsavedGuard";

/** Shared confirmation for discarding unsaved settings form edits. */
export function LeaveGuardDialog() {
  const leavePending = useLeaveGuardPending();
  return (
    <ConfirmDialog
      appearance="v321"
      open={leavePending}
      title="放弃未保存的更改？"
      description="离开后未保存的修改会丢失。"
      confirmLabel="放弃更改"
      danger
      onCancel={() => resolveLeaveGuard(false)}
      onConfirm={() => resolveLeaveGuard(true)}
    />
  );
}
