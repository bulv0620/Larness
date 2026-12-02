---
id: 123-interrupted-as-error
title: 中断 Turn 统一为错误与重试
milestone: 发布后
status: done
depends_on: [071-turn-recovery, 111-manual-stop-failure, 122-turn-slice-notices]
owners: [human]
created: 2026-11-30
updated: 2026-11-30
---

# 123 中断 Turn 统一为错误与重试

> 状态：`done`（2026-11-30 实现，观感 2026-12-02 用户实机确认通过）。用户在真实使用中遇到「继续失败：this turn has no recoverable progress to carry over 重试」，提出取消「继续这个任务」入口、把中断统一呈现为错误 + 重试，并要求统一错误 / 重试的视觉。方案经用户确认：移除 UI 入口、保留服务端接口，错误改为卡片式。技术方案见 [plan](plan.md)，任务与验证见 [tasks](tasks.md)。

## 1. 背景与问题

`POST /api/turns/:id/resume`（[ADR-058](../../docs/adr/ADR-058-turn-recovery-retention.md) 决策 1）只接受「能重建出可恢复事实」的中断 Turn。事实从已持久化事件重建（`apps/server/src/modules/agent/turnCheckpoint.ts:338-425`），只覆盖 `read_file`、`run_command` 的完成结果、`file.changed`、`tool.failed`、`plan.updated` 与资源目标；`list_files` / `search_code`、纯文本回答、只发起未完成的工具都不计入。

于是最常见的两种中断必然失败：

1. 服务重启时 `repairInterruptedTurns`（`apps/server/src/modules/agent/repair.ts:22-45`）把所有活跃 Turn 标 `INTERRUPTED`，在飞行中的工具永远不会产生 `tool.completed`；
2. 刚「继续」出来的 checkpoint Turn 在跑完任何工具前再次被停——它的输入是 checkpoint，事实却要从**新 Turn** 的事件重建，因此重新计算仍是空。

失败路径把原始英文写进中文界面：`resume.ts:72-79` 抛 `TURN_NOT_RESUMABLE`，`apps/server/src/api/sessions.ts:398-407` 用 `HttpError(..., error.message)` 透传，`timelineStore.ts:859` 拼成「继续失败：this turn has no recoverable progress to carry over」，再挂一个「重试」。

同时中断 Turn 有两套表达：「继续这个任务」条（`Timeline.tsx:509-547`）与 `interrupted_<turnId>` 错误项；后者在最新切片中断时被隐藏（122 的 R-3）。用户手动停止只看得到「已停止当前执行。」，中断却要经过「继续 → 二次确认 → 可能 409」，两条路径的行为和文案都不统一。

视觉上终态提示是一条 2px 左边框 + 12px 小字（`TimelineItemView.tsx:60-77`），与计划卡片、问答卡片、Toast 的圆角描边卡片族不一致。

## 2. 目标

- G-1：中断 Turn 在时间线呈现为**终态错误卡片**（错误图标 + 中文原因 + 「重试」），不再显示「继续这个任务」与二次确认。
- G-2：中断、失败、手动停止共用同一套错误卡片与同一个「重试」语义，文案只说明发生了什么。
- G-3：「重试」始终重发**该错误所属切片**的输入：首切片重发原任务，checkpoint 切片重发 checkpoint；不回到整组最初文本。
- G-4：分组内仍只渲染最新切片的终态项（122 的 R-1/R-2/R-4 不变），被继续取代的旧切片提示继续隐藏。
- G-5：错误卡片视觉与 `@larness/ui` 的 `Toast`（error）一致：`rounded-xl border border-danger/30 bg-surface`、13px 危险色图标、`Button size="sm"` 重试。
- G-6：服务端 `POST /api/turns/:id/resume`、`turn.resumed`、`turns.resumed_from_turn_id` 与恢复模块保留，契约不变；Web 不再调用它们。

## 3. 非目标

