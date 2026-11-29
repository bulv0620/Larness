import { describe, expect, it } from "vitest";
import { visibleHistoryRefs } from "./historyRefs";

describe("visibleHistoryRefs", () => {
  it("drops remote HEAD aliases because they duplicate the default branch", () => {
    expect(visibleHistoryRefs(["origin/HEAD", "origin/main", "upstream/HEAD"])).toEqual({
      shown: ["origin/main"],
      hidden: [],
    });
  });

  it("keeps a local branch that happens to be named HEAD-ish", () => {
    expect(visibleHistoryRefs(["HEAD", "origin/HEAD"])).toEqual({
      shown: ["HEAD"],
      hidden: [],
    });
  });

  it("spends the only default chip on the checked-out ref", () => {
    expect(visibleHistoryRefs(["origin/main", "HEAD -> main", "tag: v1"])).toEqual({
      shown: ["HEAD -> main"],
      hidden: ["origin/main", "tag: v1"],
    });
  });

  it("keeps Git's own order for the rest", () => {
    expect(visibleHistoryRefs(["tag: v1", "origin/main", "feat"], 3)).toEqual({
      shown: ["tag: v1", "origin/main", "feat"],
      hidden: [],
    });
  });

  it("dedupes repeated names", () => {
    expect(visibleHistoryRefs(["main", "main", "origin/main"], 2)).toEqual({
      shown: ["main", "origin/main"],
      hidden: [],
    });
  });

  it("collapses everything beyond the cap", () => {
    const refs = Array.from({ length: 6 }, (_, index) => `branch-${index}`);
    expect(visibleHistoryRefs(refs, 2)).toEqual({
      shown: ["branch-0", "branch-1"],
      hidden: ["branch-2", "branch-3", "branch-4", "branch-5"],
    });
  });

  it("handles empty input and a zero cap", () => {
    expect(visibleHistoryRefs([])).toEqual({ shown: [], hidden: [] });
    expect(visibleHistoryRefs(["main"], 0)).toEqual({ shown: [], hidden: ["main"] });
  });
});
