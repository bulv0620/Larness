import { ConfirmDialog } from "@larness/ui";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("ConfirmDialog", () => {
  it("keeps the legacy dialog appearance and initial cancel focus", async () => {
    render(
      <ConfirmDialog
        open
        title="归档会话？"
        description="归档后可从归档恢复。"
        confirmLabel="归档"
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("w-[min(420px,calc(100vw-40px))]");
    expect(dialog.className).toContain("rounded-2xl");
    await waitFor(() => expect(screen.getByRole("button", { name: "取消" })).toHaveFocus());
  });

  it("allows omitting the description without leaving an empty node", () => {
    render(
      <ConfirmDialog
        appearance="v321"
        open
        title="删除项目？"
        confirmLabel="删除"
        danger
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).not.toHaveAttribute("aria-describedby");
    expect(dialog.querySelectorAll("p")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "取消" })).toHaveFocus();
  });

  it("supports V3.2.1 alertdialog semantics, danger styling and pending protection", async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <ConfirmDialog
        appearance="v321"
        open
        title="删除项目？"
        description="删除后将从工作区解除关联，不会删除磁盘文件。"
        confirmLabel="删除"
        danger
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.className).toContain("w-[min(340px,calc(100vw-48px))]");
    expect(dialog.className).toContain("md:w-[min(380px,calc(100vw-40px))]");
    expect(dialog.className).toContain("rounded-[24px]");
    expect(dialog.className).toContain("md:rounded-[var(--ds-radius-dialog)]");
    expect(dialog.className).toContain("px-5");
    expect(dialog.className).toContain("md:px-[22px]");
    expect(dialog.className).toContain("pt-[22px]");
    expect(dialog.className).toContain("pb-[18px]");
    expect(dialog.className).toContain("text-center");
    expect(dialog.className).not.toContain("dark:");

    const cancel = screen.getByRole("button", { name: "取消" });
    const confirm = screen.getByRole("button", { name: "删除" });
    await waitFor(() => expect(cancel).toHaveFocus());
    expect(confirm.className).toContain("bg-ds-danger");
    expect(cancel.className).toContain("bg-ds-secondary");
    expect(confirm.parentElement?.className).toContain("flex-col");
    expect(confirm.parentElement?.className).toContain("md:flex-row-reverse");
    expect(confirm.parentElement?.className).toContain("gap-2");
    expect(confirm.parentElement?.className).toContain("mt-[18px]");
    expect(confirm.parentElement?.className).not.toContain("pt-1.5");

    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(
      <ConfirmDialog
        appearance="v321"
        open
        title="删除项目？"
        description="删除后将从工作区解除关联。"
        confirmLabel="删除"
        pending
        pendingLabel="正在删除…"
        danger
        error="删除失败"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByRole("button", { name: "取消" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /正在删除/ })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("删除失败");
    expect(screen.getByRole("alert").closest('[role="alertdialog"]')).not.toBeNull();
    await user.keyboard("{Escape}");
    expect(onCancel).not.toHaveBeenCalled();
  });
});
