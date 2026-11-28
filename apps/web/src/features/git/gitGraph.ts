/**
 * Lane layout for the commit history graph.
 *
 * The input is exactly what `GET /git/log` already returns: commits in
 * `--topo-order`, every parent after its children. Nothing here knows about
 * pixels, React or pagination — the same list always produces the same rows,
 * and appending a page cannot change the rows above it.
 */

/** Horizontal pixels reserved per lane. */
export const LANE_WIDTH = 10;

/** Column colours cycle through existing semantic tokens; colour means column, not state. */
const LANE_COLORS = ["text-accent", "text-warning", "text-success", "text-ink-3"] as const;

export function laneColorClass(lane: number): string {
  const index = ((lane % LANE_COLORS.length) + LANE_COLORS.length) % LANE_COLORS.length;
  return LANE_COLORS[index] ?? LANE_COLORS[0];
}

export interface GitGraphCommit {
  hash: string;
  /** Parent OIDs in Git's own order; the first parent continues the current lane. */
  parents: readonly string[];
}

export interface GitGraphRow {
  hash: string;
  /** Column of the commit dot. */
  lane: number;
  /** Columns whose line comes from the row above and ends in the dot. */
  incoming: number[];
  /** Columns whose line starts at the dot and continues below. */
  outgoing: number[];
  /** Columns whose line crosses the whole row untouched. */
  through: number[];
}

export interface GitGraph {
  /** Widest row. Every row reserves this many columns so the text never jogs. */
  lanes: number;
  rows: GitGraphRow[];
}

/**
 * Leftmost empty column at or after `from`, or the end of the lane list.
 * Reusing freed columns keeps the width bounded by the number of branches that
 * are alive at the same time rather than the number of branches in history.
 */
function firstFree(lanes: readonly (string | null)[], from: number): number {
  for (let index = Math.max(0, from); index < lanes.length; index++) {
    if (lanes[index] === null) return index;
  }
  return lanes.length;
}

export function layoutGitGraph(commits: readonly GitGraphCommit[]): GitGraph {
  /** lanes[i] is the commit column i is waiting for; null is a free column. */
  const lanes: (string | null)[] = [];
  const seen = new Set<string>();
  const rows: GitGraphRow[] = [];
  let width = 0;

  for (const commit of commits) {
    const before = lanes.slice();
    let lane = before.indexOf(commit.hash);
    // A commit nobody waits for is a branch tip: take the leftmost free column.
    if (lane === -1) lane = firstFree(lanes, 0);

    const incoming: number[] = [];
    for (let index = 0; index < before.length; index++) {
      if (before[index] === commit.hash) incoming.push(index);
    }

    // The dot consumes its column and absorbs every other lane that was
    // waiting for the same commit (criss-cross merges, duplicated parents).
    lanes[lane] = null;
    for (const index of incoming) {
      if (index !== lane) lanes[index] = null;
    }

    const outgoing: number[] = [];
    const [first, ...rest] = commit.parents;
    if (first !== undefined && !seen.has(first)) {
      lanes[lane] = first;
      outgoing.push(lane);
    }
    for (const parent of new Set(rest)) {
      if (parent === first || seen.has(parent)) continue;
      // A merge edge either joins a lane already waiting for that parent or
      // opens a new one to the right of the dot, never to its left.
      let slot = lanes.indexOf(parent);
      if (slot === -1) slot = firstFree(lanes, lane + 1);
      lanes[slot] = parent;
      outgoing.push(slot);
    }

    const through: number[] = [];
    for (let index = 0; index < Math.max(before.length, lanes.length); index++) {
      if (index === lane) continue;
      const expected = before[index] ?? null;
      if (expected !== null && expected === (lanes[index] ?? null)) through.push(index);
    }
    // Trailing free columns carry no information; dropping them keeps the
    // row widths (and therefore the reserved graph width) tight.
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) lanes.pop();

    seen.add(commit.hash);
    width = Math.max(width, lane + 1);
    for (const index of [...incoming, ...outgoing, ...through]) {
      width = Math.max(width, index + 1);
    }
    rows.push({ hash: commit.hash, lane, incoming, outgoing, through });
  }

  return { lanes: width, rows };
}
