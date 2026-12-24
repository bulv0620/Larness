import { SectionHeader } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("SectionHeader", () => {
  it("uses the group label hierarchy, indent and spacing", () => {
    render(
      <SectionHeader
        title="外观"
        description="选择主题与显示方式"
        action={<button type="button">编辑</button>}
      />,
    );
    const heading = screen.getByRole("heading", { level: 2, name: "外观" });
    expect(heading.className).toContain("ds-type-group-label");
    expect(heading.className).toContain("text-ds-ink-2");
    const wrapper = heading.closest("div.mb-2");
    expect(wrapper?.className).toContain("pl-1");
    expect(wrapper?.className).toContain("mb-2");
    expect(screen.getByText("选择主题与显示方式").className).toContain("text-ds-ink-2");
    expect(screen.getByRole("button", { name: "编辑" }).parentElement?.className).toContain(
      "min-h-11",
    );
    expect(screen.getByRole("button", { name: "编辑" }).parentElement?.className).toContain(
      "min-[900px]:min-h-7",
    );

    const view = render(<SectionHeader title="高级" as="h3" />);
    expect(screen.getByRole("heading", { level: 3, name: "高级" })).toBeInTheDocument();
    expect(view.container.querySelector("p")).toBeNull();
    expect(view.container.querySelector(".ds-type-caption")).toBeNull();
  });
});
