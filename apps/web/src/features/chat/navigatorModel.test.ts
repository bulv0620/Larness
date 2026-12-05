import { describe, expect, it } from "vitest";
import {
  activeNavigatorIndex,
  navigatorLabel,
  navigatorRailMetrics,
  navigatorTickWidth,
  navigatorTurns,
} from "./navigatorModel";

describe("navigatorLabel", () => {
  it("collapses whitespace into one line", () => {
    expect(navigatorLabel("  修\n\n复   登录  ")).toBe("修 复 登录");
  });

  it("keeps short prompts intact and truncates long ones at 48 characters", () => {
    expect(navigatorLabel("检查登录页")).toBe("检查登录页");
    const long = "一".repeat(49);
    expect(navigatorLabel(long)).toBe(`${"一".repeat(48)}…`);
    expect(navigatorLabel("一".repeat(48))).toBe("一".repeat(48));
  });

  it("names an automatic continuation by what the transcript shows", () => {
    expect(navigatorLabel("Work state checkpoint\nfiles: a.ts")).toBe("自动继续上一轮工作");
  });

  it("falls back to a label for an empty prompt", () => {
    expect(navigatorLabel(" \n ")).toBe("空消息");
  });
});

describe("navigatorTickWidth", () => {
  it("starts at 12px and grows with the prompt length up to 30px", () => {
    expect(navigatorTickWidth(0)).toBe(12);
    expect(navigatorTickWidth(-10)).toBe(12);
    const short = navigatorTickWidth(10);
    const medium = navigatorTickWidth(100);
    expect(short).toBeGreaterThan(12);
    expect(medium).toBeGreaterThan(short);
    expect(navigatorTickWidth(1_000_000)).toBe(30);
  });
});

describe("navigatorTurns", () => {
  it("takes one tick from each group that has a visible user prompt", () => {
    const turns = navigatorTurns([
      { id: "turn-1", users: [{ text: "第一个问题" }, { text: "Work state checkpoint" }] },
      { id: "turn-2", users: [] },
      { id: "turn-3", users: [{ text: "第三个问题，比第一个长很多" }] },
    ]);

    expect(turns).toEqual([
      { id: "turn-1", label: "第一个问题", textLength: 5 },
      { id: "turn-3", label: "第三个问题，比第一个长很多", textLength: 13 },
    ]);
  });
});

describe("navigatorRailMetrics", () => {
  it("keeps a fixed 12px row and 6px gap while the stack fits", () => {
    expect(navigatorRailMetrics(0, 252)).toEqual({ rowHeight: 12, gap: 6 });
    expect(navigatorRailMetrics(1, 252)).toEqual({ rowHeight: 12, gap: 6 });
    expect(navigatorRailMetrics(3, 252)).toEqual({ rowHeight: 12, gap: 6 });
    expect(navigatorRailMetrics(3, 48)).toEqual({ rowHeight: 12, gap: 6 });
  });

  it("falls back to the fixed pitch before the rail is measured", () => {
    expect(navigatorRailMetrics(40, 0)).toEqual({ rowHeight: 12, gap: 6 });
  });

  it("gives up the gap before the row height", () => {
    expect(navigatorRailMetrics(3, 40)).toEqual({ rowHeight: 12, gap: 2 });
    expect(navigatorRailMetrics(10, 100)).toEqual({ rowHeight: 8, gap: 2 });
  });

  it("keeps a 2px row when even the minimum gap cannot fit", () => {
    expect(navigatorRailMetrics(60, 100)).toEqual({ rowHeight: 2, gap: 0 });
  });
});

describe("activeNavigatorIndex", () => {
  it("returns null when there is nothing to navigate", () => {
    expect(activeNavigatorIndex([], 0, 300, false)).toBeNull();
    expect(activeNavigatorIndex([null, null], 0, 300, false)).toBeNull();
  });

  it("picks the last turn that reached the top of the viewport", () => {
    expect(activeNavigatorIndex([0, 300, 600], 0, 300, false)).toBe(0);
    expect(activeNavigatorIndex([0, 300, 600], 300, 300, false)).toBe(1);
    expect(activeNavigatorIndex([0, 300, 600], 600, 300, false)).toBe(2);
  });

  it("keeps the last turn active at the bottom and skips missing anchors", () => {
    expect(activeNavigatorIndex([0, 300, 600], 100, 300, true)).toBe(2);
    expect(activeNavigatorIndex([null, 300, 600], 0, 300, false)).toBe(1);
    expect(activeNavigatorIndex([0, 300, null], 0, 300, true)).toBe(1);
  });
});
