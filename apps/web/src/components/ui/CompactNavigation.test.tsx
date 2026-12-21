import { CompactNavigation } from "@larness/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("CompactNavigation", () => {
  it("uses the three-column mobile geometry with real back and actions", async () => {
    const onBack = vi.fn();
    const user = userEvent.setup();
    render(
      <CompactNavigation
        title="连接详情"
        back={{ label: "模型与凭据", onClick: onBack }}
        actions={<button type="button">编辑</button>}
      />,
    );
    const nav = screen.getByRole("heading", { level: 1, name: "连接详情" }).parentElement;
    expect(nav?.className).toContain("grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)]");
    expect(nav?.className).toContain("h-[52px]");
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("text-center");
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("text-[17px]");
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("whitespace-nowrap");
    expect(screen.getByRole("heading", { level: 1 }).className).not.toContain("truncate");
    const back = screen.getByRole("button", { name: "模型与凭据" });
    expect(back.className).toContain("min-h-11");
    expect(back.className).toContain("min-w-11");
    expect(back.className).toContain("ds-focus-ring");
    const backLabel = within(back).getByText("模型与凭据");
    expect(backLabel).toHaveClass("whitespace-nowrap");
    expect(backLabel).not.toHaveClass("truncate");
    await user.click(back);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "编辑" })).toBeInTheDocument();
  });

  it("supports link backs for real navigation", () => {
    render(
      <CompactNavigation
        title="日志"
        back={{ label: "详情", href: "#detail" }}
        className="test-nav"
      />,
    );
    const link = screen.getByRole("link", { name: "详情" });
    expect(link).toHaveAttribute("href", "#detail");
    expect(link.parentElement?.parentElement?.className).toContain("test-nav");
  });
});
