import { Kbd } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("Kbd", () => {
  it("keeps the legacy appearance by default", () => {
    render(<Kbd>⌘K</Kbd>);
    const kbd = screen.getByText("⌘K");
    expect(kbd.tagName).toBe("KBD");
    expect(kbd.className).toContain("h-[18px]");
    expect(kbd.className).not.toContain("bg-ds-secondary");
  });

  it("supports V3.2.1 tokenized appearance", () => {
    render(<Kbd appearance="v321">⌘K</Kbd>);
    const kbd = screen.getByText("⌘K");
    expect(kbd.className).toContain("h-5");
    expect(kbd.className).toContain("min-w-5");
    expect(kbd.className).toContain("rounded-md");
    expect(kbd.className).toContain("bg-ds-secondary");
    expect(kbd.className).toContain("text-ds-ink-2");
    expect(kbd.className).not.toContain("dark:");
  });
});
