import { Dialog, DialogContent, DialogDescription, DialogTitle, Toast } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("Dialog", () => {
  it("keeps the legacy overlay, content and title defaults", () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>重命名</DialogTitle>
          <Toast message="已保存" />
        </DialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("w-[min(560px,calc(100vw-40px))]");
    expect(dialog.className).toContain("rounded-2xl");
    expect(dialog.className).toContain("bg-surface");
    expect(dialog.className).toContain("z-[301]");
    expect(dialog.parentElement).toBe(document.body);
    const overlay = document.body.querySelector(".z-\\[300\\]");
    expect(overlay?.className).toContain("bg-black/20");
    expect(screen.getByRole("heading", { name: "重命名" }).className).toContain("text-[15px]");
    expect(screen.getByRole("status").closest('[role="dialog"]')).not.toBeNull();
  });

  it("renders a title-only dialog without a description placeholder", () => {
    render(
      <Dialog open>
        <DialogContent appearance="v321" onOpenAutoFocus={(event) => event.preventDefault()}>
          <DialogTitle>重命名</DialogTitle>
          <div>内容</div>
        </DialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).not.toHaveAttribute("aria-describedby");
    expect(screen.getByRole("heading", { name: "重命名" })).toBeInTheDocument();
    expect(dialog.querySelector("p")).toBeNull();
  });

  it("provides V3.2.1 tokenized content, nested layering and Portal inheritance", () => {
    render(
      <Dialog open>
        <DialogContent
          appearance="v321"
          overlayClassName="z-[310]"
          className="z-[311]"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <DialogTitle>确认操作</DialogTitle>
          <DialogDescription>说明文字</DialogDescription>
          <Toast message="提示" tone="info" appearance="v321" />
        </DialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("rounded-[var(--ds-radius-dialog)]");
    expect(dialog.className).toContain("bg-ds-content");
    expect(dialog.className).toContain("shadow-ds-float");
    expect(dialog.className).toContain("max-h-[min(82vh,720px)]");
    expect(dialog.className).toContain("overflow-y-auto");
    expect(dialog.className).toContain("font-ds");
    expect(dialog.className).toContain("z-[311]");
    expect(dialog.className).not.toContain("dark:");
    const overlay = document.body.querySelector(".z-\\[310\\]");
    expect(overlay?.className).toContain("bg-ds-scrim");
    expect(overlay?.className).not.toContain("backdrop-blur");
    expect(screen.getByRole("heading", { name: "确认操作" }).className).toContain("text-[17px]");
    expect(screen.getByText("说明文字").className).toContain("text-ds-ink-2");
    expect(screen.getByRole("status").closest('[role="dialog"]')).not.toBeNull();
  });
});
