import { SelectorOption } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Folder } from "lucide-react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

describe("SelectorOption", () => {
  it("renders popover geometry, selected surface, description and trailing check", () => {
    render(
      <SelectorOption
        variant="popover"
        selected
        leading={<Folder size={17} aria-hidden="true" />}
        title="很长的项目名称用于验证完整可读"
        description="3 个会话"
        trailing={<span data-testid="check">✓</span>}
      />,
    );
    const option = screen.getByRole("button", {
      name: /很长的项目名称用于验证完整可读 3 个会话/,
    });
    expect(option.className).toContain("min-h-[36px]");
    expect(option.className).toContain("rounded-[13px]");
    expect(option.className).toContain("px-2");
    expect(option.className).toContain("bg-ds-selected");
    expect(option.className).not.toContain("truncate");
    expect(screen.getByText("很长的项目名称用于验证完整可读").className).toContain(
      "ds-wrap-anywhere",
    );
    expect(screen.getByText("很长的项目名称用于验证完整可读").className).toContain("font-[550]");
    expect(screen.getByText("很长的项目名称用于验证完整可读").className).toContain("text-[14px]");
    expect(screen.getByText("3 个会话").className).toContain("text-[12px]");
    expect(screen.getByTestId("check")).toBeInTheDocument();
  });

  it("renders sheet geometry and keeps selected options clear of hover and focus styling", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    const ref = createRef<HTMLButtonElement>();
    render(
      <SelectorOption
        ref={ref}
        variant="sheet"
        selected
        leading={<Folder size={17} aria-hidden="true" />}
        title="Alpha"
        description="1 个会话"
        onClick={onClick}
      />,
    );
    const option = screen.getByRole("button", { name: /Alpha 1 个会话/ });
    expect(option.className).toContain("min-h-[52px]");
    expect(option.className).toContain("rounded-[14px]");
    expect(option.className).toContain("px-2.5");
    expect(option.className).toContain("py-1.5");
    expect(option.className).toContain("bg-ds-selected");
    expect(option.className).toContain("ds-focus-ring");
    await user.click(option);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(ref.current).toBe(option);
  });

  it("supports disabled and custom menu roles", () => {
    render(
      <SelectorOption
        variant="sheet"
        disabled
        role="menuitemradio"
        aria-checked="false"
        title="暂不可用"
        description="不可选择"
      />,
    );
    const option = screen.getByRole("menuitemradio", { name: /暂不可用 不可选择/ });
    expect(option).toBeDisabled();
    expect(option).toHaveAttribute("aria-checked", "false");
    expect(option.className).toContain("cursor-not-allowed");
    expect(option.className).toContain("text-ds-disabled");
    expect(option.className).not.toContain("bg-ds-selected");
  });
});
