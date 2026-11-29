# 任务：展开提交时泳道线连续

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| EL-1 | 组件与 E2E 红测试：轨道列、根提交占位、收起清理、几何连续 | 117 done | `done` |
| EL-2 | GitGraphRail 组件与共享描边 | EL-1 | `done` |
| EL-3 | 展开区接入轨道 | EL-2 | `done` |
| EL-4 | 契约同步与整仓验证 | EL-3 | `done` |

## 任务卡

### EL-1 组件与 E2E 红测试

- 状态：`done`
- 依赖：117 done
- 目标：先固定「展开区必须有连续轨道」的可见结果。
- 交付物：
  - `GitHistoryList.test.tsx`：展开合并提交后轨道存在、`data-columns="0,1"`、2 条 path、`aria-hidden`；展开根提交时轨道存在但无 path；收起后轨道消失；文件行 `paddingLeft` 仍为 `lanes × 10 + 30`（证明轨道不参与布局）。
  - `e2e-auth/git.spec.ts`：展开合并提交后断言轨道 2 条线、横坐标与图单元格同列中心差 < 1.5px、轨道底边与下一行图顶边相接。
- 验收：实现前两类断言均失败（轨道 testid 不存在）；既有 10 项组件用例与历史 E2E 其余步骤保持通过。
- 测试：`pnpm --filter @larness/web test:file src/features/git/GitHistoryList.test.tsx`；`LARNESS_E2E_PORT=3310 LARNESS_E2E_WEB_PORT=5273 pnpm test:e2e:auth git.spec.ts -g "history"`。

### EL-2 GitGraphRail 组件与共享描边

- 状态：`done`
- 依赖：EL-1
- 目标：把「行下方延续的列」画成一条垂直轨道。
- 交付物：`GitGraphCell.tsx` 新增 `GitGraphRail` 与模块级 `STROKE` 常量；列 = `through ∪ outgoing` 去重升序；`absolute inset-y-0 left-1.5`、`pointer-events-none`、`aria-hidden`。
- 验收：组件三项断言转绿；无列时仍渲染同宽轨道；`data-testid="git-graph-rail"`、`data-lanes`、`data-columns`。
- 测试：同上组件测试。

### EL-3 展开区接入轨道

- 状态：`done`
- 依赖：EL-2
- 目标：展开的提交行与下一行之间不断线。
- 交付物：`GitHistoryList.tsx` 展开区包一层 `relative` 容器并渲染轨道；`indent` 与内边距保持不变。
- 验收：文件行缩进公式不变（117 用例原样通过）；收起后轨道从 DOM 移除。
- 测试：组件测试 + 定向 E2E。

### EL-4 契约同步与整仓验证

- 状态：`done`
- 依赖：EL-3
- 交付物：
  - `docs/contracts/m2-resources.md`：改写「展开文件列表处泳道线中断」为轨道延续的规则与 DOM 钩子；
  - `docs/known-limitations.md`：删除「展开处断线」，保留悬挂线与列宽边界；
  - `specs/116-git-lane-graph/spec.md` 与 `docs/open-questions.md` Q-103：注明展开区行为由 118 取代，新增 Q-105；
  - `ROADMAP.md` 8.41、`specs/README.md`、`STATUS.md`。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`、认证 E2E 定向复跑。

## 验收记录

- **红测试**：`GitHistoryList.test.tsx` 新增 3 项先失败（`Unable to find [data-testid="git-graph-rail"]`），既有 10 项保持通过；认证 E2E 在同一断言上先失败（`toHaveCount` 实际 0）。
- **组件**：`GitHistoryList.test.tsx` 13/13 通过，覆盖展开合并提交（`data-columns="0,1"`、2 条 path、`aria-hidden`、无文本）、根提交（`data-columns=""`、0 条 path、文件行 `padding-left` 仍为 40px）、收起后轨道移除。
- **认证 E2E**：`git.spec.ts -g "history"` 通过（8.1s）；新增断言包括轨道 2 列、`x` / 宽度与图单元格差 < 1.5px、轨道顶边接上一行底边、底边接下一行顶边（差值 < 1 像素）。用 `LARNESS_E2E_PORT=3310 LARNESS_E2E_WEB_PORT=5273`，未停本机 3210 实例；同文件另一条用例本轮未复跑，仍属 Q-096。
- **整仓**：`pnpm check` 退出码 0（biome 835 文件；server 195 文件 / 1083 通过 / 15 跳过；web 60 文件 / 377 项）、`pnpm build` 通过、`pnpm test:e2e` 26/26。
- **偏差**：无。渲染采用绝对定位覆盖层而不是 flex 轨道列，原因与取舍见 [plan §2](plan.md#2-备选方案与取舍)；文件行缩进与 117 完全一致，既有缩进断言原样通过。
- **未覆盖**：未做像素级 / 截图比对，深浅色与多分支下的轨道观感待人工确认；未在 Windows / Ubuntu 复跑。

