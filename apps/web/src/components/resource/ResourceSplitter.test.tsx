import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ResourceSplitter } from "./ResourceSplitter";

it("exposes separator semantics and supports pointer, keyboard and reset", () => {
  const onChange = vi.fn();
  render(
    <ResourceSplitter value={440} min={340} max={600} defaultValue={420} onChange={onChange} />,
  );
  const separator = screen.getByRole("separator", { name: "调整对话与工作空间宽度" });
  expect(separator).toHaveAttribute("aria-orientation", "vertical");
  expect(separator).toHaveAttribute("aria-valuenow", "440");
  expect(separator).toHaveAttribute("aria-valuemin", "340");
  expect(separator).toHaveAttribute("aria-valuemax", "600");

  fireEvent.keyDown(separator, { key: "ArrowRight" });
  expect(onChange).toHaveBeenLastCalledWith(456);
  fireEvent.keyDown(separator, { key: "ArrowLeft", shiftKey: true });
  expect(onChange).toHaveBeenLastCalledWith(376);
  fireEvent.keyDown(separator, { key: "Home" });
  expect(onChange).toHaveBeenLastCalledWith(340);
  fireEvent.keyDown(separator, { key: "End" });
  expect(onChange).toHaveBeenLastCalledWith(600);
  fireEvent.doubleClick(separator);
  expect(onChange).toHaveBeenLastCalledWith(420);

  fireEvent.pointerDown(separator, { button: 0, clientX: 100 });
  fireEvent.pointerMove(window, { clientX: 140 });
  fireEvent.pointerUp(window);
  expect(onChange).toHaveBeenLastCalledWith(480);
});
