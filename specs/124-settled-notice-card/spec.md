---
id: 124-settled-notice-card
title: 终态提示改为左侧淡色小卡片
milestone: 发布后
status: done
depends_on: [122-turn-slice-notices, 123-interrupted-as-error]
owners: [human]
created: 2026-11-30
updated: 2026-11-30
---

# 124 终态提示改为左侧淡色小卡片

> 状态：`done`（2026-11-30 实现，观感 2026-12-02 用户实机确认通过）。123 交付的 `rounded-xl border-danger/30 bg-surface` 错误卡片被用户判为「还是不是很好看」，经三轮实机反馈收敛为：左侧 `w-fit` 淡色小卡片、无图标、重试为句中行内动作、只有真失败用淡红。技术取舍与迭代记录见本文 §13，任务与验证见 [tasks](tasks.md)。

## 1. 背景与问题

123 把中断 / 失败 / 手动停止统一成一张 `role="alert"` 卡片（`rounded-xl border border-danger/30 bg-surface`、13px `AlertTriangle`、右侧 `Button size="sm"` 重试），语义上解决了「继续 → 二次确认 → 可能 409」的两套表达，但视觉上仍被用户判定与时间线割裂。逐步定位到四个具体问题：

1. **盒子是第四种容器语言**：时间线里已有消息气泡（`rounded-2xl border-line`）、记录卡（`rounded-lg bg-surface-3`，无边框无阴影）、过程行；再引入「白底 + 红描边 + 卡片阴影」的盒子，与前三者都不同族。
2. **定宽 + `flex-1` 把动作推远**：卡片固定 22–28rem、标题 `flex-1` 占满剩余宽度时，8 个字的「已停止当前执行。」与重试之间出现 300px 空白，读起来像表格行而不是一句话。
3. **近白胶囊在淡底上消失**：`bg-surface/70` 的重试胶囊放在 4.5% 红底上几乎没有轮廓，只剩两个字悬在空处；仓库里其他重试入口是 `text-[11px] text-accent hover:underline`（`AttachmentTray.tsx:52`）。
4. **语气与事实不符**：用户亲手按的停止、服务重启造成的中断都被涂成危险色，只有 `turn.failed` 才是需要红色的事件；同时 12px 中文在 `font-medium` 下明显偏粗，「标题 + 副标题」两行对一句话也过重。

## 2. 目标

- G-1：终态提示渲染为**左侧对齐、贴合自身文本宽度**的小卡片，形状与计划卡 / 问答卡同族（`rounded-lg`、无边框、无阴影）。
- G-2：卡片内包含发生什么、为什么、以及一个「重试」；重试是句中行内动作，不是独立按钮。
- G-3：沿用「只有真失败是红的」：`turn.failed` 与客户端错误淡红，`turn.interrupted` / `turn.cancelled` 中性灰。
- G-4：语义与 123 完全一致——切片归属、重试按切片发送输入、无继续入口、服务端接口保留，全部不变。
- G-5：中断文案拆成「上次执行被中断」+ 原因两段，由视图组合，避免 reducer 与视图各写半句。

## 3. 非目标

- NG-1：不改 122 / 123 的切片归属与重试语义，不改 `retryInput`。
- NG-2：不改接口、事件、数据库、reducer 结构；`turn.interrupted` / `turn.cancelled` / `turn.failed` 的 id 约定不变。
- NG-3：不恢复「继续这个任务」入口，不改服务端恢复模块。
- NG-4：不新增 token、不改全局主题、不引入第二套卡片样式或 UI 框架。
- NG-5：不做像素级 / 截图比对，不改 E2E 断言。
- NG-6：不把终态提示改用 `Toast`（区域状态，见 [统一消息反馈](../../docs/architecture/ui-feedback.md) §3）。

## 4. 用户故事

- 作为刚按下停止的用户，我希望看到一条中性、像句子一样的提示，而不是比事实更严重的红色告警。
- 作为服务重启后回到会话的用户，我希望一眼看到「上次执行被中断」和原因，并就地重试。
- 作为遇到真实失败的用户，我希望失败与「我自己按的停止」在颜色上能分开。
- 作为调 UI 的人，我希望这张卡片和计划卡、问答卡用同一套形状，不再有第四种盒子。

## 5. 验收场景

### A1 中断切片：中性小卡片 + 行内重试