- NG-1：不改服务端恢复模块、事实提取范围或 `TURN_NOT_RESUMABLE` 判定（扩大事实面会影响 checkpoint 内容与上下文预算，另起切片）。
- NG-2：不自动续跑；不恢复「服务重启后自动重试」。
- NG-3：不改 ADR-059 / 071 的预算自动继续（`turn.completed` + `terminalReason=budget` 的切片合并与「已自动继续 N 次」）。
- NG-4：不改 `turn.interrupted` / `turn.cancelled` / `turn.failed` 事件、`interrupted_<turnId>` / `cancelled_<turnId>` / `error_<turnId>` 的 id 约定与 reducer 结构。
- NG-5：不删除服务端接口、数据库列或既有事件；不写迁移。
- NG-6：不把时间线终态提示改用 `Toast`：它属于区域状态（[统一消息反馈](../../docs/architecture/ui-feedback.md) §3「数据内容」），只借用同一套视觉 token。
- NG-7：不做像素级比对、不改深浅色 token、不改 E2E 断言。

## 4. 用户故事

- 作为服务重启后回到会话的用户，我希望看到「上次执行被中断」这一条说明和一个「重试」，而不是点进一个可能失败两次的继续流程。
- 作为刚停止执行的用户，我希望停止提示和中断提示长得一样、动作也一样，不用记住两种按钮。
- 作为继续过任务的用户，我希望重试仍然带着已经核对过的事实（checkpoint），而不是从最初的任务描述重来。
- 作为查看旧会话的用户，我希望历史中断记录不会因为我换了个入口就消失或变形。

## 5. 验收场景

### A1 中断 Turn 呈现为错误卡片

```gherkin
Given 只有一个 interrupted 切片，且有 interrupted_turn-1 错误项
When 用户查看时间线
Then 显示「上次执行被中断（服务重启或退出）。」错误卡片
And 卡片内含一个「重试」按钮
And 不显示「继续这个任务」
And 不显示「确认继续」
```

### A2 重试发送该切片的输入

```gherkin
Given 首切片输入是「原始任务」且为 interrupted
And 同组 checkpoint 切片输入是 checkpoint 文本且为 cancelled
When 用户点击唯一可见的「重试」
Then send 收到 checkpoint 文本
And 不发送「原始任务」
```

### A3 中断切片的自身重试

```gherkin
Given 单一 interrupted 切片，输入是「跑完测试」
When 用户点击「重试」
Then send 收到「跑完测试」
```

### A4 旧切片提示仍被隐藏

```gherkin
Given turn-1 是 interrupted 且带 interrupted_turn-1
And turn-2 由 checkpoint 合并进来且仍在运行
When 用户查看时间线
Then 不显示「上次执行被中断（服务重启或退出）。」
And 不显示「重试」
```

### A5 失败与手动停止共用同一张卡片

```gherkin
Given 单一切片为 failed（error_<turnId>）或 cancelled（cancelled_<turnId>）
When 用户查看时间线
Then 提示渲染在同一张错误卡片内（role="alert"）
And 卡片内含一个「重试」
```

### A6 客户端级错误保留

