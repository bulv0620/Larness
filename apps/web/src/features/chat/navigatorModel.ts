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
