import { expect, type Page, test } from "@playwright/test";

async function seedTimeline(
  page: Page,
  items: unknown[],
  extra: Record<string, unknown> = {},
): Promise<void> {
  await page.evaluate(
    async ({ items, extra }) => {
      const path = "/src/stores/timelineStore.ts";
      const mod = (await import(/* @vite-ignore */ path)) as {
        useTimelineStore: { setState: (state: Record<string, unknown>) => void };
      };
      mod.useTimelineStore.setState({
        items,
        turn: { id: null, phase: "idle", startedAt: null },
        connection: "connected",
        loading: false,
        loadError: null,
        ...extra,
      });
    },
    { items, extra },
  );
}

async function scrollTimelineTop(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log = document.querySelector(".ws321-timeline-scroll");
    if (log) {
      log.scrollTop = 0;
      log.dispatchEvent(new Event("scroll"));
    }
  });
}

test("renders the waiting plan stream with the new hierarchy and responsive widths", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.waitForSelector(".ws321-timeline-scroll");

  const band = page.locator(".ws321-msg-user").first();
  await expect(band).toBeVisible();
  await expect(page.locator(".ws321-head").first()).toContainText("Larness");
  const summary = page.getByRole("button", {
    name: "执行过程 · 等待批准 · 2 次调用，查看执行记录",
  });
  await expect(summary).toBeVisible();
  await expect(summary).toHaveAttribute("data-tone", "plan");
  await expect(
    page.getByRole("list", { name: "计划 · 3/4 · 执行计划 · 另有 1 步未完成" }),
  ).toBeVisible();
  await expect(page.getByText("3 / 4 步", { exact: true })).toBeVisible();

  await summary.click();
  const record = page.getByRole("region", { name: "执行过程详情" });
  await expect(record).toBeVisible();
  await expect(record).toHaveCSS("border-top-width", "1px");
  await expect(record).toHaveCSS("border-top-left-radius", "12px");
  await expect(record.getByRole("button", { name: /读取 package\.json/ })).toBeVisible();
  await record.getByRole("button", { name: /读取 package\.json/ }).click();
  await expect(record.getByText("read_file · 84 ms")).toBeVisible();

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await scrollTimelineTop(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    await expect
      .poll(async () => {
        const threadBox = await page.locator(".ws321-thread").boundingBox();
        return Boolean(threadBox && threadBox.x >= 0 && threadBox.x + threadBox.width <= width + 1);
      })
      .toBe(true);
    await expect
      .poll(async () => (await summary.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);
    const bandBox = await band.boundingBox();
    const threadBox = await page.locator(".ws321-thread").boundingBox();
    expect(bandBox && threadBox).toBeTruthy();
    if (bandBox && threadBox) {
      const contentLeft = threadBox.x + 16;
      const contentRight = threadBox.x + threadBox.width - 16;
      expect(bandBox.width).toBeLessThanOrEqual((contentRight - contentLeft) * 0.85);
      expect(Math.abs(bandBox.x + bandBox.width - contentRight)).toBeLessThanOrEqual(2);
    }
  }
});

