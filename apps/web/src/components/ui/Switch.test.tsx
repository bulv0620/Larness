import { Switch } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

function Row({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: test-only row wrapper verifies bubbling
    <div role="button" tabIndex={0} onClick={onClick} onKeyDown={() => undefined}>
      {children}
    </div>
  );
}

describe("Switch", () => {
  it("exposes switch semantics, toggles on click and keyboard and keeps hit area", async () => {
    const onCheckedChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Switch checked={false} onCheckedChange={onCheckedChange} aria-label="启用通知" />,
    );
    const control = screen.getByRole("switch", { name: "启用通知" });
    expect(control).toHaveAttribute("aria-checked", "false");
    expect(control.className).toContain("min-h-8");
    expect(control.className).toContain("max-[899px]:min-h-11");
    expect(control.className).toContain("ds-focus-ring");
    expect(control.querySelector("[data-switch-track]")?.className).toContain("w-[46px]");
    expect(control.querySelector("[data-switch-track]")?.className).toContain("h-7");
    expect(control.querySelector("[data-switch-track]")?.className).toContain("bg-ds-interactive");
    expect(control.className).not.toContain("dark:");

    await user.click(control);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    control.focus();
    await user.keyboard(" ");
    expect(onCheckedChange).toHaveBeenCalledTimes(2);

    rerender(<Switch checked onCheckedChange={onCheckedChange} aria-label="启用通知" />);
    const checked = screen.getByRole("switch", { name: "启用通知" });
    expect(checked).toHaveAttribute("aria-checked", "true");
    expect(checked.querySelector("[data-switch-track]")?.className).toContain("bg-ds-accent");
    expect(checked.querySelector("[data-switch-thumb]")?.className).toContain("translate-x-[18px]");
  });

  it("supports visible labels, disabled state and does not bubble clicks to a parent row", async () => {
    const onCheckedChange = vi.fn();
    const rowClick = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Row onClick={rowClick}>
        <Switch checked={false} onCheckedChange={onCheckedChange} label="自动更新" />
      </Row>,
    );
    const control = screen.getByRole("switch", { name: "自动更新" });
    await user.click(control);
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
    expect(rowClick).not.toHaveBeenCalled();

    rerender(
      <Switch checked={false} onCheckedChange={onCheckedChange} label="自动更新" disabled />,
    );
    expect(screen.getByRole("switch", { name: "自动更新" })).toBeDisabled();
    await user.click(screen.getByRole("switch", { name: "自动更新" }));
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
  });
});
