import { GroupedList, ListRow } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("GroupedList", () => {
  it("renders the white rounded group without shadow and supports ul semantics", () => {
    const { rerender } = render(
      <GroupedList aria-label="外观设置" as="ul">
        <ListRow as="li" title="主题" selected />
      </GroupedList>,
    );
    const list = screen.getByRole("list", { name: "外观设置" });
    expect(list.tagName).toBe("UL");
    expect(list.className).toContain("rounded-ds-group");
    expect(list.className).toContain("bg-ds-content");
    expect(list.className).toContain("overflow-hidden");
    expect(list.className).not.toContain("shadow");

    rerender(
      <GroupedList aria-label="分组" as="div">
        <ListRow title="第一项" />
      </GroupedList>,
    );
    const group = screen.getByLabelText("分组");
    expect(group.className).toContain("rounded-ds-group");
  });
});