```gherkin
Given 时间线里有 turnId 缺失的「发送失败：网络中断」
When 用户查看时间线
Then 该错误仍显示在同一张错误卡片内
And 它的「重试」发送最新切片的输入
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | `Timeline.tsx` 不再渲染「继续这个任务」条、二次确认文案与确认 / 取消按钮，也不再从 store 取 `resumeTurn`。 |
| R-2 | MUST | `visibleErrors` 只隐藏非最新切片（`turnId` 与 `stateUser.turnId` 不同）的终态项；最新切片的 `interrupted_<turnId>` 必须渲染，不再让位给继续条。`turnId` 缺失的客户端错误始终渲染。 |
| R-3 | MUST | `eventReducer` 的 `turn.interrupted` 文案改为「上次执行被中断（服务重启或退出）。」；`turn.cancelled` 仍为「已停止当前执行。」；`turn.failed` 保留错误码与消息。 |
| R-4 | MUST | 错误项渲染为卡片：`role="alert"`、`data-testid="timeline-error"`、`AlertTriangle` 13px `text-danger`、文案 `[overflow-wrap:anywhere]`、右侧 `Button size="sm" variant="secondary"`「重试」（仅当有可重试输入）。 |
| R-5 | MUST | 错误卡片边框使用 `border-danger/30`，容器 `rounded-xl bg-surface`，与 `Toast` error 一致；不新增 token、不新增全局样式。 |
| R-6 | MUST | `retryInput` 语义不变：按 error 的 `turnId` 找该切片输入，缺失时用最新切片输入，找不到则不渲染重试。 |
| R-7 | MUST | `timelineStore.resumeTurn` 与其 `继续失败：` 错误路径删除（无调用方）；`workspaceApi.resumeTurn` 保留，作为保留接口的客户端绑定。 |
| R-8 | SHOULD | 服务端接口、事件与数据不变；`docs/contracts/*` 无需改动，[ADR-079](../../docs/adr/ADR-079-interrupted-as-error.md) 记录本次对 ADR-058 UI 入口的取代。 |

## 7. 接口与契约变更

- REST：无变更。`POST /api/turns/:id/resume` 保留（其他入口 / 未来使用），Web 不再调用。
- WebSocket / 事件：无变更；`turn.interrupted` 的事件结构不变，仅 `eventReducer` 的展示文案改变。
- IPC / 配置 / 数据库：无变更。
- 文档：[ADR-079](../../docs/adr/ADR-079-interrupted-as-error.md) 新增，说明 ADR-058 决策 2 的 UI 入口被取代、决策 1 与接口保留。

## 8. 安全、权限与审计

- 删除 UI 入口等于减少一个执行入口；`send` → `createTurn` 的鉴权、CSRF、项目锁、审批策略完全不变。
- 不新增接口、不放宽任何校验；`resumeTurn` 服务端仍按原规则拒绝无事实 Turn，只是 Web 不再触发。
- 错误文案中文、固定，不含异常原文、秘密或工具输出；重试不记录额外日志。
- 不删除事件或数据；既有 `interrupted_*` 项刷新后仍可重放，展示规则一致。

## 9. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 最新切片 interrupted（无 checkpoint） | 错误卡片 + 重试 | 「上次执行被中断（服务重启或退出）。」+「重试」 |
| checkpoint 切片 interrupted | 错误卡片 + 重试 checkpoint | 同上，重试保留已核对事实 |
| 被继续取代的旧切片 | 不渲染 | 只看到最新切片 |
| 失败 / 手动停止 | 同一张卡片 | 错误码消息 / 「已停止当前执行。」+「重试」 |
| error 的 turnId 在组内找不到 | 只渲染文案，不渲染重试 | 文案 |
| 无 turnId 的客户端错误 | 卡片 + 最新切片重试 | 原错误 |
| 旧数据只有一条用户消息 | 规则不变 | 文案与 122 之前兼容 |
| 服务端 resume 仍被其他客户端调用 | 行为不变（409 + reason） | 与 Web 无关 |

## 10. 可观测性

- 无新增日志、指标或诊断入口。
- 组件测试断言文案、`role="alert"`、`data-testid` 与 `send` 入参，作为回归证据。

## 11. 测试计划

- **单元 / 组件**（`apps/web`，先红后绿）：
  - interrupted 切片：错误卡片 + 重试，无「继续这个任务」/「确认继续」；
  - 单切片 interrupted 重试发送原任务；
  - 分组内仅最新切片显示提示（122 用例保持）；
  - failed / cancelled 的卡片与单个重试；
  - 无 `turnId` 客户端错误保留；
  - `eventReducer` 中断文案。
- **E2E**：不新增；跑 `pnpm test:e2e` 作为既有 Mock 流程回归。
- **手动 / 视觉**：确认错误卡片与 Toast / 计划 / 问答卡片同族；未做像素级比对。
- **检查**：`pnpm --filter @larness/web test:file`（相关文件）、`pnpm --filter @larness/web typecheck`、`pnpm exec biome check`（相关文件）、`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 12. 开放问题

| 问题 | 默认 | 需要谁决策 |
|---|---|---|
| 是否彻底删除 `POST /resume` 与恢复模块 | 保留接口，只移除 UI 入口 | 用户已选「移除 UI，保留 API」；彻底删除另起切片 |
| 事实提取是否扩大到 `list_files` / `search_code` | 本切片不做 | 与上下文预算一起另起切片 |
| 旧会话中已持久化的英文 409 错误（若有） | 不迁移、不重写历史错误项 | 可复核 |

## 13. 完成定义

- [x] A1–A6 由 Web 组件测试覆盖；
- [x] `pnpm check`、`pnpm build`、`pnpm test:e2e` 通过（未运行项记录在 [tasks](tasks.md#验收记录)）；
- [x] 无契约 / 数据库变更；ADR-079 与 STATUS / ROADMAP 已更新；
- [x] 提示沿用区域状态，未新增 Toast 之外的提示条；
- [x] 人类确认方案（2026-11-30）。
