import {
  TerminalInputAckSchema as Ack,
  TerminalErrorSchema as Failure,
  TerminalSubscribeAckSchema as Subscription,
  TerminalEventSchema,
  TerminalOutputEventSchema,
} from "@larness/shared";
import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorMessage,
} from "@larness/ui";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiFetch } from "@/lib/api";
import { queryClient } from "@/lib/queries";
import { useWindowStore } from "@/stores/windowStore";
import {
  ended,
  OutputSchema,
  readTerminal,
  terminalAction,
  terminalKey,
  terminalTitle,
} from "./api";
import { TerminalQuickKeys } from "./TerminalQuickKeys";
import { createTerminalScreen, useTerminalScreens } from "./TerminalScreens";
import "@xterm/xterm/css/xterm.css";

const labels = {
  CREATED: "正在创建",
  RUNNING: "运行中",
  STOPPING: "正在终止",
  EXITED: "已退出",
  TERMINATED: "已终止",
  INTERRUPTED: "已中断",
};

export type TerminalOwnerState =
  | "ours"
  | "agent"
  | "other-human"
  | "idle"
  | "ended"
  | "disconnected";

export interface TerminalOwnerStatus {
  state: TerminalOwnerState;
  label: string;
  readonly: boolean;
}

export function terminalOwnerStatus(input: {
  status: string | null | undefined;
  ended: boolean;
  ours: boolean;
  aiControlled: boolean;
  otherHumanControlled: boolean;
  queryError: boolean;
  disconnected: boolean;
}): TerminalOwnerStatus {
  if (input.ended) {
    const label =
      input.status === "TERMINATED"
        ? "终端已终止"
        : input.status === "INTERRUPTED"
          ? "终端已中断"
          : "终端已退出";
    return { state: "ended", label, readonly: true };
  }
  if (input.queryError) return { state: "disconnected", label: "终端不可用", readonly: true };
  if (input.status && input.status !== "RUNNING") {
    const label =
      input.status === "CREATED"
        ? "正在创建终端"
        : input.status === "STOPPING"
          ? "正在终止终端"
          : (labels[input.status as keyof typeof labels] ?? input.status);
    return { state: "idle", label, readonly: true };
  }
  if (input.disconnected) return { state: "disconnected", label: "连接已断开", readonly: true };
  if (input.ours) return { state: "ours", label: "输入控制权：此设备", readonly: false };
  if (input.aiControlled)
    return { state: "agent", label: "仅查看 · 输入控制权：AI", readonly: true };
  if (input.otherHumanControlled)
    return { state: "other-human", label: "仅查看 · 输入控制权：其他设备", readonly: true };
  return { state: "idle", label: "输入控制权：未获取", readonly: false };
}

function isEditableControl(element: HTMLElement): boolean {
  if (element.isContentEditable) return true;
  if (element.tagName === "TEXTAREA" || element.tagName === "SELECT") return true;
  if (element.tagName === "INPUT") {
    const type = (element as HTMLInputElement).type;
    return !["button", "submit", "reset", "image"].includes(type);
  }
  const role = element.getAttribute("role");
  return (
    role === "textbox" ||
    role === "searchbox" ||
    role === "combobox" ||
    role === "checkbox" ||
    role === "radio" ||
    role === "switch" ||
    role === "slider" ||
    role === "spinbutton"
  );
}

/**
 * A late lease response must not pull focus away from a rename field, an
 * editor, another modal or a hidden workspace presentation. Plain buttons and
 * the document body still give way so a freshly created terminal focuses its
 * xterm input as before.
 */
export function shouldFocusTerminalOnLease(container: HTMLElement | null): boolean {
  if (typeof document === "undefined" || document.hidden) return false;
  if (!container?.isConnected) return false;
  if (container.closest("[hidden], [inert], [aria-hidden='true']") !== null) return false;
  const active = document.activeElement;
  if (active === null || active === document.body || active === document.documentElement) {
    return true;
  }
  if (!(active instanceof HTMLElement)) return true;
  if (container.contains(active)) return true;
  if (isEditableControl(active)) return false;
  const dialog = active.closest('[role="dialog"], [role="alertdialog"]');
  if (dialog !== null && !dialog.contains(container)) return false;
  return true;
}

