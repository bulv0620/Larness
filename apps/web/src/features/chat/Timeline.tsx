import type {
  MessageItem,
  PlanItem,
  TimelineItem,
  ToolItem,
  TurnBudgetCause,
  TurnFileResult,
} from "@larness/shared";
import {
  ArrowDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  LoaderCircle,
} from "lucide-react";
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

function formatDurationMs(durationMs: number): string {
  const safe = Math.max(0, durationMs);
  if (safe < 1_000) return `${Math.round(safe)} ms`;
  return `${Math.round(safe / 1_000)} 秒`;
}

type StatusIconKind = "check" | "alert" | "clock" | "loader";

function ProcessStatusIcon({ kind }: { kind: StatusIconKind }) {
  switch (kind) {
    case "check":
      return <CircleCheck size={16} aria-hidden="true" />;
    case "alert":
      return <CircleAlert size={16} aria-hidden="true" />;
    case "loader":
      return (
        <LoaderCircle
          size={16}
          aria-hidden="true"
          className="animate-spin motion-reduce:animate-none"
        />
      );
    default:
      return <Clock3 size={16} aria-hidden="true" />;
  }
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
  // Only this turn group's pending decisions count; never borrow another turn's
  // approval or question just to avoid an unknown state.
  const waitingApproval = pendingApprovals(items).length > 0;
  const waitingInput = !waitingApproval && pendingInputRequests(items).length > 0;
  const waitingLabel = waitingApproval ? "等待你批准" : waitingInput ? "等待你回答" : null;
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
  const outcome = stateUser?.turnOutcome;
  const hasOutcome = outcome !== undefined;
  const totalCalls = tools.length;
  const unresolvedFailed = tools.filter(
    (tool) => tool.status === "error" && tool.retried !== true,
  ).length;
  const retriedCount = tools.filter(
    (tool) => tool.status === "error" && tool.retried === true,
  ).length;
  const autoContinued = Math.max(0, group.users.length - 1);
  const callsMetric = totalCalls > 0 ? `${totalCalls} 次调用` : "";
  const durationMetric = duration !== undefined ? formatDurationMs(duration) : "";
  const autoMetric = autoContinued > 0 ? `已自动继续 ${autoContinued} 次` : "";
  const unresolvedMetric = unresolvedFailed > 0 ? `${unresolvedFailed} 次失败未解决` : "";
  const retriedMetric = retriedCount > 0 ? `${retriedCount} 次已重试成功` : "";
  const failedCallsMetric =
    unresolvedFailed > 0
      ? `${unresolvedFailed} 次调用失败`
      : totalCalls > 0
        ? `${totalCalls} 次调用`
        : "";
  const settledMetrics = (): string[] =>
    [callsMetric, durationMetric, autoMetric, unresolvedMetric, retriedMetric].filter(Boolean);

  let statusLabel: string;
  let tone: "answer" | "fail" | "plan" | "running" | "neutral";
  let statusIcon: StatusIconKind;
  const metrics: string[] = [];
  if (reconnecting && turnActive) {
    statusLabel = "状态待同步";
    tone = "neutral";
    statusIcon = "clock";
    const known = [
      waitingInput
        ? "等待回答"
        : waitingApproval
          ? "等待批准"
          : runningTool
            ? "执行中"
            : streamingReply
              ? "生成中"
              : streamingReasoning
                ? "思考中"
                : "启动中",
      runningTool ? runningToolLabel(runningTool) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    metrics.push(`最后已知：${known}`);
    if (autoMetric) metrics.push(autoMetric);
  } else if (turnActive) {
    if (waitingInput) {
      statusLabel = "等待回答";
      tone = "plan";
      statusIcon = "clock";
    } else if (waitingApproval) {
      statusLabel = "等待批准";
      tone = "plan";
      statusIcon = "clock";
    } else if (runningTool) {
      statusLabel = "执行中";
      tone = "running";
      statusIcon = "loader";
      const action = runningToolLabel(runningTool);
      if (action) metrics.push(action);
    } else if (streamingReply) {
      statusLabel = "生成中";
      tone = "running";
      statusIcon = "loader";
    } else if (streamingReasoning) {
      statusLabel = "思考中";
      tone = "running";
      statusIcon = "loader";
    } else {
      statusLabel = "启动中";
      tone = "running";
      statusIcon = "loader";
    }
    if (tone === "plan") {
      if (callsMetric) metrics.push(callsMetric);
    } else if (elapsed !== null) {
      metrics.push(`${elapsed} 秒`);
    }
    if (autoMetric) metrics.push(autoMetric);
  } else if (!hasOutcome && (waitingInput || waitingApproval)) {
    statusLabel = waitingInput ? "等待回答" : "等待批准";
    tone = "plan";
    statusIcon = "clock";
    if (callsMetric) metrics.push(callsMetric);
    if (autoMetric) metrics.push(autoMetric);
  } else if (outcome === "interrupted") {
    statusLabel = "已中断";
    tone = "neutral";
    statusIcon = "alert";
    metrics.push(...settledMetrics());
  } else if (outcome === "cancelled") {
    statusLabel = "已停止";
    tone = "neutral";
    statusIcon = "alert";
    metrics.push(...settledMetrics());
  } else if (outcome === "failed") {
    statusLabel = "执行失败";
    tone = "fail";
    statusIcon = "alert";
    if (failedCallsMetric) metrics.push(failedCallsMetric);
    if (retriedMetric) metrics.push(retriedMetric);
    if (autoMetric) metrics.push(autoMetric);
  } else if (outcome === "completed") {
    if (continuing) {
      statusLabel = "继续执行";
      tone = "plan";
      statusIcon = "clock";
    } else if (budgetStopped) {
      statusLabel = budgetStopLabel(stateUser?.budgetCause);
      tone = "plan";
      statusIcon = "alert";
    } else if (truncated) {
      statusLabel = "输出被截断";
      tone = "plan";
      statusIcon = "alert";
    } else {
      statusLabel = "已完成";
      tone = "answer";
      statusIcon = "check";
    }
    metrics.push(...settledMetrics());
  } else {
    statusLabel = "状态待同步";
    tone = "neutral";
    statusIcon = "clock";
    if (callsMetric) metrics.push(callsMetric);
    if (durationMetric) metrics.push(durationMetric);
    if (autoMetric) metrics.push(autoMetric);
  }
  const summaryText = [statusLabel, ...metrics].join(" · ");
  const hasRecords = process.length > 0;
  const showStatus =
    hasRecords ||
    turnActive ||
    waitingApproval ||
    waitingInput ||
    !hasOutcome ||
    outcome === "failed" ||
    outcome === "cancelled" ||
    outcome === "interrupted" ||
    continuing ||
    budgetStopped ||
    truncated;
  const checkpointOnly = user !== undefined && isContinuationTurn(user) && group.items.length === 1;
  const showHead =
    !checkpointOnly &&
    (showStatus || Boolean(answer || latestCommentary || plan || questions.length > 0));
  const visibleProcess = expanded && hasRecords ? process : [];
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
      {showHead ? (
        <div className="ws321-head">
          <i className="ws321-brand-mark" aria-hidden="true" />
          <b>Larness</b>
          {showStatus ? (
            hasRecords ? (
              <button
                type="button"
                aria-label={`执行过程 · ${summaryText}，查看执行记录`}
                aria-expanded={expanded}
                onClick={() => setExpanded((value) => !value)}
                className="ws321-process-row"
                data-tone={tone}
              >
                <ProcessStatusIcon kind={statusIcon} />
                <span className="ws321-process-summary">{summaryText}</span>
                <ChevronRight size={13} aria-hidden="true" />
              </button>
            ) : (
              <span className="ws321-process-row is-static" data-tone={tone}>
                <ProcessStatusIcon kind={statusIcon} />
                <span className="ws321-process-summary">{summaryText}</span>
              </span>
            )
          ) : null}
        </div>
      ) : null}
      {questions.map((item) => (
        <TimelineItemView key={item.id} item={item} />
      ))}
      {visibleProcess.length > 0 ? (
        <section
          aria-label="执行过程详情"
          className="ws321-process-detail max-h-[min(50dvh,420px)] overflow-y-auto overscroll-contain"
        >
          {visibleProcess.map((item) => (
            <TimelineItemView key={item.id} item={item} turnActive={turnActive} commentary />
          ))}
        </section>
      ) : null}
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
    </section>
  );
}

export function Timeline({ sendBlockedReason = null }: { sendBlockedReason?: string | null } = {}) {
  const items = useTimelineStore((state) => state.items);
  const loading = useTimelineStore((state) => state.loading);
  const isStreaming = useTimelineStore(selectIsStreaming);
  const loadError = useTimelineStore((state) => state.loadError);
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
        <div ref={contentRef} className="ws321-thread">
          {contextNotice ? (
            <p role="status" className="ws321-context-notice">
              上下文已压缩{contextNotice.degraded ? "（降级：超出部分已截断）" : ""}
            </p>
          ) : null}
          {loading ? (
            <div role="status" className="py-8 text-[13px] text-ds-ink-2">
              正在加载对话…
            </div>
          ) : loadError === null ? (
            groups.map((group) => (
              <TurnView
                key={`${sessionId}:${group.id}`}
                group={group}
                active={activeGroup === group}
                retryBlockedReason={sendBlockedReason}
              />
            ))
          ) : null}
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
          <ArrowDown size={16} aria-hidden="true" />
          <span>回到最新</span>
        </button>
      ) : null}
    </div>
  );
}
