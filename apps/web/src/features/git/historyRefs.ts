/**
 * Which refs a history row can afford to show.
 *
 * A 340px sidebar cannot host `HEAD -> main`, `origin/HEAD`, `origin/main` and
 * a tag next to the subject without truncating the subject to nothing, so the
 * row keeps at most `max` chips and folds the rest into `+N`.
 *
 * `<remote>/HEAD` is a symbolic alias for that remote's default branch, so it
 * always duplicates another ref of the same row — dropping it loses nothing.
 */

/**
 * Chips rendered inline; the rest become a `+N` chip.
 *
 * One is deliberate: the lane graph, the chevron and the ref chip all sit in
 * the same 268px, so a second chip costs the subject a whole word. The
 * checked-out ref wins the slot; everything else is one hover away.
 */
export const MAX_HISTORY_REFS = 1;

function isRemoteHead(ref: string): boolean {
  return /^[^/]+\/HEAD$/.test(ref);
}

export interface VisibleHistoryRefs {
  shown: string[];
  hidden: string[];
}

export function visibleHistoryRefs(
  refs: readonly string[],
  max: number = MAX_HISTORY_REFS,
): VisibleHistoryRefs {
  const cleaned: string[] = [];
  for (const ref of refs) {
    if (isRemoteHead(ref)) continue;
    if (cleaned.includes(ref)) continue;
    cleaned.push(ref);
  }
  // The checked-out ref must survive the cap; everything else keeps Git's order.
  const ordered = [
    ...cleaned.filter((ref) => ref.startsWith("HEAD -> ")),
    ...cleaned.filter((ref) => !ref.startsWith("HEAD -> ")),
  ];
  const limit = Math.max(0, Math.trunc(max));
  return { shown: ordered.slice(0, limit), hidden: ordered.slice(limit) };
}
