import { expect, test } from "@playwright/test";

test("opens the composer options from the plus and only opens the file picker after choosing upload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const unexpectedChooser = page.waitForEvent("filechooser", { timeout: 400 }).catch(() => null);
  await page.getByRole("button", { name: "消息选项" }).click();
  const dialog = page.getByRole("dialog", { name: "消息选项" });
  await expect(dialog).toBeVisible();
  expect(await unexpectedChooser).toBeNull();

  await expect(dialog.getByRole("button", { name: "上传文件" })).toBeVisible();
  await expect(dialog.getByRole("switch", { name: "联网搜索" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "审批策略：标准审批" })).toBeVisible();

  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    dialog.getByRole("button", { name: "上传文件" }).click(),
  ]);
  expect(chooser.isMultiple()).toBe(true);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "消息选项" })).toBeFocused();
});

test("joins the timeline to the docked composer without a divider band or statistics row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const dock = page.getByTestId("composer-dock");
  await expect(dock).toHaveAttribute("data-placement", "bottom");

  const band = await dock.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      background: style.backgroundColor,
      backdrop: style.backdropFilter,
      shadow: style.boxShadow,
    };
  });
  expect(band.background).toBe("rgba(0, 0, 0, 0)");
  expect(band.backdrop === "none" || band.backdrop === "").toBe(true);
  expect(band.shadow).toBe("none");

  await expect(page.getByRole("status", { name: "会话用量" })).toHaveCount(0);
  await expect(
    page.getByTestId("composer-surface").getByRole("progressbar", { name: "上下文用量" }),
  ).toHaveCount(0);

  // The timeline keeps its own scroll area and the last message stays clear of
  // the composer instead of hiding behind a full-width band.
  const timeline = page.getByRole("log", { name: "会话时间线" });
  const timelineBox = await timeline.boundingBox();
  const dockBox = await dock.boundingBox();
  if (!timelineBox || !dockBox) throw new Error("missing composer geometry");
  expect(timelineBox.y + timelineBox.height).toBeLessThanOrEqual(dockBox.y + 1);
});
