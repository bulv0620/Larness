import { IconButton } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("IconButton", () => {
  it("keeps the legacy 28px appearance by default", () => {
    render(
      <IconButton label="关闭">
        <span aria-hidden="true">×</span>
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "关闭" });
    expect(button.className).toContain("h-7");
    expect(button.className).toContain("w-7");
    expect(button).toHaveAttribute("title", "关闭");
    expect(button).toHaveAttribute("type", "button");
  });

  it("offers V3.2.1 sizes with a 44px hit area and accessible pressed state", () => {
    const { rerender } = render(
      <IconButton appearance="v321" size="sm" label="更多" active>
        <span aria-hidden="true">…</span>
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "更多" });
    expect(button.className).toContain("h-8");
    expect(button.className).toContain("w-8");
    expect(button.className).toContain("ds-tap-44");
    expect(button.className).toContain("ds-focus-ring");
    expect(button.className).toContain("bg-ds-selected");
    expect(button.className).toContain("text-ds-accent");
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button.className).not.toContain("dark:");

    rerender(
      <IconButton appearance="v321" size="md" label="更多">
        <span aria-hidden="true">…</span>
      </IconButton>,
    );
    expect(screen.getByRole("button", { name: "更多" }).className).toContain("h-8");
    expect(screen.getByRole("button", { name: "更多" }).className).toContain("w-8");
    expect(screen.getByRole("button", { name: "更多" }).className).toContain("ds-tap-44");
    expect(screen.getByRole("button", { name: "更多" })).not.toHaveAttribute("aria-pressed");

    rerender(
      <IconButton appearance="v321" size="lg" tone="danger" label="删除">
        <span aria-hidden="true">×</span>
      </IconButton>,
    );
    const danger = screen.getByRole("button", { name: "删除" });
    expect(danger.className).toContain("h-11");
    expect(danger.className).toContain("w-11");
    expect(danger.className).toContain("hover:bg-ds-danger-soft");
    expect(danger.className).toContain("hover:text-ds-danger");
  });

  it("handles click, keyboard and disabled state", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <IconButton appearance="v321" label="刷新" onClick={onClick}>
        <span aria-hidden="true">↻</span>
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "刷新" });
    await user.click(button);
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(2);

    rerender(
      <IconButton appearance="v321" label="刷新" disabled onClick={onClick}>
        <span aria-hidden="true">↻</span>
      </IconButton>,
    );
    await user.click(screen.getByRole("button", { name: "刷新" }));
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});
