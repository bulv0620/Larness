# 任务：Git 历史泳道图

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| GG-1 | 布局纯函数与列表图断言红测试 | 113 done | `done` |
| GG-2 | layoutGitGraph 实现与纯函数用例转绿 | GG-1 | `done` |
| GG-3 | GitGraphCell 渲染并接入历史列表 | GG-2 | `done` |
| GG-4 | 认证 E2E、契约同步与整仓验证 | GG-3 | `done` |

## 任务卡

### GG-1 布局纯函数与列表图断言红测试

- 状态：`done`
- 依赖：113 done
- 目标：先把「列号与边长什么样」用测试固定下来，再写实现。
- 交付物：
  - `apps/web/src/features/git/gitGraph.test.ts`：直线、两分支合并、前缀稳定（对每个 `k`）、列复用、根提交、重复父、非拓扑序、空输入；
  - `GitHistoryList.test.tsx` 增补：图存在且 `aria-hidden`、可访问名不变、空态与失败态不渲染图、`data-lanes` 与列数一致。
- 验收：新增用例在实现前全部失败（模块不存在 / 没有 `git-graph` 节点），既有 6 个历史用例仍绿。
- 测试：`pnpm --filter @larness/web test:file src/features/git/gitGraph.test.ts`、`… src/features/git/GitHistoryList.test.tsx`。
- 涉及路径：`apps/web/src/features/git/gitGraph.test.ts`、`apps/web/src/features/git/GitHistoryList.test.tsx`。

### GG-2 layoutGitGraph 实现与纯函数用例转绿

- 状态：`done`
- 依赖：GG-1
- 目标：实现列分配、列复用、合流/分流边与前缀稳定。
- 交付物：`apps/web/src/features/git/gitGraph.ts`（`layoutGitGraph`、`laneColorClass`、`LANE_WIDTH`）。
- 验收：GG-1 的纯函数用例全部通过；`layout(c).rows.slice(0, k)` 与 `layout(c.slice(0, k)).rows` 对每个 `k` 相等。
- 测试：`pnpm --filter @larness/web test:file src/features/git/gitGraph.test.ts`。
- 涉及路径：`apps/web/src/features/git/gitGraph.ts`。

### GG-3 GitGraphCell 渲染并接入历史列表

- 状态：`done`
- 依赖：GG-2
- 目标：每行左侧渲染圆点、竖线、曲线，不改变既有交互与可访问名。
- 交付物：
  - `apps/web/src/features/git/GitGraphCell.tsx`：`aria-hidden` SVG + 绝对定位圆点；
  - `GitHistoryList.tsx`：对去重后的提交算一次布局，按 hash 取行数据，行内渲染图并统一图宽。
- 验收：组件用例与既有 6 个历史用例通过；展开/折叠、打开 Diff、加载更多行为不变；Demo 空态不渲染图。
- 测试：`pnpm --filter @larness/web test:file src/features/git/GitHistoryList.test.tsx`、`… src/features/git/gitHistoryPanel.test.tsx`、`… src/features/git/resourceTabs.test.tsx`。
- 涉及路径：`apps/web/src/features/git/GitGraphCell.tsx`、`apps/web/src/features/git/GitHistoryList.tsx`。

### GG-4 认证 E2E、契约同步与整仓验证

- 状态：`done`
- 依赖：GG-3
- 目标：在真实仓库上验证合并结构，并把展示规则写进契约。
- 交付物：
  - `e2e-auth/git.spec.ts`：历史用例断言 merge 行有两条出边、总列数为 2、每行都有图；
  - `docs/contracts/m2-resources.md`：资源区泳道图规则（装饰性、列复用、前缀稳定、颜色仅表示列、展开处断线）；
  - `docs/known-limitations.md`：无分支过滤 / 标签 / 缩放 / 虚拟化，列多时图变宽；
  - `specs/113-git-history/spec.md`：NG-4 注明由 116 取代；
  - `ROADMAP.md`、`README.md`、`STATUS.md`、`docs/open-questions.md`（Q-103）。
- 验收：`pnpm check` 退出码 0、`pnpm build` 通过、`pnpm test:e2e` 通过、认证 E2E 历史用例通过；既有 Q-096 失败用例不改断言。
- 测试：整仓门禁 + `LARNESS_E2E_PORT/LARNESS_E2E_WEB_PORT` 非默认端口定向复跑。
- 涉及路径：`e2e-auth/git.spec.ts`、`docs/contracts/m2-resources.md`、`docs/known-limitations.md`、`specs/113-git-history/spec.md`、`specs/ROADMAP.md`、`specs/README.md`、`STATUS.md`、`docs/open-questions.md`。

## 验收记录

- **红测试（2026-11-28）**：`gitGraph.test.ts` 先以 `Failed to resolve import "@/features/git/gitGraph"` 失败；`GitHistoryList.test.tsx` 新增用例以 `Unable to find an element by: [data-testid="git-graph"]` 失败，既有 7 个用例仍绿。同批次加入的「空态与失败态不渲染图」用例在实现前即为绿（断言的是「不存在」），保留为回归守卫。
- **纯函数**：`gitGraph.test.ts` 9 项一次通过（直线、两分支合并、前缀稳定对每个 `k`、四次分支复用仍为 2 列、嵌套合并在占用列右侧开新列、根提交无出边、已渲染父提交跳过、空输入与重复提交、列色循环且不含 `danger`）。
- **组件**：`GitHistoryList.test.tsx` 8 项通过，含新增的两项；`data-lanes` / `data-lane` / 路径数 / `aria-hidden` / 无文本断言覆盖 A6、A8。
- **整仓门禁**：`pnpm check` 退出码 0（biome 833 文件；web 59 文件 / 365 项；server 195 文件 / 1083 通过 / 15 跳过）；`pnpm build` 通过。
- **E2E（Mock）**：`pnpm test:e2e` 26/26 通过（Demo 历史为空态，作为回归项）。
- **E2E（认证）**：`LARNESS_E2E_PORT=3310 LARNESS_E2E_WEB_PORT=5273 pnpm test:e2e:auth git.spec.ts`，历史用例通过（4 行图、`data-lanes=2`、merge 行 2 条出边、末行回到 lane 0；并用 `boundingBox` 校验：图单元格高度等于行高、圆点居中于第 0 列、相邻行首尾相接无 1px 缝隙）；同文件另一用例仍止于既有的 Toast `position: fixed` 断言（Q-096），未修改或放宽。
- **未覆盖 / 限制**：没有截图 / 像素比对，深浅色、窄侧栏、>6 并发分支的观感仍需验收时目视；Windows / Ubuntu 未复跑；`test:e2e:prod` 仍受 Q-096 影响，不纳入本切片。
- **实现中修掉的缺陷**：首版圆点是 `absolute` 但单元格没有定位上下文，浏览器里会相对更外层定位；补 `relative` 并加上述 `boundingBox` 断言，防止再退化。
- **偏差**：无功能偏差。实现中额外加入 `seen` 集合跳过已渲染父提交（spec R-8 已要求，测试补上了「非拓扑序」用例）；曲线用三次贝塞尔而非说明里的二次形式，端点仍固定在 0 / 50 / 100。
