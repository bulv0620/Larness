import { IconContainer } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("IconContainer", () => {
  it("renders tokenized sizes, radii and tones without interactive semantics", () => {
    const { container, rerender } = render(
      <IconContainer tone="blue">
        <svg aria-hidden="true" />
      </IconContainer>,
    );
    const box = container.firstElementChild;
    expect(box).toHaveAttribute("aria-hidden", "true");
    expect(box?.className).toContain("size-[26px]");
    expect(box?.className).toContain("[&>svg]:size-4");
    expect(box?.className).toContain("rounded-ds-icon");
    expect(box?.className).toContain("bg-[var(--ds-tone-blue-bg)]");
    expect(box?.className).toContain("text-[var(--ds-tone-blue-fg)]");
    expect(box?.className).not.toContain("dark:");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();

    rerender(
      <IconContainer size="md" tone="teal">
        <svg aria-hidden="true" />
      </IconContainer>,
    );
    expect(container.firstElementChild?.className).toContain("size-10");
    expect(container.firstElementChild?.className).toContain("rounded-[12px]");

    rerender(
      <IconContainer size="lg" tone="violet">
        <svg aria-hidden="true" />
      </IconContainer>,
    );
    expect(container.firstElementChild?.className).toContain("size-[52px]");
    expect(container.firstElementChild?.className).toContain("rounded-[16px]");

    rerender(
      <IconContainer tone="danger">
        <svg aria-hidden="true" />
      </IconContainer>,
    );
    expect(container.firstElementChild?.className).toContain("bg-ds-danger-soft");
    expect(container.firstElementChild?.className).toContain("text-ds-danger");
    expect(container.firstElementChild?.className).not.toContain("tone-gray");
  });
});
