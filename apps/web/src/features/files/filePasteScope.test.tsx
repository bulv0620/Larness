import { act, fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useFilePaste } from "./useFileDrop";

function PasteHarness({
  onFiles,
  attrs = {},
}: {
  onFiles: (directory: string, files: File[]) => void;
  attrs?: { hidden?: boolean; inert?: boolean; ariaHidden?: boolean };
}) {
  const tree = useRef<HTMLFieldSetElement>(null);
  useFilePaste(tree, () => "root", onFiles);
  return (
    <div
      hidden={attrs.hidden}
      inert={attrs.inert}
      aria-hidden={attrs.ariaHidden || undefined}
      data-testid="wrapper"
    >
      <div data-file-tree-scroll>
        <fieldset ref={tree} aria-label="文件树">
          <button type="button">row</button>
        </fieldset>
      </div>
    </div>
  );
}

function pasteFiles(files: File[]) {
  const event = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(event, "clipboardData", {
    value: { files },
  });
  act(() => {
    document.dispatchEvent(event);
  });
  return event;
}

function focusTree() {
  const button = document.querySelector("button");
  if (!button) throw new Error("missing tree row");
  button.focus();
  fireEvent.pointerDown(button);
}

afterEach(() => {
  document.body.innerHTML = "";
});

it("pastes files into the visible file tree", () => {
  const onFiles = vi.fn();
  render(<PasteHarness onFiles={onFiles} />);
  focusTree();
  const file = new File(["hello"], "note.txt", { type: "text/plain" });
  const event = pasteFiles([file]);
  expect(onFiles).toHaveBeenCalledWith("root", [file]);
  expect(event.defaultPrevented).toBe(true);
});

it.each([
  ["hidden", { hidden: true }],
  ["inert", { inert: true }],
  ["aria-hidden", { ariaHidden: true }],
] as const)("does not consume file pastes while the tree is %s", (_label, attrs) => {
  const onFiles = vi.fn();
  render(<PasteHarness onFiles={onFiles} attrs={attrs} />);
  focusTree();
  const file = new File(["hello"], "note.txt", { type: "text/plain" });
  const event = pasteFiles([file]);
  expect(onFiles).not.toHaveBeenCalled();
  expect(event.defaultPrevented).toBe(false);
});

it("resumes accepting file pastes after hidden tree is restored", () => {
  const onFiles = vi.fn();
  const view = render(<PasteHarness onFiles={onFiles} attrs={{ hidden: true }} />);
  focusTree();
  pasteFiles([new File(["a"], "a.txt")]);
  expect(onFiles).not.toHaveBeenCalled();

  view.rerender(<PasteHarness onFiles={onFiles} attrs={{ hidden: false }} />);
  const file = new File(["b"], "b.txt");
  pasteFiles([file]);
  expect(onFiles).toHaveBeenCalledWith("root", [file]);
});
