import { Checkbox } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("Checkbox", () => {
  it("keeps the legacy default input styles", () => {
    render(<Checkbox aria-label="旧复选框" />);
    const checkbox = screen.getByLabelText("旧复选框");
    expect(checkbox.className).toContain("size-4");
    expect(checkbox.className).not.toContain("border-ds-interactive");
  });

  it("renders V3.2.1 checks, indeterminate state and a 44px labeled row", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Checkbox appearance="v321" label="记住此设备" onChange={onChange} />,
    );
    const checkbox = screen.getByRole("checkbox", { name: "记住此设备" });
    expect(checkbox.className).toContain("border-ds-interactive");
    expect(checkbox.className).toContain("ds-focus-ring");
    expect(checkbox.className).not.toContain("dark:");
    expect(checkbox.closest("label")?.className).toContain("min-h-8");
    expect(checkbox.closest("label")?.className).toContain("max-[899px]:min-h-11");
    await user.click(screen.getByText("记住此设备"));
    expect(onChange).toHaveBeenCalledTimes(1);

    rerender(<Checkbox appearance="v321" label="全选" indeterminate />);
    const indeterminate = screen.getByRole("checkbox", { name: "全选" });
    expect((indeterminate as HTMLInputElement).indeterminate).toBe(true);
    expect(screen.getByTestId("checkbox-indeterminate")).toBeInTheDocument();

    rerender(<Checkbox appearance="v321" label="禁用" disabled />);
    expect(screen.getByRole("checkbox", { name: "禁用" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "禁用" }).className).toContain(
      "disabled:bg-ds-secondary",
    );
  });
});
