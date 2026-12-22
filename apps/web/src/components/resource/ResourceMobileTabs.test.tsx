import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ResourceWorkspaceTabs } from "./ResourceWorkspaceTabs";

it("supports keyboard arrow navigation in the mobile resource tab bar", () => {
  const select = vi.fn();
  render(
    <ResourceWorkspaceTabs
      activeTab="files"
      tabs={["files", "terminal", "services"]}
      onSelect={select}
      variant="mobile"
    />,
  );
  const nav = screen.getByRole("navigation", { name: "工作空间资源" });
  const files = within(nav).getByRole("tab", { name: "文件" });
  files.focus();
  const event = new KeyboardEvent("keydown", {
    key: "ArrowRight",
    bubbles: true,
    cancelable: true,
  });
  files.dispatchEvent(event);
  expect(select).toHaveBeenCalledWith("terminal");
});
