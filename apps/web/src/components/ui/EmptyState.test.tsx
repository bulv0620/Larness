import { EmptyState } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("EmptyState", () => {
  it("centers an icon, a single short title and an optional action", () => {
    const { container } = render(
      <EmptyState
        icon={<svg aria-hidden="true" />}
        title="暂无自动化任务"
        action={<button type="button">新建任务</button>}
      />,
    );
    const root = container.firstElementChild;
    expect(root).toHaveAttribute("data-empty-state", "true");
    expect(root?.className).toContain("items-center");
    expect(root?.className).toContain("justify-center");
    expect(root?.className).toContain("min-h-[240px]");
    expect(root?.className).toContain("flex-1");
    const iconBox = root?.querySelector('[aria-hidden="true"]');
    expect(iconBox?.className).toContain("size-[44px]");
    expect(iconBox?.className).toContain("rounded-[14px]");
    expect(iconBox?.className).toContain("bg-ds-secondary");
    expect(screen.getByText("暂无自动化任务").className).toContain("text-[14px]");
    expect(screen.getByText("暂无自动化任务")).toHaveClass("text-ds-ink-2", "font-normal");
    expect(screen.getByRole("button", { name: "新建任务" })).toBeInTheDocument();
    expect(root?.querySelectorAll("p")).toHaveLength(1);
    expect(root?.querySelector(".ds-type-caption")).toBeNull();
    expect(root?.className).not.toContain("shadow");
  });

  it("renders no placeholder nodes when only a title is provided", () => {
    const { container } = render(<EmptyState title="暂无会话" />);
    expect(screen.getByText("暂无会话")).toBeInTheDocument();
    expect(container.querySelectorAll("p")).toHaveLength(1);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(container.querySelector("button")).toBeNull();
  });

  it("supports compact and inverse surfaces without extra helper copy", () => {
    const { container, rerender } = render(
      <EmptyState
        size="compact"
        title="暂无日志"
        action={<button type="button">新建终端</button>}
      />,
    );
    const root = container.firstElementChild;
    expect(root?.className).toContain("min-h-[180px]");
    expect(root?.className).toContain("py-6");
    expect(screen.getByText("暂无日志").className).toContain("text-[13px]");
    expect(screen.queryByRole("button", { name: "新建终端" })).toBeInTheDocument();

    rerender(
      <EmptyState tone="inverse" icon={<svg aria-hidden="true" />} title="暂无运行中的终端" />,
    );
    const inverse = container.firstElementChild;
    expect(inverse?.className).toContain("[color:var(--res-term-ink,#e6e9ef)]");
    expect(inverse?.querySelector('[aria-hidden="true"]')?.className).toContain(
      "[background:rgba(255,255,255,0.08)]",
    );
  });
});
