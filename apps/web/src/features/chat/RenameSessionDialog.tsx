import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  ErrorMessage,
  Input,
} from "@larness/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { operationError } from "@/lib/api";
import { updateSession } from "@/lib/workspaceApi";

export function RenameSessionDialog({
  session,
  open,
  onClose,
}: {
  session: { id: string; title: string } | null;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(session?.title ?? "");
    setError(null);
    setBusy(false);
  }, [session]);

  const submit = async (): Promise<void> => {
    if (session === null || !title.trim()) return;
    setBusy(true);
    setError(null);

    try {
      await updateSession(session.id, { title: title.trim() });
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
      onClose();
    } catch (submitError) {
      setError(operationError(submitError, "重命名失败"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open && session !== null} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent appearance="v321" size="sm">
        <DialogTitle>重命名会话</DialogTitle>
        <DialogDescription>标题只用于展示，不参与授权。</DialogDescription>
        <Input
          appearance="v321"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-label="会话标题"
          autoFocus
          className="mt-4"
        />
        <ErrorMessage appearance="v321" message={error} onDismiss={() => setError(null)} />
        <div className="mt-5 flex justify-end gap-2">
          <Button appearance="v321" variant="secondary" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            appearance="v321"
            variant="primary"
            size="sm"
            disabled={busy || !title.trim()}
            onClick={() => void submit()}
          >
            {busy ? "正在保存…" : "保存"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
