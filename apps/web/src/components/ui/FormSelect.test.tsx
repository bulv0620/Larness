import { FormSelect } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("FormSelect (unique Select)", () => {
  it("keeps legacy trigger appearance by default", () => {
    render(
      <FormSelect
        label="模型"
        value="a"
        options={[
          { value: "a", label: "模型 A" },
          { value: "b", label: "模型 B" },
        ]}
        onValueChange={() => undefined}
      />,
    );
    const trigger = screen.getByRole("button", { name: "模型" });
    expect(trigger.className).toContain("h-8");
    expect(trigger.className).toContain("bg-surface-2");
    expect(trigger.className).not.toContain("min-h-[46px]");
  });

  it("supports V3.2.1 appearance, invalid/aria and opening the menu", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    const props = {
      appearance: "v321" as const,
      label: "模型",
      showLabel: true,
      value: "a" as const,
      id: "model-select",
      "aria-describedby": "model-help",
      options: [
        { value: "a" as const, label: "模型 A" },
        { value: "b" as const, label: "模型 B" },
      ],
      onValueChange,
    };
    const view = render(<FormSelect {...props} />);
    let trigger = screen.getByRole("button", { name: "模型" });
    expect(trigger).toHaveAttribute("id", "model-select");
    expect(trigger).toHaveAttribute("aria-describedby", "model-help");
    expect(trigger).not.toHaveAttribute("aria-invalid");
    expect(trigger.className).toContain("min-h-10");
    expect(trigger.className).toContain("max-[899px]:min-h-[46px]");
    expect(trigger.className).toContain("border-ds-interactive");
    expect(trigger.className).toContain("bg-ds-content");
    expect(trigger.className).toContain("ds-type-input");
    expect(trigger.className).toContain("ds-focus-ring");
    expect(trigger.className).not.toContain("dark:");
    expect(screen.getByText("模型")).toBeInTheDocument();

    view.rerender(<FormSelect {...props} invalid />);
    trigger = screen.getByRole("button", { name: "模型" });
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger.className).toContain("border-ds-danger");
    expect(trigger.className).toContain("hover:border-ds-danger");

    await user.click(trigger);
    const options = await screen.findAllByRole("menuitemradio");
    expect(options).toHaveLength(2);
    expect(options[0]?.className).toContain("min-h-8");
    expect(options[0]?.className).toContain("max-[899px]:min-h-11");
    expect(options[0]?.className).toContain("data-[state=checked]:bg-ds-selected");
    await user.click(options[1] as HTMLElement);
    expect(onValueChange).toHaveBeenCalledWith("b");
  });
});
