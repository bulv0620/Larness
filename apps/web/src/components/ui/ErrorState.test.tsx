import { ErrorState } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("ErrorState", () => {
  it("renders danger and warning banners with icon, title, reason and action", () => {
    const { container, rerender } = render(
      <ErrorState
        tone="danger"
        banner
        title="目录读取失败"
        description="请检查目录权限后重试。"
        action={<button type="button">重试</button>}
      />,
    );
    const title = screen.getByText("目录读取失败");
    const root = container.firstElementChild;
    expect(root?.className).toContain("rounded-[14px]");
    expect(root?.className).toContain("bg-ds-danger-surface");
    expect(root?.className).toContain("border-ds-danger-border");
    expect(title.className).toContain("text-[13.5px]");
    expect(screen.getByText("请检查目录权限后重试。").className).toContain(
      "[overflow-wrap:anywhere]",
    );
    expect(root?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "重试" })).toBeInTheDocument();
    expect(root).not.toHaveAttribute("role");

    rerender(
      <ErrorState
        tone="warning"
        banner
        title="部分模型额度受限"
        description={"原因说明".repeat(80)}
      />,
    );
    const warning = container.firstElementChild;
    expect(warning?.className).toContain("bg-ds-warning-soft");
    expect(warning?.className).not.toContain("bg-ds-danger-surface");
    expect(screen.getByText(/原因说明/).className).toContain("[overflow-wrap:anywhere]");
  });

  it("renders no empty description node when the reason is omitted", () => {
    const { container } = render(<ErrorState title="保存失败" />);
    expect(screen.getByText("保存失败")).toBeInTheDocument();
    expect(container.querySelectorAll("p")).toHaveLength(1);
    expect(container.querySelector(".ds-type-caption")).toBeNull();
  });

  it("supports block layout with custom icon and no exception formatting", () => {
    const { container } = render(
      <ErrorState
        tone="danger"
        title="服务不可用"
        description="请确认 Larness 正在运行后重试。"
        icon={<span data-testid="custom-icon">!</span>}
      />,
    );
    const root = container.firstElementChild;
    expect(root?.className).toContain("rounded-ds-group");
    expect(root?.className).toContain("bg-ds-content");
    expect(root?.className).not.toContain("border-ds-danger-border");
    expect(screen.getByTestId("custom-icon")).toBeInTheDocument();
    expect(container.textContent).not.toContain("Error:");
  });
});
