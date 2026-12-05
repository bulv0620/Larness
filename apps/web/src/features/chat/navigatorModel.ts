import type { MessageItem } from "@larness/shared";

/** A turn that gets one tick in the conversation navigator. */
export interface NavigatorTurn {
  id: string;
  label: string;
  textLength: number;
}

/** Minimal shape of a rendered turn group, so the helper stays testable. */
export interface NavigatorGroup {
  id: string;
  users: ReadonlyArray<Pick<MessageItem, "text">>;
}

const CHECKPOINT_PREFIX = "Work state checkpoint";
const LABEL_LIMIT = 48;

/**
 * The native tooltip and the screen-reader name both come from the prompt, so
 * it has to read as one line: newlines and runs of spaces would either break
 * the tooltip or make the tick list sound like stray fragments.
 */
export function navigatorLabel(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.startsWith(CHECKPOINT_PREFIX)) return "自动继续上一轮工作";
  if (flat === "") return "空消息";
  const characters = Array.from(flat);
  return characters.length > LABEL_LIMIT ? `${characters.slice(0, LABEL_LIMIT).join("")}…` : flat;
}

/**
 * Length is a coarse hint, not a measurement: a square root keeps a long
 * prompt from dwarfing the short ones, and the caps keep the rail narrow.
 */
export function navigatorTickWidth(textLength: number): number {
  const length = Math.max(0, Math.trunc(textLength));
  return Math.min(30, 12 + Math.round(Math.sqrt(length) * 1.8));
}

/**
 * Only turns with a visible user prompt can be navigated. Continued slices are
 * already merged into the group they continue by `groupTurns`, so each group
 * yields one tick.
 */
export function navigatorTurns(groups: ReadonlyArray<NavigatorGroup>): NavigatorTurn[] {
  const turns: NavigatorTurn[] = [];
  for (const group of groups) {
    const first = group.users[0];
    if (first === undefined) continue;
    turns.push({
      id: group.id,
      label: navigatorLabel(first.text),
      textLength: Array.from(first.text).length,
    });
  }
  return turns;
}

/**
 * The tick list is a reading position, not a scrollbar: the active turn is the
 * last one whose top has reached the top of the viewport. A jump parks the turn
 * 12px below the top, so the turn just clicked stays current even when it is
 * shorter than the old upper-third line would have been; using the very top
 * also keeps a short turn from handing the highlight to its neighbour. At the
 * bottom the last turn wins, and a missing anchor never hides the rest.
 */
export function activeNavigatorIndex(
  tops: ReadonlyArray<number | null>,
  scrollTop: number,
  viewportHeight: number,
  atBottom: boolean,
): number | null {
  const available: number[] = [];
  for (let index = 0; index < tops.length; index += 1) {
    if (tops[index] !== null) available.push(index);
  }
  const first = available[0];
  if (first === undefined) return null;
  if (atBottom) return available[available.length - 1] ?? first;

  const line = scrollTop + Math.min(24, Math.max(16, viewportHeight * 0.04));
  for (let index = tops.length - 1; index >= 0; index -= 1) {
    const top = tops[index];
    if (top !== null && top <= line) return index;
  }
  return first;
}

/** A tick gets a stable row, so the rail reads as a compact stack, not a scrollbar. */
export const NAVIGATOR_ROW_HEIGHT = 12;
export const NAVIGATOR_ROW_GAP = 6;
export const NAVIGATOR_MIN_ROW_HEIGHT = 2;
export const NAVIGATOR_MIN_ROW_GAP = 2;

export interface NavigatorRailMetrics {
  rowHeight: number;
  gap: number;
}

/**
 * The rail is centered with a fixed pitch as long as the stack fits: spreading
 * three ticks over a whole viewport makes it look like a broken scrollbar.
 * Only a transcript with more turns than the rail can hold compresses, and it
 * gives up the gap before the hit area. `availableHeight <= 0` means the rail
 * was not measured yet, so the default pitch is the safe answer.
 */
