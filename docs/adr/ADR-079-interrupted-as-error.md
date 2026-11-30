# ADR-079：中断 Turn 统一为错误与重试

- 状态：**accepted（2026-11-30）**
- 批准记录：2026-11-30 用户按真实使用路径报告「继续失败：this turn has no recoverable progress to carry over」，提出取消「继续这个任务」入口、统一为报错 + 重试，并指出错误与重试样式与现有画风割裂。Larness 给出根因与取舍后，用户选择：**移除 UI 入口、保留 API**、**错误卡片式**、**本切片不扩事实提取**。
- 关联：[ADR-058](ADR-058-turn-recovery-retention.md)（被本 ADR 部分取代）、[ADR-059](ADR-059-long-task-budget-and-continuation.md)、[071 Turn 恢复](../../specs/071-turn-recovery/spec.md)、[111 手动停止按失败效果呈现](../../specs/111-manual-stop-failure/spec.md)、[122 继续后的终态提示与重试语义](../../specs/122-turn-slice-notices/spec.md)、[123 spec](../../specs/123-interrupted-as-error/spec.md)、[124 spec](../../specs/124-settled-notice-card/spec.md)（修订第 5、6 条的呈现方式）、[统一消息反馈](../architecture/ui-feedback.md)。

## 背景

ADR-058 决策 1/2 让「中断 Turn」通过 `POST /api/turns/:id/resume` 新建一轮恢复，且必须由用户在 UI 上显式确认。该入口要求服务端从**已持久化事件**重建「可恢复事实」（`turnCheckpoint.ts:338-425`），事实为空就返回 `TURN_NOT_RESUMABLE` → 409。

事实面只覆盖 `read_file`、`run_command` 完成结果、`file.changed`、`tool.failed`、`plan.updated` 与资源目标。两种最常见的真实中断必然为空：

- 服务重启时 `repairInterruptedTurns` 把活跃 Turn 标 `INTERRUPTED`，在飞行中的工具不会产生 `tool.completed`；
- 刚「继续」出来的 checkpoint Turn 在跑完任何工具前被再次停止——事实从新 Turn 的事件重建，仍然是空。

失败时 `api/sessions.ts:398-407` 把英文 `error.message` 直接透传，前端拼成「继续失败：this turn has no recoverable progress to carry over」，并附带一个「重试」。同一个终态因此有两套表达：中断走「继续 → 二次确认 → 可能 409」，手动停止走「已停止当前执行。重试」。视觉上终态提示是 2px 左边框的小字条，与卡片式时间线（计划、问答、Toast）不一致。

## 决策

1. **Web 下线继续入口**：时间线不再渲染「继续这个任务」、二次确认与确认 / 取消按钮；不再从 store 调用 `resumeTurn`。中断 Turn 与失败、手动停止一样，呈现为**终态错误卡片 + 重试**。
2. **重试是唯一的中断后再执行入口**：重试重发该错误所属切片的输入。首切片重发原任务；checkpoint 切片重发 checkpoint，已核对的事实不丢。中断、失败、停止共用同一语义，不再区分「继续」与「重试」。
3. **服务端能力保留**：`POST /api/turns/:id/resume`、`turn.resumed`、`turns.resumed_from_turn_id`、恢复模块与 `TURN_NOT_RESUMABLE` 判定都不改动。Web 不再调用，其他入口或后续切片仍可使用；ADR-058 决策 1 与 3–6 继续有效。
4. **不自动续跑**：ADR-058 决策 2 的「不重复副作用」原则不变；重试仍由用户显式触发，预算自动继续（ADR-059/071）不受影响。
5. **统一终态视觉**：错误项渲染为 `role="alert"` 卡片（`rounded-xl border-danger/30 bg-surface`、13px `AlertTriangle`、右侧 `Button size="sm"` 重试），与 `@larness/ui` 的 `Toast` error 使用同一套 token 与按钮尺寸，但仍留在文档流内——时间线终态属于区域状态，不是操作反馈。
6. **文案只说明事实**：`turn.interrupted` 展示为「上次执行被中断（服务重启或退出）。」；`turn.cancelled` 保持「已停止当前执行。」；`turn.failed` 保留错误码与消息。页面不再混入服务端英文异常原文。
7. **切片归属不变**：分组仍只渲染最新切片的终态项（122），`turnId` 缺失的客户端错误始终可见。

