import { Input, Textarea } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("Input", () => {
  it("keeps legacy field and bare defaults", () => {
    const { rerender } = render(<Input aria-label="名称" />);
    const field = screen.getByLabelText("名称");
    expect(field.className).toContain("h-8");
    expect(field.className).toContain("bg-surface-2");
    expect(field.className).not.toContain("min-h-[46px]");

    rerender(<Input aria-label="名称" variant="bare" />);
    expect(screen.getByLabelText("名称").className).not.toContain("h-8");
  });

  it("provides V3.2.1 field styling, focus ring, invalid and disabled tokens", () => {
    const { rerender } = render(
      <Input appearance="v321" aria-label="项目名称" placeholder="输入名称" />,
    );
    const input = screen.getByLabelText("项目名称");
    expect(input.className).toContain("min-h-10");
    expect(input.className).toContain("max-[899px]:min-h-[46px]");
    expect(input.className).toContain("rounded-ds-button");
    expect(input.className).toContain("border-ds-interactive");
    expect(input.className).toContain("bg-ds-content");
    expect(input.className).toContain("ds-type-input");
    expect(input.className).toContain("placeholder:text-ds-ink-3");
    expect(input.className).toContain("ds-focus-ring");
    expect(input.className).not.toContain("dark:");
    expect(input.className).toContain("disabled:bg-ds-secondary");
    expect(input.className).toContain("disabled:text-ds-disabled");

    rerender(<Input appearance="v321" aria-label="项目名称" invalid />);
    expect(screen.getByLabelText("项目名称")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("项目名称").className).toContain("border-ds-danger");
    expect(screen.getByLabelText("项目名称").className).toContain("hover:border-ds-danger");

    rerender(<Input appearance="v321" aria-label="项目名称" aria-invalid="true" />);
    expect(screen.getByLabelText("项目名称")).toHaveAttribute("aria-invalid", "true");

    rerender(<Input appearance="v321" aria-label="项目名称" readOnly value="只读" />);
    expect(screen.getByLabelText("项目名称")).toHaveAttribute("readonly");
  });

  it("provides V3.2.1 textarea styling and preserves browser resizing", () => {
    const { rerender } = render(<Textarea appearance="v321" aria-label="说明" />);
    const textarea = screen.getByLabelText("说明");
    expect(textarea.className).toContain("min-h-[80px]");
    expect(textarea.className).toContain("max-[899px]:min-h-[92px]");
    expect(textarea.className).toContain("rounded-ds-button");
    expect(textarea.className).toContain("border-ds-interactive");
    expect(textarea.className).toContain("resize-y");
    expect(textarea.className).toContain("ds-focus-ring");

    rerender(<Textarea appearance="v321" aria-label="说明" invalid />);
    expect(screen.getByLabelText("说明")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("说明").className).toContain("border-ds-danger");
    expect(screen.getByLabelText("说明").className).toContain("hover:border-ds-danger");
  });
});
