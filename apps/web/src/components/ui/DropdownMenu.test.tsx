import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

function Example({ onSelect }: { onSelect?: (value: string) => void }) {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger>打开菜单</DropdownMenuTrigger>
      <DropdownMenuContent appearance="v321" align="start">
        <DropdownMenuLabel>分组</DropdownMenuLabel>
        <DropdownMenuItem
          leading={<span aria-hidden="true">•</span>}
          onSelect={() => onSelect?.("a")}
        >
          菜单项 A
        </DropdownMenuItem>
        <DropdownMenuItem danger onSelect={() => onSelect?.("danger")}>
          删除
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value="one">
          <DropdownMenuRadioItem value="one">选项一</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="two">选项二</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

describe("DropdownMenu v321", () => {
  it("tokenizes content, items, labels, separators and selected indicators", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<Example onSelect={onSelect} />);
    const menu = await screen.findByRole("menu");
    expect(menu.className).toContain("rounded-[15px]");
    expect(menu.className).toContain("bg-ds-content");
    expect(menu.className).toContain("shadow-ds-float");
    expect(menu.className).toContain("z-[200]");
    expect(menu.className).not.toContain("dark:");

    const item = screen.getByRole("menuitem", { name: /菜单项 A/ });
    expect(item.className).toContain("min-h-[38px]");
    expect(item.className).toContain("max-[899px]:min-h-11");
    expect(item.className).toContain("text-ds-ink");
    expect(item.className).toContain("data-[highlighted]:bg-ds-hover");
    const danger = screen.getByRole("menuitem", { name: "删除" });
    expect(danger.className).toContain("data-[highlighted]:bg-ds-danger-soft");
    expect(danger.className).toContain("data-[highlighted]:text-ds-danger");

    expect(screen.getByText("分组").className).toContain("text-ds-ink-2");
    expect(screen.getByRole("separator").className).toContain("bg-ds-divider");
    const radio = screen.getByRole("menuitemradio", { name: "选项一" });
    expect(radio.className).toContain("data-[state=checked]:bg-ds-selected");
    expect(radio.className).toContain("data-[state=checked]:text-ds-brand");
    expect(screen.getByTestId("dropdown-radio-check")).toBeInTheDocument();

    await user.click(item);
    expect(onSelect).toHaveBeenCalledWith("a");
  });
});
