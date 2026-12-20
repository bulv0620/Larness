import { Tabs, TabsContent, TabsList, TabsTrigger } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

describe("Tabs", () => {
  it("keeps legacy list and trigger appearance by default", () => {
    render(
      <Tabs defaultValue="files">
        <TabsList aria-label="分区">
          <TabsTrigger value="files">文件</TabsTrigger>
        </TabsList>
        <TabsContent value="files">内容</TabsContent>
      </Tabs>,
    );
    expect(screen.getByRole("tab", { name: "文件" }).className).toContain("h-6");
    expect(screen.getByRole("tab", { name: "文件" }).className).not.toContain("min-h-8");
  });

  it("supports V3.2.1 appearance, sizes, keyboard switching and no ResizeObserver", async () => {
    const original = globalThis.ResizeObserver;
    // @ts-expect-error simulate absence of ResizeObserver in older environments
    globalThis.ResizeObserver = undefined;
    try {
      const user = userEvent.setup();
      render(
        <Tabs defaultValue="files" appearance="v321" size="md">
          <TabsList aria-label="分区">
            <TabsTrigger value="files">文件</TabsTrigger>
            <TabsTrigger value="changes">更改</TabsTrigger>
          </TabsList>
          <TabsContent value="files">文件内容</TabsContent>
          <TabsContent value="changes">更改内容</TabsContent>
        </Tabs>,
      );
      const list = screen.getByRole("tablist", { name: "分区" });
      expect(list.className).toContain("bg-ds-secondary");
      expect(list.className).toContain("rounded-ds-control");
      expect(list.className).not.toContain("dark:");
      const files = screen.getByRole("tab", { name: "文件" });
      const changes = screen.getByRole("tab", { name: "更改" });
      expect(files.className).toContain("min-h-8");
      expect(files.className).toContain("max-[899px]:min-h-11");
      expect(files.className).toContain("ds-focus-ring");
      expect(files).toHaveAttribute("aria-selected", "true");
      expect(files.className).toContain("data-[state=active]:bg-ds-selected");
      expect(files.className).toContain("data-[state=active]:text-ds-brand");
      files.focus();
      await user.keyboard("{ArrowRight}");
      expect(changes).toHaveFocus();
      expect(changes).toHaveAttribute("aria-selected", "true");
      expect(screen.getByText("更改内容")).toBeVisible();
    } finally {
      globalThis.ResizeObserver = original;
    }
  });
});