```gherkin
Given 单一切片 interrupted，含 interrupted_turn-1（message「服务重启或退出」）
When 用户查看时间线
Then 渲染 role="alert" 且 data-testid="timeline-error" 的容器
And 容器带 w-fit、bg-surface-3，且 data-tone="neutral"
And 显示「上次执行被中断」与「服务重启或退出」两段
And 「重试」是行内 button（text-accent，非胶囊 / 非 Button 组件）
And 不显示「继续这个任务」「确认继续」
```

### A2 中断切片的重试发送自身输入

```gherkin
Given 单一 interrupted 切片，输入是「跑完测试」
When 用户点击「重试」
Then send 收到「跑完测试」
```

### A3 手动停止也是中性

```gherkin
Given 切片为 cancelled，含 cancelled_turn-1（message「已停止当前执行。」）
When 用户查看时间线
Then 卡片 data-tone="neutral"、bg-surface-3，无 bg-danger、无 border
And 回合摘要仍为「执行过程 · Failed」（111 不变）
And 卡片内有一个「重试」
```

### A4 真失败保留淡红并分层

```gherkin
Given 切片为 failed，含 error_turn-1（message「PROVIDER_UNAVAILABLE: provider request timed out」）
When 用户查看时间线
Then 卡片 data-tone="danger" 且 bg-danger/[0.045]
And 第一行为「执行失败」+ 行内重试
And 第二行单独显示「PROVIDER_UNAVAILABLE」与 provider 原文
```

### A5 被继续取代的旧切片仍隐藏、客户端错误仍保留

```gherkin
Given turn-1 interrupted 且带 interrupted_t1，turn-2 由 checkpoint 合并进来
When 用户查看时间线
Then 不显示「上次执行被中断」、不显示重试
And turnId 缺失的「发送失败：网络中断」仍渲染为同一张卡片（「发送失败」+「网络中断」）
And 它的重试发送最新切片输入
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 新增 `apps/web/src/features/chat/SettleNotice.tsx` 承载 error 项渲染；`TimelineItemView` 的 `error` 分支只做转发，并传入 `turnOutcome`。 |
| R-2 | MUST | 容器：`role="alert"`、`data-testid="timeline-error"`、`data-tone`、`mb-2 w-fit min-w-0 max-w-full rounded-lg px-2.5 py-1.5 text-[12px] leading-5`、`sm:max-w-[22rem]`，无边框、无阴影。 |
| R-3 | MUST | 语气：仅 `turn.failed` 与客户端错误用 `bg-danger/[0.045]`（`data-tone="danger"`）；`turn.interrupted` / `turn.cancelled` 用 `bg-surface-3`（`data-tone="neutral"`）。 |
| R-4 | MUST | 排版：标题 `text-ink` 常规字重（不加 `font-medium`）；行内原因与分隔符 `text-ink-3`；重试为 `ml-2 text-[11px] text-accent hover:underline` 的 `button`，仅在存在可重试输入时渲染。 |
| R-5 | MUST | 失败的信息分层：`^CODE: detail$` 解析为标题「执行失败」+ 第二行（`mt-0.5 text-[11.5px] text-ink-3`，code 用 `font-mono`）；无 code 的失败在一行内显示原因；中断 / 停止保持单行。 |
| R-6 | MUST | `eventReducer` 的 `turn.interrupted` 只存原因「服务重启或退出」；「上次执行被中断」由视图拼接。`turn.cancelled` 仍为「已停止当前执行。」。 |
| R-7 | MUST | 客户端错误（`turnId` 缺失）按 `：` 拆分标题与原因（前缀 2–6 字且非结尾空串时），否则整句作标题；语气按 danger。 |
| R-8 | MUST | 122 / 123 的语义不变：只渲染最新切片的终态项；重试按 error 的 `turnId` 取该切片输入，缺失时用最新切片输入。 |
| R-9 | SHOULD | 不新增 token、全局样式或依赖；`TimelineItemView` 不再导入 `AlertTriangle` 与 `Button`。 |

## 7. 接口与契约变更

- REST / WS / 事件结构 / IPC / 数据库：无变更。
- 展示文案：`turn.interrupted` 的 `message` 从「上次执行被中断（服务重启或退出）。」变为「服务重启或退出」；该字符串只存在于前端 reducer 产物，不写库、不入事件，刷新后按新文案重放。
- 文档：[ADR-079](../../docs/adr/ADR-079-interrupted-as-error.md) 追加 2026-11-30 修订段（决策 5 的视觉与决策 6 的文案承载方式），决策 1–4、7 不变。

## 8. 安全、权限与审计

- 纯渲染改动，不新增接口、不放宽校验、不动审批与项目锁。
- 错误文案仍是固定中文 + 服务端错误码，不拼接异常原文以外的内容；不新增日志，不记录工具输出或秘密。
- 不删除事件或数据；既有 `interrupted_*` / `cancelled_*` / `error_*` 项刷新后按新样式重放。

## 9. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 最新切片 interrupted | 中性卡片，单行 | 「上次执行被中断 · 服务重启或退出」+「重试」 |
| checkpoint 切片 interrupted | 同上；重试发 checkpoint | 同上 |
| 手动停止 | 中性卡片，单行 | 「已停止当前执行。」+「重试」 |
| 真失败（有错误码） | 淡红卡片，两行 | 「执行失败」+「重试」；`CODE · detail` |
| 真失败（无错误码） | 淡红卡片，单行 | 「执行失败 · <原文>」+「重试」 |
| 客户端错误（无 turnId） | 淡红卡片；按 `：` 拆分 | 「发送失败 · 网络中断」+「重试」最新切片 |
| 被继续取代的旧切片 | 不渲染 | 只看到最新切片 |
| error 的 turnId 在组内找不到 | 只渲染卡片，不渲染重试 | 文案 |
| 超长 provider 原文 | 单行原因在 22rem 内换行；带 code 时第二行换行 | `[overflow-wrap:anywhere]` |
| 深浅色主题 | 只用既有语义 token（`surface-3` / `danger` / `ink` / `accent`） | 随主题切换 |

## 10. 可观测性

- 无新增日志、指标或诊断入口。
- 组件测试断言 `data-tone`、关键类名、文案节点与 `send` 入参，作为回归证据。

## 11. 测试计划

- **组件 / 单元**（`apps/web`）：
  - `Timeline.test.tsx`：中断（A1）、中断重试（A2）、停止（A3）、失败分层（A4）；
  - `TimelineContinuation.test.tsx`：旧切片隐藏、只保留当前停止提示、checkpoint 重试、客户端错误拆分（A5）；
  - `eventReducer.test.ts`：`turn.interrupted` 只存原因（R-6）。
- **E2E**：不新增；`pnpm test:e2e` 作为既有 Mock 流程回归。
- **手动 / 视觉**：深浅色与窄屏观感由用户实机复核；未做像素级比对。
- **检查**：`pnpm --filter @larness/web test:file`（相关文件）、`pnpm --filter @larness/web typecheck`、`pnpm exec biome check`（相关文件）、`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 12. 开放问题

