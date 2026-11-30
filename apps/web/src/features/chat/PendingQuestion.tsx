import type { InputQuestion, QuestionItem } from "@larness/shared";
import { Button, cn, ErrorMessage } from "@larness/ui";
import { CircleHelp } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { operationError } from "@/lib/api";
import { pendingInputRequests } from "@/lib/pendingInputRequests";
import { useTimelineStore } from "@/stores/timelineStore";

type Selected = Record<number, string[]>;
type Others = Record<number, string>;

export function PendingQuestion() {
  const items = useTimelineStore((state) => state.items);
  const sessionId = useTimelineStore((state) => state.sessionId);
  const pending = pendingInputRequests(items);
  const item = pending[0];

  if (!item) return null;

  return <QuestionPanel key={`${sessionId}:${item.id}`} item={item} />;
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

function QuestionPanel({ item }: { item: QuestionItem }) {
  const answerInput = useTimelineStore((state) => state.answerInput);
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<Selected>({});
  const [others, setOthers] = useState<Others>({});
  const [otherActive, setOtherActive] = useState<Record<number, boolean>>({});
  const [highlight, setHighlight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const titleId = useId();
  const expired = now >= item.expiresAt;
  const question = item.questions[active];

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const answers = useMemo(
    () =>
      item.questions.map((question, index) => ({
        questionIndex: index,
        selected: selected[index] ?? [],
        ...(others[index]?.trim() &&
        (otherActive[index] === true || (question.options ?? []).length === 0)
          ? { other: others[index]?.trim() }
          : {}),
      })),
    [item.questions, otherActive, others, selected],
  );

  if (question === undefined) return null;

  const choose = (entry: InputQuestion, index: number, label: string) => {
    setError(null);
    const previous = selected[index] ?? [];

    if (entry.multiple === true) {
      setSelected((current) => ({ ...current, [index]: toggle(current[index] ?? [], label) }));
      return;
    }

    const next = previous.includes(label) ? [] : [label];
    setSelected((current) => ({ ...current, [index]: next }));

    if (next.length > 0) {
      setOtherActive((value) => ({ ...value, [index]: false }));
      setOthers((value) => ({ ...value, [index]: "" }));
    }
  };

  const chooseOther = (entry: InputQuestion, index: number) => {
    if (entry.multiple === true) {
      setOtherActive((value) => ({ ...value, [index]: !value[index] }));
      return;
    }
    setSelected((current) => ({ ...current, [index]: [] }));
    setOtherActive((value) => ({ ...value, [index]: true }));
  };

  const submit = async () => {
    if (busy || expired) return;
    setBusy(true);
    setError(null);
    try {
      await answerInput(item.id, "answer", answers);
    } catch (caught) {
      setError(operationError(caught, "提交回答失败，请重试"));
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    if (busy || expired) return;
    if (!confirmSkip) {
      setConfirmSkip(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await answerInput(item.id, "cancel");
    } catch (caught) {
      setError(operationError(caught, "跳过失败，请重试"));
    } finally {
      setBusy(false);
    }
  };

  const total = item.questions.length;
  const last = active === total - 1;
  const goTo = (index: number) => {
    setActive(index);
    setHighlight(0);
  };
  // Multi-question requests are answered one step at a time: the primary button
  // advances until the last question, where it submits the whole set.
  const primary = () => {
    if (busy || expired) return;
    if (!last) {
      goTo(active + 1);
      return;
    }
    void submit();
  };

  const keyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const typing = target.tagName === "TEXTAREA" || target.tagName === "INPUT";

    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      primary();
      return;
    }

    if (typing) return;

    if (target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ")) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((value) => Math.min(value + 1, (question.options?.length ?? 1) - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((value) => Math.max(value - 1, 0));
      return;
    }

    const options = question.options ?? [];
    const digit = Number.parseInt(event.key, 10);

    if (Number.isInteger(digit) && digit >= 1 && digit <= options.length) {
      event.preventDefault();
      const option = options[digit - 1];
      if (option) {
        setHighlight(digit - 1);
        choose(question, active, option.label);
      }
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      const option = options[highlight];
      if (option) {
        event.preventDefault();
        choose(question, active, option.label);
      }
    }
  };

  const remainingSeconds = Math.max(0, Math.ceil((item.expiresAt - now) / 1_000));

  return (
    <section
      aria-labelledby={titleId}
      onKeyDown={keyDown}
      className="mb-2 max-h-[min(52dvh,460px)] overflow-y-auto rounded-xl border border-accent/25 bg-surface p-2.5 text-[12px] shadow-[var(--shadow-card)]"
    >
      <div className="flex items-center gap-2 font-medium text-ink">
        <CircleHelp size={14} className="text-accent" />
        <span id={titleId}>需要你的选择</span>
        {total > 1 ? (
          <span className="text-[11px] text-ink-3">
            {active + 1}/{total}
          </span>
        ) : null}
        <span className="ml-auto text-[11px] tabular-nums text-ink-3">
          {expired ? "已超时" : `${remainingSeconds}s`}
        </span>
      </div>

      {total > 1 ? (
        <div role="tablist" aria-label="问题" className="mt-1.5 flex flex-wrap gap-1">
          {item.questions.map((entry, index) => (
            <button
              key={entry.index}
              type="button"
              role="tab"
              aria-selected={index === active}
              title={entry.header}
              onClick={() => goTo(index)}
              className={cn(
                "max-w-[9rem] truncate rounded-md px-2 py-0.5 text-[11px] transition-colors",
                index === active ? "bg-accent-soft text-ink" : "text-ink-3 hover:text-ink",
              )}
            >
              {entry.header}
            </button>
          ))}
        </div>
      ) : null}

      <p className="mt-2 whitespace-pre-wrap break-words text-[12px] leading-5 text-ink">
        {question.question}
      </p>

      <fieldset aria-label={question.header} className="m-0 mt-1.5 min-w-0 space-y-1 border-0 p-0">
        {(question.options ?? []).map((option, index) => {
          const checked = (selected[active] ?? []).includes(option.label);
          return (
            <button
              key={option.label}
              type="button"
              aria-pressed={checked}
              onClick={() => {
                setHighlight(index);
                choose(question, active, option.label);
              }}
              className={cn(
                "flex w-full items-start gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors",
                checked
                  ? "border-accent/50 bg-accent-soft text-ink"
                  : "border-line bg-surface-2 text-ink-2 hover:border-accent/30",
                highlight === index && !checked && "border-accent/30",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-[3px] flex h-3 w-3 shrink-0 items-center justify-center border text-[8px]",
                  question.multiple === true ? "rounded-[3px]" : "rounded-full",
                  checked ? "border-accent bg-accent text-canvas" : "border-ink-3",
                )}
              >
                {checked ? "✓" : ""}
              </span>
              <span className="min-w-0">
                <span className="block break-words">{option.label}</span>
                {option.description ? (
                  <span className="mt-0.5 block break-words text-[11px] text-ink-3">
                    {option.description}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          aria-pressed={otherActive[active] === true}
          onClick={() => chooseOther(question, active)}
          className={cn(
            "flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors",
            otherActive[active] === true
              ? "border-accent/50 bg-accent-soft text-ink"
              : "border-line bg-surface-2 text-ink-2 hover:border-accent/30",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex h-3 w-3 shrink-0 items-center justify-center border text-[8px]",
              question.multiple === true ? "rounded-[3px]" : "rounded-full",
              otherActive[active] === true ? "border-accent bg-accent text-canvas" : "border-ink-3",
            )}
          >
            {otherActive[active] === true ? "✓" : ""}
          </span>
          其他
        </button>

        {(otherActive[active] === true || (question.options ?? []).length === 0) && (
          <textarea
            aria-label="其他回答"
            value={others[active] ?? ""}
            maxLength={2_000}
            rows={2}
            placeholder="输入你的回答（会进入会话记录和模型上下文，请勿粘贴密钥）"
            onChange={(event) => {
              const value = event.target.value;
              setOthers((current) => ({ ...current, [active]: value }));
              setOtherActive((current) => ({ ...current, [active]: true }));
            }}
            className="w-full resize-y rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-[12px] text-ink placeholder:text-ink-3"
          />
        )}
      </fieldset>

      {expired ? (
        <p role="status" className="mt-1.5 text-ink-3">
          已超时，Agent 将继续。
        </p>
      ) : null}

      <ErrorMessage message={error} onDismiss={() => setError(null)} />

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          disabled={busy || expired}
          onClick={() => void skip()}
          className="rounded-md px-2 py-1 text-[11px] text-ink-3 transition-colors hover:text-ink disabled:opacity-40"
        >
          {confirmSkip ? "确认跳过" : "跳过"}
        </button>
        {confirmSkip ? (
          <button
            type="button"
            onClick={() => setConfirmSkip(false)}
            className="rounded-md px-1 py-1 text-[11px] text-ink-3 hover:text-ink"
          >
            取消
          </button>
        ) : null}
        <span className="flex-1" />
        {total > 1 && active > 0 ? (
          <button
            type="button"
            disabled={busy || expired}
            onClick={() => goTo(active - 1)}
            className="rounded-md border border-line px-2 py-1 text-[11px] text-ink-2 transition-colors hover:text-ink disabled:opacity-40"
          >
            上一个
          </button>
        ) : null}
        <Button variant="primary" size="sm" disabled={busy || expired} onClick={primary}>
          {busy ? "提交中…" : last ? "提交" : "下一个"}
        </Button>
      </div>
    </section>
  );
}