test("renders markdown hierarchy, copies via Toast, folds long prompts and stays inside the column", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.waitForSelector(".ws321-timeline-scroll");

  const prompt = Array.from(
    { length: 12 },
    (_, index) => `第 ${index + 1} 行：检查构建输出与部署文件`,
  ).join("\n");
  const code =
    "const veryLongVariableName = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';\nconst second = 2;";
  const answer = `# 构建结果\n\n构建通过。部署时请保留 **完整结构**，并查看 [入口文件](./index.html)。\n\n## 二级标题\n\n- 第一项\n- 第二项，包含 \`inline-code-path/with/a/very/long/path/that/should/wrap.tsx\`\n\n### 三级标题\n\n> 引用说明\n\n| 名称 | 状态 | 详情 |\n| --- | --- | --- |\n| 构建任务 | 已完成 | ${"较长内容".repeat(20)} |\n\n\`\`\`ts\n${code}\n\`\`\`\n`;
  const now = Date.now();
  await seedTimeline(page, [
    {
      id: "u",
      kind: "message",
      role: "user",
      text: prompt,
      createdAt: now,
      turnId: "stream",
      turnOutcome: "completed",
      durationMs: 4_000,
      attachments: [
        {
          id: "att_11111111-1111-4111-8111-111111111111",
          filename: "spec.pdf",
          mime: "application/pdf",
          kind: "document",
          sizeBytes: 1200,
          status: "ready",
          method: "native",
          pageCount: 2,
        },
      ],
    },
    {
      id: "t1",
      kind: "tool",
      name: "read_file",
      summary: "读取 package.json",
      args: "{}",
      output: "ok",
      status: "done",
      durationMs: 84,
      createdAt: now + 1,
      turnId: "stream",
    },
    {
      id: "t2",
      kind: "tool",
      name: "run_command",
      summary: "pnpm build",
      commandLabel: "pnpm --filter @larness/web build",
      args: "{}",
      output: "ok",
      status: "done",
      durationMs: 3_421,
      createdAt: now + 2,
      turnId: "stream",
    },
    {
      id: "a",
      kind: "message",
      role: "assistant",
      text: answer,
      createdAt: now + 3,
      turnId: "stream",
    },
  ]);
  await scrollTimelineTop(page);

  // Wide desktop reading column is centered at 748px after collapsing the chrome.
  await page.keyboard.press("Control+b");
  await page.getByRole("button", { name: "折叠项目资源" }).first().click();
  await expect(page.locator(".ws321-msg-ai").first()).toHaveCSS("font-size", "15px");
  const wideWidths = await page.evaluate(() => {
    const thread = document.querySelector(".ws321-thread") as HTMLElement;
    const body = document.querySelector(".ws321-msg-ai-body") as HTMLElement;
    const sizes = (selector: string) =>
      Number.parseFloat(getComputedStyle(document.querySelector(selector) as HTMLElement).fontSize);
    const lineHeight = Number.parseFloat(
      getComputedStyle(document.querySelector(".ws-chat-markdown p") as HTMLElement).lineHeight,
    );
    return {
      threadWidth: thread.getBoundingClientRect().width,
      bodyWidth: body.getBoundingClientRect().width,
      h1: sizes(".ws-chat-markdown h1"),
      h2: sizes(".ws-chat-markdown h2"),
      h3: sizes(".ws-chat-markdown h3"),
      code: sizes(".ws-chat-code-block pre"),
      lineHeight,
    };
  });
  expect(Math.round(wideWidths.threadWidth)).toBe(788);
  expect(Math.round(wideWidths.bodyWidth)).toBe(748);
  expect(wideWidths.h1).toBe(20);
  expect(wideWidths.h2).toBe(17);
  expect(wideWidths.h3).toBe(16);
  expect(wideWidths.code).toBe(13.5);
  expect(Math.abs(wideWidths.lineHeight - 26.7)).toBeLessThan(0.1);

  const summary = page.getByRole("button", {
    name: "执行过程 · 已完成 · 2 次调用 · 4 秒，查看执行记录",
  });
  await expect(summary).toBeVisible();
  await expect(summary).toHaveAttribute("data-tone", "answer");

  const copy = page.getByRole("button", { name: "复制答复" });
  await expect(copy).toHaveText("");
  await expect(copy.locator("svg.lucide-copy")).toBeVisible();
  const desktopCopy = await copy.boundingBox();
  expect(desktopCopy?.width).toBe(32);
  expect(desktopCopy?.height).toBe(32);
  await expect(page.locator(".ws321-msg-meta time")).toHaveText(/^\d{2}:\d{2}$/);
  await copy.click();
  await expect(page.getByText("已复制", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(answer);

  const codeCopy = page.getByRole("button", { name: "复制代码" });
  await expect(codeCopy).toContainText("复制代码");
  await expect(page.locator(".ws-chat-code-language")).toHaveText("ts");
  await codeCopy.click();
  await expect(page.getByText("已复制代码", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${code}\n`);

  // Clipboard failure stays in the floating Toast and never widens the icon button.
  const timeBefore = await page.locator(".ws321-msg-meta time").textContent();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => false;
  });
  await copy.click();
  await expect(page.getByText("复制失败，请手动选择文本", { exact: true })).toBeVisible();
  await expect(copy).toHaveText("");
  await expect(page.locator(".ws321-msg-meta time")).toHaveText(timeBefore ?? "");

  // Attachments stay reachable below the prompt band.
  await expect(page.getByTestId("attachment-strip")).toBeVisible();
  await expect(page.getByTestId("attachment-strip")).toContainText("spec.pdf");

  // Dark theme uses the dark semantic tokens.
  const lightBand = await page
    .locator(".ws321-msg-user")
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await expect
    .poll(() =>
      page
        .locator(".ws321-msg-user")
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    )
    .not.toBe(lightBand);
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "light";
  });

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await scrollTimelineTop(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    const metrics = await page.evaluate(() => {
      const pre = document.querySelector(".ws-chat-code-block pre") as HTMLElement;
      const table = document.querySelector(".ws-chat-table-wrap") as HTMLElement;
      const copyButton = document.querySelector(".ws321-copy-btn") as HTMLElement;
      const codeCopyButton = document.querySelector(".ws-chat-code-copy") as HTMLElement;
      const clip = document.querySelector(".ws321-msg-text-clip") as HTMLElement;
      return {
        preFont: Number.parseFloat(getComputedStyle(pre).fontSize),
        preScrollable: pre.scrollWidth > pre.clientWidth,
        tableScrollable: table.scrollWidth > table.clientWidth,
        copyWidth: copyButton.getBoundingClientRect().width,
        copyHeight: copyButton.getBoundingClientRect().height,
        codeCopyHeight: codeCopyButton.getBoundingClientRect().height,
        clipHeight: clip.getBoundingClientRect().height,
      };
    });
    expect(metrics.preFont).toBe(13);
    expect(metrics.preScrollable).toBe(true);
    expect(metrics.tableScrollable).toBe(true);
    expect(metrics.copyWidth).toBe(44);
    expect(metrics.copyHeight).toBe(44);
    expect(metrics.codeCopyHeight).toBeGreaterThanOrEqual(44);
    expect(metrics.clipHeight).toBeLessThanOrEqual(208);
  }

  // Expanding keeps the toggle under the reader and collapses it again.
  const toggle = page.getByRole("button", { name: "展开消息" });
  await toggle.scrollIntoViewIfNeeded();
  const before = await toggle.boundingBox();
  await toggle.click();
  await expect(page.getByRole("button", { name: "收起" })).toHaveAttribute("aria-expanded", "true");
  const after = await page.getByRole("button", { name: "收起" }).boundingBox();
  expect(before && after && Math.abs(after.y - before.y)).toBeLessThanOrEqual(3);
  const expandedHeight = await page
    .locator(".ws321-msg-text-clip")
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(expandedHeight).toBeGreaterThan(208);
  await page.getByRole("button", { name: "收起" }).click();
  await expect(page.locator(".ws321-msg-text-clip")).toHaveClass(/is-collapsed/);
});

test("shows running, failed, retried and budget states without hiding warnings on narrow screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.waitForSelector(".ws321-timeline-scroll");

  const now = Date.now();
  await seedTimeline(
    page,
    [
      { id: "u", kind: "message", role: "user", text: "构建并部署", createdAt: now, turnId: "run" },
      {
        id: "p",
        kind: "plan",
        turnId: "run",
        title: "部署计划",
        createdAt: now + 1,
        steps: [
          { id: "s1", title: "检查项目", status: "done" },
          { id: "s2", title: "构建项目", status: "running", detail: "正在执行" },
          { id: "s3", title: "部署服务", status: "pending" },
        ],
      },
      {
        id: "t",
        kind: "tool",
        name: "run_command",
        summary: "pnpm build",
        commandLabel: "pnpm --filter @larness/web build",
        args: "{}",
        status: "running",
        createdAt: now + 2,
        turnId: "run",
      },
    ],
    { turn: { id: "run", phase: "running", startedAt: now - 6_000 } },
  );
  await scrollTimelineTop(page);
  const running = page.getByRole("button", { name: /执行过程 · 执行中 · 命令/ });
  await expect(running).toBeVisible();
  await expect(running).toHaveAttribute("data-tone", "running");
  await expect(running).toContainText("6 秒");
  await expect(page.getByRole("list", { name: /计划 · 1\/3 · 部署计划/ })).toBeVisible();
  await expect(page.locator('li[aria-current="step"]')).toContainText("构建项目");
  await expect(running).not.toContainText("已完成");

  await seedTimeline(page, [
    {
      id: "uf",
      kind: "message",
      role: "user",
      text: "运行失败后重试",
      createdAt: now,
      turnId: "fail",
      turnOutcome: "completed",
      durationMs: 1_250,
    },
    {
      id: "tf1",
      kind: "tool",
      name: "run_command",
      summary: "第一次执行",
      args: "{}",
      output: "failed",
      status: "error",
      retried: true,
      createdAt: now + 1,
      turnId: "fail",
    },
    {
      id: "tf2",
      kind: "tool",
      name: "run_command",
      summary: "未解决的失败",
      args: "{}",
      output: "still failed",
      status: "error",
      createdAt: now + 2,
      turnId: "fail",
    },
  ]);
  const completed = page.getByRole("button", { name: /执行过程 · 已完成/ });
  await expect(completed).toContainText(
    "已完成 · 2 次调用 · 1 秒 · 1 次失败未解决 · 1 次已重试成功",
  );
  await completed.click();
  const record = page.getByRole("region", { name: "执行过程详情" });
  await expect(record.getByRole("button", { name: /第一次执行.*失败.*已重试/ })).toBeVisible();
  await expect(record.getByRole("button", { name: /未解决的失败.*失败/ })).toBeVisible();

  await seedTimeline(page, [
    {
      id: "ub",
      kind: "message",
      role: "user",
      text: "长任务",
      createdAt: now,
      turnId: "budget",
      turnOutcome: "completed",
      terminalReason: "budget",
      budgetCause: "tool_calls",
      durationMs: 1_000,
    },
    {
      id: "tb",
      kind: "tool",
      name: "read_file",
      summary: "读取配置",
      args: "{}",
      status: "done",
      createdAt: now + 1,
      turnId: "budget",
    },
  ]);
  await page.setViewportSize({ width: 320, height: 800 });
  await scrollTimelineTop(page);
  const budget = page.getByRole("button", { name: /工具调用已达上限/ });
  await expect(budget).toBeVisible();
  await expect(budget).toContainText("工具调用已达上限 · 1 次调用 · 1 秒");
  expect(
    await budget
      .locator(".ws321-process-summary")
      .evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 1440, height: 900 });
  await seedTimeline(page, [
    {
      id: "um",
      kind: "message",
      role: "user",
      text: "只有提问",
      createdAt: now,
      turnId: "mystery",
    },
  ]);
  await expect(page.locator(".ws321-head")).toContainText("状态待同步");
});
