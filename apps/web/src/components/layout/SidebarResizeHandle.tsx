import type { KeyboardEvent, PointerEvent } from "react";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function SidebarResizeHandle({
  side,
  label,
  value,
  min,
  max,
  defaultValue,
  onChange,
  collapsed = false,
  className,
}: {
  side: "left" | "right";
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  onChange: (width: number) => void;
  collapsed?: boolean;
  className?: string;
}) {
  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = value;
    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (moveEvent: globalThis.PointerEvent) => {
      const delta = side === "left" ? moveEvent.clientX - startX : startX - moveEvent.clientX;
      onChange(clamp(startWidth + delta, min, max));
    };

    const onUp = () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.shiftKey ? 64 : 16;
    const pointerDelta = event.key === "ArrowRight" ? step : -step;
    const widthDelta = side === "left" ? pointerDelta : -pointerDelta;
    onChange(clamp(value + widthDelta, min, max));
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: interactive splitter, not a static <hr>
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-hidden={collapsed || undefined}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={collapsed ? -1 : 0}
      onPointerDown={startDrag}
      onDoubleClick={() => onChange(defaultValue)}
      onKeyDown={onKeyDown}
      className={`relative z-30 shrink-0 cursor-col-resize bg-line transition-[width,opacity,background-color] hover:bg-accent/45 focus-visible:bg-accent/60 focus-visible:outline-none ${
        collapsed ? "pointer-events-none w-0 opacity-0 duration-160" : "w-px duration-200"
      } ${className ?? ""}`}
    >
      {/*
        Invisible hit area: the visible line stays 1px so it does not create a colored strip.
        Each side may only grow 2px. Both neighbours end in a 10px scrollbar gutter whose
        thumb starts 3px in (3px transparent border), so a wider band would swallow the
        scrollbar the panels rely on.
      */}
      <span aria-hidden className="absolute inset-y-0 -left-0.5 -right-0.5" />
    </div>
  );
}
