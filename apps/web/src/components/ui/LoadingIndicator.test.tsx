import { LoadingIndicator } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("LoadingIndicator", () => {
  it("announces an accessible status when a label is provided", () => {
    render(<LoadingIndicator label="正在加载" />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("正在加载");
    expect(status.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(status.querySelector("svg")?.getAttribute("class")).toContain("animate-spin");
    expect(status.querySelector("svg")?.getAttribute("class")).toContain(
      "motion-reduce:animate-none",
    );
  });

  it("is decorative without a label and supports sizes, tones and inline spacing", () => {
    const { container, rerender } = render(<LoadingIndicator size="sm" tone="danger" />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg?.getAttribute("class")).toContain("size-3");
    expect(svg?.getAttribute("class")).toContain("text-ds-danger");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    rerender(<LoadingIndicator size="lg" tone="accent" inline label="加载中" />);
    const status = screen.getByRole("status");
    expect(status.className).toContain("gap-2");
    expect(status.className).toContain("align-middle");
    expect(status.querySelector("svg")?.getAttribute("class")).toContain("size-5");
    expect(status.querySelector("svg")?.getAttribute("class")).toContain("text-ds-accent");
  });
});
