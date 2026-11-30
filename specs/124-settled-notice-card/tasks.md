# 任务：终态提示改为左侧淡色小卡片

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| 124-1 | 卡片用例改写（含三轮视觉反馈后的最终断言） | 123 done | `done` |
| 124-2 | `SettleNotice` 抽取与三态语气 | 124-1 | `done` |
| 124-3 | ADR 修订、文档收口与整仓门禁 | 124-2 | `done` |

## 任务卡

### 124-1 卡片用例改写

- 状态：`done`
- 依赖：123 done
- 目标：用测试固定最终形态——贴合文本宽度、无图标、行内重试、中性 / 淡红两态、失败两行分层。
- 交付物：
  - `Timeline.test.tsx`：「settles an interrupted turn with a neutral line that carries the retry」断言 `data-tone="neutral"`、`bg-surface-3`、`w-fit`、`sm:max-w-[22rem]`、重试 `text-accent`；停止用例断言 `data-tone="neutral"` 且无 `bg-danger` / `border`；失败用例断言 `data-tone="danger"`、`bg-danger/[0.045]`、「执行失败」+ code + 原文三节点；
  - `TimelineContinuation.test.tsx`：中断文案改为两段（「上次执行被中断」/「服务重启或退出」），客户端错误改为「发送失败」+「网络中断」；
  - `eventReducer.test.ts`：中断项只存原因「服务重启或退出」。
- 验收：先红，失败原因是仍找不到 `data-tone`、仍在断言旧的整体句子、`eventReducer` 仍存整句。
- 测试：`pnpm --filter @larness/web test:file src/features/chat/Timeline.test.tsx`。

### 124-2 SettleNotice 抽取与三态语气

- 状态：`done`
- 依赖：124-1
- 目标：把 error 项从 `TimelineItemView` 内联 markup 抽成独立组件，按 outcome 分语气。
- 交付物：
  - 新增 `apps/web/src/features/chat/SettleNotice.tsx`：`failureCopy` / `clientCopy` / `describe` / `NoticeTone`，容器 `w-fit` + `bg-surface-3` / `bg-danger/[0.045]`，行内 `text-accent` 重试，带 code 时第二行；
  - `TimelineItemView.tsx`：error 分支转发 `SettleNotice`，删除 `AlertTriangle` 与 `Button` 导入；
  - `Timeline.tsx`：错误项传入 `turnOutcome={stateUser?.turnOutcome}`；
  - `eventReducer.ts`：`turn.interrupted` 只存「服务重启或退出」。
- 验收：定向用例全绿；`pnpm --filter @larness/web typecheck`、`biome check` 通过。
- 测试：`Timeline.test.tsx`、`TimelineContinuation.test.tsx`、`eventReducer.test.ts`、`TimelineItemView.test.tsx`。

### 124-3 ADR 修订、文档收口与整仓门禁

- 状态：`done`
- 依赖：124-2
- 交付物：
  - `docs/adr/ADR-079-interrupted-as-error.md`：追加「2026-11-30 修订（124）」，改写决策 5（视觉）与决策 6（文案承载），决策 1–4、7 不变；
  - `docs/architecture/ui-feedback.md`：§3 增补「时间线终态提示」条目，§6 增补迁移记录；
  - `docs/open-questions.md`：Q-112（最终视觉与余下可调项）；
  - `specs/124-settled-notice-card/*`、`ROADMAP.md` 8.48、`specs/README.md`、`STATUS.md`；
  - 不新增 / 不删除契约条目。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 验收记录

- **红状态**：`Timeline.test.tsx` 与 `TimelineContinuation.test.tsx` 断言 `data-tone`、`bg-surface-3`、`w-fit`、`text-accent`、拆分文案时失败；`eventReducer.test.ts` 因仍存整句失败。
- **组件**：`Timeline.test.tsx` 31/31、`TimelineContinuation.test.tsx` 11/11、`TimelineItemView.test.tsx` 4/4、`eventReducer.test.ts` 18/18、`timelineSequenceGap.test.ts` 7/7；`apps/web` 全量 63 文件 / 401 项通过（2026-11-30 22:54 复跑）。
- **整仓**：`pnpm check` 退出码 0（biome 850 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 401 项）；`pnpm build` 通过（server 19 文件 1.70 MB，web 4734 模块）；`pnpm test:e2e` 26/26。
- **行为变更**：终态提示从 `rounded-xl border-danger/30 bg-surface` 盒子改为 `w-fit` 淡色小卡片；去掉状态图标；重试从 `Button size="sm"` 改为句中 `text-accent` 行内动作；中断 / 停止改中性 `bg-surface-3`，只有 `turn.failed` 与客户端错误保留淡红；中断文案拆为「上次执行被中断 · <原因>」，`eventReducer` 只存原因；失败有错误码时第二行显示 `CODE · detail`。
- **未覆盖**：未新增 E2E；未做像素级 / 截图比对，深浅色与窄屏观感待用户实机复核；未在 Windows / Ubuntu 复跑；`pnpm test:e2e:prod` 仍属 Q-096 过期套件。
