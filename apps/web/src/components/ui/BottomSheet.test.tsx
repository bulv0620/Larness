import { BottomSheet } from "@larness/ui";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("BottomSheet", () => {
  it("renders the mobile sheet geometry, grabber, accessible close and footer", async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <BottomSheet open onOpenChange={onOpenChange} title="选择主题" description="选择外观模式">
        <button type="button">浅色</button>
      </BottomSheet>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("bottom-0");
    expect(dialog.className).toContain("max-w-[520px]");
    expect(dialog.className).toContain("max-h-[86%]");
    expect(dialog.className).toContain("rounded-t-ds-sheet-mobile");
    expect(dialog.className).toContain("pb-[calc(var(--ds-safe-bottom)+16px)]");
    expect(dialog.className).toContain("min-[900px]:rounded-ds-dialog");
    expect(dialog.className).toContain("min-[900px]:max-w-[440px]");
    expect(dialog.className).toContain("overflow-y-auto");
    expect(dialog.className).toContain("z-[301]");
    expect(dialog.className).not.toContain("dark:");
    const overlay = document.body.querySelector(".z-\\[300\\]");
    expect(overlay?.className).toContain("bg-ds-scrim");
    expect(overlay?.className).not.toContain("backdrop-blur");

    const grabber = dialog.querySelector('[data-bottom-sheet-grabber="true"]');
    expect(grabber).toHaveAttribute("aria-hidden", "true");
    expect(grabber?.className).toContain("h-1");
    expect(grabber?.className).toContain("w-9");
    expect(grabber?.className).toContain("min-[900px]:hidden");

    expect(screen.getByRole("heading", { name: "选择主题" }).className).toContain("text-[17px]");
    expect(screen.getByText("选择外观模式")).toBeInTheDocument();
    const close = screen.getByRole("button", { name: "关闭" });
    expect(close.className).toContain("h-11");
    expect(close.className).toContain("w-11");
    expect(close).toBeInTheDocument();
    await user.click(close);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    rerender(
      <BottomSheet
        open={false}
        onOpenChange={onOpenChange}
        title="选择主题"
        closeLabel="收起"
        footer={<button type="button">应用</button>}
      >
        <div>长内容</div>
      </BottomSheet>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("omits the description node when description is not provided", () => {
    render(
      <BottomSheet open title="选择主题">
        <button type="button">浅色</button>
      </BottomSheet>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).not.toHaveAttribute("aria-describedby");
    expect(dialog.querySelectorAll("p")).toHaveLength(0);
  });

  it("supports custom initial focus and closes on Escape", async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    const focusRef = { current: null as HTMLButtonElement | null };
    render(
      <BottomSheet
        open
        onOpenChange={onOpenChange}
        title="编辑"
        initialFocusRef={focusRef}
        footer={
          <button
            ref={(node) => {
              focusRef.current = node;
            }}
            type="button"
          >
            保存
          </button>
        }
      >
        <input aria-label="名称" />
      </BottomSheet>,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "保存" })).toHaveFocus());
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("closes on pressing Escape by default and keeps long content scrollable", async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <BottomSheet open onOpenChange={onOpenChange} title="日志">
        <p>{"很长的内容".repeat(200)}</p>
      </BottomSheet>,
    );
    expect(screen.getByRole("dialog").className).toContain("overflow-y-auto");
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
