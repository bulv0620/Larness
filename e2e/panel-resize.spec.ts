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

test("keeps the sidebar resize hit band off the scrollbar gutters", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const cases = [
    { label: "调整项目侧栏宽度", leftPane: "项目与会话导航", rightPane: "main" },
    { label: "调整资源侧栏宽度", leftPane: "main", rightPane: "项目资源" },
  ];

  for (const { label, leftPane, rightPane } of cases) {
    const handle = page.getByRole("separator", { name: label });
    await expect(handle).toBeVisible();
    const box = await handle.boundingBox();
    if (!box) throw new Error(`Missing bounds for ${label}`);
    expect(box.width).toBeCloseTo(1, 1);
    const y = Math.round(box.y + box.height / 2);
    const leftEdge = Math.round(box.x);
    const rightEdge = Math.round(box.x + box.width);

    // The 1px line still has a grab band: a point 1px outside each edge drags the splitter.
    expect(await probeHit(page, leftEdge - 1, y)).toEqual({ separator: label, pane: null });
    expect(await probeHit(page, rightEdge + 1, y)).toEqual({ separator: label, pane: null });

    // ...but 3px out is the neighbouring pane. Both neighbours keep a 10px scrollbar
    // gutter on the shared edge, and its thumb starts 3px in, so the band must stop here.
    expect(await probeHit(page, leftEdge - 3, y)).toEqual({ separator: null, pane: leftPane });
    expect(await probeHit(page, rightEdge + 3, y)).toEqual({ separator: null, pane: rightPane });
  }
});
