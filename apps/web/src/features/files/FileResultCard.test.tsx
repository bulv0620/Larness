import type { FileResultTarget, ToolItem } from "@larness/shared";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Timeline } from "@/features/chat/Timeline";
import { useNavigationStore } from "@/stores/navigationStore";
import { turnState, useTimelineStore } from "@/stores/timelineStore";
import { FileResultCard } from "./FileResultCard";

function fileTarget(path: string): FileResultTarget {
  return { kind: "file", scope: { projectId: "p" }, path };
}

function materialIcon(card: HTMLElement): HTMLElement | null {
  return card.querySelector<HTMLElement>("span[style*='--file-icon']");
}

it.each([1, 2])("shows file targets with %i tools without expanding tool details", (count) => {
  const tool: ToolItem = {
    id: "tool-1",
    kind: "tool",
    name: "apply_patch",
    summary: "changed",
    args: "",
    status: "done",
    createdAt: 0,
    resourceTarget: { kind: "file", scope: { projectId: "p" }, path: "note.txt" },
  };
  useNavigationStore.setState({ sessionId: "session" });
  useTimelineStore.setState({
    items: [tool, ...(count === 2 ? [{ ...tool, id: "tool-2", resourceTarget: undefined }] : [])],
    loading: false,
    turn: turnState(),
  });
  render(<Timeline />);
  expect(screen.getByRole("button", { name: "查看文件 · note.txt" })).toBeVisible();
});

it("uses the file tree's Material icon for artifact files", () => {
  render(<FileResultCard target={fileTarget("docs/report.md")} />);
  const card = screen.getByRole("button", { name: "查看文件 · docs/report.md" });

  expect(materialIcon(card)).not.toBeNull();
  expect(card.querySelector("svg.lucide-file-text")).toBeNull();
});

it("picks the artifact icon by extension", () => {
  render(
    <>
      <FileResultCard target={fileTarget("docs/report.md")} />
      <FileResultCard target={fileTarget("src/index.ts")} />
    </>,
  );

  const markdown = materialIcon(screen.getByRole("button", { name: "查看文件 · docs/report.md" }));
  const typescript = materialIcon(screen.getByRole("button", { name: "查看文件 · src/index.ts" }));
  expect(markdown?.style.getPropertyValue("--file-icon")).not.toBe("");
  expect(markdown?.style.getPropertyValue("--file-icon")).not.toBe(
    typescript?.style.getPropertyValue("--file-icon"),
  );
});
