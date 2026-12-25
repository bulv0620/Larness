import type { KeyboardEvent, PointerEvent } from "react";
import { useRef } from "react";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function ResourceSplitter({
  value,
  min,
  max,
  defaultValue,
  label = "调整对话与工作空间宽度",
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  label?: string;
  onChange: (width: number) => void;
}) {
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    drag.current = { startX: event.clientX, startWidth: value };
    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const onMove = (moveEvent: globalThis.PointerEvent) => {
      const active = drag.current;
      if (!active) return;
      onChange(clamp(active.startWidth + (moveEvent.clientX - active.startX), min, max));
    };
    const onUp = () => {
      drag.current = null;
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (event.key === "ArrowLeft") next = value - (event.shiftKey ? 64 : 16);
    else if (event.key === "ArrowRight") next = value + (event.shiftKey ? 64 : 16);
    else if (event.key === "Home") next = min;
    else if (event.key === "End") next = max;
    if (next === null) return;
    event.preventDefault();
    onChange(clamp(next, min, max));
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: interactive splitter, not a static <hr>
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onDoubleClick={() => onChange(defaultValue)}
      onKeyDown={onKeyDown}
      className="res321-splitter"
    >
      <span aria-hidden="true" className="res321-splitter-hit" />
    </div>
  );
}
