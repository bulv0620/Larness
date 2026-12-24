import { ListRow, Switch } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("ListRow", () => {
  it("renders single/double line geometry, leading and trailing slots and selected state", () => {
    const { rerender } = render(
      <ListRow
        leading={<span data-testid="icon">◎</span>}
        title="自动更新"
        subtitle="在后台检查新版本"
        meta="已开启"
        trailing={<span>→</span>}
        selected
      />,
    );
    const title = screen.getByText("自动更新");
    const row = title.closest(".ds-list-row");
    expect(row?.className).toContain("min-h-[68px]");
    expect(row?.className).toContain("min-[900px]:min-h-[56px]");
    expect(row?.className).toContain("px-3.5");
    expect(row?.className).toContain("gap-3");
    expect(row?.className).toContain("bg-ds-selected");
    expect(row?.className).toContain("hover:bg-ds-selected");
    expect(row?.getAttribute("data-selected")).toBe("true");
    expect(row?.getAttribute("aria-current")).toBe("true");
    expect(row?.getAttribute("data-leading")).toBe("true");
    expect(title.className).toContain("ds-type-list");
    expect(title.className).toContain("text-current");
    expect(title.className).toContain("ds-wrap-pretty");
    expect(title.className).not.toContain("truncate");
    expect(screen.getByText("在后台检查新版本").className).toContain("text-ds-ink-2");
    expect(screen.getByText("已开启").className).toContain("text-ds-ink-2");
    expect(screen.getByTestId("icon")).toBeInTheDocument();

    rerender(<ListRow title="单行" />);
    expect(screen.getByText("单行").closest(".ds-list-row")?.className).toContain("min-h-[54px]");
    expect(screen.getByText("单行").closest(".ds-list-row")?.className).toContain(
      "min-[900px]:min-h-[36px]",
    );
    expect(
      screen.getByText("单行").closest(".ds-list-row")?.querySelector(".ds-type-caption"),
    ).toBeNull();
    expect(screen.getByText("单行").closest(".ds-list-row")?.getAttribute("data-leading")).toBe(
      "false",
    );
  });

  it("uses button/a/li semantics with keyboard and disabled handling", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ListRow title="按钮行" onClick={onSelect} />);
    const button = screen.getByRole("button", { name: "按钮行" });
    expect(button.className).toContain("ds-focus-ring-inset");
    button.focus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);

    rerender(<ListRow title="链接行" href="#detail" />);
    const link = screen.getByRole("link", { name: "链接行" });
    expect(link).toHaveAttribute("href", "#detail");

    rerender(<ListRow as="li" title="列表项" />);
    expect(screen.getByRole("listitem")).toHaveTextContent("列表项");

    rerender(<ListRow title="禁用行" disabled onClick={onSelect} />);
    const disabled = screen.getByRole("button", { name: "禁用行" });
    expect(disabled).toBeDisabled();
    expect(disabled.className).toContain("text-ds-disabled");
  });

  it("keeps switch clicking independent from row navigation", async () => {
    const onRow = vi.fn();
    const onToggle = vi.fn();
    const user = userEvent.setup();
    render(
      <ListRow
        title="后台任务"
        onClick={onRow}
        trailing={<Switch checked={false} onCheckedChange={onToggle} aria-label="启用后台任务" />}
      />,
    );
    await user.click(screen.getByRole("switch", { name: "启用后台任务" }));
    expect(onToggle).toHaveBeenCalledWith(true);
    expect(onRow).not.toHaveBeenCalled();
  });
});
