import type {
  ArtifactItem,
  MessageItem,
  PlanItem,
  QuestionItem,
  TimelineItem,
  ToolItem,
} from "@larness/shared";
import { cn, Toast } from "@larness/ui";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  CircleHelp,
  Copy,
  CornerDownRight,
  MessageSquare,
  Square,
  X,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FileResultCard } from "@/features/files/FileResultCard";
import { PreviewResultCard } from "@/features/services/PreviewResultCard";
import { TerminalResultCard } from "@/features/terminals/TerminalResultCard";
import { screenshotUrl } from "@/lib/workspaceApi";
import { useNavigationStore } from "@/stores/navigationStore";
import { useWindowStore } from "@/stores/windowStore";
import { AttachmentStrip } from "./AttachmentStrip";
import { CommandCard } from "./CommandCard";
import { useCopyFeedback } from "./copyFeedback";
import { MarkdownText } from "./MarkdownText";
import { SettleNotice } from "./SettleNotice";

const USER_MESSAGE_LINE_HEIGHT = 26;
const USER_MESSAGE_COLLAPSED_LINES = 8;

function toolDurationLabel(item: ToolItem): string {
  if (item.durationMs !== undefined) {
    if (item.durationMs < 1_000) return `${Math.round(item.durationMs)} ms`;
    return `${Math.round(item.durationMs / 1_000)} 秒`;
  }
  return item.status === "running" ? "执行中" : "";
}

export function TimelineItemView({
  item,
  turnActive = false,
  turnOutcome,
  waitingLabel = null,
  reconnecting = false,
  commentary = false,
  onRetry,
  retryDisabledReason,
}: {
  item: TimelineItem;
  turnActive?: boolean;
  /** Which way this turn settled; a plan reads its open steps from it. */
  turnOutcome?: MessageItem["turnOutcome"];
  waitingLabel?: string | null;
  reconnecting?: boolean;
  commentary?: boolean;
  onRetry?: () => void;
  retryDisabledReason?: string | null;
}) {
  switch (item.kind) {
    case "message":
      return <MessageBubble item={item} commentary={commentary} />;
    case "plan":
      return (
        <PlanCard
          item={item}
          turnActive={turnActive}
          turnOutcome={turnOutcome}
          waitingLabel={waitingLabel}
          reconnecting={reconnecting}
        />
      );
    case "tool":
      return <ToolCard item={item} />;
    case "reasoning":
      return null;
    case "approval":
      return null;
    case "question":
      return <QuestionCard item={item} />;
    case "artifact":
      return <ArtifactResult item={item} />;
    case "error":
      return (
        <SettleNotice
          item={item}
          turnOutcome={turnOutcome}
          onRetry={onRetry}
          retryDisabledReason={retryDisabledReason}
        />
      );
  }
}

export function MessageBubble({
  item,
  children,
  commentary = false,
  finalAnswer = false,
}: {
  item: MessageItem;
  children?: ReactNode;
  commentary?: boolean;
  finalAnswer?: boolean;
}) {
  if (item.role === "user" && item.text.startsWith("Work state checkpoint")) {
    return <CheckpointBubble item={item} />;
  }
  if (item.role === "user") return <UserBubble item={item} />;
  return (
    <AssistantBubble item={item} commentary={commentary} finalAnswer={finalAnswer}>
      {children}
    </AssistantBubble>
  );
}

function CheckpointBubble({ item }: { item: MessageItem }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="ws321-msg-turn">
      <div className="ws321-msg-checkpoint">
        <div className="font-medium text-ds-ink">自动继续上一轮的未完成工作</div>
        <div className="mt-0.5">已带上已完成文件、命令与失败诊断的核对事实。</div>
        <button
          type="button"
          aria-expanded={expanded}
          className="ws321-inline-action mt-1"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "收起核对事实" : "查看核对事实"}
        </button>
        {expanded ? (
          <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words font-mono text-[11.5px] text-ds-ink-2">
            {item.text}
          </pre>
        ) : null}
      </div>
    </div>
  );
}

