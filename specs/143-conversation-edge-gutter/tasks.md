# 任务：会话边缘渐隐避让滚动条

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。本切片无独立 plan：改动集中在一条 CSS 规则与一条 E2E 断言。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| EG-1 | 渐隐避让滚动条与 E2E 几何断言 | — | `done` |

## 任务卡

### EG-1 渐隐避让滚动条与 E2E 几何断言

- 状态：`done`
- 依赖：无
- 目标：会话时间线上下两条边缘渐隐不再覆盖右侧滚动条滑块，滚动条宽度收敛为一个共享变量。
- 交付物：
  - `apps/web/src/styles/global.css`：新增 `:root { --scrollbar-size: 10px }`；`::-webkit-scrollbar` 宽 / 高引用该变量；`.conversation-scroll-edge` 改为 `inset-inline: 0 var(--scrollbar-size)`。
  - `e2e/new-chat.spec.ts`：断言时间线 `offsetWidth - clientWidth > 0`，且上下渐隐右边界 ≤ 时间线右边界 − 槽宽。
- 验收：spec G-1～G-4 与全部验收场景。
- 测试：`pnpm exec playwright test e2e/new-chat.spec.ts`。
- 涉及路径：`apps/web/src/styles/global.css`、`e2e/new-chat.spec.ts`。
- 备注：代码改动在 142 验收时已落在工作树；本轮补齐红 / 绿取证、切片登记与提交。

## 验收记录

- 红：`git stash push -- apps/web/src/styles/global.css` 后跑 `pnpm exec playwright test e2e/new-chat.spec.ts`，2 项失败 / 1 项通过——`no-preference` 渐隐右边界 `939 > 929`、`reduce` `320 > 310`（槽宽 10px），正是滑块被覆盖的 10px。
- 绿：恢复后同一命令 3/3；`pnpm exec biome check apps/web/src/styles/global.css e2e/new-chat.spec.ts` 通过（2 文件）；`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过）；`pnpm build` 通过。
- 未跑：完整 auth E2E、`test:e2e:prod`、Windows / Ubuntu、像素级截图比对；观感由用户实机验收确认。
- 设计取舍：滚动条宽度用 CSS 变量单一来源，避免 `::-webkit-scrollbar` 与渐隐内缩两处各写一个数字后漂移；`scrollbar-gutter: stable` 保证即使当下不需要滚动，槽宽也存在，E2E 的 `offsetWidth - clientWidth > 0` 直接验证这一点。
