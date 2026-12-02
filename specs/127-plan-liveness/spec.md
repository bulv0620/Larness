---
id: 127-plan-liveness
title: 计划即时更新提醒与结果回显
milestone: 发布后
status: accepted
depends_on: [079-plan-progress, 080-plan-terminal-state, 095-single-agent-mode]
owners: [human]
created: 2026-12-02
updated: 2026-12-02
---

# 127 计划即时更新提醒与结果回显

> 状态：`accepted`（2026-12-02）。用户按真实使用反馈「计划总是没有及时更新：一开始没有计划卡，后面突然出现，然后全部 check 掉」。诊断为模型行为问题，不是链路问题：本机 40 个有计划的 Turn 里，31 个的最后一次 `plan.updated` 晚于最后一次非计划工具调用，计划更新密度约「每 42 次工具调用一次」；082 K-8 删除了中途陈旧提醒，095 只恢复了收尾 nudge，而收尾 nudge 的文案允许「如果已完成就全勾」。实现见 [tasks](tasks.md)，顺序与风险见 [plan](plan.md)。

## 1. 背景

诊断证据（只读本机 `larness.db`，40 个有计划的 Turn）：

| 指标 | 现状 |
|---|---|
| 最后一次计划更新晚于最后一次非计划工具 | 31/40（平均晚 7s，最长 30s） |
| 计划更新密度 | 100 次 `plan.updated` / 4178 次非计划工具调用 ≈ 1/42 |
| 只有一次计划事件 | 5/40，其中 3 个首次出现就已经全 `done` |
| 计划更新失败 | 9/141 次调用（含「Only one step can be running」） |

链路本身正常：`update_plan` 每次先落库再广播（`turnRunner.ts` 的 `update_plan` handler），前端按 `seq` 立即更新，`plan_<turnId>` 原位覆盖，刷新后重放一致。计划卡「突然出现」是因为模型直到收尾才第一次调用 `update_plan`；「一下全勾」是因为收尾 nudge 是唯一的中途触发点，且文案允许把剩余步骤一次标成 `done`。

## 2. 目标

1. 让运行时在长 Turn 中确定性地提醒模型更新计划：距上次 `update_plan` 满 6 次工具调用，且当前计划仍有未完步骤时，向下一次模型请求追加一条提醒（每个计划版本只提醒一次）。
2. 让 `update_plan` 的工具结果回显当前计划进度（`已完成 n/N` + 进行中 / 待做 / 失败分组），模型不必回读旧的工具参数就知道计划现状。
3. 收紧收尾 nudge 文案：未验证的步骤必须留 `pending` / `failed`，不得为结束回合而全勾。
4. 参数修复：`update_plan` 收到多个 `running` 时保留第一个、其余降级为 `pending`，避免整次更新因校验失败而丢失中间态。
5. 跨 Turn 的未完成计划也参与提醒：Turn 开始时以会话最新的未完成计划作为提醒基线（与 095 A3 注入 tail 的口径一致）。

## 3. 非目标

- 不改 `plan.updated` 事件形状、`PlanItemSchema`、前端计划卡与终态呈现（080 / 111 / 123 / 124 的读法不变）。
- 不新增「单步增量更新」参数（只改 `{id, status}`），也不改 `update_plan` 的模型 schema 字段；增量更新留待成本数据验证后再评估。
- 不按工具成功自动勾选步骤（违反 080 NG-1）。
- 不把 `update_plan` 标记为 `prefetchable`（051 / 097 明确元数据写入必须 `false`）。
- 不做粘性计划卡、常驻进度条等 UI 布局变更。
- 不改收尾 nudge 的触发次数（仍是每 Turn 一次、只针对本 Turn 的计划）。

## 4. 验收场景

**S1 陈旧提醒**

