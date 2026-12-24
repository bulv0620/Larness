import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { setThemeThroughSettings } from "./theme";

const newChatTitle = "今天想做什么？";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`centers new chats and docks the same composer with ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    const input = page.getByRole("textbox", { name: "对话输入" });
    const center = page.getByRole("main");
    const dock = page.getByTestId("composer-dock");
    const surface = dock.getByTestId("composer-surface");
    const historyPosition = (await input.boundingBox())?.y ?? 0;
    await expect(dock).toHaveAttribute("data-placement", "bottom");
    await page.getByRole("button", { name: "新建对话", exact: true }).click();
    await expect(dock).toHaveAttribute("data-placement", "center");
    await expect(dock).toHaveCSS("scrollbar-width", "none");
    await expect(center).toHaveCSS("backdrop-filter", "none");
    const heading = center.getByRole("heading", { name: newChatTitle });
    await expect(heading).toBeVisible();
    await expect(dock.getByTestId("welcome-backdrop")).toHaveCount(0);
    await expect(surface).toHaveAttribute("data-layout", "centered");
    await expect(surface).toHaveCSS("backdrop-filter", "none");
    await expect(surface).toHaveCSS("border-radius", "24px");
    await expect(surface).toHaveCSS("padding", "12px 10px 10px 14px");
    await expect(surface).toHaveCSS("border-top-color", "rgb(131, 139, 152)");
    await expect(heading).toHaveCSS("margin-bottom", "18px");
    expect((await input.boundingBox())?.y).toBeLessThan(historyPosition);
    if (reducedMotion === "reduce") {
      await page.setViewportSize({ width: 320, height: 540 });
      await expect(input).toBeVisible();
      expect(
        await center.evaluate((element) => element.scrollWidth - element.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    await expect(surface).toHaveCSS("height", "90px");
    await dock.getByRole("button", { name: /目标项目：/ }).click();
    await expect(page.getByRole("menu")).toContainText("目标项目");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await input.click();
    await input.fill("新会话测试");
    await expect(input).toBeFocused();
    const inputNode = await input.elementHandle();
    const durations: number[] = [];
    await page.exposeFunction("recordComposerAnimation", (duration: number) => {
      durations.push(duration);
    });
    await input.evaluate((node) => {
      const composer = node.closest("[data-composer-motion]");
      if (!composer) throw new Error("Missing composer motion element");
      const animate = composer.animate.bind(composer);
      composer.animate = (...args) => {
        const options = args[1];
        const duration = typeof options === "number" ? options : Number(options?.duration);
        void (
          window as Window & { recordComposerAnimation: (ms: number) => Promise<void> }
        ).recordComposerAnimation(duration);
        return animate(...args);
      };
    });
    await input.press("Enter");
    await expect(dock).toHaveAttribute("data-placement", "bottom");
    await expect(center).toHaveCSS("backdrop-filter", "none");
    await expect(center.getByRole("heading", { name: newChatTitle })).toHaveCount(0);
    const timeline = center.getByRole("log", { name: "会话时间线" });
    const timelineBox = await timeline.boundingBox();
    const gutter = await timeline.evaluate((element) => element.offsetWidth - element.clientWidth);
    expect(gutter).toBeGreaterThan(0);
    for (const side of ["top", "bottom"]) {
      const edge = center.locator(`.conversation-scroll-edge-${side}`);
      await expect(edge).toHaveCSS("backdrop-filter", "blur(4px)");
      await expect(edge).toHaveCSS("pointer-events", "none");
      const edgeBox = await edge.boundingBox();
      // The fade must stop before the scrollbar gutter so it never covers the thumb.
      expect((edgeBox?.x ?? 0) + (edgeBox?.width ?? 0)).toBeLessThanOrEqual(
        (timelineBox?.x ?? 0) + (timelineBox?.width ?? 0) - gutter,
      );
    }
    await expect(center.getByText("新会话测试", { exact: true })).toBeVisible();
    await expect(input).toBeFocused();
    expect(await inputNode?.evaluate((node) => node === document.activeElement)).toBe(true);
    if (reducedMotion === "no-preference") {
      await expect.poll(() => durations).toEqual([290]);
    } else {
      expect(durations).toEqual([]);
    }
  });
}

test("masks the conversation while a file is dragged in and clears it on drop", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "新建对话", exact: true }).click();
  const main = page.getByRole("main");
  const input = page.getByRole("textbox", { name: "对话输入" });
  const overlay = page.getByTestId("conversation-drop-overlay");
  const dataTransfer = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }));
    return data;
  });

  await expect(overlay).toHaveCount(0);
  await input.dispatchEvent("dragenter", { dataTransfer });
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveCSS("pointer-events", "none");
  await expect(overlay).toContainText("松开以添加附件");
  const card = page.getByTestId("conversation-drop-card");
  await expect(card).toHaveCSS("border-top-style", "solid");
  await expect(card).toHaveCSS("border-radius", "14px");
  // Restraint: a plain card over a light scrim, no frosted chrome.
  await expect(card).toHaveCSS("backdrop-filter", "none");
  await expect(card).toHaveCSS("animation-name", "conversation-drop-in");

  await main.dispatchEvent("dragleave", { dataTransfer });
  await expect(overlay).toHaveCount(0);

  await input.dispatchEvent("dragenter", { dataTransfer });
  await expect(overlay).toBeVisible();
  await input.dispatchEvent("drop", { dataTransfer });
  await expect(overlay).toHaveCount(0);
});

test("keeps the new-chat hero and composer stable across viewports and themes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "新建对话", exact: true }).click();
  const dock = page.getByTestId("composer-dock");
  const surface = dock.getByTestId("composer-surface");
  const heading = dock.getByRole("heading", { name: newChatTitle });
  await expect(heading).toBeVisible();
  await expect(dock.getByTestId("welcome-backdrop")).toHaveCount(0);
  for (const height of [900, 440]) {
    await page.setViewportSize({ width: 1440, height });
    await expect(async () => {
      const bounds = await dock.boundingBox();
      if (!bounds) throw new Error("Missing new-chat layout");
      const overflow = await dock.evaluate(
        (element) => element.scrollHeight - element.clientHeight,
      );
      expect(overflow).toBeLessThanOrEqual(1);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(1440);
    }).toPass({ timeout: 2000 });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(surface).toHaveCSS("height", "90px");
  await expect(async () => {
    const headingBox = await heading.boundingBox();
    const surfaceBox = await surface.boundingBox();
    expect(Math.abs((headingBox?.y ?? 0) - 307)).toBeLessThanOrEqual(4);
    expect(Math.abs((surfaceBox?.y ?? 0) - 406)).toBeLessThanOrEqual(4);
    expect(surfaceBox?.width).toBeCloseTo(740, 0);
  }).toPass({ timeout: 2000 });
  const toolbar = surface.locator(".ws321-composer-tools");
  const plusBox = await toolbar.getByRole("button", { name: "消息选项" }).boundingBox();
  const modelBox = await toolbar.getByRole("button", { name: /模型与思考：/ }).boundingBox();
  const sendBox = await toolbar.getByRole("button", { name: "发送消息" }).boundingBox();
  expect(plusBox?.x).toBeLessThan(modelBox?.x ?? 0);
  expect(modelBox?.x).toBeLessThan(sendBox?.x ?? 0);
  await expect(toolbar.getByRole("button", { name: /审批策略：/ })).toHaveCount(0);
  await expect(toolbar.getByRole("button", { name: /联网搜索/ })).toHaveCount(0);
  const projectTrigger = dock.getByRole("button", { name: /目标项目：/ });
  const projectBox = await projectTrigger.boundingBox();
  const surfaceBox = await surface.boundingBox();
  expect((projectBox?.y ?? 0) + (projectBox?.height ?? 0)).toBeLessThanOrEqual(surfaceBox?.y ?? 0);
  expect(await surface.getByRole("button", { name: /目标项目：/ }).count()).toBe(0);
  const lightSurface = await surface.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await setThemeThroughSettings(page, "深色");
  await expect(surface).not.toHaveCSS("background-color", lightSurface);
  const input = page.getByRole("textbox", { name: "对话输入" });
  await input.click();
  await expect(input).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  const chip = dock.getByRole("button", { name: "目标项目：larness-web" });
  await expect(chip).toBeVisible();
  await expect(chip).toHaveCSS("height", "44px");
  await expect(heading).toHaveCSS("font-size", "30px");
  await expect(heading).toHaveCSS("line-height", "38px");
  await expect(async () => {
    const mobileHeadingBox = await heading.boundingBox();
    const mobileChipBox = await chip.boundingBox();
    const mobileSurfaceBox = await surface.boundingBox();
    const mobileInputBox = await input.boundingBox();
    expect(Math.abs((mobileHeadingBox?.y ?? 0) - 264)).toBeLessThanOrEqual(5);
    expect(Math.abs((mobileChipBox?.y ?? 0) - 320)).toBeLessThanOrEqual(5);
    expect(Math.abs((mobileSurfaceBox?.y ?? 0) - 378)).toBeLessThanOrEqual(5);
    expect(Math.abs((mobileInputBox?.y ?? 0) - 393)).toBeLessThanOrEqual(5);
  }).toPass({ timeout: 2000 });
  await expect(surface).toHaveCSS("border-radius", "22px");
  await expect(surface).toHaveCSS("padding", "14px 12px 8px 14px");
  await expect(surface).toHaveCSS("height", "102px");
  await expect(page.getByRole("button", { name: "发送消息" })).toHaveCSS("width", "44px");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({ path: path.join(tmpdir(), "larness-new-chat-mobile.png") });
});

test("re-expands project resources from the centered home and closes them again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "新建对话", exact: true }).click();
  await expect(page.getByTestId("composer-dock")).toHaveAttribute("data-placement", "center");
  const aside = page.locator("[data-project-resources]");
  await expect(aside).toBeHidden();
  await expect(aside).toHaveAttribute("data-resource-visible", "false");
  const expand = page.getByRole("button", { name: "展开项目资源" });
  await expect(expand).toBeVisible();
  await expand.click();
  await expect(aside).toBeVisible();
  await expect(aside).toHaveAttribute("data-resource-visible", "true");
  await expect(page.getByRole("button", { name: "折叠项目资源" })).toBeVisible();
  await expect(aside.getByRole("tablist", { name: "工作空间视图" })).toBeVisible();
  await page.getByRole("button", { name: "折叠项目资源" }).click();
  await expect(aside).toBeHidden();
  await expect(aside).toHaveAttribute("data-resource-visible", "false");
});

test("groups the mobile drawer navigation and keeps footer actions reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: /打开导航/ }).click();
  const drawer = page.getByRole("dialog", { name: "导航" });
  await expect(drawer).toBeVisible();
  const drawerBox = await drawer.boundingBox();
  if (!drawerBox) throw new Error("drawer has no bounding box");
  const newRow = drawer.getByRole("button", { name: "新建对话", exact: true });
  const searchRow = drawer.locator(".ws321-search");
  const pendingRow = drawer.getByRole("button", { name: /待处理/ });
  const automationRow = drawer.getByRole("button", { name: /自动化/ });
  const opsRow = drawer.getByRole("button", { name: "运维" });
  const boxes = await Promise.all(
    [newRow, searchRow, pendingRow, automationRow, opsRow].map((locator) => locator.boundingBox()),
  );
  for (const [index, box] of boxes.entries()) {
    if (!box) throw new Error(`drawer row ${index} has no bounding box`);
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (index > 0) {
      const previous = boxes[index - 1];
      if (!previous) throw new Error(`drawer row ${index - 1} has no bounding box`);
      expect(box.y).toBeGreaterThanOrEqual(previous.y + previous.height - 0.5);
      expect(box.y - (previous.y + previous.height)).toBeLessThanOrEqual(2);
    }
  }
  const firstBox = boxes[0];
  const searchBox = boxes[1];
  if (!firstBox || !searchBox) throw new Error("drawer navigation boxes missing");
  expect(Math.abs(searchBox.y - (firstBox.y + firstBox.height) - 1)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(80);
  const shortDrawerBox = await drawer.boundingBox();
  if (!shortDrawerBox) throw new Error("drawer has no short viewport bounding box");
  const settingsRow = drawer.getByRole("button", { name: "设置", exact: true });
  const hostRow = drawer.locator(".ws321-host-row");
  await expect(settingsRow).toBeVisible();
  await expect(drawer.getByTestId("server-host-name")).toBeVisible();
  const settingsBox = await settingsRow.boundingBox();
  const hostBox = await hostRow.boundingBox();
  if (!settingsBox || !hostBox) throw new Error("drawer footer boxes missing");
  expect(settingsBox.height).toBeGreaterThanOrEqual(44);
  expect(hostBox.height).toBeGreaterThanOrEqual(44);
  expect(hostBox.y + hostBox.height).toBeLessThanOrEqual(
    shortDrawerBox.y + shortDrawerBox.height - 4,
  );
  expect(
    shortDrawerBox.y + shortDrawerBox.height - (hostBox.y + hostBox.height),
  ).toBeGreaterThanOrEqual(4);
});
