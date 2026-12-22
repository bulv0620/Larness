import { expect, type Page, test } from "@playwright/test";

const PANE_SELECTOR = 'main, aside[aria-label="项目与会话导航"], aside[aria-label="项目资源"]';

/** Reports which separator (if any) and which neighbour pane sits under a viewport point. */
async function probeHit(page: Page, x: number, y: number) {
  return page.evaluate(
    ({ x, y, paneSelector }) => {
      const node = document.elementFromPoint(x, y);
      const separator = node?.closest('[role="separator"]');
      const pane = node?.closest(paneSelector);
      return {
        separator: separator?.getAttribute("aria-label") ?? null,
        pane: pane?.getAttribute("aria-label") ?? pane?.tagName.toLowerCase() ?? null,
      };
    },
    { x, y, paneSelector: PANE_SELECTOR },
  );
}

test("keeps resize hit bands off the scrollbar gutters", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const sidebarHandle = page.getByRole("separator", { name: "调整项目侧栏宽度" });
  await expect(sidebarHandle).toBeVisible();
  const box = await sidebarHandle.boundingBox();
  if (!box) throw new Error("Missing bounds for sidebar handle");
  expect(box.width).toBeCloseTo(1, 1);
  const y = Math.round(box.y + box.height / 2);
  const leftEdge = Math.round(box.x);
  const rightEdge = Math.round(box.x + box.width);
  expect(await probeHit(page, leftEdge - 1, y)).toEqual({
    separator: "调整项目侧栏宽度",
    pane: null,
  });
  expect(await probeHit(page, rightEdge + 1, y)).toEqual({
    separator: "调整项目侧栏宽度",
    pane: null,
  });
  expect(await probeHit(page, leftEdge - 3, y)).toEqual({
    separator: null,
    pane: "项目与会话导航",
  });
  expect(await probeHit(page, rightEdge + 3, y)).toEqual({ separator: null, pane: "main" });

  const splitter = page.getByRole("separator", { name: "调整对话与工作空间宽度" });
  await expect(splitter).toBeVisible();
  const splitBox = await splitter.boundingBox();
  if (!splitBox) throw new Error("Missing bounds for workspace splitter");
  expect(splitBox.width).toBeCloseTo(1, 1);
  const splitY = Math.round(splitBox.y + splitBox.height / 2);
  const splitLeft = Math.round(splitBox.x);
  const splitRight = Math.round(splitBox.x + splitBox.width);
  // Visible line is 1px with an 8px+ grab band on both sides.
  expect(await probeHit(page, splitLeft - 3, splitY)).toEqual({
    separator: "调整对话与工作空间宽度",
    pane: null,
  });
  expect(await probeHit(page, splitRight + 3, splitY)).toEqual({
    separator: "调整对话与工作空间宽度",
    pane: null,
  });
  // Outside the grab band the neighbouring panes receive the pointer.
  expect(await probeHit(page, splitLeft - 6, splitY)).toEqual({ separator: null, pane: "main" });
  expect(await probeHit(page, splitRight + 6, splitY)).toEqual({
    separator: null,
    pane: "项目资源",
  });
});
