import type { MemoryDto } from "@larness/shared";
import {
  Button,
  ConfirmDialog,
  cn,
  Field,
  IconContainer,
  Input,
  PageHeader,
  StatusIndicator,
  Textarea,
} from "@larness/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Brain, Pin, PinOff, RotateCcw, Save, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import {
  MANAGEMENT_FORM_PRIMARY_CLASS,
  MANAGEMENT_FORM_TEXT_CLASS,
  ManagementFormActions,
} from "@/features/management/ManagementPrimitives";
import {
  forgetGlobalMemory,
  forgetProjectMemory,
  memoryKeys,
  restoreGlobalMemory,
  restoreProjectMemory,
  updateGlobalMemory,
  updateProjectMemory,
} from "@/features/memory/api";
import { isOverlayState } from "@/navigation/historyState";
import { useAppNavigation } from "@/navigation/useAppNavigation";
import { useOverlayHistory } from "@/navigation/useOverlayHistory";
import {
  formatMemoryTimestamp,
  type MemoryNotify,
  memoryErrorMessage,
  memoryStatusLabel,
  memoryStatusToneClass,
} from "./memoryHelpers";

function StatusPill({ status }: { status: MemoryDto["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 font-ds ds-type-caption font-medium",
        memoryStatusToneClass(status),
      )}
    >
      {memoryStatusLabel(status)}
    </span>
  );
}