- Given 模型在本 Turn 创建了含未完成步骤的计划
- When 连续执行 6 次非计划工具调用而没有再次 `update_plan`
- Then 下一次模型请求包含一条提醒，点名未完成步骤与「same batch」要求
- And 同一计划版本不再重复提醒
- And 距上次计划更新不足 6 次工具调用时不提醒

**S2 更新后复位**

- Given 模型在提醒后再次 `update_plan`
- When 后续请求组装
- Then 提醒计数与「已提醒」标记复位；只有再累计 6 次工具调用才产生新提醒

**S3 计划为空或已结算时不提醒**

- Given 本 Turn 没有计划，或计划所有步骤都是 `done` / `failed`
- When 累计任意次数工具调用
- Then 不注入提醒（不打扰纯问答与小任务）

**S4 跨 Turn 未完成计划**

- Given 上一 Turn 留下含 `pending` / `running` 的计划
- When 本 Turn 连续执行 6 次工具调用且没有更新计划
- Then 同样注入提醒（与本 Turn 计划同口径）
- And 本 Turn 的收尾 nudge 仍只针对本 Turn 的计划（不因旧计划触发）

**S5 结果回显**

- Given 模型调用 `update_plan`
- When 读取工具结果
- Then 结果摘要包含 `已完成 n/N` 与进行中 / 待做 / 失败分组
- And 结果仍受秘密检查约束：命中秘密的计划不落库、不回显

**S6 多 running 修复**

- Given 模型一次提交两个 `running` 步骤
- When 参数进入 schema
- Then 第一个保持 `running`，其余为 `pending`，更新成功而不是 `VALIDATION_ERROR`
- And 未知状态词仍失败

**S7 收尾文案**

- Given 模型停止时本 Turn 计划仍有未完成步骤
- When 收尾 nudge 注入
- Then 文案要求只勾已验证步骤、未完成的保留 `pending` / `failed`，不得为了结束回合全勾

## 5. 接口与数据变更

- 新增内部模块 `apps/server/src/modules/agent/turn/planReminder.ts`（阈值、纯函数 `stalePlanReminder` 与 `planProgressLine`）。
- 无 REST / WS / IPC / 数据库字段变更；`plan.updated` 载荷不变。
- `update_plan` 的模型可见 schema 与描述不变；仅工具结果的 `summary` 从固定文案改为计划进度回显，`repairArgs` 增加多 `running` 降级。

## 6. 安全与权限

- 提醒只是模型上下文文本，不授予权限、不绕过审批、不改步骤状态；服务端仍不会自动完成模型未报告的步骤。
- 回显只使用已通过 `secretVerdict` 的计划内容；命中秘密的调用仍在落库前拒绝。
- 提醒不写入事件、审计或日志正文；日志只记录计数（`toolCallsSincePlanUpdate`）。

## 7. 失败与边界

- 提醒文本上限约 1,200 字符：最多引用 5 个未完成步骤，其余以 `+N more` 折叠。
- 达到工具调用预算或上下文预算时，提醒不会延长 Turn。
- 提醒只在工具批次之后、下一次模型请求之前注入一次；模型忽略提醒不会导致重复注入。
- `repairArgs` 只做可逆归一化：不改变 secret 检查、不改变步骤 ID / 标题、不把 `failed` 改成 `done`。

## 8. 测试计划

| 层 | 覆盖 |
|---|---|
| 单元 | `test/agent/planReminder.test.ts`：S1–S3 的纯函数分支、引用上限 |
| 集成 | `test/agent/turnRunner.test.ts`：S1、S2、S4、S5（FakeProvider 观察实际组装的消息与工具结果） |
| 单元 | `test/agent/plan.test.ts`：S6 多 `running` 降级与未知状态词仍失败；S7 收尾文案 |
| 门禁 | `pnpm check`、`pnpm build` |

真实 Provider 的更新频率改善属行为指标，按 098 的口径不设门槛；若需复核，用 `apps/server/scripts/kernel-baseline.ts` 与 `kernel-ab.ts` 的 `plan.updated` 统计对比。
