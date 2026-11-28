import { describe, expect, it } from "vitest";
import { LANE_WIDTH, laneColorClass, layoutGitGraph } from "@/features/git/gitGraph";

const oid = (character: string) => character.repeat(40);

function graph(entries: [hash: string, ...parents: string[]][]) {
  return layoutGitGraph(entries.map(([hash, ...parents]) => ({ hash, parents })));
}

describe("layoutGitGraph", () => {
  it("keeps a linear history in a single lane", () => {
    const [newest, middle, oldest] = ["c", "b", "a"].map(oid);
    const layout = graph([[newest, middle], [middle, oldest], [oldest]]);

    expect(layout.lanes).toBe(1);
    expect(layout.rows).toEqual([
      { hash: newest, lane: 0, incoming: [], outgoing: [0], through: [] },
      { hash: middle, lane: 0, incoming: [0], outgoing: [0], through: [] },
      { hash: oldest, lane: 0, incoming: [0], outgoing: [], through: [] },
    ]);
  });

  it("opens a side lane for a merge and closes it on the shared ancestor", () => {
    const [merge, onMain, onFeature, base] = ["d", "c", "b", "a"].map(oid);
    const layout = graph([[merge, onMain, onFeature], [onMain, base], [onFeature, base], [base]]);

    expect(layout.lanes).toBe(2);
    expect(layout.rows).toEqual([
      { hash: merge, lane: 0, incoming: [], outgoing: [0, 1], through: [] },
      // The feature lane waits on the right while main advances on the left.
      { hash: onMain, lane: 0, incoming: [0], outgoing: [0], through: [1] },
      { hash: onFeature, lane: 1, incoming: [1], outgoing: [1], through: [0] },
      // Both lanes converge into one dot: the shared base.
      { hash: base, lane: 0, incoming: [0, 1], outgoing: [], through: [] },
    ]);
  });

  it("is prefix stable so loading another page never reshuffles rendered rows", () => {
    const commits = [
      { hash: oid("j"), parents: [oid("h"), oid("i")] },
      { hash: oid("i"), parents: [oid("g")] },
      { hash: oid("h"), parents: [oid("f"), oid("g")] },
      { hash: oid("g"), parents: [oid("f")] },
      { hash: oid("f"), parents: [oid("e"), oid("d")] },
      { hash: oid("e"), parents: [oid("d")] },
      { hash: oid("d"), parents: [] },
    ];
    const full = layoutGitGraph(commits);
    expect(full.rows).toHaveLength(commits.length);

    for (let length = 1; length <= commits.length; length++) {
      expect(layoutGitGraph(commits.slice(0, length)).rows).toEqual(full.rows.slice(0, length));
    }
  });

  it("reuses freed lanes instead of widening with every merged branch", () => {
    // Four sequential "branch out and merge back" cycles over one root.
    const layout = graph([
      [oid("f"), oid("e"), oid("d")],
      [oid("e"), oid("c")],
      [oid("d"), oid("c")],
      [oid("c"), oid("b"), oid("9")],
      [oid("b"), oid("8")],
      [oid("9"), oid("8")],
      [oid("8"), oid("7"), oid("6")],
      [oid("7"), oid("5")],
      [oid("6"), oid("5")],
      [oid("5"), oid("4"), oid("3")],
      [oid("4"), oid("2")],
      [oid("3"), oid("2")],
      [oid("2")],
    ]);

    expect(layout.lanes).toBe(2);
    expect(layout.rows.filter((row) => row.outgoing.length === 2)).toHaveLength(4);
    // Every cycle closes both lanes back into the lane-0 dot.
    expect(layout.rows.at(-1)).toEqual({
      hash: oid("2"),
      lane: 0,
      incoming: [0, 1],
      outgoing: [],
      through: [],
    });
  });

  it("places a nested merge's new lane to the right of live lanes", () => {
    const [top, nested, sideBranch, sideOfNested, mainParent, base] = [
      "f",
      "e",
      "d",
      "b",
      "c",
      "a",
    ].map(oid);
    const layout = graph([
      [top, nested, sideBranch],
      [nested, mainParent, sideOfNested],
      [sideBranch, base],
      [sideOfNested, base],
      [mainParent, base],
      [base],
    ]);

    expect(layout.lanes).toBe(3);
    expect(layout.rows[1]).toEqual({
      hash: nested,
      lane: 0,
      incoming: [0],
      // The side branch keeps lane 1, so the nested merge opens lane 2.
      outgoing: [0, 2],
      through: [1],
    });
    expect(layout.rows[2]).toEqual({
      hash: sideBranch,
      lane: 1,
      incoming: [1],
      outgoing: [1],
      through: [0, 2],
    });
    // Three lanes waiting for one base collapse into a single dot.
    expect(layout.rows.at(-1)).toEqual({
      hash: base,
      lane: 0,
      incoming: [0, 1, 2],
      outgoing: [],
      through: [],
    });
  });

  it("gives the root commit no outgoing edge", () => {
    const layout = graph([[oid("a")]]);
    expect(layout.lanes).toBe(1);
    expect(layout.rows).toEqual([
      { hash: oid("a"), lane: 0, incoming: [], outgoing: [], through: [] },
    ]);
  });

  it("ignores parents that were already rendered instead of leaving dangling lanes", () => {
    const [first, second] = [oid("b"), oid("a")];
    const layout = graph([
      [first, second],
      // Not strict topo order: `second` is already rendered above.
      [second, first],
    ]);

    expect(layout.lanes).toBe(1);
    expect(layout.rows[1]?.outgoing).toEqual([]);
  });

  it("handles empty input and repeated commits without throwing", () => {
    expect(layoutGitGraph([])).toEqual({ lanes: 0, rows: [] });

    const hash = oid("c");
    const layout = layoutGitGraph([
      { hash, parents: [oid("a")] },
      { hash, parents: [oid("a")] },
      { hash: oid("a"), parents: [] },
    ]);
    expect(layout.rows.map((row) => row.hash)).toEqual([hash, hash, oid("a")]);
    expect(layout.lanes).toBe(2);
    // The repeated commit still resolves the shared parent into one dot.
    expect(layout.rows.at(-1)?.incoming).toEqual([0, 1]);
  });

  it("cycles lane colours over existing semantic tokens", () => {
    expect(LANE_WIDTH).toBe(10);
    expect(laneColorClass(0)).toBe("text-accent");
    expect(new Set([0, 1, 2, 3].map(laneColorClass)).size).toBe(4);
    expect(laneColorClass(4)).toBe(laneColorClass(0));
    expect([0, 1, 2, 3].map(laneColorClass)).not.toContain("text-danger");
  });
});
