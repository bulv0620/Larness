import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { DraftAttachmentItem } from "./AttachmentTray";
import { AttachmentTray } from "./AttachmentTray";

function item(file: File, overrides: Partial<DraftAttachmentItem> = {}): DraftAttachmentItem {
  return { key: file.name, file, status: "ready", ...overrides };
}

describe("AttachmentTray local draft previews", () => {
  it("makes local text and image drafts previewable through onPreview", async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    const text = new File(["content"], "test-file-0.txt", { type: "text/plain" });
    const image = new File(["img"], "shot.png", { type: "image/png" });
    render(
      <AttachmentTray
        items={[item(text), item(image)]}
        onRemove={() => {}}
        onPreview={onPreview}
      />,
    );
    const textButton = screen.getByRole("button", { name: "test-file-0.txt" });
    const imageButton = screen.getByRole("button", { name: "shot.png" });
    expect(textButton).toBeEnabled();
    expect(imageButton).toBeEnabled();
    await user.click(textButton);
    await user.click(imageButton);
    expect(onPreview.mock.calls.map(([entry]) => entry.file.name)).toEqual([
      "test-file-0.txt",
      "shot.png",
    ]);
  });

  it("disables preview for local binary documents with an explicit explanation", async () => {
    const onPreview = vi.fn();
    const binary = new File(["%PDF"], "spec.pdf", { type: "application/pdf" });
    render(<AttachmentTray items={[item(binary)]} onRemove={() => {}} onPreview={onPreview} />);
    const button = screen.getByRole("button", { name: /^spec\.pdf/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", "发送后可预览解析结果");
    expect(button).toHaveAccessibleName(/发送后可预览解析结果/);
    expect(onPreview).not.toHaveBeenCalled();
  });

  it("keeps busy and failed items non-previewable and upload failures actionable", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onPreview = vi.fn();
    const ready = new File(["ok"], "ok.txt", { type: "text/plain" });
    const failed = new File(["bad"], "bad.txt", { type: "text/plain" });
    render(
      <AttachmentTray
        items={[
          item(ready, { status: "uploading" }),
          item(failed, { status: "failed", errorCode: "ATTACHMENT_PARSE_FAILED" }),
        ]}
        onRemove={() => {}}
        onRetry={onRetry}
        onPreview={onPreview}
      />,
    );
    expect(screen.getByRole("button", { name: "ok.txt" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "bad.txt" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "重试" }));
    expect(onRetry).toHaveBeenCalledWith("bad.txt");
  });

  it("disables failed upload retry while the tray is blocked and exposes why", () => {
    const onRetry = vi.fn();
    const failed = new File(["bad"], "bad.txt", { type: "text/plain" });
    render(
      <AttachmentTray
        items={[item(failed, { status: "failed" })]}
        disabled
        retryDisabledReason="会话加载失败，请稍后重试。"
        onRemove={() => {}}
        onRetry={onRetry}
      />,
    );
    const retry = screen.getByRole("button", { name: "重试" });
    expect(retry).toBeDisabled();
    expect(retry).toHaveAttribute("title", "会话加载失败，请稍后重试。");
  });
});
