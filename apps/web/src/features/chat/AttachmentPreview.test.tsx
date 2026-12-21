import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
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

function renderPreview(ui: React.ReactNode) {
  return render(<MemoryRouter initialEntries={["/"]}>{ui}</MemoryRouter>);
}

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
  renderPreview(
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
  renderPreview(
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
  renderPreview(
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
  renderPreview(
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
    const { unmount } = renderPreview(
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
  const { unmount } = renderPreview(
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

let triggerBack: (() => void) | null = null;

function BackHarness({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  triggerBack = () => void navigate(-1);
  return (
    <>
      <output data-testid="preview-url">{`${location.pathname}${location.search}`}</output>
      <AttachmentPreview
        sessionId={sessionId}
        target={{ id: attachmentId, filename: "page.html", kind: "document", mime: "text/html" }}
        onClose={onClose}
      />
    </>
  );
}

it("traps forward and reverse Tab inside the modal without focusing background controls", async () => {
  const user = userEvent.setup();
  const background = document.createElement("button");
  background.textContent = "背景操作";
  document.body.append(background);
  background.focus();
  const onClose = vi.fn();
  try {
    renderPreview(
      <AttachmentPreview
        sessionId={sessionId}
        target={{ id: attachmentId, filename: "page.html", kind: "document", mime: "text/html" }}
        onClose={onClose}
      />,
    );
    const dialog = await screen.findByRole("dialog", { name: "附件预览：page.html" });
    await screen.findByRole("heading", { name: "Parsed body" });
    expect(screen.getByRole("button", { name: "关闭预览" })).toHaveFocus();
    for (let index = 0; index < 8; index += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    const first = screen.getByRole("tab", { name: "解析视图" });
    first.focus();
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "关闭预览" }));
    // Background control stays unreachable and inert-scoped while the modal is open.
    background.focus();
    expect(dialog.contains(document.activeElement) || document.activeElement === background).toBe(
      true,
    );
    if (document.activeElement === background) {
      expect(background.closest('[aria-hidden="true"], [inert]')).not.toBeNull();
    }
  } finally {
    background.remove();
  }
});

it("closes on Escape and restores focus to the opener", async () => {
  const user = userEvent.setup();
  const opener = document.createElement("button");
  opener.textContent = "打开预览";
  document.body.append(opener);
  opener.focus();
  const onClose = vi.fn();
  try {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/"]}>
        <AttachmentPreview
          sessionId={sessionId}
          target={{ id: attachmentId, filename: "page.html", kind: "document", mime: "text/html" }}
          onClose={onClose}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("dialog", { name: "附件预览：page.html" });
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <div>closed</div>
      </MemoryRouter>,
    );
    expect(opener).toHaveFocus();
  } finally {
    opener.remove();
  }
});

it("closes the modal on browser back without leaving or changing the page URL", async () => {
  const onClose = vi.fn();
  render(
    <MemoryRouter initialEntries={["/"]}>
      <BackHarness onClose={onClose} />
    </MemoryRouter>,
  );
  const dialog = await screen.findByRole("dialog", { name: "附件预览：page.html" });
  expect(dialog).toBeVisible();
  expect(screen.getByTestId("preview-url")).toHaveTextContent("/");
  act(() => triggerBack?.());
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(screen.getByTestId("preview-url")).toHaveTextContent("/");
});

it("isolates the workspace root with inert while the preview is open", async () => {
  const workspace = document.createElement("div");
  workspace.id = "root";
  const background = document.createElement("button");
  background.textContent = "发送消息";
  workspace.append(background);
  document.body.append(workspace);
  try {
    const view = renderPreview(
      <AttachmentPreview
        sessionId={sessionId}
        target={{
          filename: "notes.txt",
          kind: "document",
          mime: "text/plain",
          localFile: new File(["draft"], "notes.txt", { type: "text/plain" }),
        }}
        onClose={() => {}}
      />,
    );
    await screen.findByRole("dialog", { name: "附件预览：notes.txt" });
    expect(workspace).toHaveAttribute("inert");
    expect(workspace).toHaveAttribute("aria-hidden", "true");
    view.unmount();
    expect(workspace).not.toHaveAttribute("inert");
    expect(workspace).not.toHaveAttribute("aria-hidden");
  } finally {
    workspace.remove();
  }
});
