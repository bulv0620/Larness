import type {
  MessageItem,
  PlanItem,
  TimelineItem,
  ToolItem,
  TurnBudgetCause,
  TurnFileResult,
} from "@larness/shared";
import { cn } from "@larness/ui";
import { ArrowDown, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FileResultCard } from "@/features/files/FileResultCard";
import { PreviewResultCard } from "@/features/services/PreviewResultCard";
import { TerminalResultCard } from "@/features/terminals/TerminalResultCard";
import { pendingApprovals } from "@/lib/pendingApprovals";
import { pendingInputRequests } from "@/lib/pendingInputRequests";
import { useNavigationStore } from "@/stores/navigationStore";
import {
  selectActiveTurnId,
  selectIsStreaming,
  selectTurnStartedAt,
  useTimelineStore,
} from "@/stores/timelineStore";
import { MessageNavigator } from "./MessageNavigator";
import { navigatorTurns } from "./navigatorModel";
import { PendingApproval } from "./PendingApproval";
import { PendingQuestion } from "./PendingQuestion";
import { MessageBubble, TimelineItemView } from "./TimelineItemView";

/**
 * A settled turn hands off its key files, not its whole diff: a wide refactor
 * would otherwise bury the answer under a wall of identical cards. The rest
 * stay one click away instead of being dropped.
 */
const RESULT_FILE_LIMIT = 3;

interface TurnGroup {
  id: string;
  items: TimelineItem[];
  /** Every turn merged into this group, in arrival order. */
  turnIds: string[];
  /**
   * Every slice's user message in arrival order, including the checkpoints the
   * UI never renders: they still carry the slice's outcome and file results.
   */
  users: MessageItem[];
}
function isUserMessage(item: TimelineItem): item is MessageItem {
  return item.kind === "message" && item.role === "user";
}

function isContinuationTurn(item: TimelineItem): item is MessageItem {
  return (
    item.kind === "message" && item.role === "user" && item.text.startsWith("Work state checkpoint")
  );
}

function groupTurns(items: TimelineItem[]): TurnGroup[] {
  const groups: TurnGroup[] = [];
  const byId = new Map<string, TurnGroup>();
  let current: TurnGroup | undefined;
  for (const item of items) {
    const isUser = item.kind === "message" && item.role === "user";
    // An automatically continued turn belongs to the task it continues, so it
    // reads as one flow instead of a new turn.
    if (isContinuationTurn(item) && item.turnId !== undefined && current !== undefined) {
      byId.set(item.turnId, current);
      current.turnIds.push(item.turnId);
      current.users.push(item);
      continue;
    }
    const id = item.turnId ?? (isUser ? item.id : (current?.id ?? item.id));
    const existing = byId.get(id);
    if (existing) {
      existing.items.push(item);
      if (item.turnId !== undefined && !existing.turnIds.includes(item.turnId)) {
        existing.turnIds.push(item.turnId);
      }
      if (isUser) {
        current = existing;
        existing.users.push(item);
      }
    } else {
      const group: TurnGroup = {
        id,
        items: [item],
        turnIds: item.turnId === undefined ? [] : [item.turnId],
        users: isUser ? [item] : [],
      };
      groups.push(group);
      byId.set(id, group);
      current = group;
    }
  }
  return groups;
}

/**
 * A continued chain keeps the first slice's id, so resolving the live group by
 * that id alone loses the running continuation and freezes the whole task into
 * a finished-looking state.
 */
function activeGroupOf(groups: TurnGroup[], activeTurnId: string | null): TurnGroup | undefined {
  if (activeTurnId === null) return groups.at(-1);
  return groups.find((group) => group.turnIds.includes(activeTurnId));
}

/**
 * A continuation answers the stop that came before it, so only the latest
 * slice still speaks for the task: an earlier slice's notice would read as a
 * second, stale failure under the one that actually ended the current work.
 * Client-level errors (send / resume / replay failures) have no slice and stay
 * visible. Every notice carries its own retry, so an interruption needs no
 * separate resume entry.
 */
function visibleErrors(group: TurnGroup, stateUser: MessageItem | undefined): TimelineItem[] {
  // Partial replays can leave a group without its user message; there is no
  // slice to own the notices, so keep them rather than hiding diagnostics.
  if (stateUser === undefined) return group.items.filter((item) => item.kind === "error");
  return group.items.filter((item) => {
    if (item.kind !== "error") return false;
    return item.turnId === undefined || item.turnId === stateUser.turnId;
  });
}