export function LiveTerminalView({
  id,
  tabId,
  visible,
}: {
  id: string;
  tabId: string;
  visible: boolean;
}) {
  const screens = useTerminalScreens();
  const query = useQuery({
    queryKey: terminalKey(id),
    queryFn: () => readTerminal(id),
    enabled: visible,
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: visible ? 2000 : false,
  });
  const terminalEnded = query.data ? ended(query.data.status) : false;
  const verified = query.isFetchedAfterMount && query.isSuccess;
  const [verifiedOnce, setVerifiedOnce] = useState(false);
  useEffect(() => {
    if (verified) setVerifiedOnce(true);
  }, [verified]);
  const showTerminal = (verified || verifiedOnce) && !!query.data && !terminalEnded;
  const title = query.data ? terminalTitle(query.data) : null;
  useEffect(() => {
    if (title === null) return;
    const state = useWindowStore.getState();
    if (
      !state.windows.some((win) =>
        win.tabs.some((tab) => tab.resourceId === id && tab.title !== title),
      )
    )
      return;
    useWindowStore.setState({
      windows: state.windows.map((win) => ({
        ...win,
        tabs: win.tabs.map((tab) =>
          tab.resourceId === id && tab.title !== title ? { ...tab, title } : tab,
        ),
      })),
    });
  }, [id, title]);
  const snapshot = useRef(query.data);
  snapshot.current = query.data;
  const container = useRef<HTMLDivElement>(null);
  const screenRef = useRef<ReturnType<typeof createTerminalScreen> | null>(null);
  const control = useRef<{
    acquire: () => Promise<void>;
    takeover: () => Promise<void>;
    release: () => Promise<void>;
    sendInput: (data: string) => void;
  } | null>(null);
  const initialAcquire = useRef(false);
  const [menuHost, setMenuHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setMenuHost(document.getElementById(`terminal-controls-${tabId}`));
  }, [tabId]);
  const [inputReady, setInputReady] = useState(false);
  const [connection, setConnection] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [gap, setGap] = useState(false);
  const [log, setLog] = useState("");
  const [replaying, setReplaying] = useState(true);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const lease = query.data?.lease;
  const held =
    visible &&
    !!connection &&
    lease?.ownerConnectionId === connection &&
    lease.expiresAt > now &&
    query.data?.status === "RUNNING" &&
    !query.isError;

  const ours = held && inputReady;
  const aiControlled =
    lease?.ownerType === "agent" &&
    lease.expiresAt > now &&
    query.data?.status === "RUNNING" &&
    !query.isError;
  const otherHumanControlled =
    !!connection &&
    lease?.ownerType === "human" &&
    lease.expiresAt > now &&
    lease.ownerConnectionId !== connection &&
    query.data?.status === "RUNNING" &&
    !query.isError;
  const ownerStatus = terminalOwnerStatus({
    status: query.data?.status,
    ended: terminalEnded,
    ours,
    aiControlled,
    otherHumanControlled,
    queryError: query.isError,
    disconnected: error.startsWith("连接已断开"),
  });

  useLayoutEffect(() => {
    if (terminalEnded) {
      screens.get(tabId)?.terminal.dispose();
      screens.delete(tabId);
      setLog("");
      return;
    }
    const element = container.current;
    if (!showTerminal || !element) return;
    const screen = screens.get(tabId) ?? createTerminalScreen();
    screens.set(tabId, screen);
    screenRef.current = screen;
    const term = screen.terminal;
    if (term.element) element.appendChild(term.element);
    else term.open(element);
    setGap(screen.gap);
    setLog(screen.ready ? screen.log : "");
    setReplaying(!screen.ready);
    return () => {
      screenRef.current = null;
      term.element?.remove();
    };
  }, [screens, showTerminal, tabId, terminalEnded]);

  useLayoutEffect(() => {
    setConnection(null);
    setInputReady(false);
    const element = container.current;
    const screen = screenRef.current;
    if (!visible || !showTerminal || !element || !screen) return;
    const { terminal: term, fit } = screen;
    term.options.cursorBlink = true;
    initialAcquire.current = false;
    let disposed = false,
      syncing = false,
      delay = 500;
    let socket: WebSocket | undefined;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let cid: string | null = null,
      generation: number | null = null,
      sequence = 0;
    let lastGeneration: number | null = null;
    let pending: number | null = null;
    let queue: string[] = [],
      queueBytes = 0;
    setError("");
    const invalidate = () => {
      return disposed
        ? Promise.resolve()
        : queryClient.invalidateQueries({ queryKey: terminalKey(id) });
    };
    const canInput = () => {
      const row = snapshot.current;
      return (
        !!cid &&
        !!generation &&
        row?.status === "RUNNING" &&
        row.lease?.ownerConnectionId === cid &&
        row.lease.generation === generation &&
        row.lease.expiresAt > Date.now() &&
        socket?.readyState === WebSocket.OPEN
      );
    };
    const dropControl = () => {
      generation = null;
      setInputReady(false);
      pending = null;
      queue = [];
      queueBytes = 0;
      term.options.disableStdin = true;
    };
    const drain = () => {
      if (!canInput() || pending !== null || !queue.length) return;
      const data = queue.shift();
      if (data === undefined) return;
      queueBytes -= new TextEncoder().encode(data).length;
      pending = ++sequence;
      socket?.send(
        JSON.stringify({
          type: "terminal.input",
          terminalId: id,
          leaseGeneration: generation,
          inputSequence: pending,
          data,
        }),
      );
    };
    const sendInput = (data: string) => {
      if (!canInput()) return;
      const size = new TextEncoder().encode(data).length;
      if (size > 8192 || queueBytes + size > 32768) {
        setError("输入过大，请分段粘贴（单次最多 8 KiB）。");
        return;
      }
      queue.push(data);
      queueBytes += size;
      drain();
    };
    const input = term.onData((data) => {
      sendInput(data);
    });
    const finishReplay = () => {
      if (screen.ready) return;
      screen.ready = true;
      setLog(screen.log);
      setReplaying(false);
    };
    const sync = async () => {
      if (syncing || disposed) return;
      syncing = true;
      try {
        // A write already queued before detach still belongs to this screen.
        await screen.pendingWrite;
        // WS is a wakeup; HTTP is the source of ordered, bounded output pages.
        for (let page = 0; page < 8 && !disposed; page++) {
          const result = OutputSchema.parse(
            await apiFetch(
              `/api/terminals/${encodeURIComponent(id)}/output?after=${screen.cursor}&limit=100`,
            ),
          );
          if (disposed) return;
          screen.gap ||= result.resyncRequired || result.truncated;
          let cursor = screen.cursor;
          const output: string[] = [];
          for (const chunk of result.chunks) {
            if (chunk.cursor <= cursor) continue;
            if (chunk.cursor !== cursor + 1) screen.gap = true;
            output.push(chunk.data);
            cursor = chunk.cursor;
          }
          if (screen.gap) setGap(true);
          const nextCursor = Math.max(cursor, result.nextCursor);
          if (!output.length) {
            screen.cursor = nextCursor;
            finishReplay();
            break;
          }
          const text = output.join("");
          screen.pendingWrite = new Promise<void>((resolve) => {
            term.write(text, () => {
              screen.cursor = nextCursor;
              screen.log = (screen.log + text).slice(-16384);
              resolve();
            });
          });
          await screen.pendingWrite;
          if (!disposed && screen.ready) setLog(screen.log);
        }
      } catch {
        if (!disposed) {
          setError("输出读取失败，正在重试；历史可能不完整。");
          finishReplay();
        }
      } finally {
        syncing = false;
      }
    };
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const resize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (disposed || !element.clientWidth || !element.clientHeight) return;
        fit.fit();
        if (canInput())
          void terminalAction(id, "resize", {
            connectionId: cid,
            leaseGeneration: generation,
            cols: Math.max(2, Math.min(500, term.cols)),
            rows: Math.max(1, Math.min(300, term.rows)),
          }).catch(() => {
            if (!disposed) {
              dropControl();
              invalidate();
              setError("尺寸同步失败，请重新获取输入权。");
            }
          });
      }, 100);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    const connect = () => {
      if (disposed) return;
      const url = new URL("/ws", location.href);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(url);
      socket = ws;
      ws.onopen = () =>
        ws.send(
          JSON.stringify({
            type: "subscribe",
            subscriptions: [{ topic: "terminal", resourceId: id, after: 0 }],
          }),
        );
      ws.onmessage = (message) => {
        if (disposed || socket !== ws) return;
        let raw: unknown;
        try {
          raw = JSON.parse(String(message.data));
        } catch {
          dropControl();
          setError("终端响应无效，请刷新。");
          return;
        }
        const subscribed = Subscription.safeParse(raw);
        if (subscribed.success && subscribed.data.subscription.resourceId === id) {
          cid = subscribed.data.connectionId;
          delay = 500;
          // Refresh before considering automatic input: the cached lease may belong to
          // the view we just closed, whose WebSocket has already been released.
          void invalidate().then(() => {
            if (!disposed && socket === ws && ws.readyState === WebSocket.OPEN) setConnection(cid);
          });
          void sync();
          return;
        }
        const ack = Ack.safeParse(raw);
        if (ack.success && pending === ack.data.inputSequence) {
          pending = null;
          drain();
          return;
        }
        const event = TerminalEventSchema.safeParse(raw);
        if (event.success && event.data.resourceId === id) {
          if (
            event.data.payload.lease?.generation !== generation ||
            event.data.payload.lease?.ownerConnectionId !== cid ||
            event.data.payload.status !== "RUNNING"
          )
            dropControl();
          invalidate();
          void sync();
          return;
        }
        if (TerminalOutputEventSchema.safeParse(raw).success) {
          void sync();
          return;
        }
        const failure = Failure.safeParse(raw);
        if (failure.success) {
          dropControl();
          invalidate();
          setError(`终端操作被拒绝（${failure.data.code}），请重新获取输入权。`);
        }
      };
      ws.onclose = () => {
        if (disposed) return;
        cid = null;
        setConnection(null);
        dropControl();
        invalidate();
        setError("连接已断开，正在重连；不会重放输入。");
        reconnect = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 10000);
      };
    };
    const applyLease = (row: Awaited<ReturnType<typeof terminalAction>>) => {
      if (!row.lease) return;
      snapshot.current = row;
      queryClient.setQueryData(terminalKey(id), row);
      generation = row.lease.generation;
      if (lastGeneration !== generation) sequence = 0;
      lastGeneration = generation;
      setInputReady(true);
      pending = null;
      term.options.disableStdin = false;
      if (shouldFocusTerminalOnLease(container.current)) term.focus();
      resize();
      setError("");
    };
    control.current = {
      sendInput,
      acquire: async () => {
        if (!cid) throw new Error("Disconnected");
        const expected = cid;
        const row = await terminalAction(id, "lease", {
          action: "acquire",
          connectionId: expected,
        });
        if (disposed || cid !== expected || row.lease?.ownerConnectionId !== expected) return;
        applyLease(row);
      },
      takeover: async () => {
        if (!cid) throw new Error("Disconnected");
        const expected = cid;
        const row = await terminalAction(id, "takeover", { connectionId: expected });
        if (disposed || cid !== expected || row.lease?.ownerConnectionId !== expected) return;
        applyLease(row);
      },
      release: async () => {
        const current = snapshot.current?.lease;
        const old = current?.ownerConnectionId === cid ? current?.generation : generation;
        dropControl();
        if (cid && old)
          await terminalAction(id, "lease", {
            action: "release",
            connectionId: cid,
            leaseGeneration: old,
          });
      },
    };
    const renew = setInterval(() => {
      if (!canInput()) return;
      const expected = cid;
      const expectedGeneration = generation;
      void terminalAction(id, "lease", {
        action: "renew",
        connectionId: cid,
        leaseGeneration: generation,
      })
        .then((row) => {
          if (!disposed && expected === cid && expectedGeneration === generation) {
            snapshot.current = row;
            queryClient.setQueryData(terminalKey(id), row);
          }
        })
        .catch(() => {
          if (!disposed) {
            dropControl();
            invalidate();
            setError("输入租约续期失败，请重新获取输入权。");
          }
        });
    }, 10000);
    const tick = setInterval(() => {
      setNow(Date.now());
      term.options.disableStdin = !canInput();
      if (!canInput()) setInputReady(false);
      void sync();
    }, 1000);
    connect();
    return () => {
      disposed = true;
      control.current = null;
      clearTimeout(reconnect);
      clearTimeout(resizeTimer);
      clearInterval(renew);
      clearInterval(tick);
      observer.disconnect();
      input.dispose();
      socket?.close();
      term.options.disableStdin = true;
      term.options.cursorBlink = false;
      term.blur();
    };
  }, [id, showTerminal, visible]);
  useEffect(() => {
    if (
      !visible ||
      replaying ||
      !connection ||
      !query.data ||
      query.data.status !== "RUNNING" ||
      query.isError ||
      initialAcquire.current
    )
      return;
    initialAcquire.current = true;
    // Only the initial open may request control automatically. Never reclaim a released lease.
    if (
      query.data.mode !== "shell" ||
      (query.data.lease && query.data.lease.expiresAt > Date.now())
    )
      return;
    let cancelled = false;
    setBusy(true);
    void control.current
      ?.acquire()
      .catch(() => {
        if (!cancelled) void queryClient.invalidateQueries({ queryKey: terminalKey(id) });
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
      setBusy(false);
    };
  }, [connection, id, query.data, query.isError, replaying, visible]);
  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    setActionError("");
    try {
      await action();
    } catch {
      setActionError("终端操作失败，请刷新状态后重试。");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      data-testid="live-terminal"
      data-terminal-id={id}
      data-input-state={ours ? "active" : aiControlled ? "agent" : "inactive"}
      className="res321-terminal-view"
    >
      {menuHost
        ? createPortal(
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="终端操作"
                  title="终端操作"
                  className="res321-term-menu-trigger"
                >
                  <MoreHorizontal size={16} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                appearance="v321"
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  if (ours)
                    container.current
                      ?.querySelector<HTMLTextAreaElement>(".xterm-helper-textarea")
                      ?.focus();
                }}
              >
                <DropdownMenuItem
                  aria-label={held ? "释放输入权" : aiControlled ? "接管控制" : "获取输入权"}
                  disabled={
                    busy ||
                    replaying ||
                    !connection ||
                    !query.data ||
                    query.isError ||
                    query.data.status !== "RUNNING" ||
                    (!held && !aiControlled && !!lease && lease.expiresAt > now)
                  }
                  onSelect={() =>
                    void act(async () => {
                      if (held) await control.current?.release();
                      else if (aiControlled) await control.current?.takeover();
                      else await control.current?.acquire();
                    })
                  }
                >
                  {held ? "交给 AI" : aiControlled ? "接管控制" : "输入终端"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>,
            menuHost,
          )
        : null}
      {query.data && query.data.status !== "RUNNING" ? (
        <p role="status" className="res321-term-banner is-idle">
          {labels[query.data.status]}
        </p>
      ) : null}
      {query.data?.reasonCode ? (
        <p className="res321-term-meta">状态原因：{query.data.reasonCode}</p>
      ) : null}
      {query.data?.exitCode !== null && query.data?.exitCode !== undefined ? (
        <p className="res321-term-meta">退出码 {query.data.exitCode}</p>
      ) : null}
      {!terminalEnded && gap ? (
        <p role="status" className="res321-term-banner is-warn">
          部分历史输出已过期或缺失，当前回放不完整。
        </p>
      ) : null}
      {query.isError || (!terminalEnded && error) ? (
        <p role="alert" className="res321-term-banner is-danger">
          {(!terminalEnded && error) || "终端不可用，请刷新核对；不会自动重建。"}
        </p>
      ) : null}
      <ErrorMessage
        appearance="v321"
        message={!terminalEnded && visible ? actionError : null}
        onDismiss={() => setActionError("")}
      />
      {showTerminal ? (
        <>
          {replaying ? (
            <p role="status" className="res321-term-replaying">
              正在恢复终端输出…
            </p>
          ) : null}
          <div
            ref={container}
            role="application"
            aria-label="交互终端"
            className={cn("res321-term-screen", replaying && "invisible")}
            onPointerDown={() => {
              if (
                !held &&
                !aiControlled &&
                connection &&
                !busy &&
                (!lease || lease.expiresAt <= Date.now()) &&
                query.data?.status === "RUNNING"
              )
                void act(async () => {
                  await control.current?.acquire();
                });
            }}
          />
          <pre role="log" aria-label="终端输出" aria-live="off" className="sr-only">
            {log}
          </pre>
          <TerminalQuickKeys
            inputDisabled={!ours || busy || replaying}
            copyDisabled={replaying}
            onSend={(data) => {
              if (!ours) return;
              control.current?.sendInput(data);
              container.current
                ?.querySelector<HTMLTextAreaElement>(".xterm-helper-textarea")
                ?.focus();
            }}
            onCopy={() => {
              const selection = screenRef.current?.terminal.getSelection() ?? "";
              if (!selection) {
                setActionError("没有选中的终端文本。");
                return;
              }
              void navigator.clipboard
                .writeText(selection)
                .then(() => setActionError(""))
                .catch(() => setActionError("复制失败，请检查剪贴板权限。"));
            }}
            onPaste={() => {
              if (!ours) return;
              void navigator.clipboard
                .readText()
                .then((text) => {
                  if (text) control.current?.sendInput(text);
                })
                .catch(() => setActionError("粘贴失败，请检查剪贴板权限。"));
            }}
          />
          <div
            className={cn("res321-term-footer", ownerStatus.readonly && "is-readonly")}
            data-owner-state={ownerStatus.state}
          >
            <p
              className={cn("res321-term-owner", ownerStatus.readonly && "is-readonly")}
              data-testid="terminal-owner"
            >
              {ownerStatus.label}
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}
