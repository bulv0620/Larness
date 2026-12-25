import type { InputQuestion, QuestionItem } from "@larness/shared";
import { Button, cn, ErrorMessage } from "@larness/ui";
import { CircleHelp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { operationError } from "@/lib/api";
import { pendingInputRequests } from "@/lib/pendingInputRequests";
import { useNavigationStore } from "@/stores/navigationStore";
import { useTimelineStore } from "@/stores/timelineStore";

type Selected = Record<number, string[]>;
type Others = Record<number, string>;

export function PendingQuestion() {
  const items = useTimelineStore((state) => state.items);
  const sessionId = useTimelineStore((state) => state.sessionId);
  const pending = pendingInputRequests(items);
  const item = pending[0];
  const previousIdRef = useRef<string | null>(item?.id ?? null);

  useEffect(() => {
    const previous = previousIdRef.current;
    const current = item?.id ?? null;
    previousIdRef.current = current;
    if (previous === current) return;
    const active = document.activeElement;
    const lostFocus = active === null || active === document.body;
    if (current === null) {
      if (previous !== null && lostFocus) {
        const nextPrimary = document.querySelector<HTMLButtonElement>(
          '[data-testid="pending-zone"] [data-pending-primary]',
        );
        if (nextPrimary !== null && !nextPrimary.disabled) {
          nextPrimary.focus({ preventScroll: true });
        } else {
          useNavigationStore.getState().focusComposer();
        }
      }
      return;
    }
    if (previous !== null && lostFocus) {
      document
        .querySelector<HTMLElement>('[aria-label="需要你的选择"] .ws321-q-option')
        ?.focus({ preventScroll: true });
    }
  }, [item?.id]);

  if (!item) return null;

  return <QuestionPanel key={`${sessionId}:${item.id}`} item={item} />;
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

function QuestionPanel({ item }: { item: QuestionItem }) {
  const answerInput = useTimelineStore((state) => state.answerInput);
  const connection = useTimelineStore((state) => state.connection);
  const syncing = connection !== "connected";
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<Selected>({});
  const [others, setOthers] = useState<Others>({});
  const [otherActive, setOtherActive] = useState<Record<number, boolean>>({});
  const [highlight, setHighlight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const expired = item.expiresAt !== undefined && now >= item.expiresAt;
  const question = item.questions[active];

  useEffect(() => {
    const sync = () => setNow(Date.now());
    const timer = window.setInterval(sync, 1_000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  const expireIfDue = () => {
    if (item.expiresAt === undefined || Date.now() < item.expiresAt) return false;
    setNow(Date.now());
    return true;
  };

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
    if (busy || expired || syncing) return;
    if (expireIfDue()) return;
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
    if (busy || expired || syncing) return;
    if (expireIfDue()) return;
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
    if (busy || expired || syncing) return;
    if (expireIfDue()) return;
    if (!last) {
      goTo(active + 1);
      return;
    }
    void submit();
  };

  const moveHighlight = (next: number) => {
    const bounded = Math.max(0, Math.min(next, Math.max((question.options ?? []).length - 1, 0)));
    setHighlight(bounded);
    optionRefs.current[bounded]?.focus({ preventScroll: true });
  };

  const keyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const typing = target.tagName === "TEXTAREA" || target.tagName === "INPUT";

    if (event.nativeEvent.isComposing) return;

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
      moveHighlight(highlight + 1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveHighlight(highlight - 1);
      return;
    }

    const options = question.options ?? [];
    const digit = Number.parseInt(event.key, 10);

    if (Number.isInteger(digit) && digit >= 1 && digit <= options.length) {
      event.preventDefault();
      const option = options[digit - 1];
      if (option) {
        setHighlight(digit - 1);
        optionRefs.current[digit - 1]?.focus({ preventScroll: true });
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
      aria-label="需要你的选择"
      onKeyDown={keyDown}
      className="ws321-pending-card is-question"
    >
      <div className="ws321-pending-kicker">
        <CircleHelp size={16} aria-hidden="true" />
        <span>需要你回答</span>
        {total > 1 ? (
          <span className="ws321-pending-step">
            {active + 1}/{total}
          </span>
        ) : null}
        <span className="ws321-pending-timer">{expired ? "已超时" : `${remainingSeconds}s`}</span>
      </div>

      {total > 1 ? (
        <div role="tablist" aria-label="问题" className="ws321-pending-tabs">
          {item.questions.map((entry, index) => (
            <button
              key={entry.index}
              type="button"
              role="tab"
              aria-selected={index === active}
              title={entry.header}
              onClick={() => goTo(index)}
              className={cn("ws321-pending-tab", index === active && "is-active")}
            >
              {entry.header}
            </button>
          ))}
        </div>
      ) : null}

      <h3 className="ws321-pending-title">{question.question}</h3>

      <fieldset aria-label={question.header} className="ws321-pending-options">
        {(question.options ?? []).map((option, index) => {
          const checked = (selected[active] ?? []).includes(option.label);
          return (
            <button
              key={option.label}
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              type="button"
              aria-pressed={checked}
              onFocus={() => setHighlight(index)}
              onClick={() => {
                setHighlight(index);
                choose(question, active, option.label);
              }}
              className={cn(
                "ws321-q-option",
                question.multiple === true && "is-multiple",
                checked && "is-selected",
                highlight === index && !checked && "is-highlighted",
              )}
            >
              <span aria-hidden="true" className="ws321-q-radio" />
              <span className="min-w-0 flex-1">
                <span className="ws321-q-option-label">{option.label}</span>
                {option.description ? (
                  <span className="ws321-q-option-hint">{option.description}</span>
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
            "ws321-q-option",
            question.multiple === true && "is-multiple",
            otherActive[active] === true && "is-selected",
          )}
        >
          <span aria-hidden="true" className="ws321-q-radio" />
          <span className="ws321-q-option-label">其他</span>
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
            className="ws321-pending-other-input"
          />
        )}
      </fieldset>

      {expired ? (
        <p role="status" className="ws321-pending-status">
          已超时，Agent 将继续。
        </p>
      ) : syncing ? (
        <p role="status" className="ws321-pending-status">
          正在同步最新状态，暂不能提交回答。
        </p>
      ) : null}

      <ErrorMessage appearance="v321" message={error} onDismiss={() => setError(null)} />

      <div className="ws321-pending-actions">
        <Button
          appearance="v321"
          variant="primary"
          size="sm"
          className="ws321-pending-primary"
          data-pending-primary="true"
          disabled={busy || expired || syncing}
          title={syncing ? "正在同步最新状态，恢复连接后可提交。" : undefined}
          onClick={primary}
        >
          {busy ? "提交中…" : last ? "提交" : "下一个"}
        </Button>
        <button
          type="button"
          disabled={busy || expired || syncing}
          title={syncing ? "正在同步最新状态，恢复连接后可提交。" : undefined}
          onClick={() => void skip()}
          className="ws321-pending-skip"
        >
          {confirmSkip ? "确认跳过" : "跳过"}
        </button>
        {confirmSkip ? (
          <button
            type="button"
            disabled={syncing}
            onClick={() => setConfirmSkip(false)}
            className="ws321-pending-skip"
          >
            取消
          </button>
        ) : null}
        <span className="flex-1" />
        {total > 1 && active > 0 ? (
          <button
            type="button"
            disabled={busy || expired || syncing}
            onClick={() => goTo(active - 1)}
            className="ws321-pending-secondary"
          >
            上一个
          </button>
        ) : null}
      </div>
    </section>
  );
}
