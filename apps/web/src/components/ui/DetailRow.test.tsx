import { DetailRow } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("DetailRow", () => {
  it("uses dt/dd semantics, right alignment and long value wrapping", () => {
    const { rerender } = render(
      <dl>
        <DetailRow label="启动命令" value={"pnpm --filter @larness/web dev ".repeat(10)} />
      </dl>,
    );
    const term = screen.getByText("启动命令");
    expect(term.tagName).toBe("DT");
    expect(term.className).toContain("text-ds-ink-2");
    const value = screen.getByText(/pnpm --filter/);
    expect(value.tagName).toBe("DD");
    expect(value.className).toContain("text-right");
    expect(value.className).toContain("[overflow-wrap:anywhere]");
    const row = term.parentElement;
    expect(row?.className).toContain("min-h-[54px]");
    expect(row?.className).toContain("min-[900px]:min-h-[36px]");
    expect(row?.className).toContain("px-4");
    expect(row?.className).toContain("justify-between");
    expect(row?.className).toContain("min-[900px]:text-[14px]");
    expect(row?.className).toContain("min-[900px]:leading-[20px]");

    rerender(
      <dl>
        <DetailRow label="内存" value="—" align="left" />
      </dl>,
    );
    expect(screen.getByText("—").className).toContain("text-left");
  });
});
