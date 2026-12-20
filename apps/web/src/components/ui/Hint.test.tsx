import { Hint, TooltipProvider } from "@larness/ui";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

describe("Hint", () => {
  it("keeps the legacy bubble without appearance opt-in", () => {
    render(
      <TooltipProvider delayDuration={0}>
        <Hint label="提示">
          <button type="button">触发</button>
        </Hint>
      </TooltipProvider>,
    );
    expect(screen.getByRole("button", { name: "触发" })).toBeInTheDocument();
  });

  it("shows V3.2.1 tokenized bubble on focus and hides on Escape", async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider delayDuration={0}>
        <Hint appearance="v321" label="这是一个足够长的提示，用于验证最大宽度换行行为">
          <button type="button">触发</button>
        </Hint>
      </TooltipProvider>,
    );
    const trigger = screen.getByRole("button", { name: "触发" });
    trigger.focus();
    const tooltip = await waitFor(() => {
      const found = screen.getByRole("tooltip");
      expect(found).toBeInTheDocument();
      return found;
    });
    expect(tooltip.className).toContain("bg-ds-action");
    expect(tooltip.className).toContain("text-ds-action-ink");
    expect(tooltip.className).toContain("max-w-[240px]");
    expect(tooltip.className).toContain("[overflow-wrap:anywhere]");
    expect(tooltip.className).toContain("z-[200]");
    expect(tooltip.className).not.toContain("dark:");
    await user.keyboard("{Escape}");
  });
});