| 问题 | 默认 | 需要谁决策 |
|---|---|---|
| 观感是否还要继续调（字重、底色深浅、卡片宽度） | 当前取值：`bg-danger/[0.045]`、`sm:max-w-[22rem]`、标签常规字重 | 已确认 2026-12-02（用户实机目视通过，不再调整） |
| `turn.failed` 的第二行是否要代码块底色 | 不做，保持一行灰字 | 可复核 |
| 手动停止的文案是否去掉句号 | 保留「已停止当前执行。」（E2E 断言同句） | 可复核 |

## 13. 迭代记录（2026-11-30）

三轮实现均在同一工作区收敛，未分别提交；决策由用户在对话中逐步给出。

1. **收尾行**（方案 A）：`⚠ 执行已中断 · 服务重启 ────── ↻ 重试`，横贯阅读列、图标 + 分隔线 + 圆角 chip。用户判定「太丑」。
2. **左侧淡红卡片**（方案 B）：`rounded-lg bg-danger/[0.07] px-2.5 py-2 sm:max-w-[28rem]` + 12px 状态图标 + 近白胶囊重试。用户要求「宽度窄一点、去掉图标、颜色更浅」，改为 `/0.045`、`22rem`、无图标。
3. **收敛**：定宽 + `flex-1` 被判定「看着很奇怪」，改为 `w-fit` + 句中行内 `text-accent` 重试、只有带 code 的失败才占第二行；随后按用户确认把中断 / 停止改为 `bg-surface-3` 中性，只有真失败保留淡红；最后去掉标签 `font-medium`、code 行降为 `text-ink-3`。

## 14. 完成定义

- [x] A1–A5 由 Web 组件测试覆盖；
- [x] `pnpm check`、`pnpm build`、`pnpm test:e2e` 通过（未运行项记录在 [tasks](tasks.md#验收记录)）；
- [x] 无契约 / 数据库变更；ADR-079 修订段与 STATUS / ROADMAP / README 已更新；
- [x] 提示仍属区域状态，未新增 Toast 之外的提示条；
- [x] 人类确认最终形态并要求提交（2026-11-30）。
