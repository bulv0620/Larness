# 任务：历史列表行布局

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| HR-1 | 红测试：ref 折叠、行高与缩进 | 116 done | `done` |
| HR-2 | 图单元格绝对定位，消除 100px 行高 | HR-1 | `done` |
| HR-3 | 两行行布局、ref 胶囊与文件行对齐 | HR-2 | `done` |
| HR-4 | 验证、契约同步与状态回填 | HR-3 | `done` |

## 任务卡

### HR-1 红测试：ref 折叠、行高与缩进

- 状态：`done`
- 依赖：116 done
- 目标：先用会失败的测试固定「紧凑行 + 不丢标题 + ref 收敛」。
- 交付物：
  - `historyRefs.test.ts`：过滤 `<remote>/HEAD`、`HEAD ->` 优先、最多 2 个、折叠列表、去重、空输入；
  - `GitHistoryList.test.tsx`：ref 折叠与 `title`、合并标记在第二行、文件行缩进随泳道宽度；
  - `e2e-auth/git.spec.ts`：行高 24–48px、圆点居中、相邻行相接。
- 验收：实现前 `historyRefs.test.ts` 因模块缺失失败；列表新增两例分别因 `origin/HEAD` 未过滤与缺少 `commit-meta` 失败。
- 测试：`pnpm --filter @larness/web test:file src/features/git/historyRefs.test.ts`、`… src/features/git/GitHistoryList.test.tsx`。

### HR-2 图单元格绝对定位，消除 100px 行高

- 状态：`done`
- 依赖：HR-1
- 目标：让 SVG 不再决定行高。
- 交付物：
  - `GitGraphCell.tsx`：SVG 改 `absolute inset-0`；
  - 行按钮改为 `items-stretch` 且不再带纵向内边距，两行文本放在内容列的 `py-1.5` 里，图单元格 `self-stretch` 直接铺满整行。
- 验收：行高由 110px 降到 41.7px；单元格高等于行高，圆点与行中心差 < 1.5px，相邻行相接差 < 1px。
- 测试：`LARNESS_E2E_PORT=3310 LARNESS_E2E_WEB_PORT=5273 pnpm test:e2e:auth git.spec.ts -g "history"`。

### HR-3 两行行布局、ref 胶囊与文件行对齐

- 状态：`done`
- 依赖：HR-2
- 目标：标题优先，ref 收敛，文件行与标题对齐。
- 交付物：
  - `historyRefs.ts` 与接入 `GitHistoryList`；
  - 第一行标题 + 最多 2 个胶囊（最宽 72px）+ `+N`；第二行 hash / 作者 / 合并 / 右对齐时间；
  - 文件行 `paddingLeft = 泳道宽度 + 30`；
  - 列表移除 `space-y-0.5`。
- 验收：组件测试 10/10、`historyRefs` 7/7、既有 6 项历史用例不回退。
- 测试：`pnpm --filter @larness/web test:file src/features/git/GitHistoryList.test.tsx`。

### HR-4 验证、契约同步与状态回填

- 状态：`done`
- 依赖：HR-3
- 交付物：`pnpm check`、`pnpm build`、`pnpm test:e2e`、定向认证 E2E；`m2-resources` 补行布局与 ref 折叠，`known-limitations` 补胶囊折叠；ROADMAP / README / STATUS 回填。

## 验收记录

- **红**：`historyRefs.test.ts` 模块缺失；列表两例分别因 `origin/HEAD` 未过滤与缺少 `commit-meta` 失败；E2E 行高断言在 110px 上失败。
- **绿**：`historyRefs` 7 项、`GitHistoryList` 10 项、`gitGraph` 9 项；web 60 文件 / 374 项通过。
- **实测**：Chromium 行高 41.7px（此前 110px）；圆点与行中心差 < 1.5px；相邻行相接差 < 1px。
- **门禁**：`pnpm check` 退出码 0（biome 835 文件；server 195 文件 / 1083 通过 / 15 跳过；web 374 通过）、`pnpm build` 通过、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过（3310 / 5273 端口，未停本机 3210 实例）。
- **偏差**：
  - 原计划用 `-my-1.5` 抵消内边距，实际改为「行按钮无纵向内边距 + 文本列 `py-1.5`」，避免负外边距让相邻单元格重叠。
  - `+N` 的无障碍说明改用 `sr-only` 文本（`aria-label` 在无 role 的 `span` 上被 biome 拒绝）。
  - 未做泳道列数压缩（计划 P-5），列数 ≥ 6 时留给后续切片。