function UserBubble({ item }: { item: MessageItem }) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const anchorRef = useRef<number | null>(null);
  const currentSessionId = useNavigationStore((state) => state.sessionId);
  // New events carry a ref for every attachment; `screenshots` only survives on
  // pre-088 events, where the ids are the inline images themselves. Rendering
  // ids as images on new events duplicated the tags and painted documents
  // (e.g. a PDF) as a broken "用户截图" thumbnail.
  const screenshots =
    item.attachments && item.attachments.length > 0 ? undefined : item.screenshots;

  const measure = useCallback(() => {
    const element = textRef.current;
    if (element === null) return;
    const lineHeight =
      Number.parseFloat(window.getComputedStyle(element).lineHeight) || USER_MESSAGE_LINE_HEIGHT;
    const next = element.scrollHeight > lineHeight * USER_MESSAGE_COLLAPSED_LINES + 1;
    setOverflowing((previous) => (previous === next ? previous : next));
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: remeasure when the prompt changes
  useLayoutEffect(() => {
    measure();
  }, [item.text, measure]);

  useEffect(() => {
    const element = textRef.current;
    if (element === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure]);

  const toggle = () => {
    const button = toggleRef.current;
    const scroller = button?.closest<HTMLElement>('[role="log"]');
    anchorRef.current =
      button && scroller
        ? button.getBoundingClientRect().top - scroller.getBoundingClientRect().top
        : null;
    setExpanded((value) => !value);
  };

  // Expanding or collapsing a long prompt keeps the toggle under the reader's
  // eye instead of letting the shrunken content drag the viewport elsewhere.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-anchor after the prompt toggles
  useLayoutEffect(() => {
    if (anchorRef.current === null) return;
    const button = toggleRef.current;
    const scroller = button?.closest<HTMLElement>('[role="log"]');
    if (button && scroller) {
      const current = button.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      scroller.scrollTop += current - anchorRef.current;
    }
    anchorRef.current = null;
  }, [expanded]);

  return (
    <div className="ws321-msg-turn">
      {item.text ? (
        <div className="ws321-msg-user">
          <MessageSquare size={18} aria-hidden="true" className="ws321-msg-user-icon" />
          <div className="ws321-msg-bubble">
            <div className={cn("ws321-msg-text-clip", overflowing && !expanded && "is-collapsed")}>
              <div ref={textRef} className="ws321-msg-text" data-testid="user-message-text">
                {item.text}
              </div>
            </div>
            {overflowing ? (
              <button
                ref={toggleRef}
                type="button"
                aria-expanded={expanded}
                className="ws321-inline-action ws321-msg-fold"
                onClick={toggle}
              >
                {expanded ? "收起" : "展开消息"}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {item.attachments && item.attachments.length > 0 && currentSessionId ? (
        <AttachmentStrip sessionId={currentSessionId} attachments={item.attachments} />
      ) : null}
      {screenshots ? (
        <div className="flex flex-wrap gap-2">
          {screenshots.ids.map((id) => (
            <LegacyScreenshot key={id} src={screenshotUrl(screenshots.sessionId, id)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AssistantBubble({
  item,
  children,
  commentary,
  finalAnswer,
}: {
  item: MessageItem;
  children?: ReactNode;
  commentary: boolean;
  finalAnswer: boolean;
}) {
  const { notice, copy, clear } = useCopyFeedback();
  return (
    <article
      className={cn(
        "ws321-msg-ai min-w-0 break-words [overflow-wrap:anywhere]",
        commentary ? "is-commentary text-ds-ink-2" : "text-ds-ink",
      )}
    >
      {item.text ? (
        <div
          data-testid={finalAnswer ? "final-answer-bubble" : "message-bubble"}
          className="ws321-msg-ai-body"
        >
          <MarkdownText text={item.text} variant="chat" />
        </div>
      ) : null}
      {children}
      {!item.streaming && item.text ? (
        <div className="ws321-msg-meta">
          <button
            type="button"
            aria-label="复制答复"
            className="ws321-copy-btn"
            onClick={() => copy(item.text, "已复制")}
          >
            <Copy size={15} aria-hidden="true" />
          </button>
          <time
            dateTime={new Date(item.createdAt).toISOString()}
            title={new Date(item.createdAt).toLocaleString()}
          >
            {new Date(item.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            })}
          </time>
        </div>
      ) : null}
      <Toast
        appearance="v321"
        message={notice?.message ?? null}
        tone={notice?.tone}
        onDismiss={clear}
      />
    </article>
  );
}

/** Pre-088 screenshots have no metadata; a missing file must not paint a broken image. */
function LegacyScreenshot({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="rounded-ds-control border border-ds-divider bg-ds-secondary px-2 py-1 text-[12px] text-ds-ink-2">
        截图不可用
      </span>
    );
  }
  return (
    <img
      src={src}
      alt="用户截图"
      className="max-h-48 max-w-full rounded-[12px] object-contain"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

type PlanStepStatus = PlanItem["steps"][number]["status"];
/** A settled step keeps the model's status or explains why it stayed open. */
type PlanStepDisplay = PlanStepStatus | "interrupted" | "unmarked" | "waiting";

/**
 * A settled turn keeps the model's last report. A step still `running` then was
 * cut off, not failed, so it reads the reason from the turn's outcome instead of
 * borrowing the failure mark. A manual stop reads like a failed turn.
 */
function displayStepStatus(
  status: PlanStepStatus,
  turnActive: boolean,
  outcome: MessageItem["turnOutcome"],
): PlanStepDisplay {
  if (status !== "running" || turnActive) return status;
  switch (outcome) {
    case "cancelled":
    case "failed":
    case "interrupted":
      return "interrupted";
    default:
      return "unmarked";
  }
}

const planStepLabels: Record<PlanStepDisplay, string> = {
  done: "已完成：",
  running: "进行中：",
  failed: "失败：",
  pending: "待做：",
  interrupted: "已中断",
  unmarked: "未标记完成",
  waiting: "等待中：",
};

/** Why a step is still open is stated in words, so it also reads out loud. */
const planStepStated = new Set<PlanStepDisplay>(["interrupted", "unmarked"]);

function PlanCard({
  item,
  turnActive,
  turnOutcome,
  waitingLabel,
  reconnecting,
}: {
  item: PlanItem;
  turnActive: boolean;
  turnOutcome?: MessageItem["turnOutcome"];
  waitingLabel: string | null;
  reconnecting: boolean;
}) {
  const total = item.steps.length;
  const done = item.steps.filter((step) => step.status === "done").length;
  // A settled plan reports how many steps it left open: a turn can end while the
  // model never marked them, and the count says so without claiming they failed.
  const open = turnActive
    ? 0
    : item.steps.filter((step) => step.status === "running" || step.status === "pending").length;
  // The list is the accessible summary: steps are always visible, so the
  // summary stays one sentence instead of a collapsed row.
  const summary = `计划 · ${done}/${total} · ${item.title}${
    open > 0 ? ` · 另有 ${open} 步未完成` : ""
  }`;
  return (
    <div className="ws321-plan min-w-0">
      <div aria-hidden="true" className="ws321-plan-head">
        <span className="ws321-plan-kicker">执行计划</span>
        <span className="ws321-plan-count">{`${done} / ${total} 步`}</span>
      </div>
      <ol aria-label={summary} className="ws321-plan-steps">
        {item.steps.map((step) => {
          const base = displayStepStatus(step.status, turnActive, turnOutcome);
          const status: PlanStepDisplay =
            base === "running" && waitingLabel !== null ? "waiting" : base;
          const statedLabel = planStepStated.has(status) ? planStepLabels[status] : null;
          const meta =
            status === "waiting"
              ? (waitingLabel ?? "等待中")
              : status === "pending"
                ? null
                : (statedLabel ?? step.detail ?? null);
          const srLabel = statedLabel === null ? planStepLabels[status] : null;
          const title =
            status === "running" && reconnecting ? `${step.title}（最后已知状态）` : step.title;
          return (
            <li
              key={step.id}
              aria-current={status === "running" || status === "waiting" ? "step" : undefined}
              data-status={status}
              className={cn("ws321-plan-step", `is-${status}`)}
            >
              <span className="ws321-plan-mark" aria-hidden="true">
                {status === "done" ? (
                  <Check size={14} strokeWidth={2} />
                ) : status === "running" ? (
                  <span className="ws321-plan-orb" />
                ) : status === "waiting" ? (
                  <span className="ws321-plan-wait" />
                ) : status === "failed" ? (
                  <AlertTriangle size={15} strokeWidth={2} />
                ) : status === "interrupted" ? (
                  <Square size={11} strokeWidth={0} fill="currentColor" />
                ) : (
                  <span className="ws321-plan-pending-dot" />
                )}
              </span>
              <span className="ws321-plan-main">
                <span className="ws321-plan-title">{title}</span>
                {meta === null ? null : <span className="ws321-plan-meta">{meta}</span>}
                {srLabel === null ? null : <span className="sr-only">{srLabel}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ToolCard({ item }: { item: ToolItem }) {
  const [expanded, setExpanded] = useState(false);
  const duration = toolDurationLabel(item);
  return (
    <div className="ws321-tool min-w-0">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="ws321-tool-row"
      >
        <ChevronRight
          size={16}
          aria-hidden="true"
          className={cn("ws321-tool-chev", expanded && "is-open")}
        />
        <span className={cn("ws321-tool-row-label", item.commandLabel && "font-mono")}>
          {item.commandLabel || item.summary || item.name}
        </span>
        {item.status === "error" ? (
          <span className="ws321-tool-status">
            <X size={13} aria-hidden="true" /> 失败
            {item.retried === true ? <span className="ws321-tool-retried">· 已重试</span> : null}
          </span>
        ) : null}
      </button>
      {expanded ? (
        <div className="ws321-tool-detail">
          <div>
            {item.name}
            {duration === "" ? "" : ` · ${duration}`}
          </div>
          {item.args ? <pre>{item.args}</pre> : null}
          {item.output ? <pre>{item.output}</pre> : null}
          {item.commandId ? <CommandCard commandId={item.commandId} /> : null}
        </div>
      ) : null}
    </div>
  );
}

function QuestionCard({ item }: { item: QuestionItem }) {
  // The pending card lives above the composer; the timeline only keeps the
  // settled record, so the two never render the same question twice.
  if (item.status === "pending") return null;

  const total = item.questions.length;
  const answers = new Map((item.answers ?? []).map((answer) => [answer.questionIndex, answer]));
  const valuesFor = (index: number): string[] => {
    const answer = answers.get(index);
    if (answer === undefined) return [];
    return [...answer.selected, ...(answer.other ? [answer.other] : [])];
  };
  const answered = item.questions.filter((question) => valuesFor(question.index).length > 0).length;
  const unanswered = total - answered;
  // The card reads like the plan: a titled block that keeps the whole record
  // visible instead of hiding it behind a one-line toggle.
  const statusLabel =
    item.status === "cancelled"
      ? "已跳过"
      : item.status === "expired"
        ? "已超时"
        : unanswered > 0
          ? `${unanswered} 题未回答`
          : "";
  const summary = ["问答", `${answered}/${total}`, statusLabel].filter(Boolean).join(" · ");

  return (
    <div className="ws321-qa-card mb-2 min-w-0">
      <div aria-hidden="true" className="mb-1.5 flex items-center gap-2">
        <span className="shrink-0 font-medium">问答</span>
        <span className="shrink-0 text-[12px] tabular-nums">
          {answered}/{total}
        </span>
        <span className="flex-1" />
        {statusLabel === "" ? null : <span className="shrink-0 text-[12px]">{statusLabel}</span>}
      </div>
      <ul aria-label={summary} className="space-y-2">
        {item.questions.map((question) => {
          const values = valuesFor(question.index);
          return (
            <li key={question.index} className="min-w-0">
              <div className="flex items-start gap-1.5">
                <CircleHelp size={13} aria-hidden="true" className="mt-[3px] shrink-0" />
                <span className="min-w-0 break-words text-ds-ink">{question.question}</span>
              </div>
              <div className="mt-1 flex items-start gap-1.5">
                <CornerDownRight size={13} aria-hidden="true" className="mt-[2px] shrink-0" />
                <span className="min-w-0 break-words text-ds-ink-2">
                  {values.length > 0 ? values.join("、") : "未回答"}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ArtifactResult({ item }: { item: ArtifactItem }) {
  const open = useWindowStore((state) => state.open);
  const { projectId, sessionId } = useNavigationStore();
  if (item.resourceTarget?.kind === "file") return <FileResultCard target={item.resourceTarget} />;
  if (item.resourceTarget?.kind === "preview")
    return <PreviewResultCard target={item.resourceTarget} />;
  if (item.resourceTarget?.kind === "terminal")
    return <TerminalResultCard target={item.resourceTarget} />;
  return (
    <div className="break-words text-[12px] text-ds-ink-2">
      <span>{item.title}</span>
      <p className="mt-1 text-ds-ink-2">{item.description}</p>
      {item.href ? (
        <button
          type="button"
          className="mt-1 text-ds-accent underline decoration-ds-accent/30 underline-offset-4 hover:decoration-ds-accent"
          onClick={() =>
            open({
              kind: "browser",
              resourceId: item.href ?? item.id,
              title: item.title,
              projectId,
              sessionId,
              source: "artifact",
            })
          }
        >
          打开 {item.title}
        </button>
      ) : null}
    </div>
  );
}
