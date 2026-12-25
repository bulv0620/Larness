import { cn, ErrorMessage, Input } from "@larness/ui";
import {
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Globe2,
  Plus,
  Server,
  SquareTerminal,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFileDraftStore } from "@/features/files/drafts";
import { FileTypeIcon } from "@/features/files/FileTypeIcon";
import { ended, readTerminal, stopConfirmed, terminalAction } from "@/features/terminals/api";
import { CreateTerminalButton } from "@/features/terminals/CreateTerminalButton";
import { USE_MOCKS } from "@/lib/env";
import { useSnapshot } from "@/lib/queries";
import { activeWindowTab, filterTabs } from "@/lib/windowFilters";
import type { ManagedWindow, WindowKind } from "@/lib/windowTypes";
import { useWindowStore } from "@/stores/windowStore";

function TabIcon({ kind, path }: { kind: WindowKind; path: string }) {
  if (kind === "files") return <FileTypeIcon path={path} size={16} />;
  const Icon =
    kind === "terminal"
      ? SquareTerminal
      : kind === "services"
        ? Server
        : kind === "browser"
          ? Globe2
          : GitCompare;
  return <Icon size={16} className="shrink-0 text-ink-3" />;
}

function projectLabel(projectId: string | null, originType: string, name?: string): string {
  if (projectId) return name ?? projectId;
  if (originType === "session") return "独立会话";
  return "默认工作区";
}

