import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorMessage,
} from "@larness/ui";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, LocateFixed, MoreHorizontal, RotateCw } from "lucide-react";
import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { saveDraft } from "@/features/files/actions";
import { fileError, fileKey, readFile, scopeId } from "@/features/files/api";
import { useFileDraftStore } from "@/features/files/drafts";
import { USE_MOCKS } from "@/lib/env";
import { canHandleInteractionTarget } from "@/lib/interactionScope";
import type { WindowTab } from "@/lib/windowTypes";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore } from "@/stores/windowStore";
import { DemoFileWindow } from "./DemoFileWindow";
import { FileHeaderSlotContext } from "./fileHeaderSlot";

const FileEditor = lazy(() => import("@/features/files/FileEditor"));
export function FileWindow({
  tab,
  active,
  mobile = false,
  onBack,
  onClose,
}: {
  tab: WindowTab;
  active?: boolean;
  mobile?: boolean;
  onBack?: () => void;
  onClose?: () => void;
}) {
  if (USE_MOCKS)
    return <DemoFileWindow tab={tab} mobile={mobile} onBack={onBack} onClose={onClose} />;
  if (!tab.file)
    return (
      <div className="res321-file-missing">从文件树打开文件。旧的预览 Tab 请关闭后重新打开。</div>
    );
  return (
    <EditableFile
      key={tab.id}
      tab={tab}
      target={tab.file}
      active={active}
      mobile={mobile}
      onBack={onBack}
      onClose={onClose}
    />
  );
}
function EditableFile({
  tab,
  target,
  active,
  mobile = false,
  onBack,
  onClose,
}: {
  tab: WindowTab;
  target: NonNullable<WindowTab["file"]>;
  active?: boolean;
  mobile?: boolean;
  onBack?: () => void;
  onClose?: () => void;
}) {
  const query = useQuery({
    queryKey: fileKey(target.scope, target.path),
    queryFn: () => readFile(target.scope, target.path),
    staleTime: 0,
  });
  const monitoring = useFileDraftStore((state) => state.monitoring[scopeId(target.scope)]);
  const draft = useFileDraftStore((state) => state.drafts[tab.resourceId]);
  const saving = useFileDraftStore((state) => state.saving[tab.resourceId] ?? false);
  const [error, setError] = useState<string | null>(null);
  const [diff, setDiff] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const headerSlot = useContext(FileHeaderSlotContext);
  const tabActive = useWindowStore((state) => {
    if (active !== undefined) return active;
    const owner = state.windows.find((win) => win.tabs.some((item) => item.id === tab.id));
    if (!owner) return true;
    if (owner.minimized) return false;
    return state.focusedId === null || state.focusedId === owner.id;
  });
  const doc = query.data;
  const conflict = !!draft && !!doc && draft.baseVersion !== doc.version;
  const text = draft?.text ?? doc?.content;
  const edit = (value: string) => {
    if (!doc) return;
    if (value === doc.content && (!draft || draft.baseVersion === doc.version))
      useFileDraftStore.getState().discard(tab.resourceId);
    else {
      useWindowStore.getState().keepFileTab(tab.id);
      useFileDraftStore.getState().edit(tab.resourceId, value, draft?.baseVersion ?? doc.version);
    }
  };
  const save = () => {
    setError(null);
    void saveDraft(tab).catch((error: unknown) => setError(fileError(error)));
  };
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      if (!tabActive) return;
      if (!canHandleInteractionTarget(rootRef.current, event)) return;
      event.preventDefault();
      if (!saving && !query.isError && !conflict) {
        setError(null);
        void saveDraft(tab).catch((error: unknown) => setError(fileError(error)));
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [saving, query.isError, conflict, tab, tabActive]);
  const mobileHeader = (
    <div className="res321-file-head res321-file-head-mobile">
      {onBack ? (
        <button
          type="button"
          className="res321-back-inline res321-mobile-file-back"
          aria-label="返回文件"
          onClick={onBack}
        >
          <ChevronLeft size={18} aria-hidden="true" />
          <span>文件</span>
        </button>
      ) : null}
      <span className="res321-mobile-file-title" title={target.path}>
        <strong className="res321-mobile-editor-name">{tab.title}</strong>
        {draft ? <span className="res321-unsaved-badge">未保存</span> : null}
      </span>
      <div className="res321-mobile-file-actions">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="res321-mobile-file-icon-btn"
              aria-label="更多文件操作"
              title="更多文件操作"
            >
              <MoreHorizontal size={18} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent appearance="v321" align="end" className="min-w-[180px]">
            <DropdownMenuItem
              onSelect={() =>
                useNavigationStore.getState().revealFile(scopeId(target.scope), target.path)
              }
            >
              在文件树中定位
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={saving}
              onSelect={() => {
                setError(null);
                void query.refetch();
              }}
            >
              刷新文件
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          aria-label="保存文件"
          title="保存文件"
          className="res321-file-save-btn"
          disabled={!draft || saving || conflict || query.isError}
          onClick={save}
        >
          {saving ? "保存中…" : "保存"}
        </button>
      </div>
    </div>
  );
  const fileHead = (
    <div className="res321-file-head">
      {headerSlot ? null : (
        <span className="res321-file-path" title={target.path}>
          {target.path}
          {draft ? " ●" : ""}
        </span>
      )}
      <button
        type="button"
        aria-label="在文件树中定位"
        title="在文件树中定位"
        className="res321-file-action res321-file-icon-action"
        onClick={() => useNavigationStore.getState().revealFile(scopeId(target.scope), target.path)}
      >
        <LocateFixed size={15} aria-hidden="true" />
        <span className="res321-file-action-label">在文件树中定位</span>
      </button>
      <button
        type="button"
        aria-label="刷新文件"
        title="刷新文件"
        className="res321-file-action res321-file-icon-action"
        disabled={saving}
        onClick={() => {
          setError(null);
          void query.refetch();
        }}
      >
        <RotateCw size={15} aria-hidden="true" />
        <span className="res321-file-action-label">刷新</span>
      </button>
      <button
        type="button"
        aria-label="保存文件"
        title="保存文件"
        className="res321-file-action is-primary"
        disabled={!draft || saving || conflict || query.isError}
        onClick={save}
      >
        {saving ? "保存中…" : "保存"}
      </button>
    </div>
  );
  return (
    <div ref={rootRef} className="res321-file-window">
      {mobile ? (
        <>
          {mobileHeader}
          {target.path !== tab.title ? (
            <div className="res321-file-mobile-path" title={target.path}>
              {target.path}
            </div>
          ) : null}
        </>
      ) : headerSlot ? (
        createPortal(fileHead, headerSlot)
      ) : (
        fileHead
      )}
      <ErrorMessage
        appearance="v321"
        message={query.isError ? fileError(query.error) : conflict ? null : error}
        onDismiss={query.isError ? undefined : () => setError(null)}
      />
      {conflict ? (
        <div className="res321-file-conflict">
          <p role="status">磁盘文件已变化，草稿已保留。</p>
          <div className="res321-file-conflict-actions">
            <button type="button" className="res321-file-action" onClick={() => setDiff(!diff)}>
              {diff ? "返回编辑" : "查看差异"}
            </button>
            <button
              type="button"
              className="res321-file-action"
              onClick={() => {
                useFileDraftStore.getState().discard(tab.resourceId);
                setDiff(false);
                setError(null);
              }}
            >
              重新加载磁盘
            </button>
            <button
              type="button"
              className="res321-file-action is-primary"
              onClick={() => {
                if (doc && draft)
                  useFileDraftStore.getState().edit(tab.resourceId, draft.text, doc.version);
                setDiff(false);
                setError(null);
              }}
            >
              手工合并
            </button>
          </div>
          <p className="res321-file-conflict-hint">
            {diff
              ? "磁盘版本 → 本地草稿"
              : "重载将放弃草稿；手工合并保留草稿，编辑后按当前磁盘版本保存。"}
          </p>
        </div>
      ) : null}
      <div className="res321-file-body">
        {text !== undefined ? (
          <Suspense fallback={<p className="res321-file-loading">正在加载编辑器…</p>}>
            <FileEditor
              key={`${tab.resourceId}:${diff}`}
              identity={tab.resourceId}
              path={target.path}
              text={text}
              original={diff && conflict ? doc?.content : undefined}
              readOnly={saving || query.isError}
              onChange={edit}
            />
          </Suspense>
        ) : (
          <p className="res321-file-loading">
            {query.isPending ? "正在读取完整文件…" : "文件不可用"}
          </p>
        )}
      </div>
      <div className="res321-file-foot">
        {headerSlot ? (
          <span className="res321-file-foot-path" title={target.path}>
            {target.path}
          </span>
        ) : null}
        <span className="res321-file-foot-status">
          UTF-8 · {draft ? "未保存" : "已同步"}
          {query.isFetching ? " · 正在刷新" : ""} · {monitoring ?? "正在连接文件监听…"}
        </span>
        {mobile && onClose ? (
          <button type="button" className="res321-mobile-file-close" onClick={onClose}>
            关闭文件
          </button>
        ) : null}
      </div>
    </div>
  );
}
