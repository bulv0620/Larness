# 任务：中断 Turn 统一为错误与重试

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| 123-1 | 中断用例先红 | 122 done | `done` |
| 123-2 | 错误卡片与继续入口下线 | 123-1 | `done` |
| 123-3 | ADR / 契约同步与整仓门禁 | 123-2 | `done` |

## 任务卡

### 123-1 中断用例先红

- 状态：`done`
- 目标：用测试固定「中断 = 错误卡片 + 重试」与「无继续入口」。
- 交付物：
  - `Timeline.test.tsx`：原「offers to resume an interrupted turn after an explicit confirmation」改为「presents an interrupted turn as a retryable error instead of a resume entry」；
  - 「does not offer resume for a cancelled turn」与「leaves only the resume entry on an interrupted turn」合并为「retries the interrupted slice's own input」；手动停止用例改为断言 `[data-testid="timeline-error"]`、`role="alert"` 与 `border-danger/30`；
  - `TimelineContinuation.test.tsx` 新增「retries a checkpoint slice that was interrupted again instead of resuming it」，并保留 122 的切片归属断言；
  - `eventReducer.test.ts` 新增中断文案用例。
- 验收：先红，失败原因是仍渲染「继续这个任务」、找不到 `timeline-error`、中断文案仍是旧值。
- 测试：`pnpm --filter @larness/web test:file src/features/chat/Timeline.test.tsx`。

### 123-2 错误卡片与继续入口下线

- 状态：`done`
- 依赖：123-1
- 目标：删除继续 UI，统一错误渲染。
- 交付物：
  - `Timeline.tsx`：删除 `confirmResume`、`resumeTurn` selector 与 interrupted 横幅；`visibleErrors` 只按切片归属过滤；
  - `TimelineItemView.tsx`：error → `role="alert"` 卡片（`rounded-xl border-danger/30 bg-surface`、`AlertTriangle` 13px、`Button size="sm"` 重试）；
  - `eventReducer.ts`：`turn.interrupted` 文案改为「上次执行被中断（服务重启或退出）。」；
  - `timelineStore.ts`：删除 `resumeTurn` 动作、类型声明与 `requestResumeTurn` 导入；`workspaceApi.resumeTurn` 保留；
  - `timelineSequenceGap.test.ts`：删除只覆盖已下线动作的「late resume result」用例。
- 验收：组件用例全绿；`pnpm --filter @larness/web typecheck`、`biome check` 通过。
- 测试：`Timeline.test.tsx`、`TimelineContinuation.test.tsx`、`eventReducer.test.ts`、`timelineSequenceGap.test.ts`。

### 123-3 ADR / 契约同步与整仓门禁

- 状态：`done`
- 依赖：123-2
- 交付物：
  - `docs/adr/ADR-079-interrupted-as-error.md` 与 `DECISIONS.md` 条目；
  - `docs/open-questions.md`：Q-110（本切片决策）、Q-111（事实面是否扩大）；
  - `specs/123-interrupted-as-error/*`、`ROADMAP.md` 8.47、`specs/README.md`、`STATUS.md`；
  - 不新增 / 不删除契约条目（`/resume`、`turn.resumed`、`resumed_from_turn_id` 保留）。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 验收记录

- **红状态**：
  - `Timeline.test.tsx` 3 项失败：中断回合仍渲染「继续这个任务」（`expected <button>继续这个任务</button> to be null`）、找不到「重试」、停止提示没有 `timeline-error` 卡片。
  - `eventReducer.test.ts` 1 项失败：`message` 仍是「执行已中断，请重新发送任务。」。
- **组件**：`Timeline.test.tsx` 31/31、`TimelineContinuation.test.tsx` 11/11、`TimelineItemView.test.tsx` 4/4、`eventReducer.test.ts` 18/18、`timelineSequenceGap.test.ts` 7/7；`apps/web` 全量 63 文件 / 401 项通过。
- **整仓**：`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 401 项）；`pnpm build` 通过；`pnpm test:e2e` 26/26。
- **行为变更**：中断不再有「继续这个任务」入口；中断 / 失败 / 手动停止共用 `role="alert"` 错误卡片与单一「重试」；重试按切片发送输入（checkpoint 切片发 checkpoint）；`turn.interrupted` 展示文案改为「上次执行被中断（服务重启或退出）。」。
- **未覆盖**：未新增 E2E；未做像素级 / 截图比对，深浅色与窄屏下错误卡片的观感待人工确认；未在 Windows / Ubuntu 复跑；未验证其他客户端仍调用 `POST /resume` 的行为（服务端未改动）。