export function WindowTabs({ window: win }: { window: ManagedWindow }) {
  const [closing, setClosing] = useState<string | null>(null);
  const [terminalError, setTerminalError] = useState("");
  const saving = useFileDraftStore((state) => state.saving);
  const drafts = useFileDraftStore((state) => state.drafts);
  const setActiveTab = useWindowStore((state) => state.setActiveTab);
  const closeTab = useWindowStore((state) => state.closeTab);
  const { data } = useSnapshot();
  const filtered = filterTabs(win.tabs, win.filter);
  const activeTabId = activeWindowTab(filtered, win.activeTabId)?.id;
  const visible = filtered.filter(
    (tab) => tab.kind !== "terminal" || tab.resourceId !== "terminal:empty",
  );
  const kind = win.tabs[0]?.kind;
  const rootRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [rename, setRename] = useState<{ id: string; title: string } | null>(null);
  useEffect(() => {
    const root = rootRef.current;
    const el = tabsRef.current;
    if (!root || !el || !win.tabs.length) return;
    const check = () => {
      // Compare the full tab content with the space available when the
      // scroll arrows are hidden; measuring against the narrowed tablist while
      // arrows are visible would keep a single fitting tab stuck in overflow.
      const children = [...root.children].filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && getComputedStyle(child).display !== "none",
      );
      const fixed = children.filter(
        (child) => child !== el && !child.classList.contains("res321-window-tab-scroll"),
      );
      const fixedWidth = fixed.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0);
      const gap =
        Number.parseFloat(getComputedStyle(root).columnGap) ||
        Number.parseFloat(getComputedStyle(root).gap) ||
        0;
      const available = root.clientWidth - fixedWidth - gap * fixed.length;
      setOverflow(el.scrollWidth > available + 1);
    };
    const observer = new ResizeObserver(check);
    observer.observe(root);
    check();
    el.querySelector(`[data-tab-id="${activeTabId}"]`)?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
    });
    return () => observer.disconnect();
  }, [win.tabs, activeTabId]);

  return (
    <div ref={rootRef} className="res321-window-tabs" data-kind={kind}>
      <ErrorMessage
        appearance="v321"
        message={terminalError}
        onDismiss={() => setTerminalError("")}
      />
      {overflow ? (
        <button
          type="button"
          aria-label="向左滚动 Tab"
          className="res321-window-tab-scroll"
          onClick={() => tabsRef.current?.scrollBy({ left: -180, behavior: "smooth" })}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
      ) : null}
      <div
        ref={tabsRef}
        role="tablist"
        aria-label="窗口 Tab"
        onKeyDown={(event) => {
          if (!(event.target instanceof HTMLElement) || event.target.getAttribute("role") !== "tab")
            return;
          const current = visible.findIndex((tab) => tab.id === activeTabId);
          const index =
            event.key === "ArrowRight"
              ? (current + 1) % visible.length
              : event.key === "ArrowLeft"
                ? (current - 1 + visible.length) % visible.length
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? visible.length - 1
                    : -1;
          const next = visible[index];
          if (!next) return;
          event.preventDefault();
          setActiveTab(win.id, next.id);
          tabsRef.current?.querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)?.focus();
        }}
        className="window-tabs-scroll res321-window-tablist"
        onWheel={(event) => {
          if (tabsRef.current && Math.abs(event.deltaY) > Math.abs(event.deltaX))
            tabsRef.current.scrollLeft += event.deltaY;
        }}
      >
        {visible.map((tab) => {
          const active = tab.id === activeTabId;
          const project = data.projects.find((item) => item.id === tab.projectId) ?? null;

          const label = projectLabel(tab.projectId, tab.originType, project?.name);
          return (
            <div key={tab.id} className="res321-window-tab-wrap">
              <div
                className={cn(
                  "res321-window-tab group",
                  active && "is-active",
                  tab.preview && "is-preview",
                )}
              >
                {rename?.id === tab.id ? (
                  <form
                    onSubmit={async (event) => {
                      event.preventDefault();
                      try {
                        await terminalAction(tab.resourceId, "rename", { title: rename.title });
                        setRename(null);
                      } catch {
                        setTerminalError("改名失败，请重试。");
                      }
                    }}
                  >
                    <Input
                      appearance="v321"
                      variant="bare"
                      ref={(node) => node?.focus()}
                      aria-label="终端名称"
                      maxLength={80}
                      value={rename.title}
                      onChange={(event) => setRename({ ...rename, title: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setRename(null);
                      }}
                      className="h-7 w-32 rounded-ds-control border border-ds-focus bg-ds-content px-1.5 font-ds text-[12px] leading-[18px] text-ds-ink outline-none max-[899px]:h-9 max-[899px]:w-40 max-[899px]:text-[16px]"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    data-tab-id={tab.id}
                    role="tab"
                    aria-selected={active}
                    onDoubleClick={() => {
                      if (tab.preview) useWindowStore.getState().keepFileTab(tab.id);
                      if (tab.kind === "terminal" && tab.resourceId.startsWith("term_"))
                        setRename({ id: tab.id, title: tab.title });
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "F2" &&
                        tab.kind === "terminal" &&
                        tab.resourceId.startsWith("term_")
                      ) {
                        event.preventDefault();
                        setRename({ id: tab.id, title: tab.title });
                      }
                    }}
                    onClick={() => setActiveTab(win.id, tab.id)}
                    title={`${label} · ${tab.file?.path ?? tab.title}${tab.kind === "terminal" ? " · 双击或 F2 改名" : tab.preview ? " · 预览，双击保留" : ""}`}
                    className="res321-window-tab-main"
                  >
                    <TabIcon kind={tab.kind} path={tab.file?.path ?? tab.title} />
                    {drafts[tab.resourceId] ? (
                      <span className="res321-window-tab-dirty" aria-hidden="true">
                        ●
                      </span>
                    ) : null}
                    <span className={cn("res321-window-tab-title", tab.preview && "is-preview")}>
                      {tab.title}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`关闭 ${tab.title}`}
                  disabled={!!closing || (saving[tab.resourceId] ?? false)}
                  onClick={async (event) => {
                    event.stopPropagation();
                    if (
                      !USE_MOCKS &&
                      tab.kind === "terminal" &&
                      tab.resourceId !== "terminal:empty"
                    ) {
                      setClosing(tab.id);
                      setTerminalError("");
                      try {
                        const row = await readTerminal(tab.resourceId);
                        const result = ended(row.status)
                          ? row
                          : await terminalAction(tab.resourceId, "terminate", { confirmed: true });
                        if (!stopConfirmed(result)) throw new Error("Termination unconfirmed");
                        closeTab(win.id, tab.id);
                      } catch {
                        setTerminalError("终止未确认，已保留 Tab；请核对状态后重试。");
                      } finally {
                        setClosing(null);
                      }
                      return;
                    }
                    if (tab.file && drafts[tab.resourceId])
                      useFileDraftStore.setState({
                        closeRequest: { windowId: win.id, tabId: tab.id },
                      });
                    else closeTab(win.id, tab.id);
                  }}
                  className="window-no-drag res321-window-tab-close"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {overflow ? (
        <button
          type="button"
          aria-label="向右滚动 Tab"
          className="res321-window-tab-scroll"
          onClick={() => tabsRef.current?.scrollBy({ left: 180, behavior: "smooth" })}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      ) : null}
      {kind === "terminal" ? (
        <>
          <div id={`terminal-controls-${activeTabId}`} className="res321-terminal-controls" />
          <CreateTerminalButton
            label="新建终端 Tab"
            className="res321-window-tab-add"
            scope={
              win.tabs[0]?.projectId
                ? { projectId: win.tabs[0].projectId }
                : win.tabs[0]?.originType === "session" && win.tabs[0].sourceSessionId
                  ? { sessionId: win.tabs[0].sourceSessionId }
                  : { workspace: "default" }
            }
          >
            <Plus size={16} aria-hidden="true" />
          </CreateTerminalButton>
        </>
      ) : null}
    </div>
  );
}