## 备选方案

- **连接口与恢复模块一起删**：代码最干净，但要删事件、列与契约并重写 ADR-058，且失去其他入口的恢复能力；用户选择保留。
- **按事实可用性显示继续条**：需要接口回答「是否可恢复」，仍是两套交互，且失败态与「能继续」判断可能不一致。
- **自动续跑**：违反 ADR-058 决策 2，会重复写入、命令与部署。
- **错误改用 Toast**：Toast 自动消失、不占位，终态提示需要常驻可回看；按 ui-feedback §3 留在区域内。
- **保留细线只换按钮**：改动最小，但与卡片式时间线仍割裂，用户要求统一。

## 影响

- **产品 / UI**：中断不再有独立按钮；所有终态都是同一张错误卡片，错误与重试的入口从「时间线里一行小字」变成与卡片族一致的区域状态。
- **API / 契约**：无新增、无删除；`/resume` 仍受认证、CSRF 与项目锁保护，只是 Web 不再触发。
- **数据 / 迁移**：无。已持久化事件不含展示文案，刷新后按新文案渲染。
- **安全**：减少一个 Web 侧执行入口；不放宽任何校验，不新增日志，错误文案不含秘密与异常原文。
- **兼容性**：旧会话的中断记录按新样式重放；其他客户端调用 `/resume` 的行为不变。

## 验证与回滚

- 验证：123 的 A1–A6 组件用例（先红后绿），`pnpm check`、`pnpm build`、`pnpm test:e2e`。
- 回滚：单提交、仅 Web 渲染层，`git revert` 即恢复继续入口；服务端与数据未变，无需迁移回滚。

## 后续

- 是否彻底移除恢复接口与模块：保留到有明确替代需求时再决策。
- 是否扩大事实提取（`list_files` / `search_code` 等只读工具）：与 checkpoint 预算一起另起切片评估。

## 修订（2026-11-30，124 切片）

第 5、6 条只约束「终态提示是区域内状态、与失败 / 停止共用同一入口」这一层语义；本日实机反馈表明其具体呈现（描边卡片、危险色、图标、按钮式重试）与时间线割裂。经用户逐轮确认，呈现方式改为 [124](../../specs/124-settled-notice-card/spec.md) 的形态，**决策 1–4 与 7 不变**：

1. **视觉（取代第 5 条的描边卡片描述）**：终态提示渲染为左对齐、贴合自身文本宽度的小卡片——`role="alert"`、`data-testid="timeline-error"`、`data-tone`、`mb-2 w-fit min-w-0 max-w-full rounded-lg px-2.5 py-1.5 text-[12px] leading-5`、`sm:max-w-[22rem]`，无边框、无阴影、无图标；重试是句中行内动作（`ml-2 text-[11px] text-accent hover:underline` 的 `button`），不再使用 `Button size="sm"`。仍留在文档流内，仍是区域状态而非 `Toast`。
2. **语气（补充第 5 条）**：只有 `turn.failed` 与 `turnId` 缺失的客户端错误使用 `bg-danger/[0.045]`（`data-tone="danger"`）；`turn.interrupted` / `turn.cancelled` 使用 `bg-surface-3`（`data-tone="neutral"`）——用户按下的停止与服务重启都不属于需要红色的事件。
3. **文案（修订第 6 条的承载方式）**：`eventReducer` 的 `turn.interrupted` 只存原因「服务重启或退出」，「上次执行被中断」由视图拼接，避免 reducer 与视图各写半句；`turn.cancelled` 仍为「已停止当前执行。」；`turn.failed` 仍保留错误码与消息，并在有错误码时把 `CODE · detail` 放到第二行。页面仍不混入服务端英文异常原文。

验证与回滚：见 [124 tasks](../../specs/124-settled-notice-card/tasks.md#验收记录)；`git revert` 该提交即回到 123 的描边卡片，服务端与数据未变。
