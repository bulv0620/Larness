import { Button, Field, FormSelect, Input, PageHeader, Textarea } from "@larness/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  MANAGEMENT_FORM_PRIMARY_CLASS,
  MANAGEMENT_FORM_TEXT_CLASS,
  ManagementFormActions,
} from "@/features/management/ManagementPrimitives";
import { createGlobalMemory, createProjectMemory, memoryKeys } from "@/features/memory/api";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import {
  MEMORY_KEY_PATTERN,
  type MemoryNotify,
  memoryErrorMessage,
  memoryProjectKindOptions,
} from "./memoryHelpers";

export function MemoryCreate({
  scope,
  projectId,
  isSplit,
  notify,
  onDirtyChange,
}: {
  scope: "global" | "project";
  projectId: string | null;
  isSplit: boolean;
  notify: MemoryNotify;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const nav = useAppNavigation();
  const queryClient = useQueryClient();
  const initialKind = scope === "global" ? "preference" : "fact";
  const [kind, setKind] = useState(initialKind);
  const [key, setKey] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<{ key?: string; title?: string; body?: string }>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const keyRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const dirty = kind !== initialKind || key !== "" || title !== "" || body !== "";
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const cancel = (): void => {
    onDirtyChange(false);
    nav.goBack();
  };

  const submit = async (): Promise<void> => {
    if (savingRef.current) return;
    const trimmedKey = key.trim();
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    const nextErrors: { key?: string; title?: string; body?: string } = {};
    if (trimmedKey.length === 0) nextErrors.key = "请输入 key";
    else if (!MEMORY_KEY_PATTERN.test(trimmedKey)) {
      nextErrors.key = "key 需为 3–80 位小写字母、数字或 ._-";
    }
    if (trimmedTitle.length === 0) nextErrors.title = "请输入标题";
    if (trimmedBody.length === 0) nextErrors.body = "请输入内容";
    setErrors(nextErrors);
    if (nextErrors.key !== undefined) {
      keyRef.current?.focus();
      return;
    }
    if (nextErrors.title !== undefined) {
      titleRef.current?.focus();
      return;
    }
    if (nextErrors.body !== undefined) {
      bodyRef.current?.focus();
      return;
    }
    if (scope === "project" && projectId === null) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const input = {
        kind: scope === "global" ? "preference" : kind,
        key: trimmedKey,
        title: trimmedTitle,
        body: trimmedBody,
      };
      const saved =
        scope === "global"
          ? await createGlobalMemory(input)
          : await createProjectMemory(projectId ?? "", input);
      await queryClient.invalidateQueries({ queryKey: memoryKeys.all });
      if (mountedRef.current) {
        onDirtyChange(false);
        notify({ tone: "success", message: "记忆已创建" });
        nav.replaceCurrentUrl({
          section: "memory",
          scope,
          project: scope === "project" ? projectId : null,
          memory: saved.id,
        });
      }
    } catch (cause) {
      if (mountedRef.current) {
        notify({ tone: "error", message: memoryErrorMessage(cause, "保存记忆失败") });
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <div className="min-w-0" data-testid="memory-create">
      {isSplit ? (
        <h2 className="m-0 mb-4 font-ds text-[22px] leading-[28px] font-semibold tracking-[-0.018em] text-ds-ink">
          新建记忆
        </h2>
      ) : (
        <PageHeader
          title="新建记忆"
          variant="detail"
          back={{ label: "记忆与偏好", onClick: () => nav.goBack() }}
        />
      )}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="space-y-4 rounded-ds-group bg-ds-content p-4"
      >
        {scope === "project" ? (
          <FormSelect
            appearance="v321"
            label="类型"
            showLabel
            value={kind}
            onValueChange={setKind}
            options={memoryProjectKindOptions}
            disabled={saving}
          />
        ) : null}
        <Field label="key" htmlFor="memory-new-key" error={errors.key ?? null}>
          <Input
            ref={keyRef}
            appearance="v321"
            id="memory-new-key"
            aria-label="key"
            value={key}
            invalid={errors.key !== undefined}
            placeholder="build.test.command"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="font-ds-mono text-[13px]"
            disabled={saving}
            onChange={(event) => {
              setKey(event.target.value);
              setErrors((current) => ({ ...current, key: undefined }));
            }}
          />
        </Field>
        <Field label="标题" htmlFor="memory-new-title" error={errors.title ?? null}>
          <Input
            ref={titleRef}
            appearance="v321"
            id="memory-new-title"
            aria-label="标题"
            value={title}
            invalid={errors.title !== undefined}
            disabled={saving}
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors((current) => ({ ...current, title: undefined }));
            }}
          />
        </Field>
        <Field label="内容" htmlFor="memory-new-body" error={errors.body ?? null}>
          <Textarea
            ref={bodyRef}
            appearance="v321"
            id="memory-new-body"
            aria-label="内容"
            value={body}
            invalid={errors.body !== undefined}
            className="min-h-[160px] resize-y font-ds-mono text-[13px]"
            disabled={saving}
            onChange={(event) => {
              setBody(event.target.value);
              setErrors((current) => ({ ...current, body: undefined }));
            }}
          />
        </Field>
        <ManagementFormActions className="pt-1">
          <Button
            appearance="v321"
            type="submit"
            variant="primary"
            size="md"
            loading={saving}
            loadingLabel="正在保存…"
            disabled={saving}
            className={MANAGEMENT_FORM_PRIMARY_CLASS}
          >
            保存
          </Button>
          <Button
            appearance="v321"
            type="button"
            variant="text"
            size="md"
            disabled={saving}
            onClick={cancel}
            className={MANAGEMENT_FORM_TEXT_CLASS}
          >
            取消
          </Button>
        </ManagementFormActions>
      </form>
    </div>
  );
}