export function navigatorRailMetrics(count: number, availableHeight: number): NavigatorRailMetrics {
  const fixed: NavigatorRailMetrics = { rowHeight: NAVIGATOR_ROW_HEIGHT, gap: NAVIGATOR_ROW_GAP };
  if (count <= 1 || availableHeight <= 0) return fixed;

  const rows = count * NAVIGATOR_ROW_HEIGHT;
  const needed = rows + (count - 1) * NAVIGATOR_ROW_GAP;
  if (needed <= availableHeight) return fixed;

  const squeezedGap = Math.floor((availableHeight - rows) / (count - 1));
  if (squeezedGap >= NAVIGATOR_MIN_ROW_GAP) {
    return { rowHeight: NAVIGATOR_ROW_HEIGHT, gap: Math.min(NAVIGATOR_ROW_GAP, squeezedGap) };
  }

  const squeezedRow = Math.floor((availableHeight - (count - 1) * NAVIGATOR_MIN_ROW_GAP) / count);
  if (squeezedRow >= NAVIGATOR_MIN_ROW_HEIGHT) {
    return { rowHeight: squeezedRow, gap: NAVIGATOR_MIN_ROW_GAP };
  }

  const floorGap = Math.floor(
    Math.max(0, availableHeight - count * NAVIGATOR_MIN_ROW_HEIGHT) / (count - 1),
  );
  return {
    rowHeight: NAVIGATOR_MIN_ROW_HEIGHT,
    gap: Math.min(NAVIGATOR_MIN_ROW_GAP, floorGap),
  };
}

/** The rail never draws more buttons than this: 40 tab stops is already a lot. */
export const NAVIGATOR_MAX_TICKS = 40;
/** A 12px row plus a 2px gap: the tightest pitch that still reads as separate ticks. */
export const NAVIGATOR_MIN_PITCH = NAVIGATOR_ROW_HEIGHT + NAVIGATOR_MIN_ROW_GAP;

export interface NavigatorTick extends NavigatorTurn {
  /** 0-based index of the first turn behind this tick. */
  firstTurn: number;
  /** 0-based index of the last turn behind this tick, inclusive. */
  lastTurn: number;
}

/**
 * A transcript with hundreds of turns would otherwise turn the rail into a
 * solid line of 2px slivers with 2px hit areas. The cap grows with the measured
 * rail at a legible pitch and stops at `NAVIGATOR_MAX_TICKS`; before the rail is
 * measured (`availableHeight <= 0`) the full cap is the safe default.
 */
export function navigatorMaxTicks(availableHeight: number): number {
  if (!Number.isFinite(availableHeight) || availableHeight <= 0) return NAVIGATOR_MAX_TICKS;
  const fit = Math.floor(availableHeight / NAVIGATOR_MIN_PITCH);
  return Math.max(2, Math.min(NAVIGATOR_MAX_TICKS, fit));
}

function navigatorTickLabel(label: string, start: number, end: number): string {
  return start === end ? label : `第 ${start + 1}–${end + 1} 轮 · ${label}`;
}

/**
 * One tick per turn while they fit, otherwise evenly sized buckets. Buckets are
 * contiguous and non-empty, keep the first turn as their anchor (clicking the
 * tick jumps there), and take that turn's prompt as label and width hint.
 */
export function navigatorTicks(
  turns: ReadonlyArray<NavigatorTurn>,
  maxTicks: number,
): NavigatorTick[] {
  if (turns.length === 0) return [];
  const raw = Math.trunc(maxTicks);
  const limit = Math.max(1, Math.min(Number.isFinite(raw) ? raw : turns.length, turns.length));
  const ticks: NavigatorTick[] = [];
  for (let index = 0; index < limit; index += 1) {
    const start = Math.floor((index * turns.length) / limit);
    const end = Math.floor(((index + 1) * turns.length) / limit) - 1;
    const first = turns[start];
    if (first === undefined || end < start) continue;
    ticks.push({
      id: first.id,
      label: navigatorTickLabel(first.label, start, end),
      textLength: first.textLength,
      firstTurn: start,
      lastTurn: end,
    });
  }
  return ticks;
}
