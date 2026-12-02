# 任务：传输摘要视觉重做与分隔线统一

> 状态：`todo | in_progress | blocked | review | done`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| TV-1 | 状态色与需处理徽标的组件用例 | 131 done | `done` |
| TV-2 | 摘要渲染重做：同族图标 + 状态色 + 分区 | TV-1 | `done` |
| TV-3 | 分隔线内缩到与 Git 工具行对齐 | TV-2 | `done` |
| TV-4 | E2E 几何断言、契约与状态回填 | TV-3 | `done` |

## TV-1 状态色与需处理徽标的组件用例

- 目标：先锁定「强调跟随状态」与「需处理徽标」两条规则，避免视觉重做只剩类名。
- 交付物：`apps/web/src/features/transfers/TransferWindow.test.tsx`——方向组 `data-active` 跟随 `queued ∪ running`；失败 / 待确认计入徽标且不改 `aria-label`；无异常时不渲染徽标。
- 验收：spec A1、A2。
- 测试：`pnpm --filter @larness/web test:file src/features/transfers/TransferWindow.test.tsx`。

## TV-2 摘要渲染重做

- 目标：图标换同族、颜色表示状态、总数与方向计数分区，数字等宽不抖动。
- 交付物：`apps/web/src/features/transfers/TransferWindow.tsx` 的 `TransferStatusBar` 与新增内部 `DirectionCount`；容器加 `group` 以承载 hover 的 `ChevronRight`。
- 验收：spec A1、A2、A4、R-1～R-3、R-5、R-6。
- 测试：同上。

## TV-3 分隔线内缩到与 Git 工具行对齐

- 依赖：TV-2
- 目标：文件分段底部的分隔线不再 0px 通栏、不与 1px 拖手和窗口底边形成封闭拐角。
- 交付物：`TransferStatusBar` 容器改为 `mx-3 mb-3 … border-line px-1`，与 `GitChangesPanel` 工具行的 12px 内缩、12px 底部留白一致。
- 验收：spec A3、R-4。
- 测试：`e2e-auth/files.spec.ts` 的几何断言（见 TV-4）。

## TV-4 E2E 几何断言、契约与状态回填

- 依赖：TV-3
- 交付物：
  - `e2e-auth/files.spec.ts`：摘要可见后断言「摘要左缘 − 侧栏左缘 ≥ 12」；
  - `docs/contracts/m2-resources.md` 的 129 段落补 132 修订；
  - `specs/ROADMAP.md`、`specs/README.md`、`STATUS.md` 与本表状态。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`、auth `files.spec.ts`。

## 验收记录

- **红状态**：`TransferWindow.test.tsx` 6 passed / 2 failed，失败点为找不到 `transfer-upload-count-group`（方向组无 `data-active`）与 `transfer-issue-count`（失败 / 待确认未计入）。E2E 几何断言改动前实测 `expect(0).toBeGreaterThanOrEqual(12)`。
- **组件**：`TransferWindow.test.tsx` 8/8；`@larness/web` 全量 66 文件 / 421 项通过。
- **E2E**：auth `files.spec.ts` 2/2（24.4s，端口 5182 / 3222 / 3223；此前 5178 / 3218 / 3219 与 5180 / 3220 / 3221 各复跑一次均通过），含摘要几何、点击开窗、黄色进 dock、红色关闭。中途一次同文件运行为 1 failed / 1 passed，失败点在摘要可见性断言；未改断言即复跑通过，按既有脆用例记录，未定位到产品缺陷。
- **Demo**：`pnpm test:e2e` 26/26（16.4s）。
- **整仓**：`pnpm check` 退出码 0（biome 868 文件；六个包 `tsc --noEmit` 通过；server 203 文件 / 1154 通过 / 15 跳过）、`pnpm build` 通过（web 侧仅保留既有的 chunk 体积提示）。
- **未运行 / 未覆盖**：`test:e2e:prod`；完整 auth 22 项未在本切片复跑（只跑 `files.spec.ts`）；Windows / Ubuntu；深浅色与 280px 窄侧栏的像素级比对；`ink-3/50` 的实际对比度待实机确认（Q-116）。
