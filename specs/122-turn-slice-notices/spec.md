---
id: 122-turn-slice-notices
title: 继续后的终态提示与重试语义
milestone: 发布后
status: done
depends_on: [071-turn-recovery, 111-manual-stop-failure]
owners: [human]
created: 2026-11-30
updated: 2026-11-30
---

# 122 继续后的终态提示与重试语义

> 状态：`done`（2026-11-30）。用户按真实使用路径报告：继续被中断的任务后，旧「执行已中断」提示没有消失；再次停止新 Turn 时同时出现两条错误。修复只改 Web 时间线渲染，不改服务端事件、Turn 状态机或恢复接口。实现与验证记录见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

复现路径：

1. 服务中断，Turn 变为 `INTERRUPTED`，时间线出现「继续这个任务」。
2. 点击继续，新 Turn 以 checkpoint 合并进旧 Turn 分组（`groupTurns` 把 `Work state checkpoint` 用户消息并入上一组）。
3. 中断新 Turn。

实际看到：

- 「执行已中断，请重新发送任务。重试」——旧切片 `turn.interrupted` 生成的 `interrupted_<旧turnId>`；
- 「已停止当前执行。重试」——新切片 `turn.cancelled` 生成的 `cancelled_<新turnId>`。

预期只出现当前 Turn 的停止提示，旧 Turn 的中断提示应隐藏。

根因：

- `Timeline.tsx` 只用 `stateUser`（分组内最后一个切片）判断 `interrupted`，并且只在**当前切片**的 outcome 是 `interrupted` 时过滤 `interrupted_<当前turnId>`。继续后 checkpoint 成为 `stateUser`，该过滤不再命中；组内所有 `kind:"error"` 项都会渲染。
- 两个「重试」都用 `group.items` 里第一条用户消息（整组最初的任务文本）调用 `send`，没有按 error 所属切片取输入。继续出来的切片输入是 checkpoint，重试它等于丢掉已核对事实重跑原任务。

相关记录：[071 Turn 恢复](../071-turn-recovery/spec.md)、[111 手动停止按失败效果呈现](../111-manual-stop-failure/spec.md)。

## 2. 目标

- G-1：分组内每个终态提示归属于产生它的 Turn 切片；一个分组只渲染**最新切片**的终态提示。
- G-2：继续（手动恢复或自动续跑）之后，旧切片的中断提示不再出现在新切片下方，也不需要展开才能看到。
- G-3：最新切片是 `interrupted` 时仍由「继续这个任务」条承担说明与动作，不重复渲染通用中断提示。
- G-4：「重试」重发**该 error 所属切片**的用户输入；checkpoint 切片重试 checkpoint，首切片重试原任务。
- G-5：「继续」只走 `resumeTurn`，「重试」只走 `send`，两种语义不混用。
- G-6：单切片回合、客户端级错误（发送失败 / 继续失败 / 事件补拉失败）的现有呈现不变。

## 3. 非目标

- NG-1：不新增、不改服务端事件；不改 `turn.interrupted` / `turn.cancelled` / `error_<turnId>` 的 id 约定。
- NG-2：不改 `resumeInterruptedTurn`、幂等键、`resumedFromTurnId`、预算继承或数据库。
- NG-3：不允许对 `cancelled` Turn 调用恢复接口；不新增「从 checkpoint 恢复」的服务端接口。
- NG-4：不把旧提示做成可展开的历史区块；本切片选择隐藏。
- NG-5：不改 checkpoint 生成格式、分组规则、成果聚合、计划卡片或计时。

## 4. 用户故事

- 作为继续过中断任务的用户，我希望时间线只讲当前这一轮发生的事，而不是把上一轮的失败和新一轮的停止叠在一起。
- 作为停止过继续任务的用户，我希望点「重试」时带着已经核对过的事实继续，而不是从最初的任务描述重来。
- 作为只跑过一轮的用户，我希望原来的中断 / 失败 / 停止提示与重试行为完全不变。

## 5. 验收场景

### A1 继续后旧中断提示消失

```gherkin
Given 分组包含 turn-1（interrupted）与 checkpoint 合并进来的 turn-2
And turn-1 有 interrupted_turn-1 错误项
And turn-2 仍在运行
When 用户查看时间线
Then 不显示「执行已中断，请重新发送任务。」
And 不显示旧切片的「重试」
And 只显示一个「对话轮次」
```

### A2 再次停止只显示当前停止提示

```gherkin
Given 同一分组包含 turn-1（interrupted，interrupted_turn-1）与 turn-2（cancelled，cancelled_turn-2）
When 用户查看时间线
Then 只显示「已停止当前执行。」
And 不显示「执行已中断，请重新发送任务。」
And 只有一个「重试」入口
```

### A3 重试发送本切片输入

```gherkin
Given 首切片用户输入是「原始任务」
And 当前切片由 checkpoint 合并进来且已取消
When 用户点击「重试」
Then send 收到当前切片的 checkpoint 文本
And 不发送「原始任务」
```

### A4 单切片中断仍只留继续入口

```gherkin
Given 只有一个 interrupted 切片，且存在 interrupted_<turnId>
When 用户查看时间线
Then 显示「继续这个任务」
And 不显示通用中断提示与「重试」
```

