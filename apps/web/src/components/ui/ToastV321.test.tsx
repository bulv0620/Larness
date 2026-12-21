import { Dialog, DialogContent, DialogTitle, ErrorMessage, Toast } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

describe("Toast v321", () => {
  it("keeps the single body-level feedback layer and tokenized card", () => {
    const run = vi.fn();
    render(
      <Toast
        appearance="v321"
        message="目录读取失败"
        tone="error"
        retry={{ label: "重试", run }}
        onDismiss={() => undefined}
      />,
    );
    const toast = screen.getByRole("alert");
    expect(toast.className).toContain("bg-ds-content");
    expect(toast.className).toContain("border-ds-danger-border");
    expect(toast.className).toContain("shadow-ds-float");
    expect(toast.className).toContain("rounded-ds-button");
    expect(toast.className).not.toContain("dark:");
    const layer = toast.closest("[data-larness-toast-layer]");
    expect(layer?.parentElement).toBe(document.body);
    expect(layer?.className).toContain("top-[calc(var(--ds-safe-top)+10px)]");
    expect(layer?.className).toContain("z-[360]");

    const retry = screen.getByRole("button", { name: "重试" });
    expect(retry.className).toContain("min-h-[38px]");
    expect(retry.className).toContain("max-[899px]:min-h-11");
    const close = screen.getByRole("button", { name: "关闭错误消息" });
    expect(close.className).toContain("min-h-[38px]");
    expect(close.className).toContain("max-[899px]:min-h-11");
  });

  it("keeps dialog-hosted Toasts inside the dialog and supports ErrorMessage appearance", () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>设置</DialogTitle>
          <Toast appearance="v321" message="已保存" tone="success" />
          <ErrorMessage appearance="v321" message="保存失败" />
        </DialogContent>
      </Dialog>,
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("已保存");
    expect(status.closest('[role="dialog"]')).not.toBeNull();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("保存失败");
    expect(alert.className).toContain("border-ds-danger-border");
    expect(alert.closest('[role="dialog"]')).not.toBeNull();
  });
});
