import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TerminalQuickKeys } from "./TerminalQuickKeys";

it("renders accessible mobile terminal keys and sends control sequences", () => {
  const send = vi.fn();
  const copy = vi.fn();
  const paste = vi.fn();
  render(
    <TerminalQuickKeys
      inputDisabled={false}
      copyDisabled={false}
      onSend={send}
      onCopy={copy}
      onPaste={paste}
    />,
  );
  const keys = ["Esc", "Tab", "Ctrl+C", "Ctrl+D", "Ctrl+L", "↑", "↓", "←", "→", "复制", "粘贴"];
  for (const key of keys) expect(screen.getByRole("button", { name: key })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Esc" }));
  fireEvent.click(screen.getByRole("button", { name: "Tab" }));
  fireEvent.click(screen.getByRole("button", { name: "Ctrl+C" }));
  fireEvent.click(screen.getByRole("button", { name: "Ctrl+D" }));
  fireEvent.click(screen.getByRole("button", { name: "Ctrl+L" }));
  fireEvent.click(screen.getByRole("button", { name: "↑" }));
  fireEvent.click(screen.getByRole("button", { name: "↓" }));
  fireEvent.click(screen.getByRole("button", { name: "←" }));
  fireEvent.click(screen.getByRole("button", { name: "→" }));
  expect(send.mock.calls.map(([data]) => data)).toEqual([
    "\x1b",
    "\t",
    "\x03",
    "\x04",
    "\x0c",
    "\x1b[A",
    "\x1b[B",
    "\x1b[D",
    "\x1b[C",
  ]);
  fireEvent.click(screen.getByRole("button", { name: "复制" }));
  fireEvent.click(screen.getByRole("button", { name: "粘贴" }));
  expect(copy).toHaveBeenCalledTimes(1);
  expect(paste).toHaveBeenCalledTimes(1);
});

it("disables sending and paste without input control but keeps copy available", () => {
  const send = vi.fn();
  const paste = vi.fn();
  render(
    <TerminalQuickKeys
      inputDisabled
      copyDisabled={false}
      onSend={send}
      onCopy={vi.fn()}
      onPaste={paste}
    />,
  );
  expect(screen.getByRole("button", { name: "Esc" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Ctrl+C" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "粘贴" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "复制" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Ctrl+C" }));
  expect(send).not.toHaveBeenCalled();
  expect(paste).not.toHaveBeenCalled();
});
