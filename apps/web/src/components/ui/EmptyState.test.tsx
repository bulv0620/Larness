import { EmptyState } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("EmptyState", () => {
  it("renders the neutral icon container, copy and single action", () => {
    const { container } = render(
      <EmptyState
        icon={<svg aria-hidden="true" />}
        title="暂无自动化任务"
        description="创建任务后可按计划运行并保留最近执行记录。"
        action={<button type="button">新建任务</button>}
      />,
    );
    const root = container.firstElementChild;
    expect(root?.className).toContain("pt-[52px]");
    const iconBox = root?.querySelector('[aria-hidden="true"]');
    expect(iconBox?.className).toContain("size-[52px]");
    expect(iconBox?.className).toContain("rounded-[16px]");
    expect(iconBox?.className).toContain("bg-ds-secondary");
    expect(screen.getByText("暂无自动化任务").className).toContain("text-[17px]");
    expect(screen.getByText("创建任务后可按计划运行并保留最近执行记录。").className).toContain(
      "max-w-[300px]",
    );
    expect(screen.getByRole("button", { name: "新建任务" })).toBeInTheDocument();
    expect(root?.className).not.toContain("shadow");
  });

  it("renders no description placeholder when only a title is provided", () => {
    const { container } = render(<EmptyState title="暂无会话" />);
    expect(screen.getByText("暂无会话")).toBeInTheDocument();
    expect(container.querySelectorAll("p")).toHaveLength(1);
    expect(container.querySelector(".ds-type-caption")).toBeNull();
  });

  it("supports compact and long copy layouts", () => {
    const { container } = render(
      <EmptyState size="compact" title="暂无日志" description={"很长的空态说明".repeat(30)} />,
    );
    const root = container.firstElementChild;
    expect(root?.className).toContain("py-6");
    expect(screen.getByText(/很长的空态说明/).className).toContain("ds-wrap-pretty");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
