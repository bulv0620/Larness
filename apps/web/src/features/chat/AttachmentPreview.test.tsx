import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ artifact: vi.fn(), source: vi.fn() }));

vi.mock("@/lib/workspaceApi", () => ({
  attachmentUrl: (sessionId: string, id: string) => `/api/sessions/${sessionId}/attachments/${id}`,
  fetchAttachmentArtifact: mocks.artifact,
  fetchAttachmentSource: mocks.source,
}));

vi.mock("@/features/files/FileEditor", () => ({
  default: ({ text }: { text: string }) => <pre data-testid="source-editor">{text}</pre>,
}));

import { AttachmentPreview } from "./AttachmentPreview";

const sessionId = "ses_11111111-1111-4111-8111-111111111111";
const attachmentId = "att_11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  mocks.artifact.mockReset();
  mocks.source.mockReset();
  mocks.artifact.mockResolvedValue({ markdown: "# Parsed body", truncated: false, warnings: [] });
  mocks.source.mockResolvedValue({
    view: "source",
    content: "<style>.card { color: #c00; }</style>",
    lineStart: 1,
    lineEnd: 1,
    totalLines: 12,
    nextLine: 2,
    truncated: true,
    warnings: [],
  });
});

it("switches a text-like document to its original source", async () => {
  render(
    <AttachmentPreview
      sessionId={sessionId}
      target={{ id: attachmentId, filename: "page.html", kind: "document", mime: "text/html" }}
      onClose={() => {}}
    />,
  );

  expect(await screen.findByRole("heading", { name: "Parsed body" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("tab", { name: "原文" }));

  expect(mocks.source).toHaveBeenCalledWith(sessionId, attachmentId, { maxChars: 60_000 });
  const editor = await screen.findByTestId("source-editor");
  // CSS survives the source view; the parsed view would have dropped it.
  expect(editor.textContent).toContain(".card { color: #c00; }");
  expect(screen.getByText(/第 1–1 行 · 共 12 行/)).toBeInTheDocument();
  expect(screen.getByText(/预览已截断/)).toBeInTheDocument();
});

it("offers only the parsed view for binary documents", async () => {
  render(
    <AttachmentPreview
      sessionId={sessionId}
      target={{ id: attachmentId, filename: "spec.pdf", kind: "document", mime: "application/pdf" }}
      onClose={() => {}}
    />,
  );

  expect(await screen.findByRole("heading", { name: "Parsed body" })).toBeInTheDocument();
  expect(screen.queryByRole("tablist", { name: "预览视图" })).toBeNull();
  expect(mocks.source).not.toHaveBeenCalled();
});

it("shows no view switch for images", async () => {
  render(
    <AttachmentPreview
      sessionId={sessionId}
      target={{ id: attachmentId, filename: "shot.png", kind: "image", mime: "image/png" }}
      onClose={() => {}}
    />,
  );

  expect(screen.getByAltText("shot.png")).toBeInTheDocument();
  expect(screen.queryByRole("tablist", { name: "预览视图" })).toBeNull();
});

it("previews a local draft text file without calling the server", async () => {
  const file = new File(["hello local draft"], "notes.txt", { type: "text/plain" });
  render(
    <AttachmentPreview
      sessionId={sessionId}
      target={{ filename: file.name, kind: "document", mime: file.type, localFile: file }}
      onClose={() => {}}
    />,
  );
  const preview = await screen.findByTestId("local-preview-text");
  expect(preview).toHaveTextContent("hello local draft");
  expect(mocks.artifact).not.toHaveBeenCalled();
  expect(mocks.source).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "下载" })).toBeNull();
});

it("previews a local image through an object URL and revokes it on close", async () => {
  const create = vi.fn(() => "blob:local-preview");
  const revoke = vi.fn();
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  URL.createObjectURL = create;
  URL.revokeObjectURL = revoke;
  try {
    const file = new File(["image"], "shot.png", { type: "image/png" });
    const { unmount } = render(
      <AttachmentPreview
        sessionId={sessionId}
        target={{ filename: file.name, kind: "image", mime: file.type, localFile: file }}
        onClose={() => {}}
      />,
    );
    const image = screen.getByAltText("shot.png");
    expect(image).toHaveAttribute("src", "blob:local-preview");
    expect(create).toHaveBeenCalledWith(file);
    unmount();
    expect(revoke).toHaveBeenCalledWith("blob:local-preview");
  } finally {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  }
});

it("moves focus into the preview and restores it to the opener on close", async () => {
  const opener = document.createElement("button");
  opener.textContent = "打开";
  document.body.append(opener);
  opener.focus();
  const onClose = vi.fn();
  const file = new File(["draft"], "notes.txt", { type: "text/plain" });
  const { unmount } = render(
    <AttachmentPreview
      sessionId={sessionId}
      target={{ filename: file.name, kind: "document", mime: file.type, localFile: file }}
      onClose={onClose}
    />,
  );
  expect(screen.getByRole("button", { name: "关闭预览" })).toHaveFocus();
  unmount();
  expect(opener).toHaveFocus();
  opener.remove();
});