### A5 单切片失败 / 取消保持现状

```gherkin
Given 只有一个 failed 或 cancelled 切片
When 用户查看时间线
Then 显示该切片的错误 / 停止提示与「重试」
And 重试发送该切片的用户输入
```

### A6 客户端级错误不受切片过滤影响

```gherkin
Given 时间线里有不属于任何 Turn 的错误（turnId 缺失，例如「发送失败」）
When 用户查看时间线
Then 该错误仍然显示
And 它的「重试」发送最新切片的用户输入
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 终态错误项按 `turnId` 归属到分组内的 Turn 切片；只渲染 `stateUser.turnId` 对应切片的终态项。 |
| R-2 | MUST | `turnId` 缺失的客户端错误不参与切片过滤，始终保留。 |
| R-3 | MUST | 最新切片是 `interrupted` 时，`interrupted_<turnId>` 让位给「继续这个任务」条。 |
| R-4 | MUST | 旧切片（被继续取代）的任何终态提示都不再渲染，不保留第二个重试入口。 |
| R-5 | MUST | `onRetry` 按 error 的 `turnId` 在分组用户消息中找对应切片输入；`turnId` 缺失时用最新切片输入。 |
| R-6 | MUST | 找不到对应切片输入时不渲染重试按钮，而不是退回整组首条文本。 |
| R-7 | MUST | 「继续这个任务」仍只调用 `resumeTurn`；「重试」仍只调用 `send`，不改请求参数与错误处理。 |
| R-8 | SHOULD | 过滤逻辑保持为可读的小函数，并在注释里说明“最新切片代表整组当前状态”。 |

## 7. 接口与契约变更

- REST：无。
- WebSocket / 事件：无；继续使用 `turn.interrupted` / `turn.cancelled` / `turn.failed` 现有事件与 id。
- IPC / 配置：无。
- 数据与迁移：无。

不需要同步 `docs/contracts/*`；时间线呈现属于 Web 内部行为。

## 8. 安全、权限与审计

- 不新增接口、不改变鉴权、审批、项目锁或恢复权限。
- 重试仍走现有 `send` → `createTurn` 路径，输入由已认证用户此前发送过的文本或服务端 checkpoint 构成；不新增日志或错误正文输出。
- 不因隐藏旧提示而删除事件或数据；刷新后仍可从事件重放，渲染规则一致。

## 9. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 旧切片错误项仍在 items 中 | 渲染时过滤，不删除数据 | 只看到当前切片提示 |
| 最新切片是 interrupted | 显示继续条，隐藏通用中断提示 | 「继续这个任务」 |
| 最新切片是 cancelled / failed | 显示对应提示与一个重试 | 停止 / 失败原因 + 「重试」 |
| error 的 turnId 在 group.users 中找不到 | 不渲染重试 | 仅提示文本 |
| error 无 turnId（客户端错误） | 保留；重试最新切片输入 | 原错误 + 「重试」 |
| 刷新 / 重放 | 同一规则重新计算 | 无重复提示 |
| 只有一条用户消息的旧数据 | 行为与当前一致 | 不改文案 |

## 10. 可观测性

- 日志、指标、诊断入口均无变化。
- 组件测试直接断言可见文案与 `send` 入参，作为回归证据。

## 11. 测试计划

- **单元 / 组件**（`apps/web`，先红后绿）：
  - 继续后的运行中切片：旧 `interrupted_<turnId>` 与重试消失；
  - 继续后再次停止：只渲染当前 `cancelled_<turnId>`，只有一个重试；
  - 重试发送 checkpoint 而非首切片文本；
  - 单切片 interrupted / cancelled / failed 的既有断言保持通过；
  - 无 `turnId` 客户端错误仍显示。
- **E2E**：本切片不新增；若运行 `pnpm test:e2e`，只作为既有 Mock 流程回归。
- **手动 / 视觉**：确认继续后同组只出现一条终态提示；未做像素级比对。
- **检查**：`pnpm --filter @larness/web test:file src/features/chat/TimelineContinuation.test.tsx`、`pnpm --filter @larness/web typecheck`、`pnpm exec biome check`（相关文件）、`pnpm check`；UI 改动按仓库门禁再跑 `pnpm build` 与 `pnpm test:e2e`（未运行项如实记录）。

## 12. 开放问题

| 问题 | 默认 | 需要谁决策 |
|---|---|---|
| 旧提示隐藏还是折叠 | 隐藏；继续条已说明上一轮中断 | 用户可复核 |
| checkpoint 切片重试发送 checkpoint 是否符合预期 | 是；保留已核对事实，不回到最初任务 | 用户可复核 |

## 13. 完成定义

- [x] A1–A6 由 Web 组件测试覆盖；
- [x] `pnpm check`、`pnpm build`、`pnpm test:e2e` 通过（未运行项记录在 [tasks](tasks.md#验收记录)）；
- [x] `tasks.md` / `ROADMAP.md` / `STATUS.md` 更新；
- [x] 无接口、数据库、安全边界变更；
- [x] 用户确认重试语义（checkpoint 重试 checkpoint）与隐藏旧提示的观感（2026-12-02）。
