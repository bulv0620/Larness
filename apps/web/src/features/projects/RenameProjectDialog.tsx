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
import { updateProject } from "@/lib/workspaceApi";

export function RenameProjectDialog({
  project,
  open,
  onClose,
}: {
  project: { id: string; name: string } | null;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(project?.name ?? "");
    setError(null);
    setBusy(false);
  }, [project]);

  const submit = async (): Promise<void> => {
    if (project === null || !name.trim()) return;
    setBusy(true);
    setError(null);

    try {
      await updateProject(project.id, { name: name.trim() });
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
      onClose();
    } catch (submitError) {
      setError(operationError(submitError, "重命名失败"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open && project !== null} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent appearance="v321" size="sm">
        <DialogTitle>重命名项目</DialogTitle>
        <DialogDescription>只改变展示名称，不移动或重命名本地目录。</DialogDescription>
        <Input
          appearance="v321"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label="项目名称"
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
            disabled={busy || !name.trim()}
            onClick={() => void submit()}
          >
            {busy ? "正在保存…" : "保存"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
