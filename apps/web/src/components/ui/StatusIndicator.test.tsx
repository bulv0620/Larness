import { StatusIndicator } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("StatusIndicator", () => {
  it("renders readable tone text with optional dot or icon and no extra semantics", () => {
    const { rerender } = render(<StatusIndicator tone="ok" label="运行中" dot />);
    const root = () => screen.getByText("运行中").closest("span.inline-flex") as HTMLElement;
    const status = root();
    expect(status.className).toContain("text-ds-ink-2");
    expect(status.className).toContain("font-medium");
    expect(status.className).toContain("ds-wrap-pretty");
    expect(status.querySelector("[data-status-dot]")?.className).toContain("bg-ds-success");
    expect(status.querySelector("[data-status-dot]")?.className).toContain("size-1.5");
    expect(status).not.toHaveAttribute("role");

    rerender(<StatusIndicator tone="warn" label="额度受限" />);
    const warn = screen.getByText("额度受限").closest("span.inline-flex") as HTMLElement;
    expect(warn.className).toContain("text-ds-warning");
    expect(warn.className).not.toContain("bg-ds-warning");

    rerender(
      <StatusIndicator
        tone="danger"
        label="连接失败 · 凭据无效"
        icon={<svg aria-hidden="true" />}
      />,
    );
    const danger = screen
      .getByText("连接失败 · 凭据无效")
      .closest("span.inline-flex") as HTMLElement;
    expect(danger.className).toContain("text-ds-danger");
    expect(danger.querySelector("svg")).not.toBeNull();

    rerender(<StatusIndicator tone="idle" label="已停止" />);
    expect(
      (screen.getByText("已停止").closest("span.inline-flex") as HTMLElement).className,
    ).toContain("text-ds-ink-2");
    rerender(<StatusIndicator tone="info" label="新消息" dot />);
    expect(
      (screen.getByText("新消息").closest("span.inline-flex") as HTMLElement).querySelector(
        "[data-status-dot]",
      )?.className,
    ).toContain("bg-ds-accent");
  });
});
