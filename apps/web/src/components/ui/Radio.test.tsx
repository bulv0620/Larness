import { Radio, RadioGroup } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("RadioGroup / Radio", () => {
  it("uses radiogroup semantics, controlled selection and tokenized rows", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <RadioGroup name="theme" value="light" onValueChange={onValueChange} aria-label="主题">
        <Radio value="light" label="浅色" description="始终使用浅色" />
        <Radio value="dark" label="深色" />
      </RadioGroup>,
    );
    const group = screen.getByRole("radiogroup", { name: "主题" });
    expect(group.className).toContain("flex-col");
    const light = screen.getByRole("radio", { name: "浅色" });
    const dark = screen.getByRole("radio", { name: "深色" });
    expect(light).toBeChecked();
    expect(dark).not.toBeChecked();
    expect(light.className).toContain("border-ds-interactive");
    expect(light.className).toContain("ds-focus-ring");
    expect(light.closest("label")?.className).toContain("min-h-11");
    expect(screen.getByText("始终使用浅色").className).toContain("text-ds-ink-2");

    await user.click(screen.getByText("深色"));
    expect(onValueChange).toHaveBeenCalledWith("dark");

    rerender(
      <RadioGroup
        name="theme"
        value="dark"
        onValueChange={onValueChange}
        orientation="horizontal"
        aria-label="主题"
      >
        <Radio value="light" label="浅色" />
        <Radio value="dark" label="深色" />
      </RadioGroup>,
    );
    expect(screen.getByRole("radio", { name: "深色" })).toBeChecked();
    expect(screen.getByRole("radiogroup", { name: "主题" }).className).toContain("flex-row");
  });

  it("supports disabled groups and individual disabled options", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <RadioGroup name="mode" value="a" onValueChange={onValueChange}>
        <Radio value="a" label="A" />
        <Radio value="b" label="B" disabled />
      </RadioGroup>,
    );
    expect(screen.getByRole("radio", { name: "B" })).toBeDisabled();
    await user.click(screen.getByText("B"));
    expect(onValueChange).not.toHaveBeenCalled();

    rerender(
      <RadioGroup name="mode" value="a" onValueChange={onValueChange} disabled>
        <Radio value="a" label="A" />
        <Radio value="b" label="B" />
      </RadioGroup>,
    );
    expect(screen.getByRole("radio", { name: "A" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "B" })).toBeDisabled();
  });
});