export function MemoryDetail({
  item,
  projectId,
  isSplit,
  notify,
  onDirtyChange,
}: {
  item: MemoryDto;
  projectId: string | null;
  isSplit: boolean;
  notify: MemoryNotify;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const nav = useAppNavigation();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(item.title);
  const [body, setBody] = useState(item.body);
  const [base, setBase] = useState({
    title: item.title,
    body: item.body,
    updatedAt: item.updatedAt,
  });
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({});
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(false);
  const [forgetOpen, setForgetOpen] = useState(false);
  const [returnAfterForget, setReturnAfterForget] = useState(false);
  const savingRef = useRef(false);
  const actingRef = useRef(false);
  const mountedRef = useRef(true);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const dismissForget = useOverlayHistory(forgetOpen, () => setForgetOpen(false));

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const dirty = title !== base.title || body !== base.body;

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (item.updatedAt === base.updatedAt) return;
    if (item.title === base.title && item.body === base.body) {
      setBase((current) =>
        current.updatedAt === item.updatedAt ? current : { ...current, updatedAt: item.updatedAt },
      );
    }
  }, [item.updatedAt, item.title, item.body, base.title, base.body, base.updatedAt]);

  useEffect(() => {
    if (dirty) return;
    if (item.title === base.title && item.body === base.body) return;
    setTitle(item.title);
    setBody(item.body);
    setBase({ title: item.title, body: item.body, updatedAt: item.updatedAt });
  }, [item.title, item.body, item.updatedAt, dirty, base.title, base.body]);

  useEffect(() => {
    if (!returnAfterForget || forgetOpen || isOverlayState(location.state)) return;
    setReturnAfterForget(false);
    onDirtyChange(false);
    nav.goBack();
    void queryClient.invalidateQueries({ queryKey: memoryKeys.all });
  }, [returnAfterForget, forgetOpen, location.state, nav, onDirtyChange, queryClient]);

  const invalidate = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: memoryKeys.all });
  };

  const save = async (): Promise<void> => {
    if (savingRef.current || actingRef.current) return;
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    const nextErrors: { title?: string; body?: string } = {};
    if (trimmedTitle.length === 0) nextErrors.title = "请输入标题";
    if (trimmedBody.length === 0) nextErrors.body = "请输入内容";
    setErrors(nextErrors);
    if (nextErrors.title !== undefined) {
      titleRef.current?.focus();
      return;
    }
    if (nextErrors.body !== undefined) {
      bodyRef.current?.focus();
      return;
    }
    if (item.scope === "project" && projectId === null) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const input = {
        title: trimmedTitle,
        body: trimmedBody,
        expectedUpdatedAt: base.updatedAt,
      };
      const saved =
        item.scope === "global"
          ? await updateGlobalMemory(item.id, input)
          : await updateProjectMemory(projectId ?? "", item.id, input);
      await invalidate();
      if (mountedRef.current) {
        setTitle(saved.title);
        setBody(saved.body);
        setBase({ title: saved.title, body: saved.body, updatedAt: saved.updatedAt });
        setErrors({});
        onDirtyChange(false);
        notify({ tone: "success", message: "记忆已保存" });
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

  const cancelEdit = (): void => {
    setTitle(item.title);
    setBody(item.body);
    setBase({ title: item.title, body: item.body, updatedAt: item.updatedAt });
    setErrors({});
    onDirtyChange(false);
  };

  const runAction = async (
    task: () => Promise<unknown>,
    successMessage: string,
    failureMessage: string,
  ): Promise<void> => {
    if (savingRef.current || actingRef.current) return;
    actingRef.current = true;
    setActing(true);
    try {
      await task();
      await invalidate();
      if (mountedRef.current) notify({ tone: "success", message: successMessage });
    } catch (cause) {
      if (mountedRef.current) {
        notify({ tone: "error", message: memoryErrorMessage(cause, failureMessage) });
      }
    } finally {
      actingRef.current = false;
      if (mountedRef.current) setActing(false);
    }
  };

  const togglePin = (): Promise<void> => {
    if (item.scope === "project" && projectId === null) return Promise.resolve();
    return runAction(
      () =>
        item.scope === "global"
          ? updateGlobalMemory(item.id, {
              pinned: !item.pinned,
              expectedUpdatedAt: item.updatedAt,
            })
          : updateProjectMemory(projectId ?? "", item.id, {
              pinned: !item.pinned,
              expectedUpdatedAt: item.updatedAt,
            }),
      item.pinned ? "已取消固定" : "已固定",
      "更新固定状态失败",
    );
  };

  const review = (next: "active" | "rejected"): Promise<void> => {
    if (item.scope === "project" && projectId === null) return Promise.resolve();
    return runAction(
      () =>
        item.scope === "global"
          ? updateGlobalMemory(item.id, { status: next, expectedUpdatedAt: item.updatedAt })
          : updateProjectMemory(projectId ?? "", item.id, {
              status: next,
              expectedUpdatedAt: item.updatedAt,
            }),
      next === "active" ? "已接受记忆" : "已拒绝记忆",
      "审核记忆失败",
    );
  };

  const restore = (): Promise<void> => {
    if (item.scope === "project" && projectId === null) return Promise.resolve();
    return runAction(
      () =>
        item.scope === "global"
          ? restoreGlobalMemory(item.id)
          : restoreProjectMemory(projectId ?? "", item.id),
      "记忆已恢复",
      "恢复记忆失败",
    );
  };

  const forget = async (): Promise<void> => {
    if (savingRef.current || actingRef.current) return;
    if (item.scope === "project" && projectId === null) return;
    actingRef.current = true;
    setActing(true);
    try {
      if (item.scope === "global") await forgetGlobalMemory(item.id, item.updatedAt);
      else await forgetProjectMemory(projectId ?? "", item.id, item.updatedAt);
      if (mountedRef.current) {
        notify({ tone: "success", message: "记忆已忘记" });
        dismissForget();
        setReturnAfterForget(true);
      }
    } catch (cause) {
      if (mountedRef.current) {
        notify({ tone: "error", message: memoryErrorMessage(cause, "忘记记忆失败") });
        dismissForget();
      }
    } finally {
      actingRef.current = false;
      if (mountedRef.current) setActing(false);
    }
  };

  const busy = saving || acting;

  return (
    <div data-testid="memory-detail" className="min-w-0">
      {isSplit ? (
        <h2 className="m-0 mb-4 font-ds text-[22px] leading-[28px] font-semibold tracking-[-0.018em] text-ds-ink">
          记忆详情
        </h2>
      ) : (
        <PageHeader
          title="记忆详情"
          variant="detail"
          back={{ label: "记忆与偏好", onClick: () => nav.goBack() }}
        />
      )}

      <div className="space-y-4 rounded-ds-group bg-ds-content p-4">
        <div className="flex flex-wrap items-start gap-3">
          <IconContainer tone="violet" size="md">
            <Brain />
          </IconContainer>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <StatusPill status={item.status} />
              <span className="font-ds ds-type-caption text-ds-ink-2">{item.kind}</span>
              <span className="min-w-0 break-all font-ds-mono text-[12px] text-ds-ink-3">
                {item.key}
              </span>
              {item.pinned ? (
                <span className="inline-flex items-center gap-1 font-ds ds-type-caption font-medium text-ds-brand">
                  <Pin size={12} aria-hidden="true" />
                  已固定
                </span>
              ) : null}
              {item.stale ? (
                <StatusIndicator tone="warn" icon={<TriangleAlert />} label="待复核" />
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-ds ds-type-caption text-ds-ink-2">
              <span className="min-w-0">
                来源{" "}
                <span className="break-all font-ds-mono">{item.sourceTurnId ?? "用户创建"}</span>
              </span>
              <span>使用 {item.useCount} 次</span>
              <span>修订 {item.revisionCount}</span>
              <span>置信度 {item.confidence.toFixed(2)}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-ds ds-type-caption text-ds-ink-2">
              <span>更新 {formatMemoryTimestamp(item.updatedAt)}</span>
              {item.expiresAt !== null ? (
                <span>过期 {formatMemoryTimestamp(item.expiresAt)}</span>
              ) : null}
            </div>
          </div>
        </div>

        {item.status === "review" ? (
          <div className="flex flex-wrap items-center gap-2 rounded-ds-group border border-ds-warning bg-ds-warning-soft px-3 py-2.5">
            <span className="min-w-[120px] flex-1 font-ds ds-type-caption text-ds-ink-2">
              这条记忆需要确认。
            </span>
            <Button
              appearance="v321"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void review("active")}
            >
              接受
            </Button>
            <Button
              appearance="v321"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void review("rejected")}
            >
              拒绝
            </Button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            appearance="v321"
            variant="secondary"
            size="sm"
            leading={
              item.pinned ? (
                <PinOff size={13} aria-hidden="true" />
              ) : (
                <Pin size={13} aria-hidden="true" />
              )
            }
            disabled={busy}
            onClick={() => void togglePin()}
          >
            {item.pinned ? "取消固定" : "固定"}
          </Button>
          {item.status === "evicted" ? (
            <Button
              appearance="v321"
              variant="secondary"
              size="sm"
              leading={<RotateCcw size={13} aria-hidden="true" />}
              disabled={busy}
              onClick={() => void restore()}
            >
              恢复
            </Button>
          ) : (
            <Button
              appearance="v321"
              variant="ghost"
              size="sm"
              leading={<Trash2 size={13} aria-hidden="true" />}
              disabled={busy}
              onClick={() => setForgetOpen(true)}
              className="text-ds-danger"
            >
              忘记
            </Button>
          )}
        </div>
      </div>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        className="mt-4 space-y-4 rounded-ds-group bg-ds-content p-4"
      >
        <Field label="标题" htmlFor="memory-detail-title" error={errors.title ?? null}>
          <Input
            ref={titleRef}
            appearance="v321"
            id="memory-detail-title"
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
        <Field label="内容" htmlFor="memory-detail-body" error={errors.body ?? null}>
          <Textarea
            ref={bodyRef}
            appearance="v321"
            id="memory-detail-body"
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
            leading={<Save size={13} aria-hidden="true" />}
            loading={saving}
            loadingLabel="正在保存…"
            disabled={busy}
            className={MANAGEMENT_FORM_PRIMARY_CLASS}
          >
            保存
          </Button>
          <Button
            appearance="v321"
            type="button"
            variant="text"
            size="md"
            disabled={busy || !dirty}
            onClick={cancelEdit}
            className={MANAGEMENT_FORM_TEXT_CLASS}
          >
            取消
          </Button>
        </ManagementFormActions>
      </form>

      <ConfirmDialog
        appearance="v321"
        open={forgetOpen}
        title="忘记这条记忆？"
        description={`“${item.title}”将不再注入上下文，并在 90 天内不会被重新学习。`}
        confirmLabel="忘记"
        pendingLabel="正在忘记…"
        danger
        pending={acting}
        onCancel={() => {
          if (!actingRef.current) dismissForget();
        }}
        onConfirm={() => void forget()}
      />
    </div>
  );
}
