import { afterEach, describe, expect, it } from "vitest";
import { shouldFocusTerminalOnLease } from "./LiveTerminalView";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("terminal lease focus protection", () => {
  function setup() {
    const workspace = document.createElement("div");
    const container = document.createElement("div");
    const helper = document.createElement("textarea");
    container.append(helper);
    workspace.append(container);
    const button = document.createElement("button");
    const input = document.createElement("input");
    input.setAttribute("aria-label", "终端名称");
    const textarea = document.createElement("textarea");
    textarea.setAttribute("aria-label", "对话输入");
    workspace.append(button, input, textarea);
    document.body.append(workspace);
    return { workspace, container, helper, button, input, textarea };
  }

  it("allows normal automatic focus for a freshly created terminal", () => {
    const { container, helper, button } = setup();
    expect(shouldFocusTerminalOnLease(container)).toBe(true);
    button.focus();
    expect(shouldFocusTerminalOnLease(container)).toBe(true);
    helper.focus();
    expect(shouldFocusTerminalOnLease(container)).toBe(true);
  });

  it("keeps focus in rename fields and other editable controls", () => {
    const { container, input, textarea } = setup();
    input.focus();
    expect(shouldFocusTerminalOnLease(container)).toBe(false);
    textarea.focus();
    expect(shouldFocusTerminalOnLease(container)).toBe(false);
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    editable.tabIndex = 0;
    document.body.append(editable);
    editable.focus();
    expect(shouldFocusTerminalOnLease(container)).toBe(false);
  });

  it("never focuses a hidden, inert or background workspace terminal", () => {
    const { workspace, container, button } = setup();
    button.focus();
    workspace.hidden = true;
    expect(shouldFocusTerminalOnLease(container)).toBe(false);
    workspace.hidden = false;
    workspace.inert = true;
    expect(shouldFocusTerminalOnLease(container)).toBe(false);
    workspace.inert = false;
    expect(shouldFocusTerminalOnLease(container)).toBe(true);
    expect(shouldFocusTerminalOnLease(null)).toBe(false);
  });

  it("does not steal focus from another modal dialog", () => {
    const { container } = setup();
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const close = document.createElement("button");
    dialog.append(close);
    document.body.append(dialog);
    close.focus();
    expect(shouldFocusTerminalOnLease(container)).toBe(false);
  });
});