/**
 * Retry replays the input that produced the failed slice. A continued slice
 * retries its checkpoint, not the prompt the whole chain started from, so the
 * facts already verified are not thrown away. Client-level errors belong to the
 * newest slice; without one there is nothing to resend, hence no retry entry.
 */
function retryInput(
  group: TurnGroup,
  item: TimelineItem,
  stateUser: MessageItem | undefined,
): string | undefined {
  const slice =
    item.turnId === undefined
      ? stateUser
      : group.users.find((candidate) => candidate.turnId === item.turnId);
  return slice?.text;
}

/**
 * The cause separates a continuable stop (`tokens` / `context`) from a stall
 * guard, so the label names the limit that actually fired instead of a generic
 * "budget". Older turns carry no cause and keep the old wording.
 */
function budgetStopLabel(cause: TurnBudgetCause | undefined): string {
  switch (cause) {
    case "tokens":
      return "已达花费上限";
    case "context":
      return "上下文已满";
    case "duration":
      return "执行超时中止";
    case "steps":
      return "步数已达上限";
    case "tool_calls":
      return "工具调用已达上限";
    default:
      return "预算停止";
  }
}

function useElapsedSeconds(active: boolean): number | null {
  const startedAt = useTimelineStore(selectTurnStartedAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [active]);

  if (!active || startedAt === null) return null;
  return Math.max(0, Math.floor((now - startedAt) / 1_000));
}

function ProcessSparkle() {
  return (
    <span aria-hidden="true" className="process-sparkle" data-active="true">
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          className="process-sparkle-main"
          d="M7.6 2.2c.5 4.2 1.9 5.6 6.1 6.1-4.2.5-5.6 1.9-6.1 6.1-.5-4.2-1.9-5.6-6.1-6.1 4.2-.5 5.6-1.9 6.1-6.1Z"
          fill="currentColor"
        />
        <path
          className="process-sparkle-small"
          d="M15.4 11.2c.3 2.3 1 3 3.3 3.3-2.3.3-3 1-3.3 3.3-.3-2.3-1-3-3.3-3.3 2.3-.3 3-1 3.3-3.3Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}

function runningToolLabel(tool: ToolItem): string {
  switch (tool.name) {
    case "run_command":
    case "run_shell":
      return "命令";
    case "read_file":
    case "list_files":
    case "search_code":
      return "读取";
    case "write_file":
    case "apply_patch":
      return "修改文件";
    case "start_process":
    case "list_processes":
    case "read_process_output":
    case "stop_process":
      return "后台进程";
    case "list_service_ops":
    case "read_service_ops_logs":
    case "control_service_ops":
      return "服务运维";
    default:
      return "";
  }
}

function TurnView({
  group,
  active,
  retryBlockedReason,
}: {
  group: TurnGroup;
  active: boolean;
  retryBlockedReason: string | null;
}) {
  const send = useTimelineStore((state) => state.send);
  const items = group.items;
  const user = items.find(isUserMessage);
  // The chain reports the latest slice: the first one usually settled on a
  // budget while the last one is still working, so reading the first would
  // label a running task as finished and re-show its results mid-flight.
  const stateUser = group.users.at(-1) ?? user;
  const turnActive = active && stateUser?.turnOutcome === undefined;
  const [expanded, setExpanded] = useState(false);
  const [allResults, setAllResults] = useState(false);
  const tools = items.filter(
    (item): item is ToolItem => item.kind === "tool" && item.name !== "update_plan",
  );
  let lastOperation = -1;
  let lastAssistant = -1;
  items.forEach((item, index) => {
    if (item.kind === "tool") lastOperation = index;
    if (item.kind === "message" && item.role === "assistant") lastAssistant = index;
  });
  // A completed turn always ends with its last assistant message. Live event
  // delivery can interleave a tool completion after the final message; do not
  // hide the answer in that case. While the turn is active nothing counts as
  // final yet: process text stays in commentary style and only upgrades to the
  // answer style once the turn settles, so mid-turn bubbles never flicker.
  const answer =
    lastAssistant >= 0 &&
    !turnActive &&
    stateUser?.terminalReason !== "continued" &&
    (lastAssistant > lastOperation || stateUser?.turnOutcome === "completed")
      ? items[lastAssistant]
      : undefined;
  const latestCommentary =
    active && !answer
      ? [...items].reverse().find((item) => item.kind === "message" && item.role === "assistant")
      : undefined;
  // Each slice publishes its own plan id; a merged chain shows only the latest.
  const plan = items.filter((item): item is PlanItem => item.kind === "plan").at(-1);
  const questions = items.filter(
    (item): item is Extract<TimelineItem, { kind: "question" }> => item.kind === "question",
  );
  const process = items.filter(
    (item) =>
      item !== user &&
      item !== answer &&
      item !== latestCommentary &&
      ((item.kind === "message" && item.role === "assistant") ||
        (item.kind === "tool" && item.name !== "update_plan")),
  );
  const interrupted = stateUser?.turnOutcome === "interrupted";
  const stopped = stateUser?.turnOutcome === "cancelled";
  // A manual stop takes the failure treatment instead of a neutral "Stopped".
  const failed = stateUser?.turnOutcome === "failed" || stateUser?.turnOutcome === "cancelled";
  const continuing = stateUser?.terminalReason === "continued";
  // A turn can end "completed" yet still be incomplete: budget stop or truncated output.
  const budgetStopped = stateUser?.terminalReason === "budget";
  const truncated = stateUser?.terminalReason === "output_truncated";
  // A chain's wall clock is the sum of its slices; each settled slice reports one.
  const duration = group.users.reduce<number | undefined>(
    (total, slice) => (slice.durationMs !== undefined ? (total ?? 0) + slice.durationMs : total),
    undefined,
  );
  const elapsed = useElapsedSeconds(turnActive);
  const waiting = turnActive && pendingApprovals(items).length > 0;
  const waitingInput = turnActive && pendingInputRequests(items).length > 0;
  const waitingLabel = waiting ? "等待你批准" : waitingInput ? "等待你回答" : null;
  const reconnecting = useTimelineStore((state) => state.connection !== "connected");
  const runningTool = [...items]
    .reverse()
    .find(
      (item): item is ToolItem =>
        item.kind === "tool" && item.name !== "update_plan" && item.status === "running",
    );
  const streamingReply =
    turnActive &&
    items.some((item) => item.kind === "message" && item.role === "assistant" && item.streaming);
  const streamingReasoning =
    turnActive && items.some((item) => item.kind === "reasoning" && item.streaming);
  let status: string;
  if (turnActive) {
    status = waitingInput
      ? "等待回答"
      : waiting
        ? "等待批准"
        : runningTool
          ? "执行中"
          : streamingReply
            ? "生成中"
            : streamingReasoning
              ? "思考中"
              : "启动中";
  } else {
    status = continuing
      ? "继续执行"
      : interrupted
        ? "已中断"
        : stopped
          ? "已停止"
          : failed
            ? "执行失败"
            : "已完成";
  }
  const autoContinued = Math.max(0, group.users.length - 1);
  const elapsedLabel =
    turnActive && elapsed !== null
      ? `${elapsed}s`
      : !turnActive && duration !== undefined
        ? `${Math.round(duration / 1000)}s`
        : "";
  // The clock belongs to the activity on the left, so it keeps its place next to
  // the status. Only the step count is pinned to the right edge, where a growing
  // activity label cannot truncate it.
  const stepCount = tools.length;
  const stepLabel = stepCount > 0 ? `${stepCount} 步` : "";
  const secondary = [
    elapsedLabel,
    runningTool ? runningToolLabel(runningTool) : "",
    autoContinued > 0 ? `已自动继续 ${autoContinued} 次` : "",
    !turnActive && budgetStopped ? budgetStopLabel(stateUser?.budgetCause) : "",
    !turnActive && truncated ? "输出被截断" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const summary = ["执行过程", status, secondary, stepLabel].filter(Boolean).join(" · ");
  // Failures stay inside the collapsible record in every terminal state: the
  // answer, stop notice or outcome already explains the stop, and the record
  // keeps each failed attempt one click away instead of repeating them outside.
  const visibleProcess = expanded ? process : [];
  const targets = new Map<string, NonNullable<ToolItem["resourceTarget"]>>();
  for (const tool of tools) {
    const target = tool.resourceTarget;
    if (target)
      targets.set(
        target.kind === "file"
          ? JSON.stringify([target.scope, target.path])
          : target.kind === "preview"
            ? `preview:${target.serviceId}:${target.path}`
            : target.terminalId,
        target,
      );
  }
  const filePaths = new Set(
    [...targets.values()].filter((target) => target.kind === "file").map((target) => target.path),
  );
  // A turn settled with per-file dispositions renders from them, so temporary
  // and deleted files stay out of the results while remaining inspectable.
  // A chain accumulates them: every settled slice contributes its delivered
  // files, and a later slice wins on the same path.
  const accumulated = new Map<string, TurnFileResult>();
  let omitted = 0;
  for (const slice of group.users) {
    omitted += slice.fileResultsOmitted ?? 0;
    for (const file of slice.fileResults ?? []) accumulated.set(file.path, file);
  }
  const fileResults = accumulated.size === 0 ? undefined : [...accumulated.values()];
  const deliverablePaths = new Set(
    (fileResults ?? []).filter((file) => file.category === "deliverable").map((file) => file.path),
  );
  const resultTargets =
    fileResults === undefined
      ? [...targets.entries()]
      : [...targets.entries()].filter(
          ([, target]) => target.kind !== "file" || deliverablePaths.has(target.path),
        );
  const resultFiles = resultTargets.filter(([, target]) => target.kind === "file");
  const shownFiles = allResults ? resultFiles : resultFiles.slice(0, RESULT_FILE_LIMIT);
  const shownFileKeys = new Set(shownFiles.map(([key]) => key));
  const visibleTargets = resultTargets.filter(
    ([key, target]) => target.kind !== "file" || shownFileKeys.has(key),
  );
  const artifacts = items.filter((item) => {
    if (item.kind !== "artifact") return false;
    const titlePath = item.title.replace(/^已(?:修改|创建) /, "");
    // With per-file dispositions, file artifacts are represented by the cards.
    if (fileResults !== undefined) return titlePath === item.title;
    return !filePaths.has(titlePath);
  });
  const hasResults = visibleTargets.length > 0 || artifacts.length > 0 || omitted > 0;
  const results =
    !turnActive && hasResults ? (
      <div className="ws321-results mt-2 space-y-2">
        {visibleTargets.length > 0 ? (
          <section aria-label="本次成果" className="flex flex-wrap gap-2">
            {visibleTargets.map(([key, target]) =>
              target.kind === "file" ? (
                <FileResultCard key={key} target={target} />
              ) : target.kind === "preview" ? (
                <PreviewResultCard key={key} target={target} />
              ) : (
                <TerminalResultCard key={key} target={target} />
              ),
            )}
            {resultFiles.length > RESULT_FILE_LIMIT ? (
              <button
                type="button"
                aria-label={allResults ? "收起文件" : "展开全部文件"}
                aria-expanded={allResults}
                onClick={() => setAllResults((value) => !value)}
                className="ws321-inline-action px-1 py-1"
              >
                {allResults ? "收起" : "展开全部"}
              </button>
            ) : null}
          </section>
        ) : null}
        {artifacts.map((item) => (
          <TimelineItemView key={item.id} item={item} />
        ))}
        {omitted > 0 ? (
          <p className="text-[12px] text-ds-ink-2">{`另有 ${omitted} 个文件未列出`}</p>
        ) : null}
      </div>
    ) : null;
  return (
    <section aria-label="对话轮次" data-turn-anchor={group.id} className="min-w-0">
      {user ? <TimelineItemView item={user} /> : null}
      {questions.map((item) => (
        <TimelineItemView key={item.id} item={item} />
      ))}
      {plan ? (
        <TimelineItemView
          key={plan.id}
          item={plan}
          turnActive={turnActive}
          turnOutcome={stateUser?.turnOutcome}
          waitingLabel={waitingLabel}
          reconnecting={reconnecting}
        />
      ) : null}
      <div className="space-y-2">
        {process.length > 0 ||
        tools.length > 0 ||
        streamingReasoning ||
        waiting ||
        (turnActive && !answer) ? (
          <div className="ws321-process text-[13px] text-ds-ink-2">
            <button
              type="button"
              aria-label={summary}
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
              className="process-status-row ws321-process-row flex w-full items-center gap-2 px-0.5 py-1.5 text-left"
            >
              {turnActive ? <ProcessSparkle /> : null}
              <span
                className={cn(
                  "ws321-process-status shrink-0 font-medium text-ds-ink-2",
                  turnActive && "process-status-shimmer",
                )}
              >
                {status}
              </span>
              {secondary === "" ? null : (
                <span className="ws321-process-secondary relative top-[0.5px] min-w-0 truncate text-[12px] text-ds-ink-2">
                  {secondary}
                </span>
              )}
              <span className="flex-1" />
              <span className="flex shrink-0 items-center gap-1.5">
                {stepLabel === "" ? null : (
                  <span
                    data-testid="process-metrics"
                    className="text-[12px] text-ds-ink-2 tabular-nums"
                  >
                    {stepLabel}
                  </span>
                )}
                {stepLabel === "" ? null : (
                  <span aria-hidden="true" className="h-3 w-px bg-ds-divider" />
                )}
                <ChevronRight
                  size={13}
                  className={cn("shrink-0 transition-transform", expanded && "rotate-90")}
                />
              </span>
            </button>
            {visibleProcess.length > 0 ? (
              <section
                aria-label="执行过程详情"
                className="ws321-process-detail ml-2 mt-1 max-h-[min(50dvh,420px)] space-y-1 overflow-y-auto overscroll-contain border-l border-ds-divider pl-3"
              >
                {visibleProcess.map((item) => (
                  <TimelineItemView key={item.id} item={item} turnActive={turnActive} commentary />
                ))}
              </section>
            ) : null}
          </div>
        ) : null}
        {latestCommentary ? <TimelineItemView item={latestCommentary} commentary /> : null}
        {answer?.kind === "message" ? (
          <MessageBubble item={answer} finalAnswer>
            {results}
          </MessageBubble>
        ) : (
          results
        )}
        {visibleErrors(group, stateUser).map((item) => {
          const input = retryInput(group, item, stateUser);
          return (
            <TimelineItemView
              key={item.id}
              item={item}
              turnOutcome={stateUser?.turnOutcome}
              onRetry={
                input === undefined
                  ? undefined
                  : () => {
                      if (retryBlockedReason === null) void send(input);
                    }
              }
              retryDisabledReason={retryBlockedReason}
            />
          );
        })}
      </div>
    </section>
  );
}

export function Timeline({ sendBlockedReason = null }: { sendBlockedReason?: string | null } = {}) {
  const items = useTimelineStore((state) => state.items);
  const loading = useTimelineStore((state) => state.loading);
  const loadError = useTimelineStore((state) => state.loadError);
  const load = useTimelineStore((state) => state.load);
  const isStreaming = useTimelineStore(selectIsStreaming);
  const contextNotice = useTimelineStore((state) => state.contextNotice);
  const activeTurnId = useTimelineStore(selectActiveTurnId);
  const scrollToLatestNonce = useTimelineStore((state) => state.scrollToLatestNonce);
  const sessionId = useNavigationStore((state) => state.sessionId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const pendingKey = `${pendingApprovals(items)
    .map((item) => item.id)
    .join(",")}|${pendingInputRequests(items)
    .map((item) => item.id)
    .join(",")}`;
  const follow = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    if (pinnedRef.current) element.scrollTop = element.scrollHeight;
    else setShowJump(element.scrollHeight - element.scrollTop - element.clientHeight > 140);
  }, []);
  // Jumping to an older turn is a deliberate leave from the latest output; a
  // streaming reply must not drag the reader back to the bottom.
  const unpin = useCallback(() => {
    pinnedRef.current = false;
    setShowJump(true);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: changing session resets reading position
  useLayoutEffect(() => {
    pinnedRef.current = true;
    setShowJump(false);
  }, [sessionId]);
  const contentSignature = items
    .map((item) => (item.kind === "reasoning" ? "" : JSON.stringify(item)))
    .join("|");
  // biome-ignore lint/correctness/useExhaustiveDependencies: non-reasoning content is the scroll trigger
  useLayoutEffect(follow, [contentSignature, loading]);
  // A pending decision becomes the primary action even when the reader had
  // scrolled up; reveal it inside the thread below the mobile top bar.
  const previousPendingKeyRef = useRef(pendingKey);
  // biome-ignore lint/correctness/useExhaustiveDependencies: switching sessions also reveals a pending decision
  useLayoutEffect(() => {
    const previous = previousPendingKeyRef.current;
    previousPendingKeyRef.current = pendingKey;
    if (pendingKey === "|") {
      if (previous !== "|") pinnedRef.current = true;
      return;
    }
    const scroller = scrollRef.current;
    const zone = pendingRef.current;
    if (scroller === null || zone === null) return;
    const scrollerRect = scroller.getBoundingClientRect();
    const topbar = scroller.closest(".ws321-conv")?.querySelector<HTMLElement>(".ws321-mtopbar");
    const overlayBottom =
      topbar !== null && topbar !== undefined && topbar.getClientRects().length > 0
        ? topbar.getBoundingClientRect().bottom
        : scrollerRect.top;
    const topInset = Math.max(scrollerRect.top, overlayBottom) + 8;
    const zoneRect = zone.getBoundingClientRect();
    const delta = zoneRect.top - topInset;
    if (Math.abs(delta) > 1) scroller.scrollTop += delta;
    pinnedRef.current = false;
    setShowJump(false);
  }, [pendingKey, sessionId]);
  // Sending from a scrolled position re-attaches the transcript to the latest output.
  useLayoutEffect(() => {
    if (scrollToLatestNonce === 0) return;
    pinnedRef.current = true;
    setShowJump(false);
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [scrollToLatestNonce]);
  useEffect(() => {
    const scroll = scrollRef.current;
    const content = contentRef.current;
    if (!scroll || !content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(follow);
    observer.observe(scroll);
    observer.observe(content);
    return () => observer.disconnect();
  }, [follow]);
  const groups = useMemo(() => groupTurns(items), [items]);
  const activeGroup = isStreaming ? activeGroupOf(groups, activeTurnId) : undefined;
  const messageTurns = useMemo(() => (loading ? [] : navigatorTurns(groups)), [groups, loading]);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        role="log"
        aria-label="会话时间线"
        onClickCapture={(event) => {
          if (event.target instanceof Element && event.target.closest("button[aria-expanded]"))
            pinnedRef.current = false;
        }}
        onScroll={(event) => {
          const el = event.currentTarget;
          const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
          pinnedRef.current = distance < 70;
          setShowJump(distance > 140);
        }}
        className="ws321-timeline-scroll min-h-0 flex-1 overflow-y-auto"
      >
        <div ref={contentRef} className="ws321-thread mx-auto w-full max-w-[820px]">
          {contextNotice ? (
            <p role="status" className="ws321-context-notice">
              上下文已压缩{contextNotice.degraded ? "（降级：超出部分已截断）" : ""}
            </p>
          ) : null}
          {loadError !== null ? (
            <section
              role="alert"
              data-testid="session-load-error"
              className="mx-auto my-8 flex w-full max-w-md flex-col items-center gap-3 rounded-[18px] border border-ds-divider bg-ds-content p-6 text-center"
            >
              <p className="text-[14px] leading-6 text-ds-ink">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  if (sessionId) void load(sessionId);
                }}
                className="min-h-11 rounded-[12px] bg-ds-action px-4 text-[13px] font-medium text-ds-action-ink transition-colors hover:bg-ds-action-hover ds-focus-ring"
              >
                重试加载
              </button>
            </section>
          ) : loading ? (
            <div role="status" className="py-8 text-[13px] text-ds-ink-2">
              正在加载对话…
            </div>
          ) : (
            groups.map((group) => (
              <TurnView
                key={`${sessionId}:${group.id}`}
                group={group}
                active={activeGroup === group}
                retryBlockedReason={sendBlockedReason}
              />
            ))
          )}
          <div
            ref={pendingRef}
            data-testid="pending-zone"
            tabIndex={-1}
            className="ws321-pending-zone"
          >
            <PendingApproval />
            <PendingQuestion />
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="conversation-scroll-edge conversation-scroll-edge-top" />
      <div
        aria-hidden="true"
        className="conversation-scroll-edge conversation-scroll-edge-bottom"
      />
      <MessageNavigator
        turns={messageTurns}
        scrollRef={scrollRef}
        contentRef={contentRef}
        onJump={unpin}
      />
      {showJump ? (
        <button
          type="button"
          aria-label="回到最新消息"
          onClick={() => {
            pinnedRef.current = true;
            follow();
            setShowJump(false);
          }}
          className="ws321-jump-latest"
        >
          <ArrowDown size={15} aria-hidden="true" />
          <span>回到最新</span>
        </button>
      ) : null}
    </div>
  );
}
